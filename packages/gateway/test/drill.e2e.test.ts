import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Server } from 'node:http';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { startMockOps } from '@mandate-gate/mock-ops';
import { signedCall, connectGateway, type ProxyConfig } from '@mandate-gate/agent-proxy';
import {
  toolByName, encodeAnchor, workOrderHash, workOrderHashBytes, toHex, approverCommitment, signDelegation, delegationHash, newDelegationNonce,
  type WorkOrder, type Delegation, type AgentBondRecord,
} from '@mandate-gate/core';
import { Gateway } from '../src/gateway.js';
import { MandateIndex } from '../src/mandates.js';
import { ApprovalService } from '../src/approvals.js';
import type { BondBackend, BondInfo } from '../src/bonds.js';

// Incident Drill building blocks: TEAM DEMO approval (only when enabled), the kill switch on a per-run delegation
// ending the held approval at once, and a delegated deploy covered by the root work order's bond.
const OPS_PORT = 17471, GW_PORT = 17470, BASE = `http://127.0.0.1:${GW_PORT}`;
const ISSUER = '3zKuq9cgzYgSs1cXE2ugGq3WkBNkPsAChj1fLSH8HhoQXoNL6s';
const key = generatePrivateKey(), addr = privateKeyToAccount(key).address;
const now = Math.floor(Date.now() / 1000);
const index = new MandateIndex(new Set([ISSUER]), 30, () => Date.now());
let height = 100n;
const anchor = (wo: WorkOrder) => index.ingest({ height: height++, hash: 'h' + height, events: [{ sender: ISSUER, txHash: `tx${height}`, dataHex: toHex(encodeAnchor({ type: 'MGATE-WO', version: 1, hash: workOrderHashBytes(wo) })) }] });
const tick = setInterval(() => index.ingest({ height: height++, hash: 'h' + height, events: [] }), 200);
const makeWo = (over: Partial<WorkOrder> = {}): WorkOrder => ({
  v: 1, id: 'wo_drill_' + Math.random().toString(36).slice(2, 8), issuer: { network: 'ccd:4221332d34e1694168c2a0c0b3fd0f27', account: ISSUER },
  audience: 'mgate:customer-b', agent: { tokenId: '1505', keyAddress: addr },
  scope: { actions: [{ action: 'logs.read', resources: ['svc:*'], approval: 'none' }, { action: 'deploy.prod', resources: ['svc:payments'], approval: 'required' }] },
  delegation: { maxDepth: 1 }, notBefore: now - 60, expiresAt: now + 3600, nonce: 'b'.repeat(32), ...over,
});
const bonds = new Map<string, BondInfo>();
const looked: Array<{ agent: string; wo: string }> = [];
const bondBackend: BondBackend = {
  contract: '<13261,0>',
  async find(agent, wo) { looked.push({ agent, wo }); return bonds.get(wo) ?? null; },
  async recordOutcome() { return { txHash: 'bond', slashedMicroCcd: '0', remainingMicroCcd: '5000000' }; },
  async agentRecord(): Promise<AgentBondRecord> { return { bonds: 0, customers: 0, actions: 0, healthy: 0, failed: 0, bonded: 0n, slashed: 0n }; },
};
const bond = (wo: WorkOrder) => bonds.set(workOrderHash(wo), { id: bonds.size, provider: ISSUER, posted: 5_000_000n, remaining: 5_000_000n, slashPerFailure: 500_000n, expiresAt: Date.now() + 3_600_000, status: 'Active' });
async function mandate(wo: WorkOrder) {
  const d: Delegation = { v: 1, kind: 'delegation', id: 'dl_drill_' + Math.random().toString(36).slice(2, 8), parent: workOrderHash(wo), depth: 1, audience: 'mgate:customer-b',
    delegator: { tokenId: '1505', keyAddress: addr }, agent: { tokenId: '1505', keyAddress: addr },
    scope: { actions: [{ action: 'deploy.prod', resources: ['svc:payments'], approval: 'required' }] }, notBefore: now - 5, expiresAt: now + 900, nonce: newDelegationNonce() };
  return signDelegation(d, key);
}
let gateway: Gateway, gw: Server, ops: Server, dataDir: string;
const base: ProxyConfig = { gatewayUrl: `${BASE}/mcp`, audience: 'mgate:customer-b', agentTokenId: '1505', agentAddress: addr, privateKey: key };
async function deploy(cfg: ProxyConfig) {
  const params = { service: 'payments', version: 'v2.2.1' };
  const client = await connectGateway(base.gatewayUrl);
  const res = await client.callTool({ name: 'deploy_prod', arguments: { params, auth: await signedCall(cfg, toolByName('deploy_prod')!, params) } }, undefined, { timeout: 30_000 });
  await client.close();
  return JSON.parse((res.content as Array<{ text: string }>)[0].text) as { status: string; reason?: string };
}
async function pending() {
  for (let i = 0; i < 200; i++) { const l = gateway.approvals!.list(); if (l.length) return l[0]; await new Promise((r) => setTimeout(r, 25)); }
  throw new Error('no approval');
}

