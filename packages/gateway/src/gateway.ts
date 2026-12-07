import { createServer, request as httpRequest, type IncomingMessage, type Server } from 'node:http';
import { join } from 'node:path';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import {
  TOOLS, resourceFor, verifyEnvelope, requestHash, RequestLedger, AuditLog,
  WorkOrderSchema, workOrderHash, checkScope,
  SignedDelegationSchema, delegationHash, checkAttenuation, verifyDelegationSignature,
  type Delegation, type Grant,
  type SignedRequest, type ToolDef, type WorkOrder, type AgentBondRecord, canonicalJson,
  type Budget, budgetAsset, budgetMax, sameAsset,
} from '@mandate-gate/core';
import { createHash } from 'node:crypto';
import { bondProblem, type BondBackend, type BondConfig, type BondInfo } from './bonds.js';
import { MandateIndex } from './mandates.js';
import type { AgentVerifier } from './agents.js';
import { AuditAnchorer, type AnchorSender } from './anchorer.js';
import type { ApprovalService, PendingApproval } from './approvals.js';
import { BudgetBook, paymentSignature, type PaymentProcessor, type PaymentsConfig } from './payments.js';
import type { PaymentPayload } from '@x402/core/types';
import { readFileSync, existsSync, appendFileSync, mkdirSync } from 'node:fs';
import { DASHBOARD_HTML } from './dashboard.js';
import { LOGIN_HTML } from './login-page.js';
import { AccessControl, ROLES, clientIp, type AccessConfig, type Permission, type Role, type User } from './access.js';
import { ONBOARDING_PAGE } from './onboarding-page.js';
import type { ProviderBook } from './providers.js';
import { checkDeployOutcome, type OutcomesConfig, type StakeRefunder } from './outcomes.js';
import type { ProofBackend } from './verifier.js';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export interface TrustedAgent { tokenId: string; address: string; owner?: string }

export interface GatewayConfig {
  audience: string; // e.g. "mgate:customer-b"
  mockOpsUrl: string; // e.g. http://127.0.0.1:7401
  dataDir: string; // ledger + audit files
  /** Agents pinned in config until the on-chain L1 checks land (spike S0). */
  trustedAgents: TrustedAgent[];
  maxBodyBytes?: number;
  /** L2: when set, every request must carry an anchored, unrevoked work order from a trusted issuer. */
  mandates?: { trustedIssuers: string[]; maxStalenessSeconds?: number; startHeight?: number };
  /** L4: anchor the audit head on chain; level-2 actions wait for a finalized anchor of their decision. */
  audit?: { intervalSeconds?: number };
  /** L1 chain mode: owners (company A accounts) this customer has onboarded. */
  onboardedOwners?: string[];
  /** L3: public base URL of the approval pages (default http://127.0.0.1:<port>). */
  approvalBaseUrl?: string;
  /** L3: enable the approval flow (needs `gatewayAccountKey`). */
  /**
   * `teamDemo`: public drill only. Adds POST /approvals/:id/team-demo, which approves without an identity proof and is
   * recorded as such in the audit log. Never set it for a real customer.
   */
  approvals?: { holdSeconds?: number; idpIndexes?: number[]; teamDemo?: boolean };
  /** Customer B's account key file in ~/ccd-keys (pays for VRA/VAA, audit anchors, sponsorship). */
  gatewayAccountKey?: string;
  /** x402 extension: price per level-2 action, paid by the agent wallet within the work-order budget. */
  payments?: PaymentsConfig;
  /** Dashboard: human names for organisations, agents (by token id) and services. Display only. */
  /** L3 via the Concordium ID App: WalletConnect project id (public identifier from cloud.reown.com). */
  walletConnect?: { projectId: string; chainId?: string };
  /** Agent console bridge (demo/holmes/console.py) proxied under /agent/* for the dashboard. */
  agentConsoleUrl?: string;
  /**
   * Provider onboarding: records in which an agent owner states which organisation operates its agents
   * (signed by and anchored from the owner account). `required`: refuse agents not covered by one.
   */
  providers?: { files: string[]; required?: boolean; businessIdpIndexes?: number[] };
  /** Outcome check after privileged actions; the x402 payment acts as a stake, returned when the outcome is healthy. */
  outcomes?: OutcomesConfig;
  /**
   * Performance bonds: bonded actions need the agent owner's live bond for this customer and work order in the bond
   * contract; their outcomes are recorded there (an unhealthy one pays part of the bond to the customer).
   */
  bond?: BondConfig;
  /** Sign-in and roles for the dashboard (owner, approver, developer, auditor, viewer). Off: open dashboard. */
  access?: AccessConfig;
  display?: { company?: string; customer?: string; agents?: Record<string, { name: string; org?: string }>; services?: Record<string, string> };
}

/** Parameters worth showing to a human (no free text): which service, which version, how many replicas. */
const SHOWN_PARAMS = ['service', 'version', 'replicas'] as const;
const shownParams = (p: Record<string, unknown>) =>
  Object.fromEntries(SHOWN_PARAMS.filter((k) => p[k] !== undefined && /^[\w.:-]{1,64}$/.test(String(p[k]))).map((k) => [k, p[k]]));

export type Decision =
  | { status: 'ok'; result: unknown }
  | { status: 'denied'; reason: string }
  | { status: 'approval_required'; reason: string }
  | { status: 'payment_required'; reason: string; accepts: unknown[]; budget: { asset: string; max: string; spent: string } };

const authSchema = z.object({
  request: z.object({}).passthrough(),
  signature: z.string().regex(/^0x[0-9a-fA-F]{130}$/),
  workOrder: z.object({}).passthrough().optional(),
  payment: z.object({}).passthrough().optional(),
  delegations: z.array(z.object({}).passthrough()).max(4).optional(),
});

export type GatewayAuth = SignedRequest & { workOrder?: unknown; delegations?: unknown[]; payment?: unknown };

/** One link of the mandate chain (root work order first) with its budget, if any. */
interface ChainLink { hash: string; budget?: Budget }
type MandateCheck =
  | { ok: true; wo: WorkOrder | null; woHash: string | null; chain: ChainLink[]; needsApproval: boolean; maxPerHour?: number }
  | { ok: false; reason: string };
type SeenGrant = { kind: 'work_order'; wo: WorkOrder } | { kind: 'delegation'; d: Delegation; root: string };

export class Gateway {
  readonly ledger: RequestLedger;
  readonly audit: AuditLog;
  readonly mandates?: MandateIndex;
  readonly anchorer?: AuditAnchorer;
  readonly budget: BudgetBook;
  private rate = new Map<string, number[]>(); // `${woHash}|${action}` -> timestamps (ms)
  /** Called when an approval is waiting (prints the link in the demo). */
  onApprovalPending?: (p: PendingApproval, url: string) => void;
  private baseUrl = '';
  /** Dashboard: live listeners, work orders seen on requests, and customer-side suspensions (kill switch). */
  private listeners = new Set<(e: unknown) => void>();
  private seenWorkOrders = new Map<string, SeenGrant>();
  private uiLogTimes: number[] = [];
  private suspended = new Set<string>();
  readonly providers?: ProviderBook;
  private refunder?: StakeRefunder;
  readonly bonds?: BondBackend;
  /** Each agent's record in the bond contract, across all customers (refreshed in the background for the dashboard). */
  private bondRecords: Record<string, AgentBondRecord & { at: number }> = {};
  /** Called after an outcome has been recorded (tests, demo output). */
  onOutcome?: (rec: Record<string, unknown>) => void;
  private proofs?: ProofBackend;
  /** Onboarding proof requests in flight (id → what they are for). */
  private onboardingReqs = new Map<string, { hash: string; mode: 'person' | 'business'; vraTx: string; createdAt: number }>();

  readonly access?: AccessControl;
  /** Pending Concordium ID requests for dashboard sign-in or linking (single use, 5 minutes). */
  private idRequests = new Map<string, { purpose: 'login' | 'link'; userId?: string; created: number; ip: string }>();
  private idRequestTimes = new Map<string, number[]>();

  constructor(readonly cfg: GatewayConfig, mandateIndex?: MandateIndex, private agentVerifier?: AgentVerifier,
    anchorSender?: AnchorSender, readonly approvals?: ApprovalService, readonly payments?: PaymentProcessor,
    extra: { providers?: ProviderBook; proofs?: ProofBackend; refunder?: StakeRefunder; bonds?: BondBackend } = {}) {
    this.providers = extra.providers;
    this.bonds = extra.bonds;
    this.refunder = extra.refunder;
    this.proofs = extra.proofs;
    this.ledger = new RequestLedger(join(cfg.dataDir, 'requests.jsonl'));
    this.audit = new AuditLog(join(cfg.dataDir, 'audit.jsonl'));
    this.budget = new BudgetBook(join(cfg.dataDir, 'audit.jsonl'));
    // Customer-side suspensions survive restarts: they are audit records.
    const auditFile = join(cfg.dataDir, 'audit.jsonl');
    if (existsSync(auditFile)) {
      for (const l of readFileSync(auditFile, 'utf8').split('\n')) {
        if (!l.trim()) continue;
        const rec = JSON.parse(l) as { kind: string; data: { by?: string; workOrderHash?: string } };
        if (rec.kind === 'revocation' && rec.data.by === 'customer' && rec.data.workOrderHash) this.suspended.add(rec.data.workOrderHash);
      }
    }
    // Every audit record is also pushed to dashboard listeners.
    const append = this.audit.append.bind(this.audit);
    this.audit.append = (kind, data) => { const rec = append(kind, data); this.emit({ type: 'audit', record: rec }); return rec; };
    if (cfg.access?.enabled) {
      this.access = new AccessControl(cfg.access, cfg.dataDir);
      // Sign-ins, sign-outs and every change to users or roles are audit records, in the same hash chain.
      this.access.onEvent = (e) => { this.audit.append('access', { ...e }); };
    }
    for (const p of approvals?.recover() ?? []) {
      this.audit.append('decision', { approvalId: p.id, action: p.subject.action, decision: 'deny', reason: 'approval_interrupted_by_restart', digest: p.digest });
    }
    if (anchorSender) {
      this.anchorer = new AuditAnchorer(this.audit, anchorSender, join(cfg.dataDir, 'anchors.jsonl'));
      this.anchorer.onFinalized = (e) => this.emit({ type: 'anchor', entry: e });
      if (cfg.audit?.intervalSeconds) this.anchorer.startTimer(cfg.audit.intervalSeconds);
    }
    if (cfg.mandates) {
      this.mandates = mandateIndex ?? new MandateIndex(new Set(cfg.mandates.trustedIssuers), cfg.mandates.maxStalenessSeconds ?? 30);
    }
  }

