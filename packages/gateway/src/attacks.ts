/**
 * `pnpm attacks` — judge mode: runs attacks against a real MandateGate gateway and shows how each one is refused.
 *
 * The gateway, the ops API and the agent-side signing are the real code. The chain side is replaced by in-memory
 * stand-ins (work order anchors, Verify & Access, the bond contract), so this needs no keys, no wallet and no
 * network, and spends nothing. What the stand-ins replace is checked live by `pnpm verify:testnet`.
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { startMockOps } from '@mandate-gate/mock-ops';
import { signedCall, connectGateway, type ProxyConfig } from '@mandate-gate/agent-proxy';
import {
  toolByName, encodeAnchor, workOrderHash, workOrderHashBytes, toHex, approverCommitment, type WorkOrder, type AgentBondRecord,
} from '@mandate-gate/core';
import { Gateway } from './gateway.js';
import { MandateIndex } from './mandates.js';
import { ApprovalService, type ApprovalBackend } from './approvals.js';
import type { BondBackend, BondInfo } from './bonds.js';
import { checkApprovalDigest } from '../web/digest-check.js';

const OPS_PORT = 17491, GW_PORT = 17490, BASE = `http://127.0.0.1:${GW_PORT}`;
const DASH_PORT = 17492, DASH = `http://127.0.0.1:${DASH_PORT}`; // a second gateway with dashboard sign-in on
const ISSUER = '3zKuq9cgzYgSs1cXE2ugGq3WkBNkPsAChj1fLSH8HhoQXoNL6s'; // company A
const ENGINEER = 'did:ccd:testnet:cred:' + 'ab'.repeat(48);
const MALLORY = 'did:ccd:testnet:cred:' + 'cd'.repeat(48);
const SALT = 'c0'.repeat(16);
const agentKey = generatePrivateKey(), agentAddr = privateKeyToAccount(agentKey).address;
const otherKey = generatePrivateKey(), otherAddr = privateKeyToAccount(otherKey).address;
const now = Math.floor(Date.now() / 1000);

const makeWo = (over: Partial<WorkOrder> = {}): WorkOrder => ({
  v: 1, id: 'wo_attack_' + Math.random().toString(36).slice(2, 8),
  issuer: { network: 'ccd:4221332d34e1694168c2a0c0b3fd0f27', account: ISSUER },
  audience: 'mgate:customer-b', agent: { tokenId: '1505', keyAddress: agentAddr },
  scope: { actions: [
    { action: 'logs.read', resources: ['svc:*'], approval: 'none' },
    { action: 'service.restart', resources: ['svc:payments'], approval: 'none', maxPerHour: 2 },
    { action: 'deploy.prod', resources: ['svc:payments'], approval: 'required' },
  ] },
  notBefore: now - 60, expiresAt: now + 3600, nonce: 'a'.repeat(32),
  approval: { scheme: 'mgate/approver/v1', approverCommitment: approverCommitment([{ type: 'account-cred', value: ENGINEER }], SALT) },
  ...over,
});

// Stand-in chain: anchors seen by the gateway's follower.
const index = new MandateIndex(new Set([ISSUER]), 30, () => Date.now());
let height = 100n;
const anchor = (type: 'MGATE-WO' | 'MGATE-WOREV', wo: WorkOrder) => index.ingest({ height: height++, hash: 'h' + height, events: [{
  sender: ISSUER, txHash: `tx${height}`, dataHex: toHex(encodeAnchor({ type, version: 1, hash: workOrderHashBytes(wo) })) }] });
const tick = setInterval(() => index.ingest({ height: height++, hash: 'h' + height, events: [] }), 200);

// Stand-in Verify & Access: the request carries the ResourceID (= action digest) like a V1 request does.
const approvalsBackend: ApprovalBackend = {
  async createRequest(p) { return { requestJson: { type: 'ConcordiumVerificationRequestV1', context: { given: [{ label: 'ResourceID', context: p.digest }] } }, vraTx: 'vra' }; },
  async verifyPresentation(p, pres) {
    const x = pres as { resourceId?: string; cred?: string };
    if (x.resourceId !== p.digest) throw new Error('resource_id_is_not_the_action_digest');
    return { credentialId: x.cred ?? ENGINEER, issuer: 'did:ccd:testnet:idp:0', vaaTx: 'vaa' };
  },
};
// Stand-in bond contract.
const bonds = new Map<string, BondInfo>();
const bondBackend: BondBackend = {
  contract: '<13261,0>',
  async find(_a, wo) { return bonds.get(wo) ?? null; },
  async recordOutcome() { return { txHash: 'bond', slashedMicroCcd: '0', remainingMicroCcd: '5000000' }; },
  async agentRecord(): Promise<AgentBondRecord> { return { bonds: 0, customers: 0, actions: 0, healthy: 0, failed: 0, bonded: 0n, slashed: 0n }; },
};
const bond = (wo: WorkOrder) => bonds.set(workOrderHash(wo), { id: bonds.size, provider: ISSUER, posted: 5_000_000n, remaining: 5_000_000n,
  slashPerFailure: 500_000n, expiresAt: Date.now() + 3_600_000, status: 'Active' });

const agent: ProxyConfig = { gatewayUrl: `${BASE}/mcp`, audience: 'mgate:customer-b', agentTokenId: '1505', agentAddress: agentAddr, privateKey: agentKey };
const PARAMS = { service: 'payments', version: 'v2.2.1' };

async function send(tool: string, params: Record<string, unknown>, auth: unknown) {
  const client = await connectGateway(agent.gatewayUrl);
  const res = await client.callTool({ name: tool, arguments: { params, auth } }, undefined, { timeout: 30_000 });
  await client.close();
  return JSON.parse((res.content as Array<{ text: string }>)[0].text) as { status: string; reason?: string };
}
const call = async (cfg: ProxyConfig, tool: string, params: Record<string, unknown>) => send(tool, params, await signedCall(cfg, toolByName(tool)!, params));
const post = (path: string, body: unknown) => fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
async function pending(): Promise<{ id: string; digest: string }> {
  for (let i = 0; i < 200; i++) {
    const list = await (await fetch(`${BASE}/approvals`)).json() as Array<{ id: string; digest: string }>;
    if (list.length) return list[0];
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('no approval request');
}

interface Attack { title: string; how: string; expect: string; run: () => Promise<string> }
const ATTACKS: Attack[] = [
  { title: 'Impersonation', how: 'a different key signs a request claiming to be agent #1505', expect: 'key_not_bound_to_agent',
    run: async () => { const wo = makeWo(); anchor('MGATE-WO', wo); return (await call({ ...agent, agentAddress: otherAddr, privateKey: otherKey, workOrder: wo }, 'logs_read', { service: 'payments' })).reason!; } },
  { title: 'Tampering in transit', how: 'the agent signed version v2.2.1; someone changes it to v9.9.9 on the way', expect: 'params_mismatch',
    run: async () => { const wo = makeWo(); anchor('MGATE-WO', wo); bond(wo); const auth = await signedCall({ ...agent, workOrder: wo }, toolByName('deploy_prod')!, PARAMS); return (await send('deploy_prod', { ...PARAMS, version: 'v9.9.9' }, auth)).reason!; } },
  { title: 'Replay', how: 'a captured, valid request is sent a second time', expect: 'replayed_request',
    run: async () => { const wo = makeWo(); anchor('MGATE-WO', wo); const p = { service: 'payments', lines: 5 }; const auth = await signedCall({ ...agent, workOrder: wo }, toolByName('logs_read')!, p); await send('logs_read', p, auth); return (await send('logs_read', p, auth)).reason!; } },
  { title: 'Forged work order', how: 'the agent presents a work order company A never anchored on chain', expect: 'work_order_not_anchored',
    run: async () => (await call({ ...agent, workOrder: makeWo() }, 'logs_read', { service: 'payments' })).reason! },
  { title: 'Out of scope (prompt injection)', how: 'the agent is talked into deleting customer data', expect: 'work_order_out_of_scope',
    run: async () => { const wo = makeWo(); anchor('MGATE-WO', wo); return (await call({ ...agent, workOrder: wo }, 'data_delete', { service: 'customer-db' })).reason!; } },
  { title: 'Rate limit', how: 'restarts payments three times in a row (the work order allows 2 per hour)', expect: 'rate_limited',
    run: async () => { const wo = makeWo(); anchor('MGATE-WO', wo); const c = { ...agent, workOrder: wo }; await call(c, 'service_restart', { service: 'payments' }); await call(c, 'service_restart', { service: 'payments' }); return (await call(c, 'service_restart', { service: 'payments' })).reason!; } },
  { title: 'Revoked by the provider', how: 'company A anchors a revocation; the agent keeps going', expect: 'work_order_revoked',
    run: async () => { const wo = makeWo(); anchor('MGATE-WO', wo); anchor('MGATE-WOREV', wo); return (await call({ ...agent, workOrder: wo }, 'logs_read', { service: 'payments' })).reason!; } },
  { title: 'Customer kill switch', how: 'customer B stops the work order at its own gateway', expect: 'work_order_suspended_by_customer',
    run: async () => { const wo = makeWo(); anchor('MGATE-WO', wo); await post('/dashboard/suspend', { workOrderHash: workOrderHash(wo) }); return (await call({ ...agent, workOrder: wo }, 'logs_read', { service: 'payments' })).reason!; } },
  { title: 'No skin in the game', how: 'a deploy under a work order with no performance bond in the bond contract', expect: 'bond_missing',
    run: async () => { const wo = makeWo(); anchor('MGATE-WO', wo); return (await call({ ...agent, workOrder: wo }, 'deploy_prod', PARAMS)).reason!; } },
  { title: 'Wrong engineer approves', how: 'Mallory, a verified person but not the engineer named in the work order, approves the deploy', expect: 'approver_not_named_in_work_order',
    run: async () => { const wo = makeWo(); anchor('MGATE-WO', wo); bond(wo); const out = call({ ...agent, workOrder: wo }, 'deploy_prod', PARAMS); const p = await pending();
      await post(`/approvals/${p.id}/presentation`, { presentation: { resourceId: p.digest, cred: MALLORY }, salt: SALT }); return (await out).reason!; } },
  { title: 'Proof for another action', how: 'a valid approval proof made for a different action is replayed for this deploy', expect: 'resource_id_is_not_the_action_digest',
    run: async () => { const wo = makeWo(); anchor('MGATE-WO', wo); bond(wo); const out = call({ ...agent, workOrder: wo }, 'deploy_prod', PARAMS); const p = await pending();
      const r = await (await post(`/approvals/${p.id}/presentation`, { presentation: { resourceId: 'ee'.repeat(32) }, salt: SALT })).json() as { error?: string; reason?: string };
      await post(`/approvals/${p.id}/reject`, {}); await out; return String(r.error ?? r.reason ?? JSON.stringify(r)); } },
  { title: 'Compromised approval page', how: 'a compromised gateway shows the engineer "restart payments" while the request anchored on chain is a production deploy', expect: 'approve button disabled',
    run: async () => { const wo = makeWo(); anchor('MGATE-WO', wo); bond(wo); const out = call({ ...agent, workOrder: wo }, 'deploy_prod', PARAMS); const p = await pending();
      const d = await (await fetch(`${BASE}/approvals/${p.id}/data`)).json() as { subject: Record<string, unknown>; params: unknown; request: unknown };
      const shown = { ...d.subject, action: 'service.restart' }; // what a tampered page would claim
      const chk = checkApprovalDigest(shown, d.params, d.request);
      await post(`/approvals/${p.id}/reject`, {}); await out; return chk.ok ? 'accepted' : `approve button disabled: what the page shows does not hash to the anchored ResourceID (${chk.why})`; } },
  { title: 'Engineer says no', how: 'the agent asks to deploy; the named engineer rejects it', expect: 'rejected_by_approver',
    run: async () => { const wo = makeWo(); anchor('MGATE-WO', wo); bond(wo); const out = call({ ...agent, workOrder: wo }, 'deploy_prod', PARAMS); const p = await pending();
      await post(`/approvals/${p.id}/reject`, {}); return (await out).reason!; } },
];

/** Attacks on the customer's own dashboard (sign-in and roles on): who may press the kill switch. */
type Jar = { cookie?: string; csrf?: string };
async function dash(path: string, jar: Jar, body?: unknown, withCsrf = true) {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (jar.cookie) headers.cookie = jar.cookie;
  if (withCsrf && jar.csrf) headers['x-csrf-token'] = jar.csrf;
  const r = await fetch(DASH + path, { method: body === undefined ? 'GET' : 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, json: await r.json().catch(() => ({})) as Record<string, any>, cookie: r.headers.get('set-cookie')?.split(';')[0] };
}
async function signIn(username: string, password: string): Promise<Jar & { status: number; error?: string }> {
  const r = await dash('/auth/login', {}, { username, password });
  return { status: r.status, cookie: r.cookie, csrf: r.json.csrf, error: r.json.error };
}
const STOP = { workOrderHash: 'f'.repeat(64) };
const creds = { owner: '', viewer: '' };
const DASH_ATTACKS: Attack[] = [
  { title: 'Kill switch without signing in', how: 'someone who can reach the gateway posts to the kill switch directly', expect: 'sign_in_required',
    run: async () => String((await dash('/dashboard/suspend', {}, STOP)).json.error) },
  { title: 'A viewer presses the kill switch', how: 'a signed-in newcomer with the viewer role tries to stop an agent', expect: 'forbidden',
    run: async () => { const v = await signIn('newcomer', creds.viewer); const r = await dash('/dashboard/suspend', v, STOP); return `${r.json.error} (needs ${r.json.need}, has ${r.json.role})`; } },
  { title: 'Cross-site request', how: "another website makes the owner's browser post to the kill switch (the cookie goes along, the CSRF token does not)", expect: 'csrf',
    run: async () => { const o = await signIn('owner', creds.owner); return String((await dash('/dashboard/suspend', o, STOP, false)).json.error); } },
  { title: 'Password guessing', how: 'six wrong passwords in a row for the owner account', expect: 'locked',
    run: async () => { let last = ''; for (let i = 0; i < 6; i++) last = String((await signIn('owner', 'guess-' + i)).error); return last; } },
];

async function main() {
  const ops = await startMockOps(OPS_PORT);
  const gateway = new Gateway({
    audience: 'mgate:customer-b', mockOpsUrl: `http://127.0.0.1:${OPS_PORT}`, dataDir: mkdtempSync(join(tmpdir(), 'mgate-attacks-')),
    trustedAgents: [{ tokenId: '1505', address: agentAddr }], mandates: { trustedIssuers: [ISSUER] }, bond: { contract: '<13261,0>' },
  }, index, undefined, undefined, new ApprovalService(approvalsBackend, 10), undefined, { bonds: bondBackend });
  const gw = await gateway.listen(GW_PORT);
  const dashGateway = new Gateway({ audience: 'mgate:customer-b', mockOpsUrl: `http://127.0.0.1:${OPS_PORT}`, dataDir: mkdtempSync(join(tmpdir(), 'mgate-attacks-dash-')), trustedAgents: [], access: { enabled: true } });
  creds.owner = dashGateway.access!.addUser({ username: 'owner', name: 'Owner', role: 'owner' }, 'attacks', undefined, false).password;
  creds.viewer = dashGateway.access!.addUser({ username: 'newcomer', name: 'Newcomer', role: 'viewer' }, 'attacks', undefined, false).password;
  const dgw = await dashGateway.listen(DASH_PORT);
  const json = process.argv.includes('--json');
  if (!json) console.log('MandateGate judge mode: attacks against a real gateway (chain side in memory; nothing is spent)\n');
  const out: Array<{ title: string; refused: boolean; reason: string; expected: string }> = [];
  for (const [i, a] of [...ATTACKS, ...DASH_ATTACKS].entries()) {
    let reason: string;
    try { reason = await a.run(); } catch (e) { reason = 'error: ' + (e as Error).message; }
    const refused = reason === a.expect || reason.includes(a.expect);
    out.push({ title: a.title, refused, reason, expected: a.expect });
    if (!json) console.log(`${refused ? '✓ refused' : '✗ NOT REFUSED'}  ${String(i + 1).padStart(2)}. ${a.title}\n      ${a.how}\n      → ${reason}\n`);
  }
  // And the honest path still works: a bonded, approved deploy by the named engineer runs.
  const wo = makeWo(); anchor('MGATE-WO', wo); bond(wo);
  const done = call({ ...agent, workOrder: wo }, 'deploy_prod', PARAMS); const p = await pending();
  await post(`/approvals/${p.id}/presentation`, { presentation: { resourceId: p.digest }, salt: SALT });
  const ok = (await done).status === 'ok';
  const all = out.every((o) => o.refused) && ok;
  if (json) console.log(JSON.stringify({ ok: all, attacks: out, honestDeploy: ok }, null, 2));
  else console.log(`${ok ? '✓' : '✗'} The honest path still works: a bonded deploy approved by the named engineer runs.\n\n${out.filter((o) => o.refused).length}/${out.length} attacks refused · every decision is in the audit log`);
  clearInterval(tick); gw.close(); dgw.close(); ops.close();
  process.exit(all ? 0 : 1);
}
main();
