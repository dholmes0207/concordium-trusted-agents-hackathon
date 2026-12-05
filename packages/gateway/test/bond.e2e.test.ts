import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import type { Server } from 'node:http';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { startMockOps } from '@mandate-gate/mock-ops';
import { signedCall, connectGateway, type ProxyConfig } from '@mandate-gate/agent-proxy';
import { toolByName, encodeAnchor, workOrderHash, workOrderHashBytes, toHex, canonicalJson, type WorkOrder, type AgentBondRecord } from '@mandate-gate/core';
import { Gateway } from '../src/gateway.js';
import { MandateIndex } from '../src/mandates.js';
import { ApprovalService } from '../src/approvals.js';
import { bondProblem, parseContract, type BondBackend, type BondInfo } from '../src/bonds.js';

// Performance bonds through the gateway, with an in-memory stand-in for the bond contract
// (the contract itself is tested in contracts/mgate-bond/tests).
const OPS_PORT = 17451, GW_PORT = 17450, BASE = `http://127.0.0.1:${GW_PORT}`;
const ISSUER = '3Rgk3fkCJVsyqdpetE7Xq6w8KFhY7RQhQh8na1Qc36b4A26gaw';
const agentKey = generatePrivateKey();
const agentAddr = privateKeyToAccount(agentKey).address;
const now = Math.floor(Date.now() / 1000);
const makeWo = (): WorkOrder => ({
  v: 1, id: 'wo_bond_' + Math.random().toString(36).slice(2, 10),
  issuer: { network: 'ccd:4221332d34e1694168c2a0c0b3fd0f27', account: ISSUER },
  audience: 'mgate:customer-b', agent: { tokenId: '42', keyAddress: agentAddr },
  scope: { actions: [{ action: 'deploy.prod', resources: ['svc:payments'], approval: 'required' }, { action: 'logs.read', resources: ['svc:*'], approval: 'none' }] },
  notBefore: now - 60, expiresAt: now + 3600, nonce: 'e'.repeat(32),
});
const index = new MandateIndex(new Set([ISSUER]), 30, () => Date.now());
let height = 100n;
const anchorWo = (wo: WorkOrder) => index.ingest({ height: height++, hash: 'h' + height, events: [{
  sender: ISSUER, txHash: `tx${height}`, dataHex: toHex(encodeAnchor({ type: 'MGATE-WO', version: 1, hash: workOrderHashBytes(wo) })) }] });
const tick = setInterval(() => index.ingest({ height: height++, hash: 'h' + height, events: [] }), 200);

/** In-memory bond contract: bonds by work order hash, outcomes recorded with their evidence. */
const bonds = new Map<string, BondInfo & { agent: string }>();
const recorded: Array<{ id: number; action: string; healthy: boolean; evidence: string }> = [];
let lookupFails = false;
const backend: BondBackend = {
  contract: '<9999,0>',
  async find(agent, wo) { if (lookupFails) throw new Error('node down'); const b = bonds.get(wo); return b && b.agent === agent ? b : null; },
  async recordOutcome(id, action, healthy, evidence) {
    recorded.push({ id, action, healthy, evidence });
    const b = [...bonds.values()].find((x) => x.id === id)!;
    const slashed = healthy ? 0n : (b.slashPerFailure < b.remaining ? b.slashPerFailure : b.remaining);
    b.remaining -= slashed;
    return { txHash: 'bondtx_' + recorded.length, slashedMicroCcd: String(slashed), remainingMicroCcd: String(b.remaining) };
  },
  async agentRecord(): Promise<AgentBondRecord> {
    const h = recorded.filter((r) => r.healthy).length;
    return { bonds: bonds.size, customers: 1, actions: recorded.length, healthy: h, failed: recorded.length - h, bonded: 0n, slashed: 0n };
  },
};
let nextId = 0;
const bondFor = (wo: WorkOrder, over: Partial<BondInfo> = {}) => {
  const b = { id: nextId++, agent: '42', provider: ISSUER, posted: 5_000_000n, remaining: 5_000_000n, slashPerFailure: 500_000n,
    expiresAt: Date.now() + 3_600_000, status: 'Active' as const, ...over };
  bonds.set(workOrderHash(wo), b); return b;
};