  /**
   * L2 (V3): work order present, matches the request, anchored, not revoked, fresh, in scope.
   * With delegations: the root work order is anchored, every link is signed by the agent it was given
   * to and only narrows its parent, no link is revoked or suspended, and the request is checked
   * against the last link (the agent actually calling).
   */
  private async checkMandate(tool: ToolDef, auth: GatewayAuth): Promise<MandateCheck> {
    if (!this.mandates) return { ok: true, wo: null, woHash: null, chain: [], needsApproval: tool.level === 2 };
    const parsed = WorkOrderSchema.safeParse(auth.workOrder);
    if (!parsed.success) return { ok: false, reason: 'work_order_missing_or_malformed' };
    const wo = parsed.data;
    const rootHash = workOrderHash(wo);
    if (!this.seenWorkOrders.has(rootHash)) this.seenWorkOrders.set(rootHash, { kind: 'work_order', wo });
    const live = (h: string) => (this.suspended.has(h) ? 'work_order_suspended_by_customer' : null);
    if (live(rootHash)) return { ok: false, reason: live(rootHash)! };
    const st = this.mandates.status(rootHash, wo.issuer.account);
    if (st.status === 'stale') return { ok: false, reason: 'revocation_status_stale' };
    if (st.status === 'revoked') return { ok: false, reason: 'work_order_revoked' };
    if (st.status === 'unknown') return { ok: false, reason: 'work_order_not_anchored' };

    // Delegation chain, root → leaf.
    const chain: ChainLink[] = [{ hash: rootHash, budget: wo.budget }];
    let grant: Grant = wo; let grantHash = rootHash; let depth = 0;
    const links = auth.delegations ?? [];
    if (!Array.isArray(links) || links.length > 4) return { ok: false, reason: 'delegation_malformed' };
    for (const raw of links) {
      const sd = SignedDelegationSchema.safeParse(raw);
      if (!sd.success) return { ok: false, reason: 'delegation_malformed' };
      const d = sd.data.delegation;
      const h = delegationHash(d);
      const parentLeft = chain[chain.length - 1].budget
        ? budgetMax(chain[chain.length - 1].budget!) - this.budget.spentOf(grantHash) : null;
      const att = checkAttenuation(grant, grantHash, depth, wo.delegation?.maxDepth, d, parentLeft);
      if (!att.ok) return { ok: false, reason: att.reason };
      if (!(await verifyDelegationSignature(sd.data))) return { ok: false, reason: 'delegation_bad_signature' };
      if (!this.seenWorkOrders.has(h)) this.seenWorkOrders.set(h, { kind: 'delegation', d, root: rootHash });
      if (live(h)) return { ok: false, reason: live(h)! };
      const rev = this.mandates.revocation(h);
      if (rev === 'stale') return { ok: false, reason: 'revocation_status_stale' };
      if (rev === 'revoked') return { ok: false, reason: 'work_order_revoked' };
      chain.push({ hash: h, budget: d.budget });
      grant = d; grantHash = h; depth = d.depth;
    }
    if (auth.request.workOrderHash !== grantHash) return { ok: false, reason: 'work_order_hash_mismatch' };
    const r = auth.request;
    const sc = checkScope(grant, { audience: this.cfg.audience, tokenId: r.agent.tokenId, keyAddress: r.agent.key.address, action: r.action, resource: r.resource });
    if (!sc.ok) return { ok: false, reason: `work_order_${sc.reason}` };
    // B's policy may only raise the bar: level 2 always needs approval.
    return { ok: true, wo, woHash: grantHash, chain, needsApproval: tool.level === 2 || sc.approval === 'required', maxPerHour: sc.maxPerHour };
  }

  private chainHasRoom(chain: ChainLink[], amount: bigint): boolean {
    return chain.every((c) => c.budget && this.budget.spentOf(c.hash) + amount <= budgetMax(c.budget));
  }

  private overRate(key: string, maxPerHour?: number): boolean {
    if (!maxPerHour) return false;
    const now = Date.now();
    const list = (this.rate.get(key) ?? []).filter((t) => now - t < 3_600_000);
    if (list.length >= maxPerHour) { this.rate.set(key, list); return true; }
    list.push(now); this.rate.set(key, list); return false;
  }