before(async () => {
  ops = await startMockOps(OPS_PORT);
  dataDir = mkdtempSync(join(tmpdir(), 'mgate-drill-'));
  gateway = new Gateway({ audience: 'mgate:customer-b', mockOpsUrl: `http://127.0.0.1:${OPS_PORT}`, dataDir, trustedAgents: [{ tokenId: '1505', address: addr }],
    mandates: { trustedIssuers: [ISSUER] }, bond: { contract: '<13261,0>' }, approvals: { teamDemo: true } },
  index, undefined, undefined, new ApprovalService({ async createRequest() { return { requestJson: {}, vraTx: 'vra' }; }, async verifyPresentation() { throw new Error('no'); } }, 10), undefined, { bonds: bondBackend });
  gw = await gateway.listen(GW_PORT);
});
after(() => { clearInterval(tick); gw.close(); ops.close(); });

test('a deploy under a per-run delegation is covered by the root work order\'s bond, and TEAM DEMO approves it (recorded as such)', async () => {
  const wo = makeWo(); anchor(wo); bond(wo);
  const sd = await mandate(wo);
  const out = deploy({ ...base, workOrder: wo, delegations: [sd] });
  const p = await pending();
  assert.equal(p.subject.workOrderHash, delegationHash(sd.delegation));
  const r = await (await fetch(`${BASE}/approvals/${p.id}/team-demo`, { method: 'POST' })).json() as { status: string };
  assert.equal(r.status, 'approved');
  assert.equal((await out).status, 'ok');
  assert.deepEqual(looked.at(-1), { agent: '1505', wo: workOrderHash(wo) });
  const recs = readFileSync(join(dataDir, 'audit.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(recs.filter((x: { kind: string }) => x.kind === 'approval').at(-1).data.approver.teamDemo, true);
});

test('the kill switch on the run\'s delegation ends the held deploy at once', async () => {
  const wo = makeWo(); anchor(wo); bond(wo);
  const sd = await mandate(wo);
  const out = deploy({ ...base, workOrder: wo, delegations: [sd] });
  await pending();
  await gateway.suspendWorkOrder(delegationHash(sd.delegation), 'kill switch (test)');
  assert.equal((await out).reason, 'work_order_suspended_by_customer');
  // The work order itself still works for the next run.
  const sd2 = await mandate(wo);
  const out2 = deploy({ ...base, workOrder: wo, delegations: [sd2] });
  const p2 = await pending();
  gateway.approvals!.approveTeamDemo(p2.id);
  assert.equal((await out2).status, 'ok');
});

test('TEAM DEMO cannot stand in for an engineer the work order names', async () => {
  const wo = makeWo({ approval: { scheme: 'mgate/approver/v1', approverCommitment: approverCommitment([{ type: 'account-cred', value: 'did:ccd:testnet:cred:' + 'ab'.repeat(48) }], 'c0'.repeat(16)) } });
  anchor(wo); bond(wo);
  const out = deploy({ ...base, workOrder: wo });
  const p = await pending();
  await fetch(`${BASE}/approvals/${p.id}/team-demo`, { method: 'POST' });
  assert.equal((await out).reason, 'approver_not_named_in_work_order');
});