let ops: Server, gw: Server, dataDir: string, gateway: Gateway;
const outcomes: Array<Record<string, unknown>> = [];
const base: ProxyConfig = { gatewayUrl: `${BASE}/mcp`, audience: 'mgate:customer-b', agentTokenId: '42', agentAddress: agentAddr, privateKey: agentKey };
async function call(wo: WorkOrder, tool = 'deploy_prod', params: Record<string, unknown> = { service: 'payments', version: 'v2.2.1' }) {
  const client = await connectGateway(base.gatewayUrl);
  const res = await client.callTool({ name: tool, arguments: { params, auth: await signedCall({ ...base, workOrder: wo }, toolByName(tool)!, params) } }, undefined, { timeout: 30_000 });
  await client.close();
  return JSON.parse((res.content as Array<{ text: string }>)[0].text);
}
async function approve() {
  for (let i = 0; i < 100; i++) {
    const list = await (await fetch(`${BASE}/approvals`)).json() as Array<{ id: string; digest: string }>;
    if (list.length) {
      await fetch(`${BASE}/approvals/${list[0].id}/presentation`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ presentation: { resourceId: list[0].digest } }) });
      return list[0].digest;
    }
    await new Promise((r) => setTimeout(r, 30));
  }
  throw new Error('no pending approval');
}
const nextOutcome = async (n: number) => { for (let i = 0; i < 200 && outcomes.length === n; i++) await new Promise((r) => setTimeout(r, 25)); return outcomes.at(-1)!; };
const audit = () => readFileSync(join(dataDir, 'audit.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));

before(async () => {
  ops = await startMockOps(OPS_PORT);
  dataDir = mkdtempSync(join(tmpdir(), 'mgate-bond-'));
  gateway = new Gateway({
    audience: 'mgate:customer-b', mockOpsUrl: `http://127.0.0.1:${OPS_PORT}`, dataDir,
    trustedAgents: [{ tokenId: '42', address: agentAddr }], mandates: { trustedIssuers: [ISSUER] },
    outcomes: { checkAfterSeconds: 0 }, bond: { contract: '<9999,0>' },
  }, index, undefined, undefined, new ApprovalService({
    async createRequest(p) { return { requestJson: { resourceId: p.digest }, vraTx: 'vra' }; },
    async verifyPresentation(p, pres) { if ((pres as { resourceId?: string }).resourceId !== p.digest) throw new Error('bad'); return { credentialId: 'did:ccd:testnet:cred:aa', issuer: 'did:ccd:testnet:idp:0' }; },
  }, 3), undefined, { bonds: backend });
  gateway.onOutcome = (o) => outcomes.push(o);
  gw = await gateway.listen(GW_PORT);
});
after(() => { clearInterval(tick); gw.close(); ops.close(); });

test('bond problems: missing, released, expired, used up', () => {
  const b: BondInfo = { id: 1, provider: 'p', posted: 1n, remaining: 1n, slashPerFailure: 1n, expiresAt: Date.now() + 1000, status: 'Active' };
  assert.equal(bondProblem(b), null);
  assert.equal(bondProblem(null), 'bond_missing');
  assert.equal(bondProblem({ ...b, status: 'Released' }), 'bond_released');
  assert.equal(bondProblem({ ...b, expiresAt: Date.now() - 1 }), 'bond_expired');
  assert.equal(bondProblem({ ...b, remaining: 0n }), 'bond_exhausted');
  assert.deepEqual(parseContract('<13261,0>'), { index: '13261', subindex: '0' });
});

test('a deploy without a bond is refused before anyone is asked to approve; reads need no bond', async () => {
  const wo = makeWo(); anchorWo(wo);
  assert.equal((await call(wo)).reason, 'bond_missing');
  assert.equal(((await (await fetch(`${BASE}/approvals`)).json()) as unknown[]).length, 0);
  assert.equal((await call(wo, 'logs_read', { service: 'payments', lines: 5 })).status, 'ok');
  bondFor(wo, { status: 'Released' });
  assert.equal((await call(wo)).reason, 'bond_released');
  bondFor(wo, { remaining: 0n });
  assert.equal((await call(wo)).reason, 'bond_exhausted');
  lookupFails = true;
  assert.equal((await call(wo)).reason, 'bond_unverifiable');
  lookupFails = false;
});

test('a healthy deploy is recorded in the bond with the approval digest and the hash of the outcome record', async () => {
  const wo = makeWo(); anchorWo(wo);
  const b = bondFor(wo);
  const n = outcomes.length;
  const out = call(wo);
  const digest = await approve();
  assert.equal((await out).status, 'ok');
  const o = await nextOutcome(n);
  assert.equal(o.healthy, true);
  const rec = recorded.at(-1)!;
  assert.deepEqual([rec.id, rec.action, rec.healthy], [b.id, digest, true]);
  const bond = o.bond as Record<string, string>;
  assert.equal(bond.tx, 'bondtx_' + recorded.length);
  assert.equal(bond.slashedMicroCcd, '0');
  // The evidence is the SHA-256 of the audit record without its `bond` field: anyone with the log can check it.
  const last = audit().at(-1);
  assert.equal(last.kind, 'outcome');
  const { bond: _b, ...rest } = last.data;
  assert.equal(createHash('sha256').update(canonicalJson(rest)).digest('hex'), rec.evidence);
  const allow = audit().filter((r) => r.kind === 'decision' && r.data.decision === 'allow').at(-1);
  assert.equal(allow.data.bond.id, b.id);
});

test('an unhealthy deploy pays part of the bond to the customer', async () => {
  const wo = makeWo(); anchorWo(wo);
  const b = bondFor(wo);
  const n = outcomes.length;
  const out = call(wo, 'deploy_prod', { service: 'payments', version: 'v2.2.0' }); // the version with the pool leak
  await approve();
  assert.equal((await out).status, 'ok');
  const o = await nextOutcome(n);
  assert.equal(o.healthy, false);
  const bond = o.bond as Record<string, string>;
  assert.equal(bond.slashedMicroCcd, '500000');
  assert.equal(bond.remainingMicroCcd, '4500000');
  assert.equal(b.remaining, 4_500_000n);
  assert.equal(recorded.at(-1)!.healthy, false);
});