  /** The decision pipeline. Every branch writes an audit record before answering. */
  async handle(tool: ToolDef, params: Record<string, unknown>, auth: GatewayAuth): Promise<Decision & { auditSeq: number }> {
    const r = auth.request;
    const deny = (reason: string, extra: Record<string, unknown> = {}) => {
      // Who asked, even when the request is refused before it is recorded (claimed identity if L1 failed).
      const who = r ? { agent: r.agent?.tokenId ?? null, resource: r.resource ?? null, agentRuntime: r.agentRuntime ?? null } : {};
      const rec = this.audit.append('decision', { requestId: r?.requestId, action: tool.action, decision: 'deny', reason, ...who, ...extra });
      return { status: 'denied' as const, reason, auditSeq: rec.seq };
    };

    // L1: envelope (signature, audience, time window, params binding).
    const env = await verifyEnvelope(auth, { audience: this.cfg.audience, params });
    if (!env.ok) return deny(env.reason);
    if (r.action !== tool.action) return deny('action_mismatch');
    if (r.resource !== resourceFor(params as { service?: string })) return deny('resource_mismatch');

    // L1: agent identity. With a verifier: on-chain checks (registry, active, card URL and bytes,
    // owner, CIS-8 key binding, onboarded owner), re-checked fresh before level-2 actions.
    // Without one (tests, offline demo): agents pinned in the config.
    let owner: string | undefined;
    if (this.agentVerifier) {
      const chk = await this.agentVerifier.verify(auth, { fresh: tool.level === 2 });
      if (!chk.ok) return deny(`agent_${chk.reasons[0]}`, { agentChecks: chk.reasons });
      owner = chk.owner;
    } else {
      const trusted = this.cfg.trustedAgents.find((a) => a.tokenId === r.agent.tokenId);
      if (!trusted) return deny('unknown_agent');
      if (trusted.address.toLowerCase() !== r.agent.key.address.toLowerCase()) return deny('key_not_bound_to_agent');
      owner = trusted.owner;
    }
    // L1 (onboarding policy): the agent's owner has stated, signed and anchored which organisation operates it.
    if (this.providers && this.cfg.providers?.required) {
      if (!owner || !(await this.providers.covers(owner, r.agent.tokenId))) return deny('agent_provider_not_attested');
    }

    // L2: mandate (negative tests #7 #8 #9 #10 #21).
    const m = await this.checkMandate(tool, auth);
    if (!m.ok) return deny(m.reason);

    // Performance bond: the agent's owner has a live bond for this customer and this work order.
    let bond: BondInfo | null = null;
    if (this.cfg.bond && this.bonds && this.bondedActions().includes(tool.action)) {
      // The provider bonds the work order it was given (the root of the chain); a delegation inside it is covered by that bond.
      try { bond = await this.bonds.find(m.wo?.agent.tokenId ?? r.agent.tokenId, m.chain[0]?.hash ?? m.woHash ?? ''); } catch (e) {
        this.logError('bond', 'bond lookup failed: ' + (e as Error).message, { requestId: r.requestId });
        if (this.cfg.bond.required !== false) return deny('bond_unverifiable');
      }
      const problem = bondProblem(bond);
      if (problem && this.cfg.bond.required !== false) return deny(problem, { bondContract: this.bonds.contract });
      if (problem) bond = null;
    }

    // L1: idempotency (negative test #17).
    const rh = requestHash(r);
    const res = this.ledger.reserve(r.requestId, rh, r.expiresAt);
    if (res !== 'reserved') return deny(res === 'duplicate' ? 'replayed_request' : 'request_id_conflict');

    this.audit.append('request', {
      requestId: r.requestId, requestHash: rh, agent: r.agent.tokenId, action: r.action, resource: r.resource,
      workOrderHash: r.workOrderHash, agentRuntime: r.agentRuntime ?? null, params: shownParams(params),
      ...(m.chain.length > 1 ? { delegationChain: m.chain.map((c) => c.hash) } : {}),
    });

    if (m.woHash && this.overRate(`${m.woHash}|${tool.action}`, m.maxPerHour)) {
      this.ledger.finish(r.requestId, 'failed');
      return deny('rate_limited');
    }

    // x402: level-2 actions are paid from the agent wallet, within the work order's budget.
    let pay: { payload: PaymentPayload; req: ReturnType<PaymentProcessor['requirements']>; sig: string; payer: string } | undefined;
    if (this.payments && tool.level === 2) {
      const req = this.payments.requirements();
      // Every link of the chain must have a budget and room for this payment (a sub-agent spends from all of them).
      const leaf = m.chain[m.chain.length - 1];
      const max = leaf?.budget ? budgetMax(leaf.budget) : null;
      const spent = m.woHash ? this.budget.spentOf(m.woHash) : 0n;
      if (max === null || m.chain.some((c) => !c.budget)) { this.ledger.finish(r.requestId, 'failed'); return deny('work_order_has_no_budget'); }
      // The work order says what the agent may spend (CCD or a PLT such as EUDemo); the gateway's price must be in that asset.
      if (m.chain.some((c) => !sameAsset(budgetAsset(c.budget!), req.asset))) {
        this.ledger.finish(r.requestId, 'failed');
        return deny('budget_asset_mismatch', { budgetAsset: budgetAsset(leaf!.budget!), priceAsset: req.asset });
      }
      const asset = budgetAsset(leaf!.budget!);
      if (!this.chainHasRoom(m.chain, BigInt(req.amount))) { this.ledger.finish(r.requestId, 'failed'); return deny('budget_exceeded', { asset, spent: String(spent), max: String(max) }); }
      if (!auth.payment) {
        this.ledger.finish(r.requestId, 'failed');
        const rec = this.audit.append('decision', { requestId: r.requestId, action: tool.action, decision: 'payment_required', amount: req.amount, asset: req.asset, payTo: req.payTo });
        return { status: 'payment_required', reason: 'payment_required', accepts: [req], budget: { asset, max: String(max), spent: String(spent) }, auditSeq: rec.seq };
      }
      const payload = auth.payment as PaymentPayload;
      const sig = paymentSignature(payload);
      if (!this.budget.claim(sig)) { this.ledger.finish(r.requestId, 'failed'); return deny('payment_replayed'); }
      const v = await this.payments.verify(payload, req).catch((e) => ({ ok: false as const, reason: (e as Error).message }));
      if (!v.ok) { this.budget.release(sig); this.ledger.finish(r.requestId, 'failed'); return deny(`payment_invalid: ${v.reason}`); }
      pay = { payload, req, sig, payer: v.payer };
    }
    const failPaid = (reason: string, extra: Record<string, unknown> = {}) => {
      if (pay) this.budget.release(pay.sig); // never settled: the signed transfer simply expires
      this.ledger.finish(r.requestId, 'failed');
      return deny(reason, extra);
    };

    let approvalId: string | undefined;
    let approvalDigest: string | undefined;
    let stake: { payer: string; amount: string; asset: string } | undefined;
    if (m.needsApproval) {
      if (!this.approvals) {
        if (pay) this.budget.release(pay.sig);
        this.ledger.finish(r.requestId, 'failed');
        const rec = this.audit.append('decision', { requestId: r.requestId, action: tool.action, decision: 'needs_approval', reason: 'approval_flow_not_enabled' });
        return { status: 'approval_required', reason: 'approval_flow_not_enabled', auditSeq: rec.seq };
      }
      // L3: hold the action until a named engineer approves exactly this request (digest D).
      const p = await this.approvals.create({
        audience: this.cfg.audience, agentTokenId: r.agent.tokenId, workOrderHash: m.woHash ?? '',
        requestHash: rh, action: r.action, resource: r.resource, paramsHash: r.paramsHash,
      }, params, m.wo?.approval?.approverCommitment, m.wo?.approval?.method ?? 'account-cred');
      approvalId = p.id; approvalDigest = p.digest;
      this.audit.append('approval_requested', { requestId: r.requestId, approvalId: p.id, digest: p.digest, vraTx: p.vraTx ?? null, status: p.status, reason: p.reason ?? null });
      if (p.status === 'pending') this.onApprovalPending?.(p, `${this.baseUrl}/approvals/${p.id}`);
      const done = await this.approvals.wait(p.id);
      if (done.status !== 'approved') return failPaid(done.reason ?? `approval_${done.status}`, { approvalId: p.id });
      this.audit.append('approval', { requestId: r.requestId, approvalId: p.id, digest: p.digest, approver: done.approver, vraTx: done.vraTx, vaaTx: done.vaaTx ?? null });
      // The work order may have been revoked while the action was held.
      const again = await this.checkMandate(tool, auth);
      if (!again.ok) return failPaid(again.reason, { approvalId: p.id });
    }

    if (pay && this.payments) {
      // Budget again: another paid action of the same work order may have settled meanwhile.
      if (!this.chainHasRoom(m.chain, BigInt(pay.req.amount))) return failPaid('budget_exceeded');
      const st = await this.payments.settle(pay.payload, pay.req).catch((e) => ({ ok: false as const, reason: (e as Error).message }));
      if (!st.ok) return failPaid(`payment_settle_failed: ${st.reason}`);
      for (const c of m.chain) this.budget.add(c.hash, BigInt(pay.req.amount));
      stake = { payer: String(st.payer || pay.payer), amount: String(pay.req.amount), asset: pay.req.asset };
      this.audit.append('payment', { requestId: r.requestId, workOrderHash: m.woHash, chain: m.chain.map((c) => c.hash), payer: st.payer || pay.payer, payTo: pay.req.payTo,
        amount: pay.req.amount, asset: pay.req.asset, txHash: st.txHash, signature: pay.sig, spent: String(this.budget.spentOf(m.woHash!)) });
    }

    // Fail-closed: the allow decision must be durable before executing.
    this.audit.append('decision', { requestId: r.requestId, action: tool.action, decision: 'allow', level: tool.level, workOrderHash: m.woHash, approvalId: approvalId ?? null,
      ...(bond ? { bond: { contract: this.bonds!.contract, id: bond.id, remainingMicroCcd: bond.remaining.toString() } } : {}) });
    // The agent paid but the action will not run (our side failed): send the payment back and record it.
    const refundUnrun = async (reason: string): Promise<Record<string, unknown>> => {
      if (!stake || !this.refunder) return {};
      const base = { requestId: r.requestId, reason, to: stake.payer, amount: stake.amount, asset: stake.asset, workOrderHash: m.woHash, chain: m.chain.map((c) => c.hash) };
      try {
        const txHash = (await this.refunder(stake.payer, BigInt(stake.amount), stake.asset, `MGATE refund ${r.requestId}`)).txHash;
        for (const c of m.chain) this.budget.add(c.hash, -BigInt(stake.amount)); // as the payment was counted
        this.audit.append('refund', { ...base, txHash });
        return { refundTx: txHash };
      } catch (e) {
        this.logError('payment', 'refund failed: ' + (e as Error).message, { requestId: r.requestId });
        this.audit.append('refund', { ...base, txHash: null, error: (e as Error).message.slice(0, 200) });
        return { refundTx: null, refundError: 'refund_failed' };
      }
    };

    // L4: level-2 actions run only after the allow decision (and its approval) is anchored on chain.
    if (this.anchorer && tool.level === 2) {
      try { await this.anchorer.anchorNow(); } catch (e) {
        this.ledger.finish(r.requestId, 'failed');
        const refused = deny('audit_anchor_failed', { error: (e as Error).message.slice(0, 200), paid: true });
        return { ...refused, ...await refundUnrun('audit_anchor_failed') };
      }
    }
    try {
      const resp = await fetch(`${this.cfg.mockOpsUrl}/ops/${tool.action}`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(params),
      });
      const body = (await resp.json()) as { ok: boolean; result?: unknown; error?: string };
      this.ledger.finish(r.requestId, body.ok ? 'done' : 'failed');
      const rec = this.audit.append('execution', { requestId: r.requestId, ok: body.ok, error: body.error ?? null });
      if (body.ok && this.cfg.outcomes && (this.cfg.outcomes.actions ?? ['deploy.prod']).includes(tool.action)) {
        this.scheduleOutcome({ requestId: r.requestId, agent: r.agent.tokenId, action: tool.action, resource: r.resource, params, workOrderHash: m.woHash, stake,
          bond: bond ? { id: bond.id, action: approvalDigest ?? rh } : undefined });
      }
      return body.ok ? { status: 'ok', result: body.result, auditSeq: rec.seq } : { status: 'denied', reason: `execution_failed: ${body.error}`, auditSeq: rec.seq };
    } catch (e) {
      this.ledger.finish(r.requestId, 'failed');
      this.logError('infrastructure', 'ops API unreachable: ' + (e as Error).message, { action: tool.action, requestId: r.requestId });
      const rec = this.audit.append('execution', { requestId: r.requestId, ok: false, error: 'infrastructure_unreachable' });
      return { status: 'denied', reason: 'infrastructure_unreachable', auditSeq: rec.seq, ...await refundUnrun('infrastructure_unreachable') };
    }
  }

  /** Calls the customer's ops API (also used for outcome checks). */
  private async ops(action: string, params: Record<string, unknown>) {
    const resp = await fetch(`${this.cfg.mockOpsUrl}/ops/${action}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(params) });
    return (await resp.json()) as { ok: boolean; result?: any; error?: string };
  }

  /**
   * After a privileged action: wait, check the result on the customer's systems, record the verdict (anchored with
   * the audit log) and, if healthy and enabled, send the agent's stake back. Unhealthy: the customer keeps the stake.
   */
  private bondedActions(): string[] {
    return this.cfg.bond?.actions ?? this.cfg.outcomes?.actions ?? ['deploy.prod'];
  }

  private scheduleOutcome(x: { requestId: string; agent: string; action: string; resource: string; params: Record<string, unknown>; workOrderHash: string | null;
    stake?: { payer: string; amount: string; asset: string }; bond?: { id: number; action: string } }) {
    const cfg = this.cfg.outcomes!;
    const after = Math.max(0, cfg.checkAfterSeconds ?? 30) * 1000;
    setTimeout(async () => {
      try {
        const service = String(x.params.service ?? x.resource.replace(/^svc:/, ''));
        const version = String(x.params.version ?? '');
        const v = await checkDeployOutcome((a, p) => this.ops(a, p), service, version, cfg.logLines ?? 5);
        // Kept by the customer unless the outcome is healthy and refunds are on.
        let stakeState: 'none' | 'returned' | 'kept' | 'refund_failed' | 'refunds_off' = !x.stake ? 'none' : v.healthy ? 'refunds_off' : 'kept';
        let refundTx: string | null = null;
        if (x.stake && v.healthy && cfg.refundStake && this.refunder) {
          try {
            refundTx = (await this.refunder(x.stake.payer, BigInt(x.stake.amount), x.stake.asset, `MGATE stake refund ${x.requestId}`)).txHash;
            stakeState = 'returned';
          } catch (e) {
            stakeState = 'refund_failed';
            this.logError('outcome', 'stake refund failed: ' + (e as Error).message, { requestId: x.requestId });
          }
        }
        const data: Record<string, unknown> = {
          requestId: x.requestId, agent: x.agent, action: x.action, resource: x.resource, version: version || null, workOrderHash: x.workOrderHash,
          healthy: v.healthy, checks: v.checks, observed: v.observed, checkedAfterSeconds: after / 1000,
          stake: stakeState, stakeAmount: x.stake?.amount ?? null, stakeAsset: x.stake?.asset ?? null, stakeTo: x.stake?.payer ?? null, refundTx,
        };
        // Bond: record the verdict in the bond contract with the hash of this record as evidence (everything here
        // except the `bond` field). Unhealthy: the contract pays part of the bond to the customer.
        if (x.bond && this.bonds) {
          const evidence = createHash('sha256').update(canonicalJson(data)).digest('hex');
          try {
            const b = await this.bonds.recordOutcome(x.bond.id, x.bond.action, v.healthy, evidence);
            data.bond = { contract: this.bonds.contract, id: x.bond.id, action: x.bond.action, evidence, tx: b.txHash, slashedMicroCcd: b.slashedMicroCcd, remainingMicroCcd: b.remainingMicroCcd };
          } catch (e) {
            data.bond = { contract: this.bonds.contract, id: x.bond.id, action: x.bond.action, evidence, error: (e as Error).message.slice(0, 200) };
            this.logError('bond', 'record outcome failed: ' + (e as Error).message, { requestId: x.requestId });
          }
          this.refreshBondRecord(x.agent, true);
        }
        const rec = this.audit.append('outcome', data);
        if (this.anchorer) this.anchorer.anchorNow().catch((e: Error) => this.logError('anchor', 'outcome anchor: ' + e.message));
        this.onOutcome?.(rec.data);
      } catch (e) {
        this.logError('outcome', 'outcome check failed: ' + (e as Error).message, { requestId: x.requestId });
      }
    }, after);
  }

  /** Refreshes one agent's record from the bond contract in the background (at most every 30 s unless forced). */
  private refreshBondRecord(agent: string, force = false) {
    if (!this.bonds) return;
    const cur = this.bondRecords[agent];
    if (!force && cur && Date.now() - cur.at < 30_000) return;
    this.bondRecords[agent] = { ...(cur ?? { bonds: 0, customers: 0, actions: 0, healthy: 0, failed: 0, bonded: 0n, slashed: 0n }), at: Date.now() };
    this.bonds.agentRecord(agent).then((r) => { this.bondRecords[agent] = { ...r, at: Date.now() }; this.emit({ type: 'bond_record' }); })
      .catch((e: Error) => this.logError('bond', 'agent record: ' + e.message));
  }

  private bondRecordsForDashboard() {
    if (!this.bonds) return {};
    const agents = new Set<string>([...(this.cfg.trustedAgents ?? []).map((a) => a.tokenId), ...Object.keys(this.cfg.display?.agents ?? {})]);
    for (const a of agents) this.refreshBondRecord(a);
    return Object.fromEntries(Object.entries(this.bondRecords).filter(([, r]) => r.at && r.bonds !== undefined).map(([a, r]) => [a, {
      bonds: r.bonds, customers: r.customers, actions: r.actions, healthy: r.healthy, failed: r.failed, bondedMicroCcd: String(r.bonded), slashedMicroCcd: String(r.slashed),
    }]));
  }

  /** Shows a work order on the dashboard before the agent's first call (it is still checked per request). */
  watchWorkOrder(wo: WorkOrder) { this.seenWorkOrders.set(workOrderHash(wo), { kind: 'work_order', wo }); this.emit({ type: 'work_order' }); }

  /**
   * Error log for debugging the demo: browser errors (posted by the dashboard), gateway errors and
   * agent-console errors, one JSON line each in <dataDir>/errors.jsonl. Never holds keys or audit data.
   */
  logError(source: string, message: string, detail: Record<string, unknown> = {}) {
    try {
      mkdirSync(this.cfg.dataDir, { recursive: true });
      const line = { at: new Date().toISOString(), source: String(source).slice(0, 40), message: String(message).slice(0, 500),
        ...Object.fromEntries(Object.entries(detail).map(([k, v]) => [k, typeof v === 'string' ? v.slice(0, 2000) : v])) };
      appendFileSync(join(this.cfg.dataDir, 'errors.jsonl'), JSON.stringify(line) + '\n');
      this.emit({ type: 'error', entry: line });
    } catch { /* logging must never break the gateway */ }
  }

  private readErrors(n = 200) {
    const f = join(this.cfg.dataDir, 'errors.jsonl');
    return existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter((l) => l.trim()).slice(-n).map((l) => JSON.parse(l)) : [];
  }

  /** Subscribe to the gateway's live events (audit records and errors); returns the unsubscribe function. */
  onEvent(l: (e: unknown) => void): () => void { this.listeners.add(l); return () => { this.listeners.delete(l); }; }
  private emit(e: unknown) { for (const l of this.listeners) { try { l(e); } catch { /* listener gone */ } } }

  /**
   * Customer B's kill switch: stops a work order at this gateway at once, whatever company A does.
   * Recorded in the audit log and anchored immediately, so the stop itself is on chain.
   */
  async suspendWorkOrder(hash: string, note = 'kill switch', actor?: { username: string; role: string }): Promise<{ seq: number; anchorTx?: string }> {
    if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error('bad work order hash');
    this.suspended.add(hash);
    const rec = this.audit.append('revocation', { by: 'customer', workOrderHash: hash, note, ...(actor ? { actor: actor.username, actorRole: actor.role } : {}) });
    // Actions held for approval under this work order (or any delegation below it) end now instead of waiting.
    this.approvals?.rejectWhere((p) => this.chainOf(p.subject.workOrderHash).includes(hash), 'work_order_suspended_by_customer');
    let anchorTx: string | undefined;
    if (this.anchorer) anchorTx = (await this.anchorer.anchorNow()).txHash;
    return { seq: rec.seq, anchorTx };
  }

  /** Hashes from a grant up to its root work order, as seen by this gateway. */
  private chainOf(hash: string): string[] {
    const out: string[] = [];
    for (let h: string | undefined = hash, i = 0; h && i < 8; i++) {
      out.push(h);
      const g = this.seenWorkOrders.get(h);
      h = g?.kind === 'delegation' ? g.d.parent : undefined;
    }
    return out;
  }

  /** Snapshot for the dashboard: work orders, budget, chain view, approvals, recent audit records. */
  dashboardState() {
    const file = join(this.cfg.dataDir, 'audit.jsonl');
    const records = existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()).slice(-400).map((l) => JSON.parse(l)) : [];
    const price = this.payments?.requirements();
    return {
      audience: this.cfg.audience,
      chain: this.mandates ? { lastHeight: String(this.mandates.lastHeight) } : null,
      lastAnchor: this.anchorer?.lastFinalized ?? null,
      anchors: existsSync(join(this.cfg.dataDir, 'anchors.jsonl'))
        ? readFileSync(join(this.cfg.dataDir, 'anchors.jsonl'), 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l)).filter((a) => a.status === 'finalized')
        : [],
      payments: price ? { amount: price.amount, asset: price.asset, payTo: price.payTo } : null,
      workOrders: [...this.seenWorkOrders.entries()].map(([hash, g]) => {
        const x = g.kind === 'work_order' ? g.wo : g.d;
        return {
          hash, kind: g.kind, id: x.id, agent: x.agent.tokenId, agentKey: x.agent.keyAddress, expiresAt: x.expiresAt,
          issuer: g.kind === 'work_order' ? g.wo.issuer.account : null,
          delegator: g.kind === 'delegation' ? g.d.delegator.tokenId : null,
          parent: g.kind === 'delegation' ? g.d.parent : null, purpose: g.kind === 'delegation' ? g.d.purpose ?? null : null,
          maxDepth: g.kind === 'work_order' ? g.wo.delegation?.maxDepth ?? 0 : null,
          actions: x.scope.actions.map((a) => ({ action: a.action, resources: a.resources, approval: a.approval, maxPerHour: a.maxPerHour ?? null })),
          ...this.effectiveStatus(hash),
          budget: x.budget ? { asset: budgetAsset(x.budget), max: String(budgetMax(x.budget)), spent: String(this.budget.spentOf(hash)) } : null,
        };
      }),
      agents: this.dashboardAgents(records),
      trackRecord: this.trackRecord(),
      bondContract: this.bonds?.contract ?? null,
      bondRecords: this.bondRecordsForDashboard(),
      providers: this.providers?.list() ?? [],
      providerRequired: !!this.cfg.providers?.required,
      display: this.cfg.display ?? {},
      errors: this.readErrors(20).length ? { count: this.readErrors(1000).length, last: this.readErrors(1)[0] } : null,
      pendingApprovals: this.approvals?.list().map((p) => ({ id: p.id, consent: p.consent, action: p.subject.action, resource: p.subject.resource, agent: p.subject.agentTokenId,
        params: p.params, createdAt: p.createdAt, expiresAt: p.subject.expiresAt, vraTx: p.vraTx ?? null })) ?? [],
      records,
    };
  }

  /**
   * What the dashboard shows for a work order or delegation: its own state, or the state of the
   * closest stopped/revoked link above it (a delegation stops with its parent).
   */
  private effectiveStatus(hash: string): { chainStatus: string; suspended: boolean; stoppedVia: string | null } {
    const own = (h: string): string => {
      const g = this.seenWorkOrders.get(h);
      if (!g) return 'unknown';
      if (this.suspended.has(h)) return 'stopped';
      if (g.kind === 'work_order') {
        const st = this.mandates?.status(h, g.wo.issuer.account).status ?? 'active';
        return st === 'revoked' ? 'revoked' : (g.wo.expiresAt * 1000 < Date.now() ? 'expired' : st);
      }
      if (this.mandates?.revocation(h) === 'revoked') return 'revoked';
      return g.d.expiresAt * 1000 < Date.now() ? 'expired' : 'active';
    };
    const mine = own(hash);
    let g = this.seenWorkOrders.get(hash);
    while (g && g.kind === 'delegation') {
      const up = own(g.d.parent);
      if (up === 'stopped' || up === 'revoked' || up === 'expired') {
        return { chainStatus: mine === 'active' ? up : mine, suspended: this.suspended.has(hash), stoppedVia: g.d.parent };
      }
      g = this.seenWorkOrders.get(g.d.parent);
    }
    return { chainStatus: mine, suspended: this.suspended.has(hash), stoppedVia: null };
  }

  /**
   * Each agent's track record over the whole audit log: actions run, actions refused, approved privileged actions,
   * and how those turned out (outcome checks). Every number can be traced to audit records anchored on chain.
   */
  trackRecord(): Record<string, { actions: number; refused: number; approved: number; healthy: number; unhealthy: number; stakeKept: number }> {
    const file = join(this.cfg.dataDir, 'audit.jsonl');
    const out: Record<string, { actions: number; refused: number; approved: number; healthy: number; unhealthy: number; stakeKept: number }> = {};
    if (!existsSync(file)) return out;
    const agentOf = new Map<string, string>();
    const row = (a: string) => (out[a] ??= { actions: 0, refused: 0, approved: 0, healthy: 0, unhealthy: 0, stakeKept: 0 });
    for (const l of readFileSync(file, 'utf8').split('\n')) {
      if (!l.trim()) continue;
      const { kind, data: d } = JSON.parse(l) as { kind: string; data: Record<string, any> };
      if (kind === 'request' && d.agent) { agentOf.set(d.requestId, String(d.agent)); }
      const a = d.agent ? String(d.agent) : d.requestId ? agentOf.get(d.requestId) : undefined;
      if (!a) continue;
      if (kind === 'execution' && d.ok) row(a).actions++;
      if (kind === 'decision' && d.decision === 'deny' && d.agent) row(a).refused++;
      if (kind === 'approval') row(a).approved++;
      if (kind === 'outcome') { if (d.healthy) row(a).healthy++; else row(a).unhealthy++; if (d.stake === 'kept') row(a).stakeKept++; }
    }
    return out;
  }

  /** Agents seen in work orders and requests, with their role and last runtime (for the identity cards). */
  private dashboardAgents(records: Array<{ kind: string; at: string; data: Record<string, unknown> }>) {
    const agents = new Map<string, { tokenId: string; keyAddress: string; role: 'lead' | 'sub-agent'; runtime: string | null; lastSeen: string | null; calls: number }>();
    for (const g of this.seenWorkOrders.values()) {
      const a = g.kind === 'work_order' ? g.wo.agent : g.d.agent;
      if (!agents.has(a.tokenId)) agents.set(a.tokenId, { tokenId: a.tokenId, keyAddress: a.keyAddress, role: g.kind === 'work_order' ? 'lead' : 'sub-agent', runtime: null, lastSeen: null, calls: 0 });
    }
    for (const r of records) {
      if (r.kind !== 'request') continue;
      const a = agents.get(String(r.data.agent));
      if (!a) continue;
      a.calls++; a.lastSeen = r.at;
      const rt = (r.data.agentRuntime as { model?: string } | null)?.model;
      if (rt) a.runtime = rt;
    }
    return [...agents.values()].sort((x, y) => (x.role === y.role ? 0 : x.role === 'lead' ? -1 : 1));
  }

  private async dashboardRoutes(req: IncomingMessage, res: import('node:http').ServerResponse) {
    const url = new URL(req.url!, 'http://x');
    const json = (code: number, body: unknown) => res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body));
    if (url.pathname === '/dashboard' && req.method === 'GET') {
      if (!this.allowed(req, res, 'dashboard.view', { html: true })) return;
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(DASHBOARD_HTML); return;
    }
    if (url.pathname === '/dashboard/state' && req.method === 'GET') {
      const who = this.allowed(req, res, 'dashboard.view');
      if (!who) return;
      const st = this.dashboardState();
      if (who !== 'open' && !this.access!.can(who, 'errors.read')) st.errors = null;
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(st)); return;
    }
    if (url.pathname === '/dashboard/users' || url.pathname.startsWith('/dashboard/users/')) { await this.userRoutes(req, res, url); return; }
    if (url.pathname === '/dashboard/events' && req.method === 'GET') {
      if (!this.allowed(req, res, 'dashboard.view')) return;
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
      res.write(': connected\n\n');
      const l = (e: unknown) => res.write(`data: ${JSON.stringify(e)}\n\n`);
      const ping = setInterval(() => res.write(': ping\n\n'), 15_000);
      this.listeners.add(l);
      req.on('close', () => { clearInterval(ping); this.listeners.delete(l); });
      return;
    }
    if (url.pathname === '/dashboard/log' && req.method === 'POST') {
      if (!this.allowed(req, res, 'dashboard.view', { csrf: true })) return;
      const now = Date.now();
      this.uiLogTimes = this.uiLogTimes.filter((t) => now - t < 60_000);
      if (this.uiLogTimes.length < 60) {
        this.uiLogTimes.push(now);
        try { const b = (await readJson(req, 8192)) as Record<string, unknown>; this.logError('ui:' + String(b.kind ?? 'error'), String(b.message ?? ''), { where: b.where, stack: b.stack, page: b.page }); } catch { /* ignore */ }
      }
      res.writeHead(204).end(); return;
    }
    if (url.pathname === '/dashboard/errors' && req.method === 'GET') {
      if (!this.allowed(req, res, 'errors.read')) return;
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(this.readErrors(), null, 2)); return;
    }
    if (url.pathname === '/dashboard/suspend' && req.method === 'POST') {
      const who = this.allowed(req, res, 'agents.stop', { csrf: true });
      if (!who) return;
      try {
        const body = (await readJson(req, 4096)) as { workOrderHash?: string };
        const out = await this.suspendWorkOrder(String(body.workOrderHash ?? ''), 'kill switch', who === 'open' ? undefined : who);
        res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: true, ...out }));
      } catch (e) {
        res.writeHead(400, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: false, error: (e as Error).message }));
      }
      return;
    }
    void json;
    res.writeHead(404).end();
  }

  /**
   * Access check for one route. Returns 'open' when sign-in is off, the user when allowed; otherwise answers
   * (redirect to /login for pages, 401/403 JSON for the API) and returns null.
   */
  private allowed(req: IncomingMessage, res: import('node:http').ServerResponse, perm: Permission, opts: { csrf?: boolean; html?: boolean } = {}): User | 'open' | null {
    if (!this.access) return 'open';
    const who = this.access.who(req);
    if (!who) {
      if (opts.html) res.writeHead(302, { location: '/login?next=' + encodeURIComponent(req.url ?? '/dashboard'), 'cache-control': 'no-store' }).end();
      else res.writeHead(401, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end('{"error":"sign_in_required"}');
      return null;
    }
    if (!this.access.can(who.user, perm)) {
      this.audit.append('access', { event: 'forbidden', actor: who.user.username, detail: { role: who.user.role, need: perm, path: new URL(req.url!, 'http://x').pathname } });
      res.writeHead(403, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify({ error: 'forbidden', need: perm, role: who.user.role }));
      return null;
    }
    if (opts.csrf && req.headers['x-csrf-token'] !== who.session.csrf) {
      res.writeHead(403, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end('{"error":"csrf"}');
      return null;
    }
    return who.user;
  }

  /** /login, /auth/login, /auth/logout, /auth/me, /auth/password. */
  private async authRoutes(req: IncomingMessage, res: import('node:http').ServerResponse) {
    const json = (code: number, body: unknown, headers: Record<string, string> = {}) =>
      res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers }).end(JSON.stringify(body));
    const url = new URL(req.url!, 'http://x');
    const a = this.access;
    if (url.pathname === '/login' && req.method === 'GET') {
      if (!a) { res.writeHead(302, { location: '/dashboard' }).end(); return; }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY' }).end(LOGIN_HTML); return;
    }
    if (url.pathname === '/auth/me' && req.method === 'GET') {
      if (!a) return json(200, { access: false });
      const who = a.who(req);
      if (!who) return json(401, { error: 'sign_in_required' });
      const user = a.publicUser(who.user);
      return json(200, { access: true, user, permissions: a.permissionsOf(who.user), csrf: who.session.csrf, expires: new Date(who.session.expires).toISOString() });
    }
    if (!a) return json(404, { error: 'access_disabled' });
    if (url.pathname === '/auth/login' && req.method === 'POST') {
      let body: { username?: string; password?: string };
      try { body = (await readJson(req, 4096)) as typeof body; } catch { return json(400, { error: 'bad_request' }); }
      const r = a.login(String(body.username ?? ''), String(body.password ?? ''), clientIp(req));
      if (!r.ok) return json(r.error === 'locked' ? 429 : 401, r.error === 'locked' ? { error: 'locked', retryAfterSeconds: r.retryAfterSeconds } : { error: 'invalid_credentials' });
      return json(200, { ok: true, mustChangePassword: r.user.mustChangePassword, role: r.user.role, csrf: r.session.csrf },
        { 'set-cookie': a.cookie(req, r.token, (this.cfg.access?.sessionHours ?? 8) * 3600) });
    }
    if (url.pathname === '/auth/logout' && req.method === 'POST') {
      a.logout(req);
      return json(200, { ok: true }, { 'set-cookie': a.clearCookie() });
    }
    if (url.pathname.startsWith('/auth/id/')) return this.idAuthRoutes(req, res, url, json);
    if (url.pathname === '/auth/password' && req.method === 'POST') {
      const who = a.who(req);
      if (!who) return json(401, { error: 'sign_in_required' });
      if (req.headers['x-csrf-token'] !== who.session.csrf) return json(403, { error: 'csrf' });
      let body: { current?: string; next?: string };
      try { body = (await readJson(req, 4096)) as typeof body; } catch { return json(400, { error: 'bad_request' }); }
      try { a.changeOwnPassword(who.user, String(body.current ?? ''), String(body.next ?? '')); return json(200, { ok: true }); }
      catch (e) { return json(400, { error: (e as Error).message }); }
    }
    return json(404, { error: 'not_found' });
  }

  /**
   * Sign-in with Concordium ID. `request` anchors a Verify & Access V1 request (VRA) asking for first name, last name and
   * date of birth; `verify` checks the presentation on chain (and anchors a VAA), then either signs the linked person in
   * or, for a signed-in person, links that identity to their account. Requests are single use and rate-limited, since
   * each one is a transaction paid by the gateway account.
   */
  private async idAuthRoutes(req: IncomingMessage, res: import('node:http').ServerResponse, url: URL, json: (code: number, body: unknown, headers?: Record<string, string>) => void) {
    const a = this.access!;
    const available = !!this.proofs;
    if (url.pathname === '/auth/id/config' && req.method === 'GET') {
      return json(200, { available, walletConnect: this.cfg.walletConnect?.projectId ? { projectId: this.cfg.walletConnect.projectId, chainId: this.cfg.walletConnect.chainId ?? 'ccd:4221332d34e1694168c2a0c0b3fd0f27' } : null });
    }
    if (!available) return json(404, { error: 'concordium_id_unavailable' });
    let body: Record<string, unknown>;
    try { body = (await readJson(req, 65_536 * 4)) as Record<string, unknown>; } catch { return json(400, { error: 'bad_request' }); }
    const who = a.who(req);
    const needSession = () => {
      if (!who) { json(401, { error: 'sign_in_required' }); return false; }
      if (req.headers['x-csrf-token'] !== who.session.csrf) { json(403, { error: 'csrf' }); return false; }
      return true;
    };
    const now = Date.now();
    for (const [k, v] of this.idRequests) if (now - v.created > 300_000) this.idRequests.delete(k);

    if (url.pathname === '/auth/id/request' && req.method === 'POST') {
      const purpose = body.purpose === 'link' ? 'link' : 'login';
      if (purpose === 'link' && !needSession()) return;
      const ip = clientIp(req);
      const recent = (k: string, max: number, win: number) => { const l = (this.idRequestTimes.get(k) ?? []).filter((t) => now - t < win); this.idRequestTimes.set(k, l); return l.length >= max ? null : l; };
      const perIp = recent('ip:' + ip, 10, 900_000), all = recent('all', 120, 3_600_000);
      if (!perIp || !all) return json(429, { error: 'too_many_requests' });
      perIp.push(now); all.push(now);
      const id = 'login_' + randomBytes(12).toString('hex');
      const resourceId = createHash('sha256').update(`MGATE/v1/${purpose}|${this.cfg.audience}|${id}`).digest('hex');
      const context = purpose === 'link'
        ? `Link my Concordium identity to my MandateGate account (${who!.user.username}) at ${this.cfg.display?.customer ?? this.cfg.audience}`
        : `Sign in to the MandateGate dashboard of ${this.cfg.display?.customer ?? this.cfg.audience}`;
      try {
        const r = await this.proofs!.createProof({ id, nonceHex: randomBytes(32).toString('hex'), resourceId, context, mode: 'login', tag: purpose === 'link' ? 'id-link' : 'id-login' });
        this.idRequests.set(id, { purpose, userId: who?.user.id, created: now, ip });
        return json(200, { id, request: r.requestJson, vraTx: r.vraTx });
      } catch (e) { this.logError('id-login', 'request failed: ' + (e as Error).message); return json(502, { error: 'request_failed', message: (e as Error).message }); }
    }
    if (url.pathname === '/auth/id/verify' && req.method === 'POST') {
      const id = String(body.id ?? '');
      const p = this.idRequests.get(id);
      if (!p) return json(404, { error: 'unknown_or_expired_request' });
      this.idRequests.delete(id); // single use, whatever the outcome
      if (p.purpose === 'link' && (!needSession() || who!.user.id !== p.userId)) { if (!res.headersSent) json(403, { error: 'not_your_request' }); return; }
      let proof;
      try { proof = await this.proofs!.verifyProof(id, body.presentation); }
      catch (e) {
        a.onEvent({ event: 'login_failed', ip: clientIp(req), detail: { method: 'concordium-id', reason: (e as Error).message } });
        return json(401, { error: 'proof_not_accepted', message: (e as Error).message });
      }
      try {
        if (p.purpose === 'link') {
          a.linkIdentity(who!.user, proof.revealed, proof);
          return json(200, { ok: true, linked: true, vaaTx: proof.vaaTx ?? null });
        }
        const r = a.loginWithIdentity(proof.revealed, clientIp(req));
        if (!r.ok) return json(401, { error: r.error });
        return json(200, { ok: true, role: r.user.role, csrf: r.session.csrf, vaaTx: proof.vaaTx ?? null },
          { 'set-cookie': a.cookie(req, r.token, (this.cfg.access?.sessionHours ?? 8) * 3600) });
      } catch (e) { return json(400, { error: (e as Error).message }); }
    }
    if (url.pathname === '/auth/id/unlink' && req.method === 'POST') {
      if (!needSession()) return;
      a.unlinkIdentity(who!.user, who!.user.username);
      return json(200, { ok: true });
    }
    return json(404, { error: 'not_found' });
  }

  /** Team and access (owners only): list users, add one, change a role, disable, reset a password. */
  private async userRoutes(req: IncomingMessage, res: import('node:http').ServerResponse, url: URL) {
    const json = (code: number, body: unknown) => res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body));
    if (!this.access) return json(404, { error: 'access_disabled' });
    const write = req.method !== 'GET';
    const who = this.allowed(req, res, 'users.manage', { csrf: write });
    if (!who || who === 'open') return;
    if (url.pathname === '/dashboard/users' && req.method === 'GET') return json(200, { users: this.access.list(), roles: ROLES });
    let body: Record<string, unknown>;
    try { body = (await readJson(req, 4096)) as Record<string, unknown>; } catch { return json(400, { error: 'bad_request' }); }
    try {
      if (url.pathname === '/dashboard/users' && req.method === 'POST') {
        return json(200, this.access.addUser({ username: String(body.username ?? ''), name: String(body.name ?? ''), role: body.role as Role }, who.username));
      }
      const id = url.pathname.split('/')[3] ?? '';
      if (req.method === 'POST') {
        return json(200, this.access.updateUser(id, {
          role: body.role === undefined ? undefined : body.role as Role,
          disabled: body.disabled === undefined ? undefined : !!body.disabled,
          resetPassword: !!body.resetPassword, unlinkId: !!body.unlinkId, name: body.name === undefined ? undefined : String(body.name),
        }, who));
      }
    } catch (e) { return json(400, { error: (e as Error).message }); }
    return json(405, { error: 'method_not_allowed' });
  }

  /**
   * Passes /agent/* to the local Agent console bridge (streams included). The bridge only talks to the
   * agent; it has no access to the gateway's keys or state.
   */
  private agentProxy(req: IncomingMessage, res: import('node:http').ServerResponse) {
    const base = this.cfg.agentConsoleUrl;
    if (!base) { res.writeHead(404, { 'content-type': 'application/json' }).end('{"error":"agent console not configured"}'); return; }
    const target = new URL(req.url!.replace(/^\/agent/, ''), base);
    const up = httpRequest(target, { method: req.method, headers: { 'content-type': req.headers['content-type'] ?? 'application/json', 'content-length': req.headers['content-length'] ?? '0' } }, (r) => {
      res.writeHead(r.statusCode ?? 502, { 'content-type': r.headers['content-type'] ?? 'application/json', 'cache-control': 'no-store' });
      r.pipe(res);
    });
    up.on('error', (e) => { this.logError('agent-console', 'bridge unreachable: ' + e.message, { path: req.url }); if (!res.headersSent) res.writeHead(502, { 'content-type': 'application/json' }); res.end('{"error":"agent console bridge is not running"}'); });
    res.on('close', () => up.destroy());
    req.pipe(up);
  }

  /** Anchors whatever the audit log holds beyond the last anchor (call before exiting). */
  async flushAnchors(): Promise<void> {
    if (!this.anchorer || this.audit.lastSeq <= (this.anchorer.lastFinalized?.seq ?? -1)) return;
    await this.anchorer.anchorNow();
  }

  /** One MCP server per HTTP request (stateless streamable HTTP). */
  private buildMcp(): McpServer {
    const mcp = new McpServer({ name: 'mandate-gate', version: '0.1.0' });
    for (const tool of TOOLS) {
      mcp.registerTool(tool.name, {
        title: tool.action,
        description: `${tool.description} Requires a signed MandateGate request envelope in "auth".`,
        inputSchema: { params: z.object(tool.params).strict(), auth: authSchema },
      }, async ({ params, auth }) => {
        const out = await this.handle(tool, params as Record<string, unknown>, auth as unknown as GatewayAuth);
        return {
          content: [{ type: 'text' as const, text: JSON.stringify({ ...out, auditHead: this.audit.headHash,
            lastAnchor: this.anchorer?.lastFinalized ? { seq: this.anchorer.lastFinalized.seq, txHash: this.anchorer.lastFinalized.txHash } : null }) }],
          isError: out.status !== 'ok',
        };
      });
    }
    return mcp;
  }

  listen(port: number, host = '127.0.0.1'): Promise<Server> {
    const max = this.cfg.maxBodyBytes ?? 65_536;
    this.baseUrl = this.cfg.approvalBaseUrl ?? `http://${host}:${port}`;
    const server = createServer(async (req, res) => {
      res.setHeader('x-content-type-options', 'nosniff');
      res.setHeader('referrer-policy', 'same-origin');
      // No page of the gateway may be framed: approval pages and the dashboard hold approve and kill buttons (clickjacking).
      res.setHeader('x-frame-options', 'DENY');
      res.setHeader('content-security-policy', "frame-ancestors 'none'");
      if (req.url === '/login-id.js') {
        if (!existsSync(LOGIN_ID_BUNDLE)) { res.writeHead(503, { 'content-type': 'text/javascript' }).end('// run: pnpm --filter @mandate-gate/gateway build:web'); return; }
        res.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' }).end(readFileSync(LOGIN_ID_BUNDLE, 'utf8')); return;
      }
      if (req.url === '/login' || req.url?.startsWith('/login?') || req.url?.startsWith('/auth/')) { await this.authRoutes(req, res); return; }
      if (req.url?.startsWith('/approvals') || req.url === '/approve.js') { await this.approvalRoutes(req, res, max); return; }
      if (req.url?.startsWith('/dashboard')) { await this.dashboardRoutes(req, res); return; }
      if (req.url?.startsWith('/onboarding')) { await this.onboardingRoutes(req, res, max); return; }
      if (req.url?.startsWith('/agent/')) {
        if (!this.allowed(req, res, 'console.use', { csrf: req.method !== 'GET' })) return;
        this.agentProxy(req, res); return;
      }
      if (req.url !== '/mcp') { res.writeHead(404).end(); return; }
      if (req.method !== 'POST') { res.writeHead(405).end(); return; }
      let body: unknown;
      try { body = await readJson(req, max); } catch (e) {
        // Negative test #23: oversized or malformed input is refused before parsing further.
        this.audit.append('decision', { decision: 'deny', reason: (e as Error).message });
        res.writeHead(413, { connection: 'close' }).end(); return;
      }
      const mcp = this.buildMcp();
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
      res.on('close', () => { transport.close(); mcp.close(); });
      await mcp.connect(transport);
      await transport.handleRequest(req, res, body);
    });
    // Approval holds last up to the hold time; Node's default 300 s request timeout would cut them.
    server.requestTimeout = 0;
    return new Promise((resolve) => server.listen(port, host, () => resolve(server)));
  }

  /**
   * Provider onboarding page: shows the provider records (owner signature and anchor checked on chain) and lets
   * a person add a Verify & Access V1 proof bound to a record's hash with the Concordium ID App or the wallet.
   */
  private async onboardingRoutes(req: IncomingMessage, res: import('node:http').ServerResponse, max: number) {
    const send = (code: number, body: unknown, type = 'application/json') =>
      res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' }).end(type === 'application/json' ? JSON.stringify(body) : String(body));
    const url = new URL(req.url!, 'http://x');
    if (!this.allowed(req, res, 'providers.onboard', { html: url.pathname === '/onboarding', csrf: req.method !== 'GET' })) return;
    if (url.pathname === '/onboarding' && req.method === 'GET') return send(200, ONBOARDING_PAGE, 'text/html; charset=utf-8');
    if (url.pathname === '/onboarding.js' && req.method === 'GET') {
      if (!existsSync(ONBOARD_BUNDLE)) return send(503, '// run: pnpm --filter @mandate-gate/gateway build:web', 'text/javascript');
      return send(200, readFileSync(ONBOARD_BUNDLE, 'utf8'), 'text/javascript');
    }
    if (!this.providers) return send(404, { error: 'onboarding_disabled' });
    if (url.pathname === '/onboarding/data' && req.method === 'GET') {
      if (url.searchParams.get('refresh') === '1') await this.providers.refresh();
      return send(200, { providers: this.providers.list(), required: !!this.cfg.providers?.required, canProve: !!this.proofs, display: this.cfg.display ?? {},
        walletConnect: this.cfg.walletConnect?.projectId ? { projectId: this.cfg.walletConnect.projectId, chainId: this.cfg.walletConnect.chainId ?? 'ccd:4221332d34e1694168c2a0c0b3fd0f27' } : null });
    }
    if (url.pathname === '/onboarding/request' && req.method === 'POST') {
      if (!this.proofs) return send(404, { error: 'proofs_disabled' });
      let body: { hash?: string; mode?: string };
      try { body = (await readJson(req, max)) as typeof body; } catch (e) { return send(413, { error: (e as Error).message }); }
      const st = this.providers.get(String(body.hash ?? ''));
      const att = st && this.providers.attestation(st.hash);
      if (!st || !att) return send(404, { error: 'unknown_provider' });
      if (!st.ok) return send(409, { error: 'provider_not_valid', reasons: st.reasons });
      const mode: 'person' | 'business' = body.mode === 'business' ? 'business' : 'person';
      // Each request is an on-chain VRA paid by the gateway: at most 10 per hour.
      const hourAgo = Date.now() - 3_600_000;
      if ([...this.onboardingReqs.values()].filter((x) => x.createdAt > hourAgo).length >= 10) return send(429, { error: 'too_many_requests' });
      const agents = st.agents.map((t) => `#${t}`).join(', ');
      const context = mode === 'business'
        ? `Prove the legal name of ${st.name}, which operates agents ${agents} owned by account ${st.owner} (provider record ${st.hash.slice(0, 12)}), for ${this.cfg.audience}.`
        : `I confirm, as a verified person, that ${st.name} operates agents ${agents} owned by account ${st.owner} (provider record ${st.hash.slice(0, 12)}), for ${this.cfg.audience}.`;
      const id = `onb_${randomBytes(6).toString('hex')}`;
      try {
        const r = await this.proofs.createProof({ id, nonceHex: randomBytes(32).toString('hex'), resourceId: st.hash, context, mode, tag: 'onboarding' });
        this.onboardingReqs.set(id, { hash: st.hash, mode, vraTx: r.vraTx, createdAt: Date.now() });
        return send(200, { id, mode, context, request: r.requestJson, vraTx: r.vraTx });
      } catch (e) {
        this.logError('onboarding', 'proof request failed: ' + (e as Error).message);
        return send(502, { error: 'request_failed', message: (e as Error).message });
      }
    }
    if (url.pathname === '/onboarding/presentation' && req.method === 'POST') {
      if (!this.proofs) return send(404, { error: 'proofs_disabled' });
      let body: { id?: string; presentation?: unknown };
      try { body = (await readJson(req, max * 4)) as typeof body; } catch (e) { return send(413, { error: (e as Error).message }); }
      const pending = this.onboardingReqs.get(String(body.id ?? ''));
      if (!pending) return send(404, { error: 'unknown_request' });
      this.onboardingReqs.delete(String(body.id));
      try {
        const r = await this.proofs.verifyProof(String(body.id), body.presentation);
        const att = this.providers.attestation(pending.hash);
        if (pending.mode === 'business') {
          const legal = r.revealed.legalName;
          if (!legal) return send(422, { error: 'legal_name_not_revealed' });
          if (att?.provider.legalName && legal.trim().toLowerCase() !== att.provider.legalName.trim().toLowerCase()) {
            return send(422, { error: 'legal_name_differs', revealed: legal, expected: att.provider.legalName });
          }
        }
        const proof = { kind: pending.mode, at: new Date().toISOString(), credentialType: r.credentialType, issuer: r.issuer, vraTx: pending.vraTx,
          ...(r.vaaTx ? { vaaTx: r.vaaTx } : {}), ...(pending.mode === 'business' ? { legalName: r.revealed.legalName } : {}) };
        this.providers.addProof(pending.hash, proof);
        this.audit.append('onboarding', { providerHash: pending.hash, provider: att?.provider.name ?? null, owner: att?.owner.account ?? null, ...proof });
        return send(200, { ok: true, proof });
      } catch (e) {
        const msg = (e as Error)?.message ?? String(e);
        this.logError('onboarding', 'proof not accepted: ' + msg);
        return send(422, { error: 'proof_not_accepted', message: msg });
      }
    }
    return send(405, { error: 'method_not_allowed' });
  }

  /** L3 approval pages: list, page, data, presentation, reject, and the wallet client bundle. */
  private async approvalRoutes(req: IncomingMessage, res: import('node:http').ServerResponse, max: number) {
    const send = (code: number, body: unknown, type = 'application/json') =>
      res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' }).end(type === 'application/json' ? JSON.stringify(body) : String(body));
    if (!this.approvals) return send(404, { error: 'approvals_disabled' });
    const url = new URL(req.url!, 'http://x');
    const parts = url.pathname.split('/').filter(Boolean); // approvals, id, sub
    if (url.pathname === '/approve.js') {
      if (!existsSync(WEB_BUNDLE)) return send(503, '// run: pnpm --filter @mandate-gate/gateway build:web', 'text/javascript');
      return send(200, readFileSync(WEB_BUNDLE, 'utf8'), 'text/javascript');
    }
    if (parts.length === 1 && req.method === 'GET') {
      if (!this.allowed(req, res, 'dashboard.view')) return;
      return send(200, this.approvals.list().map(publicView));
    }
    const p = this.approvals.get(parts[1] ?? '');
    if (!p) return send(404, { error: 'unknown_approval' });
    if (parts.length === 2 && req.method === 'GET') return send(200, APPROVAL_PAGE, 'text/html; charset=utf-8');
    if (parts[2] === 'data' && req.method === 'GET') return send(200, { ...publicView(p), request: p.requestJson ?? null, needsSalt: !!p.approverCommitment, approverMethod: p.approverCommitment ? p.approverMethod ?? 'account-cred' : null, display: this.cfg.display ?? {},
      walletConnect: this.cfg.walletConnect?.projectId ? { projectId: this.cfg.walletConnect.projectId, chainId: this.cfg.walletConnect.chainId ?? 'ccd:4221332d34e1694168c2a0c0b3fd0f27' } : null });
    if (parts[2] === 'reject' && req.method === 'POST') {
      const who = this.allowed(req, res, 'approvals.decide', { csrf: true });
      if (!who) return;
      if (who !== 'open') this.audit.append('access', { event: 'approval_rejected', actor: who.username, detail: { approvalId: p.id, role: who.role } });
      return send(200, publicView(this.approvals.reject(p.id)!));
    }
    if (parts[2] === 'team-demo' && req.method === 'POST') {
      if (!this.cfg.approvals?.teamDemo) return send(404, { error: 'team_demo_disabled' });
      return send(200, publicView(this.approvals.approveTeamDemo(p.id)!));
    }
    if (parts[2] === 'presentation' && req.method === 'POST') {
      let body: { presentation?: unknown; salt?: string };
      try { body = (await readJson(req, max * 4)) as typeof body; } catch (e) { return send(413, { error: (e as Error).message }); }
      const out = await this.approvals.submit(p.id, body.presentation, body.salt);
      return send(200, publicView(out));
    }
    return send(405, { error: 'method_not_allowed' });
  }
}

