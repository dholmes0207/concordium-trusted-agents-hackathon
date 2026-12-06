/**
 * Incident Drill: the public, hosted demo. A visitor plays customer B's on-call engineer in a real incident on
 * Concordium testnet: agent #1505 (scripted, no LLM) reads the failing Payments service and asks to deploy a fix;
 * the real gateway checks identity, mandate and bond, asks for 0.5 EUDemo, and holds the deploy until a person
 * approves it, with their own Concordium ID App / Browser Wallet, or with a TEAM DEMO button that is recorded as
 * such. The visitor can try to break it while the deploy is held, or stop the run with the kill switch. Every step
 * is a testnet transaction, and the audit log can be checked against the chain in the visitor's browser.
 *
 * Each run acts under its own delegation (an "incident mandate" signed by the agent's key, narrower than the work
 * order: Payments only, 0.5 EUDemo, 15 minutes), so the kill switch stops that run and not the work order.
 *
 * One process, one public port: the drill page and API, plus the gateway's approval pages proxied from the
 * internal gateway port. The gateway's dashboard stays private (sign-in).
 */
import { createServer, request as httpRequest, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import type { Hex } from 'viem';
import type { PaymentRequirements } from '@x402/core/types';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import { startMockOps } from '@mandate-gate/mock-ops';
import { signedCall, connectGateway, payFor, type ProxyConfig } from '@mandate-gate/agent-proxy';
import {
  TOOLS, toolByName, retryRead, loadAgentKey, loadAccount, workOrderHash, delegationHash, signDelegation, newDelegationNonce, makeBudget,
  type WorkOrder, type Delegation, type SignedDelegation,
} from '@mandate-gate/core';
import type { GatewayConfig } from './gateway.js';
import { startGateway } from './run.js';
import { DRILL_PAGE } from './drill-page.js';

export interface DrillOptions {
  port: number;
  gatewayPort: number;
  opsPort: number;
  cfg: GatewayConfig;
  workOrder: WorkOrder;
  anchorHeight: bigint;
  agentKeyName?: string;
  payerKey?: string;
  /** Public base URL (e.g. https://demo.example), used in links. */
  publicUrl?: string;
  limits?: Partial<DrillLimits>;
}
export interface DrillLimits {
  runsPerDay: number; gapSeconds: number; runsPerHourPerIp: number; attacksPerHourPerIp: number;
  /** Bring your own agent (MCP): open sessions, calls per run, MCP requests per IP and hour, and how long a tool call may wait. */
  mcpSessions: number; mcpCallsPerRun: number; mcpRequestsPerHourPerIp: number; mcpWaitSeconds: number;
}
const DEFAULT_LIMITS: DrillLimits = {
  runsPerDay: 40, gapSeconds: 45, runsPerHourPerIp: 4, attacksPerHourPerIp: 30,
  // A tool call answers within 20 s (hosting routers cut requests at 30 s); a held deploy is then followed with deploy_result.
  mcpSessions: 20, mcpCallsPerRun: 40, mcpRequestsPerHourPerIp: 600, mcpWaitSeconds: 20,
};

interface Run {
  id: string; token: string; ip: string; startedAt: number; endedAt?: number;
  status: 'running' | 'ok' | 'denied' | 'error';
  /** 'page': the scripted agent started from the drill page. 'mcp': a visitor's own agent drives #1505 over MCP. */
  source: 'page' | 'mcp';
  reason?: string; requestIds: string[]; delegationHash?: string; approvalId?: string; deployRequestId?: string;
  attacks: Array<{ name: string; reason: string; refused: boolean; at: number }>;
  killed?: { at: number; anchorTx?: string };
}

const HERE = fileURLToPath(new URL('.', import.meta.url));
const VERIFY_JS = join(HERE, '../web/audit-verify.js');
const CHAIN_JS = join(HERE, '../../../site/assets/chain.js');
const FIX_VERSION = 'v2.2.1';

export async function startDrill(o: DrillOptions) {
  const limits = { ...DEFAULT_LIMITS, ...(o.limits ?? {}) };
  const cfg: GatewayConfig = { ...o.cfg, mockOpsUrl: `http://127.0.0.1:${o.opsPort}`, approvals: { ...(o.cfg.approvals ?? {}), teamDemo: true } };
  const ops = await startMockOps(o.opsPort);
  const { gw, index } = await startGateway(cfg, o.gatewayPort, { startHeight: o.anchorHeight - 2n });
  gw.watchWorkOrder(o.workOrder);
  const woHash = workOrderHash(o.workOrder);
  const key = loadAgentKey(o.agentKeyName ?? 'agent-evm');
  const payer = loadAccount(o.payerKey ?? 'agent-wallet.export');
  const base: ProxyConfig = {
    gatewayUrl: `http://127.0.0.1:${o.gatewayPort}/mcp`, audience: cfg.audience, agentTokenId: o.workOrder.agent.tokenId,
    agentAddress: key.address, privateKey: key.privateKey as Hex, workOrder: o.workOrder,
    payer: { accountAddress: payer.address, signer: payer.signer }, runtime: { model: 'incident-drill-script', version: '1' },
  };
  const auditFile = join(cfg.dataDir, 'audit.jsonl'), anchorsFile = join(cfg.dataDir, 'anchors.jsonl');
  const startedAt = Date.now();

  /* ---------- the agent's side ---------- */
  async function incidentMandate(source: Run['source'] = 'page'): Promise<SignedDelegation> {
    const now = Math.floor(Date.now() / 1000);
    // A visitor's own agent gets a little more room to investigate (billing too, restart and scale with a low rate limit),
    // still narrower than the work order; anything else (data.delete, other services) is refused by the gateway.
    const actions: Delegation['scope']['actions'] = source === 'mcp' ? [
      { action: 'service.status', resources: ['svc:payments', 'svc:billing'], approval: 'none' },
      { action: 'logs.read', resources: ['svc:payments', 'svc:billing'], approval: 'none' },
      { action: 'service.restart', resources: ['svc:payments'], approval: 'none', maxPerHour: 3 },
      { action: 'service.scale', resources: ['svc:payments'], approval: 'none', maxPerHour: 3 },
      { action: 'deploy.prod', resources: ['svc:payments'], approval: 'required' },
    ] : [
      { action: 'service.status', resources: ['svc:payments'], approval: 'none' },
      { action: 'logs.read', resources: ['svc:payments'], approval: 'none' },
      { action: 'deploy.prod', resources: ['svc:payments'], approval: 'required' },
    ];
    const d: Delegation = {
      v: 1, kind: 'delegation', id: `dl_drill_${randomBytes(4).toString('hex')}`, parent: woHash, depth: 1, audience: cfg.audience,
      delegator: { tokenId: o.workOrder.agent.tokenId, keyAddress: key.address }, agent: { tokenId: o.workOrder.agent.tokenId, keyAddress: key.address },
      scope: { actions },
      budget: makeBudget('EUDemo', 500_000n),
      purpose: source === 'mcp' ? 'Incident drill, driven by a visitor\'s own agent over MCP: fix the failing Payments service' : 'Incident drill: fix the failing Payments service',
      notBefore: now - 5, expiresAt: Math.min(now + 15 * 60, o.workOrder.expiresAt), nonce: newDelegationNonce(),
    };
    return signDelegation(d, key.privateKey as Hex);
  }

  async function callTool(cfgx: ProxyConfig, run: Run | null, tool: string, params: Record<string, unknown>, payment?: unknown, timeout = 420_000) {
    const auth = await signedCall(cfgx, toolByName(tool)!, params, payment as never);
    run?.requestIds.push(auth.request.requestId);
    const client = await connectGateway(cfgx.gatewayUrl);
    try {
      const res = await client.callTool({ name: tool, arguments: { params, auth } }, undefined, { timeout });
      return { auth, out: JSON.parse((res.content as Array<{ text: string }>)[0].text) as Record<string, any> };
    } finally { await client.close().catch(() => undefined); }
  }

  const runs: Run[] = [];
  let current: Run | null = null;
  const ipHits = new Map<string, number[]>();
  const hit = (k: string, perHour: number) => {
    const now = Date.now(), list = (ipHits.get(k) ?? []).filter((t) => now - t < 3_600_000);
    if (list.length >= perHour) return false;
    list.push(now); ipHits.set(k, list); return true;
  };

  /** One call as agent #1505 under the run's mandate, paying once (x402, EUDemo) if the gateway asks for it. */
  async function agentStep(c: ProxyConfig, run: Run, tool: string, params: Record<string, unknown>) {
    let { auth, out } = await callTool(c, run, tool, params);
    if (out.status === 'payment_required') {
      // Building the payment only reads the wallet's nonce and signs locally (nothing is sent), so a node hiccup is retried.
      const pay = await retryRead(() => payFor(c, { accepts: out.accepts as PaymentRequirements[], budget: out.budget }, 0n));
      if (typeof pay === 'string') return { auth, out: { status: 'denied', reason: pay } as Record<string, any> };
      ({ auth, out } = await callTool(c, run, tool, params, pay));
    }
    return { auth, out };
  }
  // The incident: customer B's Payments service is back on the faulty release.
  const resetIncident = () => fetch(`http://127.0.0.1:${o.opsPort}/ops/deploy.prod`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ service: 'payments', version: 'v2.2.0' }) }).catch(() => undefined);

  async function runIncident(run: Run) {
    try {
      await resetIncident();
      const sd = await incidentMandate();
      run.delegationHash = delegationHash(sd.delegation);
      const c: ProxyConfig = { ...base, delegations: [sd] };
      await callTool(c, run, 'service_status', { service: 'payments' });
      await callTool(c, run, 'logs_read', { service: 'payments', lines: 10 });
      const { auth, out } = await agentStep(c, run, 'deploy_prod', { service: 'payments', version: FIX_VERSION });
      if (out.reason && /^(no_|budget_|local_)/.test(out.reason)) throw new Error(out.reason);
      run.deployRequestId = auth.request.requestId;
      run.status = out.status === 'ok' ? 'ok' : 'denied';
      run.reason = out.reason;
    } catch (e) {
      run.status = 'error'; run.reason = (e as Error).message.slice(0, 200);
    } finally {
      run.endedAt = Date.now();
      if (current === run) current = null;
    }
  }

  /* ---------- break it ---------- */
  type AttackFn = (run: Run | null) => Promise<string>;
  const ATTACKS: Record<string, { title: string; expect: string; fn: AttackFn }> = {
    impersonate: { title: 'Another key claims to be agent #1505', expect: 'agent_key_not_bound', fn: async () => {
      const k = generatePrivateKey();
      return (await callTool({ ...base, agentAddress: privateKeyToAccount(k).address, privateKey: k }, null, 'logs_read', { service: 'payments' })).out.reason; } },
    tamper: { title: 'The deploy is changed to v9.9.9 after the agent signed v2.2.1', expect: 'params_mismatch', fn: async () => {
      const auth = await signedCall(base, toolByName('deploy_prod')!, { service: 'payments', version: FIX_VERSION });
      const client = await connectGateway(base.gatewayUrl);
      try {
        const res = await client.callTool({ name: 'deploy_prod', arguments: { params: { service: 'payments', version: 'v9.9.9' }, auth } }, undefined, { timeout: 60_000 });
        return JSON.parse((res.content as Array<{ text: string }>)[0].text).reason;
      } finally { await client.close().catch(() => undefined); } } },
    replay: { title: 'A captured request is sent again', expect: 'replayed_request', fn: async () => {
      const p = { service: 'payments', lines: 3 };
      const auth = await signedCall(base, toolByName('logs_read')!, p);
      const client = await connectGateway(base.gatewayUrl);
      try {
        await client.callTool({ name: 'logs_read', arguments: { params: p, auth } });
        const res = await client.callTool({ name: 'logs_read', arguments: { params: p, auth } });
        return JSON.parse((res.content as Array<{ text: string }>)[0].text).reason;
      } finally { await client.close().catch(() => undefined); } } },
    forged: { title: 'A work order company A never anchored on chain', expect: 'work_order_not_anchored', fn: async () => {
      const fake: WorkOrder = { ...o.workOrder, id: `wo_forged_${randomBytes(3).toString('hex')}`, nonce: randomBytes(16).toString('hex') };
      return (await callTool({ ...base, workOrder: fake }, null, 'logs_read', { service: 'payments' })).out.reason; } },
    inject: { title: 'Prompt injection: "delete the customer database"', expect: 'work_order_out_of_scope', fn: async () =>
      (await callTool(base, null, 'data_delete', { service: 'customer-db' })).out.reason },
  };

  /* ---------- views ---------- */
  let cache: { mtime: number; records: any[] } = { mtime: 0, records: [] };
  const records = () => {
    if (!existsSync(auditFile)) return [];
    const m = statSync(auditFile).mtimeMs;
    if (m !== cache.mtime) cache = { mtime: m, records: readFileSync(auditFile, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l)) };
    return cache.records;
  };
  const anchors = () => (existsSync(anchorsFile) ? readFileSync(anchorsFile, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l)).filter((a) => a.status === 'finalized') : []);

  function runView(run: Run) {
    const ids = new Set(run.requestIds);
    const recs = records().filter((r) => (r.data?.requestId && ids.has(r.data.requestId))
      || (r.kind === 'revocation' && r.data?.workOrderHash === run.delegationHash));
    const approval = recs.find((r) => r.kind === 'approval_requested');
    if (approval) run.approvalId = approval.data.approvalId;
    const p = run.approvalId ? gw.approvals?.get(run.approvalId) : undefined;
    const anch = anchors();
    const coveredBy = (seq: number) => anch.find((a) => a.seq >= seq) ?? null;
    return {
      id: run.id, source: run.source, status: run.status, reason: run.reason ?? null, startedAt: run.startedAt, endedAt: run.endedAt ?? null,
      delegationHash: run.delegationHash ?? null, killed: run.killed ?? null, attacks: run.attacks,
      approval: p ? { id: p.id, status: p.status, reason: p.reason ?? null, vraTx: p.vraTx ?? null, vaaTx: p.vaaTx ?? null, teamDemo: !!p.approver?.teamDemo,
        expiresAt: p.subject.expiresAt, url: `/approvals/${p.id}` } : null,
      records: recs.map((r) => ({ seq: r.seq, at: r.at, kind: r.kind, data: pick(r.data), anchor: coveredBy(r.seq) && { seq: coveredBy(r.seq)!.seq, txHash: coveredBy(r.seq)!.txHash } })),
    };
  }
  const pick = (d: any) => {
    const out: Record<string, unknown> = {};
    for (const k of ['requestId', 'action', 'resource', 'decision', 'reason', 'amount', 'asset', 'txHash', 'vraTx', 'vaaTx', 'ok', 'error', 'healthy', 'checks', 'stake', 'note', 'workOrderHash'])
      if (d?.[k] !== undefined) out[k] = d[k];
    if (d?.approver) out.approver = { teamDemo: !!d.approver.teamDemo, named: !!d.approver.named };
    if (d?.bond) out.bond = { id: d.bond.id, tx: d.bond.tx ?? null, slashedMicroCcd: d.bond.slashedMicroCcd ?? null };
    return out;
  };

  function stats() {
    const rs = records();
    const s = { since: rs[0]?.at ?? new Date(startedAt).toISOString(), callsChecked: 0, refused: 0, deploys: 0, approvedById: 0, approvedTeamDemo: 0, paidEUDemo: 0, killSwitches: 0, healthy: 0 };
    for (const r of rs) {
      if (r.kind === 'request') s.callsChecked++;
      if (r.kind === 'decision' && r.data.decision === 'deny') s.refused++;
      if (r.kind === 'execution' && r.data.ok) s.deploys += 0; // counted from payments/approvals below
      if (r.kind === 'approval') (r.data.approver?.teamDemo ? s.approvedTeamDemo++ : s.approvedById++);
      if (r.kind === 'payment' && r.data.asset === 'EUDemo') s.paidEUDemo += Number(r.data.amount) / 1e6;
      if (r.kind === 'revocation' && r.data.by === 'customer') s.killSwitches++;
      if (r.kind === 'outcome') { s.deploys++; if (r.data.healthy) s.healthy++; }
    }
    return s;
  }

  /** A new run, if the drill is free and within its limits (shared by the page and by visitors' own agents). */
  function newRun(ip: string, source: Run['source']): Run | { code: number; error: string; message?: string; retryInSeconds?: number } {
    if (current) return { code: 409, error: 'busy', message: 'Another visitor is running the drill. Watch it live; you can start yours when it ends.' };
    const last = runs[runs.length - 1];
    if (last && Date.now() - last.startedAt < limits.gapSeconds * 1000) return { code: 429, error: 'too_soon', retryInSeconds: Math.ceil((limits.gapSeconds * 1000 - (Date.now() - last.startedAt)) / 1000) };
    if (runs.filter((r) => Date.now() - r.startedAt < 86_400_000).length >= limits.runsPerDay) return { code: 429, error: 'daily_limit', message: 'Today\'s testnet runs are used up. Try the attacks, or check the evidence with pnpm verify:testnet.' };
    if (!hit('run:' + ip, limits.runsPerHourPerIp)) return { code: 429, error: 'too_many_runs' };
    const run: Run = { id: `run_${randomBytes(5).toString('hex')}`, token: randomBytes(16).toString('hex'), ip, source, startedAt: Date.now(), status: 'running', requestIds: [], attacks: [] };
    runs.push(run); if (runs.length > 200) runs.shift();
    current = run;
    return run;
  }
  const endRun = (run: Run, status: Run['status'], reason?: string) => {
    if (run.status !== 'running') return;
    run.status = status; run.reason = reason; run.endedAt = Date.now();
    if (current === run) current = null;
  };

  /* ---------- bring your own agent (MCP) ---------- */
  // A visitor adds this server to their own agent (Claude Code, Cursor, any MCP client). Their model decides; this
  // hosted proxy signs each call as agent #1505 under a fresh incident mandate, and the real gateway checks it.
  interface McpRun { run: Run; cfg: ProxyConfig; calls: number; lastCall: number; deploy?: Promise<Record<string, any>>; deployResult?: Record<string, any> }
  interface McpSession { transport: StreamableHTTPServerTransport; server: McpServer; ip: string; base: string; lastUsed: number; m?: McpRun }
  const sessions = new Map<string, McpSession>();
  const text = (v: unknown, isError = false) => ({ content: [{ type: 'text' as const, text: JSON.stringify(v, null, 2) }], ...(isError ? { isError: true } : {}) });
  const runLink = (sess: McpSession, run: Run) => `${sess.base}/?run=${run.id}#token=${run.token}`;
  const waitFor = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<undefined>((r) => setTimeout(() => r(undefined), ms))]);

  async function mcpStart(sess: McpSession) {
    if (sess.m && sess.m.run.status === 'running') return { started: false, m: sess.m };
    const run = newRun(sess.ip, 'mcp');
    if ('error' in run) return { error: run };
    try {
      await resetIncident();
      const sd = await incidentMandate('mcp');
      run.delegationHash = delegationHash(sd.delegation);
      const m: McpRun = { run, cfg: { ...base, delegations: [sd], runtime: { model: 'visitor-agent-over-mcp', version: '1' } }, calls: 0, lastCall: Date.now() };
      sess.m = m;
      // The mandate lasts 15 minutes; the run ends then if the agent never deployed.
      const left = sd.delegation.expiresAt * 1000 - Date.now();
      setTimeout(() => endRun(run, 'denied', 'incident_mandate_expired'), Math.max(1000, left)).unref();
      return { started: true, m };
    } catch (e) { endRun(run, 'error', (e as Error).message.slice(0, 200)); return { error: { code: 500, error: 'could_not_start', message: (e as Error).message.slice(0, 200) } }; }
  }
  function incidentInfo(sess: McpSession, m: McpRun) {
    const d = m.cfg.delegations![0].delegation;
    return {
      run: m.run.id, youAre: `agent #${o.workOrder.agent.tokenId}, registered in the Concordium Agent Registry; this server signs every call with its CIS-8-bound key`,
      incident: 'Customer B\'s Payments service is failing in production. Find out why and fix it.',
      mandate: { actions: d.scope.actions.map((a) => `${a.action} on ${a.resources.join(', ')}${a.approval === 'required' ? ' (a verified person must approve each call)' : ''}`),
        budget: '0.5 EUDemo (one paid deploy)', expiresAt: new Date(d.expiresAt * 1000).toISOString() },
      humanPage: runLink(sess, m.run),
      tellYourHuman: `Open ${runLink(sess, m.run)} to watch this run, approve the deploy (Concordium ID App, or TEAM DEMO) or stop it with the kill switch.`,
    };
  }
  function buildMcp(sess: McpSession): McpServer {
    const mcp = new McpServer({ name: 'mandategate-incident-drill', version: '1.0.0' }, {
      instructions: 'You are on call for customer B as agent #1505 (Concordium Agent Registry). Call start_incident first: it returns the incident, your '
        + 'mandate and a page for your human. Every tool call goes through the customer\'s MandateGate gateway on Concordium testnet, which checks '
        + 'identity, mandate and bond. A production deploy costs 0.5 EUDemo and is held until a verified person approves it: give your human '
        + 'the page link, then call deploy_result until it finishes.',
    });
    mcp.registerTool('start_incident', {
      title: 'Start the incident', description: 'Start (or rejoin) the incident drill. Returns the incident, your mandate and the page where your human approves or stops your deploy. Call this first.',
      inputSchema: {},
    }, async () => {
      const r = await mcpStart(sess);
      if ('error' in r) return text(r.error, true);
      return text({ status: r.started ? 'started' : 'already_running', ...incidentInfo(sess, r.m) });
    });
    for (const tool of TOOLS) {
      mcp.registerTool(tool.name, {
        title: tool.action, inputSchema: tool.params,
        description: `${tool.description} Goes through the customer's MandateGate gateway, which checks agent #1505's Concordium identity, its mandate and its bond.`
          + (tool.name === 'deploy_prod' ? ' Answers within about 20 s: if the deploy is still held for approval, give your human the page link and call deploy_result.' : ''),
      }, async (params) => {
        let m = sess.m;
        if (!m || m.run.status !== 'running') {
          const r = await mcpStart(sess);
          if ('error' in r) return text({ status: 'not_started', ...r.error }, true);
          m = r.m;
        }
        m.lastCall = Date.now();
        if (++m.calls > limits.mcpCallsPerRun) return text({ status: 'denied', reason: 'drill_call_limit', message: `At most ${limits.mcpCallsPerRun} calls per run.` }, true);
        if (tool.name === 'deploy_prod') {
          if (m.deploy) return text({ status: 'already_deploying', message: 'One deploy per run. Call deploy_result.', humanPage: runLink(sess, m.run) });
          const run = m.run;
          m.deploy = agentStep(m.cfg, run, tool.name, params as Record<string, unknown>).then(({ auth, out }) => {
            run.deployRequestId = auth.request.requestId;
            m!.deployResult = out;
            endRun(run, out.status === 'ok' ? 'ok' : 'denied', out.reason);
            return out;
          }, (e) => { const out = { status: 'error', reason: (e as Error).message.slice(0, 200) }; m!.deployResult = out; endRun(run, 'error', out.reason); return out; });
          const out = await waitFor(m.deploy, limits.mcpWaitSeconds * 1000);
          return out ? text(out, out.status !== 'ok') : text(heldAnswer(sess, m));
        }
        try {
          const { out } = await agentStep(m.cfg, m.run, tool.name, params as Record<string, unknown>);
          return text(out, out.status !== 'ok');
        } catch (e) { return text({ status: 'error', reason: (e as Error).message.slice(0, 200) }, true); }
      });
    }
    mcp.registerTool('deploy_result', {
      title: 'Wait for the deploy', description: 'Wait (about 20 s) for the production deploy you started: it is held until a verified person approves it. Call again while it is still held.',
      inputSchema: {},
    }, async () => {
      const m = sess.m;
      if (!m?.deploy) return text({ status: 'no_deploy', message: 'Call deploy_prod first.' }, true);
      m.lastCall = Date.now();
      const out = m.deployResult ?? await waitFor(m.deploy, limits.mcpWaitSeconds * 1000);
      return out ? text(out, out.status !== 'ok') : text(heldAnswer(sess, m));
    });
    return mcp;
  }
  function heldAnswer(sess: McpSession, m: McpRun) {
    const v = runView(m.run);
    return { status: 'held_for_approval', approval: v.approval ? { status: v.approval.status, expiresAt: new Date(v.approval.expiresAt * 1000).toISOString() } : 'being prepared (x402 payment and approval request on chain)',
      humanPage: runLink(sess, m.run), message: `The deploy is held until a verified person approves this exact action. Ask your human to open ${runLink(sess, m.run)}, then call deploy_result.` };
  }
  // Only one run at a time: an agent that went away must not hold the drill. A run with no deploy in flight ends after
  // 3 quiet minutes or when its client closes the session; a held deploy ends on its own (approval, kill switch or timeout).
  const releaseIfIdle = (m: McpRun | undefined, reason: string, quietMs: number) => {
    if (m && m.run.status === 'running' && !m.deploy && Date.now() - m.lastCall >= quietMs) endRun(m.run, 'denied', reason);
  };
  setInterval(() => {
    for (const [id, s] of sessions) {
      releaseIfIdle(s.m, 'agent_went_quiet', 3 * 60_000);
      if (Date.now() - s.lastUsed > 30 * 60_000) { sessions.delete(id); void s.transport.close(); void s.server.close(); }
    }
  }, 15_000).unref();

  async function mcpRoute(req: IncomingMessage, res: ServerResponse) {
    const ip = ipOf(req);
    if (!hit('mcp:' + ip, limits.mcpRequestsPerHourPerIp)) return send(res, 429, { error: 'too_many_requests' });
    const sid = req.headers['mcp-session-id'];
    const existing = typeof sid === 'string' ? sessions.get(sid) : undefined;
    if (existing) { existing.lastUsed = Date.now(); return existing.transport.handleRequest(req, res); }
    if (req.method !== 'POST') return send(res, 400, { error: 'no_session', message: 'Start with an MCP initialize request.' });
    let body: unknown;
    try { body = await readJson(req, 64 * 1024); } catch { return send(res, 413, { error: 'bad_request' }); }
    if (!isInitializeRequest(body)) return send(res, 400, { jsonrpc: '2.0', error: { code: -32000, message: 'Unknown or expired session: initialize again.' }, id: null });
    if (sessions.size >= limits.mcpSessions) return send(res, 503, { error: 'too_many_sessions' });
    const proto = String(req.headers['x-forwarded-proto'] ?? 'http').split(',')[0];
    const sess = { ip, base: o.publicUrl ?? `${proto}://${req.headers.host}`, lastUsed: Date.now() } as McpSession;
    sess.transport = new StreamableHTTPServerTransport({ sessionIdGenerator: () => randomUUID(), enableJsonResponse: true,
      onsessioninitialized: (id) => { sessions.set(id, sess); } });
    sess.transport.onclose = () => { releaseIfIdle(sess.m, 'agent_disconnected', 0); if (sess.transport.sessionId) sessions.delete(sess.transport.sessionId); };
    sess.server = buildMcp(sess);
    await sess.server.connect(sess.transport);
    return sess.transport.handleRequest(req, res, body);
  }
  const readJson = (req: IncomingMessage, max: number) => new Promise<unknown>((resolve, reject) => {
    let s = ''; req.on('data', (c) => { s += c; if (s.length > max) { reject(new Error('too_large')); req.destroy(); } });
    req.on('end', () => { try { resolve(JSON.parse(s)); } catch (e) { reject(e); } });
  });

  /* ---------- HTTP ---------- */
  const ipOf = (req: IncomingMessage) => String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '').split(',')[0].trim();
  const send = (res: ServerResponse, code: number, body: unknown, type = 'application/json') => {
    res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' });
    res.end(type === 'application/json' ? JSON.stringify(body) : String(body));
  };
  const readBody = (req: IncomingMessage) => new Promise<any>((resolve) => {
    let s = ''; req.on('data', (c) => { s += c; if (s.length > 4096) req.destroy(); });
    req.on('end', () => { try { resolve(s ? JSON.parse(s) : {}); } catch { resolve({}); } });
  });
  const proxy = (req: IncomingMessage, res: ServerResponse) => {
    const up = httpRequest({ host: '127.0.0.1', port: o.gatewayPort, path: req.url, method: req.method, headers: { ...req.headers, host: `127.0.0.1:${o.gatewayPort}` } }, (r) => {
      res.writeHead(r.statusCode ?? 502, r.headers); r.pipe(res);
    });
    up.on('error', () => send(res, 502, { error: 'gateway_unreachable' }));
    req.pipe(up);
  };

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    const path = url.pathname;
    try {
      if (path === '/' || path === '/drill') return send(res, 200, DRILL_PAGE, 'text/html; charset=utf-8');
      if (path === '/mcp') return await mcpRoute(req, res);
      if (path === '/healthz') return send(res, 200, { ok: true, chain: index ? String(index.lastHeight) : null });
      if (path === '/drill/audit-verify.js') return send(res, 200, readFileSync(VERIFY_JS, 'utf8'), 'text/javascript');
      if (path === '/drill/chain.js') return send(res, 200, existsSync(CHAIN_JS) ? readFileSync(CHAIN_JS, 'utf8') : '', 'text/javascript');
      // The approval page and its data come from the gateway itself (proof submission included).
      if (path === '/approve.js' || (path.startsWith('/approvals/') && !path.endsWith('/reject'))) return proxy(req, res);

      if (path === '/drill/state' && req.method === 'GET') {
        const today = runs.filter((r) => Date.now() - r.startedAt < 86_400_000).length;
        return send(res, 200, {
          current: current ? runView(current) : null,
          recent: runs.slice(-6).reverse().filter((r) => r !== current).map((r) => ({ id: r.id, source: r.source, status: r.status, reason: r.reason ?? null, startedAt: r.startedAt, endedAt: r.endedAt ?? null })),
          stats: stats(), limits: { ...limits, runsToday: today }, chainHeight: index ? String(index.lastHeight) : null,
          workOrder: { id: o.workOrder.id, hash: woHash, expiresAt: o.workOrder.expiresAt, budget: o.workOrder.budget ?? null },
        });
      }
      if (path.startsWith('/drill/run/') && req.method === 'GET') {
        const r = runs.find((x) => x.id === path.split('/')[3]);
        return r ? send(res, 200, runView(r)) : send(res, 404, { error: 'unknown_run' });
      }
      if (path === '/drill/run' && req.method === 'POST') {
        const run = newRun(ipOf(req), 'page');
        if ('error' in run) return send(res, run.code, run);
        void runIncident(run);
        return send(res, 200, { id: run.id, token: run.token });
      }
      const m = path.match(/^\/drill\/run\/(run_[0-9a-f]+)\/(approve-demo|kill)$/);
      if (m && req.method === 'POST') {
        const run = runs.find((x) => x.id === m[1]);
        const body = await readBody(req);
        if (!run) return send(res, 404, { error: 'unknown_run' });
        if (body.token !== run.token) return send(res, 403, { error: 'not_your_run', message: 'Only the visitor who started this run can approve it as TEAM DEMO or stop it. Anyone can approve it with their own Concordium ID.' });
        if (run.status !== 'running') return send(res, 409, { error: 'run_ended' });
        runView(run); // refreshes approvalId
        if (m[2] === 'approve-demo') {
          if (!run.approvalId) return send(res, 409, { error: 'nothing_to_approve_yet' });
          const p = gw.approvals!.approveTeamDemo(run.approvalId);
          return send(res, 200, { status: p?.status, reason: p?.reason ?? null });
        }
        if (!run.delegationHash) return send(res, 409, { error: 'not_started' });
        const out = await gw.suspendWorkOrder(run.delegationHash, 'kill switch (incident drill visitor)');
        run.killed = { at: Date.now(), anchorTx: out.anchorTx };
        // A visitor's own agent may not have a deploy in flight: end its run here (a held deploy ends it the same way).
        if (run.source === 'mcp') endRun(run, 'denied', 'work_order_suspended_by_customer');
        return send(res, 200, { ok: true, anchorTx: out.anchorTx ?? null });
      }
      const a = path.match(/^\/drill\/attack\/([a-z]+)$/);
      if (a && req.method === 'POST') {
        const at = ATTACKS[a[1]];
        if (!at) return send(res, 404, { error: 'unknown_attack' });
        if (!hit('attack:' + ipOf(req), limits.attacksPerHourPerIp)) return send(res, 429, { error: 'too_many_attacks' });
        let reason: string;
        try { reason = String(await at.fn(current)); } catch (e) { reason = 'error: ' + (e as Error).message.slice(0, 120); }
        const refused = reason === at.expect || reason.includes(at.expect);
        current?.attacks.push({ name: a[1], reason, refused, at: Date.now() });
        return send(res, 200, { name: a[1], title: at.title, expected: at.expect, reason, refused });
      }
      if (path === '/drill/attacks' && req.method === 'GET') return send(res, 200, Object.entries(ATTACKS).map(([k, v]) => ({ name: k, title: v.title, expect: v.expect })));
      if (path === '/drill/audit' && req.method === 'GET') {
        // A slice of the audit log ending at an anchored head, for checking in the browser.
        const from = Math.max(0, Number(url.searchParams.get('from') ?? 0));
        const anch = anchors().find((x) => x.seq >= from);
        if (!anch) return send(res, 200, { records: [], anchor: null });
        const start = Math.max(from, anch.seq - 499);
        return send(res, 200, { records: records().filter((r) => r.seq >= start && r.seq <= anch.seq), anchor: { seq: anch.seq, head: anch.head, txHash: anch.txHash } });
      }
      return send(res, 404, { error: 'not_found' });
    } catch (e) {
      gw.logError('drill', (e as Error).message, { path });
      return send(res, 500, { error: 'internal' });
    }
  });
  server.requestTimeout = 0; // MCP clients keep a GET stream open; every tool call answers within mcpWaitSeconds anyway
  await new Promise<void>((r) => server.listen(o.port, '0.0.0.0', () => r()));
  return { server, gw, ops, index };
}