const WEB_BUNDLE = fileURLToPath(new URL('../dist-web/approve.js', import.meta.url));
const ONBOARD_BUNDLE = fileURLToPath(new URL('../dist-web/onboard.js', import.meta.url));
const LOGIN_ID_BUNDLE = fileURLToPath(new URL('../dist-web/login-id.js', import.meta.url));

function publicView(p: PendingApproval) {
  return { id: p.id, status: p.status, reason: p.reason ?? null, digest: p.digest, subject: p.subject, params: p.params,
    consent: p.consent, vraTx: p.vraTx ?? null, vaaTx: p.vaaTx ?? null, approver: p.approver ?? null };
}

const APPROVAL_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>MandateGate approval</title><style>
:root{--bg:#0f1115;--card:#171a21;--card2:#1d212a;--fg:#e8e9ec;--muted:#9097a3;--line:#262b35;--acc:#6ea8ff;--bad:#ff6b6b;--ok:#3ecf8e;--wait:#f5b942;--waitbg:#3a2c0c}
@media (prefers-color-scheme:light){:root{--bg:#f4f5f7;--card:#fff;--card2:#f7f8fa;--fg:#17191d;--muted:#5d6470;--line:#e3e6eb;--acc:#2563eb;--bad:#c62f2f;--ok:#12855a;--wait:#a86a00;--waitbg:#fdf2dc}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:640px;margin:0 auto;padding:28px 16px 48px}
.brand{display:flex;align-items:center;gap:8px;font-weight:600;color:var(--muted);font-size:14px;margin-bottom:18px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:20px;margin:14px 0}
.ask{border:1.5px solid var(--wait)}.kicker{font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--wait);font-weight:600}
h1{font-size:22px;line-height:1.3;margin:6px 0 6px}.muted{color:var(--muted);font-size:14px}
ul{margin:10px 0 0;padding-left:18px;color:var(--muted);font-size:14px}
.btns{display:flex;gap:10px;flex-wrap:wrap;margin-top:16px}
button{font:inherit;font-weight:600;padding:12px 18px;border-radius:10px;border:1px solid var(--line);cursor:pointer;background:transparent;color:var(--fg)}
#approve{background:var(--acc);border-color:var(--acc);color:#fff;flex:1}#approve-idapp{flex:1;border-color:var(--acc);color:var(--acc)}
#qrbox{margin-top:16px;text-align:center}.dok{color:var(--ok);font-size:13px;margin:10px 0 0}.dbad{color:var(--bad);font-weight:700;margin:10px 0 0}.openapp[hidden]{display:none}.openapp{display:block;margin:0 0 14px;padding:13px 18px;border-radius:10px;background:var(--acc);color:#fff;font-weight:600;text-decoration:none}#qr{background:#fff;padding:10px;border-radius:12px}#reject{color:var(--bad);border-color:var(--bad)}
button:disabled{opacity:.45;cursor:default}#warn{color:var(--bad)}#status{min-height:24px;overflow-wrap:anywhere}.cred{font:12px ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--muted);margin-top:4px}
details{margin-top:8px}summary{cursor:pointer;color:var(--muted);font-size:14px}pre{white-space:pre-wrap;word-break:break-all;font-size:12px;background:var(--card2);padding:12px;border-radius:8px}
a{color:var(--acc)}
</style></head><body><main>
<div class="brand"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>MandateGate</div>
<section class="card ask"><div class="kicker" id="kicker">Approval needed</div><h1 id="headline">Loading…</h1><div class="muted" id="sub"></div><ul id="facts"></ul>
<p id="dcheck"></p>
<div class="btns"><button id="approve" disabled>Approve with Concordium wallet</button><button id="approve-idapp" disabled>Approve with Concordium ID App</button><button id="reject" disabled>Reject</button></div>
<div id="qrbox" hidden><a id="openapp" class="openapp" hidden>Open in Concordium ID App</a><img id="qr" alt="QR code for the Concordium ID App" width="240" height="240"><p class="muted" id="qrhint"></p></div>
<div id="saltbox" hidden style="margin-top:12px"><label class="muted"><span id="saltlabel">Approver code</span><br><input id="saltin" autocomplete="off" spellcheck="false" style="font:14px ui-monospace,monospace;width:100%;padding:10px;border-radius:8px;border:1px solid var(--line);background:var(--card2);color:var(--fg)"></label></div>
<p id="status" class="muted"></p><p id="warn"></p></section>
<p class="muted" id="note"></p>
<p class="muted"><a id="vra" target="_blank" rel="noopener">Anchored request (VRA)</a> · <a id="vaa" target="_blank" rel="noopener" hidden>Audit anchor (VAA)</a></p>
<details><summary id="techsum">Technical details</summary><p class="muted" id="consent"></p><pre id="fields"></pre></details>
</main><script type="module" src="/approve.js"></script></body></html>`;

function readJson(req: IncomingMessage, max: number): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks: Buffer[] = [];
    let tooLarge = false;
    req.on('data', (c: Buffer) => {
      if (tooLarge) return; // drain the rest without buffering it
      size += c.length;
      if (size > max) { tooLarge = true; chunks.length = 0; reject(new Error('body_too_large')); } else chunks.push(c);
    });
    req.on('end', () => { if (tooLarge) return; try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new Error('malformed_json')); } });
    req.on('error', reject);
  });
}
