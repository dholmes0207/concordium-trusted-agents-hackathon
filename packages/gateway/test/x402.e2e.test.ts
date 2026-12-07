import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Server } from 'node:http';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import type { PaymentPayload, PaymentRequirements } from '@x402/core/types';
import { startMockOps } from '@mandate-gate/mock-ops';
import { signedCall, connectGateway, payFor, type ProxyConfig } from '@mandate-gate/agent-proxy';
import { toolByName, encodeAnchor, workOrderHashBytes, toHex, makeBudget, type WorkOrder } from '@mandate-gate/core';
import { Gateway } from '../src/gateway.js';
import { MandateIndex } from '../src/mandates.js';
import { ApprovalService } from '../src/approvals.js';
import { hardenSigner, type PaymentProcessor } from '../src/payments.js';

// x402 extension with a fake facilitator: price per level-2 action, budget per work order, stop rule.
const OPS_PORT = 17431, GW_PORT = 17430, BASE = `http://127.0.0.1:${GW_PORT}`;
const ISSUER = '3Rgk3fkCJVsyqdpetE7Xq6w8KFhY7RQhQh8na1Qc36b4A26gaw';
const PAY_TO = '2zmbEkwHcYCMz6369NicRQmu1bpxGS33KRM2PE4QAxUfQLWch8';
const agentKey = generatePrivateKey();
const agentAddr = privateKeyToAccount(agentKey).address;
const now = Math.floor(Date.now() / 1000);

const makeWo = (budget: string | null = '10000000', asset = 'CCD'): WorkOrder => ({
  v: 1, id: 'wo_x402_' + Math.random().toString(36).slice(2, 10),
  issuer: { network: 'ccd:4221332d34e1694168c2a0c0b3fd0f27', account: ISSUER },
  audience: 'mgate:customer-b', agent: { tokenId: '42', keyAddress: agentAddr },
  scope: { actions: [{ action: 'deploy.prod', resources: ['svc:payments'], approval: 'required' }] },
  ...(budget ? { budget: makeBudget(asset, budget) } : {}),
  notBefore: now - 60, expiresAt: now + 3600, nonce: 'd'.repeat(32),
});
const index = new MandateIndex(new Set([ISSUER]), 30, () => Date.now());
let height = 100n;
const anchorWo = (wo: WorkOrder) => index.ingest({ height: height++, hash: 'h' + height, events: [{
  sender: ISSUER, txHash: `tx${height}`, dataHex: toHex(encodeAnchor({ type: 'MGATE-WO', version: 1, hash: workOrderHashBytes(wo) })) }] });
const tick = setInterval(() => index.ingest({ height: height++, hash: 'h' + height, events: [] }), 200);

const REQ: PaymentRequirements = { scheme: 'exact', network: 'ccd:4221332d34e1694168c2a0c0b3fd0f27', asset: 'CCD', amount: '500000', payTo: PAY_TO, maxTimeoutSeconds: 540, extra: { feePayer: PAY_TO } };
// The same price in the EUDemo stablecoin (a PLT with 6 decimals): 0.5 EUDemo.
const REQ_EU: PaymentRequirements = { ...REQ, asset: 'EUDemo' };
let price = REQ; // what the gateway currently asks for
const settled: string[] = []; let settleFails = false;
const processor: PaymentProcessor = {
  requirements: () => price,
  async verify(p) {
    const x = p.payload as { amount?: string; to?: string };
    if (x.amount !== price.amount) return { ok: false, reason: 'amount_mismatch' };
    if (x.to !== PAY_TO) return { ok: false, reason: 'recipient_mismatch' };
    return { ok: true, payer: 'agent-wallet' };
  },
  async settle(p) {
    if (settleFails) return { ok: false, reason: 'node_unreachable' };
    const id = (p.payload as { id: string }).id; settled.push(id);
    return { ok: true, payer: 'agent-wallet', txHash: 'pay_' + id };
  },
};
// A stand-in for the agent wallet's signed transfer; `id` plays the sender signature.
let n = 0;
const payment = (over: Record<string, unknown> = {}): PaymentPayload => {
  const id = `sig${n++}`;
  return { x402Version: 2, accepted: REQ, payload: { amount: '500000', to: PAY_TO, id, signedTransaction: { signatures: { sender: id } }, ...over } };
};

let ops: Server, gw: Server, dataDir: string;
const base: ProxyConfig = { gatewayUrl: `${BASE}/mcp`, audience: 'mgate:customer-b', agentTokenId: '42', agentAddress: agentAddr, privateKey: agentKey };
async function call(wo: WorkOrder, pay?: PaymentPayload) {
  const client = await connectGateway(base.gatewayUrl);
  const params = { service: 'payments', version: 'v2.2.1' };
  const res = await client.callTool({ name: 'deploy_prod', arguments: { params, auth: await signedCall({ ...base, workOrder: wo }, toolByName('deploy_prod')!, params, pay) } }, undefined, { timeout: 30_000 });
  await client.close();
  return JSON.parse((res.content as Array<{ text: string }>)[0].text);
}
async function settle(action: 'approve' | 'reject') {
  for (let i = 0; i < 100; i++) {
    const list = await (await fetch(`${BASE}/approvals`)).json() as Array<{ id: string; digest: string }>;
    if (list.length) {
      const p = list[0];
      const path = action === 'approve' ? `/approvals/${p.id}/presentation` : `/approvals/${p.id}/reject`;
      await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ presentation: { resourceId: p.digest } }) });
      return;
    }
    await new Promise((r) => setTimeout(r, 30));
  }
  throw new Error('no pending approval');
}
const approvals = () => new ApprovalService({
  async createRequest(p) { return { requestJson: { resourceId: p.digest }, vraTx: 'vra' }; },
  async verifyPresentation(p, pres) { if ((pres as { resourceId?: string }).resourceId !== p.digest) throw new Error('bad'); return { credentialId: 'did:ccd:testnet:cred:aa', issuer: 'did:ccd:testnet:idp:0' }; },
}, 3);

const refunds: Array<{ to: string; amount: bigint; asset: string; memo: string }> = [];
const outcomes: Array<Record<string, unknown>> = [];
let gateway: Gateway;

before(async () => {
  ops = await startMockOps(OPS_PORT);
  dataDir = mkdtempSync(join(tmpdir(), 'mgate-x402-'));
  gateway = new Gateway({
    audience: 'mgate:customer-b', mockOpsUrl: `http://127.0.0.1:${OPS_PORT}`, dataDir,
    trustedAgents: [{ tokenId: '42', address: agentAddr }], mandates: { trustedIssuers: [ISSUER] },
    outcomes: { checkAfterSeconds: 0, refundStake: true },
  }, index, undefined, undefined, approvals(), processor, { refunder: async (to, amount, asset, memo) => { refunds.push({ to, amount, asset, memo }); return { txHash: 'refund_' + refunds.length }; } });
  gateway.onOutcome = (o) => outcomes.push(o);
  gw = await gateway.listen(GW_PORT);
});
after(() => { clearInterval(tick); gw.close(); ops.close(); });

test('level-2 call without payment gets the x402 requirements and the budget', async () => {
  const wo = makeWo(); anchorWo(wo);
  const r = await call(wo);
  assert.equal(r.status, 'payment_required');
  assert.deepEqual(r.accepts[0], REQ);
  assert.deepEqual(r.budget, { asset: 'CCD', max: '10000000', spent: '0' });
});

test('paid and approved: settled after approval, before execution, and recorded in the audit chain', async () => {
  const wo = makeWo(); anchorWo(wo);
  const out = call(wo, payment());
  await settle('approve');
  const r = await out;
  assert.equal(r.status, 'ok');
  const recs = readFileSync(join(dataDir, 'audit.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const i = recs.map((x: { kind: string }) => x.kind).lastIndexOf('payment');
  assert.equal(recs[i].data.amount, '500000');
  assert.equal(recs[i].data.asset, 'CCD');
  assert.equal(recs[i].data.spent, '500000');
  assert.equal(recs[i - 1].kind, 'approval');
  assert.equal(recs[i + 1].data.decision, 'allow');
});

test('rejected approval: the payment is never settled', async () => {
  const wo = makeWo(); anchorWo(wo);
  const before = settled.length;
  const out = call(wo, payment());
  await settle('reject');
  assert.equal((await out).reason, 'rejected_by_approver');
  assert.equal(settled.length, before);
});

test('wrong amount or recipient is refused before anyone is asked to approve', async () => {
  const wo = makeWo(); anchorWo(wo);
  assert.equal((await call(wo, payment({ amount: '1' }))).reason, 'payment_invalid: amount_mismatch');
  assert.equal((await call(wo, payment({ to: ISSUER }))).reason, 'payment_invalid: recipient_mismatch');
  assert.equal(((await (await fetch(`${BASE}/approvals`)).json()) as unknown[]).length, 0);
});

test('a settled payment cannot pay for a second action', async () => {
  const wo = makeWo(); anchorWo(wo);
  const p = payment();
  const out = call(wo, p); await settle('approve'); assert.equal((await out).status, 'ok');
  assert.equal((await call(wo, p)).reason, 'payment_replayed');
});

test('stop rule: the work order budget caps spending', async () => {
  const wo = makeWo('500000'); anchorWo(wo); // budget for exactly one action
  const out = call(wo, payment()); await settle('approve'); assert.equal((await out).status, 'ok');
  const r = await call(wo, payment());
  assert.equal(r.reason, 'budget_exceeded');
});

test('work order without a budget cannot pay for level-2 actions', async () => {
  const wo = makeWo(null); anchorWo(wo);
  assert.equal((await call(wo, payment())).reason, 'work_order_has_no_budget');
});

test('settlement failure: the action does not run', async () => {
  const wo = makeWo(); anchorWo(wo);
  settleFails = true;
  const out = call(wo, payment()); await settle('approve');
  const r = await out; settleFails = false;
  assert.equal(r.reason, 'payment_settle_failed: node_unreachable');
});

test('paid, then the audit anchor fails: the action does not run and the payment goes back', async () => {
  const wo = makeWo(); anchorWo(wo);
  const g = gateway as any, saved = g.anchorer;
  g.anchorer = { anchorNow: async () => { throw new Error('Received HTTP status code 429'); } };
  const before = refunds.length, opsBefore = (await (await fetch(`http://127.0.0.1:${OPS_PORT}/ops/service.status`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"service":"payments"}' })).json() as any).result;
  const out = call(wo, payment()); await settle('approve');
  const r = await out; g.anchorer = saved;
  assert.equal(r.reason, 'audit_anchor_failed');
  // Stake refunds of earlier tests' outcomes may land meanwhile: find this one by its memo.
  const mine = refunds.slice(before).filter((x) => /^MGATE refund /.test(x.memo));
  assert.equal(mine.length, 1);
  assert.equal(mine[0].amount, 500000n);
  assert.equal(r.refundTx, 'refund_' + (refunds.indexOf(mine[0]) + 1));
  const recs = readFileSync(join(dataDir, 'audit.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const refund = recs.filter((x: { kind: string }) => x.kind === 'refund').at(-1);
  assert.equal(refund.data.reason, 'audit_anchor_failed');
  assert.equal(refund.data.amount, '500000');
  // Nothing was deployed.
  const opsAfter = (await (await fetch(`http://127.0.0.1:${OPS_PORT}/ops/service.status`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"service":"payments"}' })).json() as any).result;
  assert.deepEqual(opsAfter, opsBefore);
  // The refunded payment no longer counts against the work order's budget.
  assert.equal(g.budget.spentOf(toHex(workOrderHashBytes(wo))), 0n);
});

test('paid, then the customer\'s infrastructure cannot be reached: the payment goes back', async () => {
  const wo = makeWo(); anchorWo(wo);
  const g = gateway as any, saved = g.cfg.mockOpsUrl;
  const before = refunds.length;
  g.cfg.mockOpsUrl = 'http://127.0.0.1:1';
  const out = call(wo, payment()); await settle('approve');
  const r = await out; g.cfg.mockOpsUrl = saved;
  assert.equal(r.reason, 'infrastructure_unreachable');
  const mine = refunds.slice(before).filter((x) => /^MGATE refund /.test(x.memo));
  assert.equal(mine.length, 1);
  assert.equal(r.refundTx, 'refund_' + (refunds.indexOf(mine[0]) + 1));
});

test('proxy stop rule: refuses to pay past the budget or its local cap', async () => {
  const payer = { accountAddress: {} as never, signer: {} as never };
  assert.equal(await payFor({ ...base, payer }, { accepts: [REQ], budget: { asset: 'CCD', max: '1000000', spent: '800000' } }, 0n), 'budget_exceeded');
  assert.equal(await payFor({ ...base, payer, maxSpend: 1_000_000n }, { accepts: [REQ] }, 600_000n), 'local_spend_cap_reached');
  assert.equal(await payFor(base, { accepts: [REQ] }, 0n), 'no_payer_configured');
});

test('outcome check: a healthy deploy is recorded and the agent\'s stake goes back to its wallet', async () => {
  const before = outcomes.length;
  const wo = makeWo(); anchorWo(wo);
  const out = call(wo, payment());
  await settle('approve');
  assert.equal((await out).status, 'ok');
  for (let i = 0; i < 100 && outcomes.length === before; i++) await new Promise((r) => setTimeout(r, 50));
  const o = outcomes.at(-1)!;
  assert.equal(o.healthy, true);
  assert.deepEqual(o.checks, { version: true, ready: true, logsClean: true });
  assert.equal(o.stake, 'returned');
  assert.equal(o.stakeAmount, '500000');
  assert.equal(o.stakeAsset, 'CCD');
  const r = refunds.at(-1)!;
  assert.equal(r.amount, 500000n);
  assert.equal(r.asset, 'CCD');
  assert.match(r.memo, /^MGATE stake refund /);
  const recs = readFileSync(join(dataDir, 'audit.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(recs.at(-1).kind, 'outcome');
  assert.equal(recs.at(-1).data.refundTx, 'refund_' + refunds.length);
});

test('track record: actions, approvals and outcomes per agent, from the audit log', async () => {
  const tr = gateway.trackRecord()['42'];
  assert.ok(tr.actions >= 1 && tr.approved >= 1, JSON.stringify(tr));
  assert.ok(tr.healthy >= 1, 'the healthy outcome above is counted');
  assert.equal(gateway.dashboardState().trackRecord['42'].healthy, tr.healthy);
});

/* ---------- EUDemo: the same flow with a protocol-level stablecoin ---------- */

test('EUDemo: a work order budgeted in EUDemo is asked for EUDemo, settled, and its stake refunded in EUDemo', async () => {
  price = REQ_EU;
  try {
    const wo = makeWo('10000000', 'EUDemo'); anchorWo(wo); // 10 EUDemo
    const ask = await call(wo);
    assert.equal(ask.status, 'payment_required');
    assert.equal(ask.accepts[0].asset, 'EUDemo');
    assert.deepEqual(ask.budget, { asset: 'EUDemo', max: '10000000', spent: '0' });
    const before = outcomes.length;
    const out = call(wo, payment()); await settle('approve');
    assert.equal((await out).status, 'ok');
    const recs = readFileSync(join(dataDir, 'audit.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    const p = recs.filter((x: { kind: string }) => x.kind === 'payment').at(-1);
    assert.equal(p.data.asset, 'EUDemo');
    assert.equal(p.data.amount, '500000');
    for (let i = 0; i < 100 && outcomes.length === before; i++) await new Promise((r) => setTimeout(r, 50));
    assert.equal(outcomes.at(-1)!.stakeAsset, 'EUDemo');
    assert.equal(refunds.at(-1)!.asset, 'EUDemo');
    assert.equal(gateway.dashboardState().workOrders.find((w) => w.id === wo.id)!.budget!.asset, 'EUDemo');
  } finally { price = REQ; }
});

test('EUDemo: the price must be in the asset the work order budgets, both ways', async () => {
  const ccdWo = makeWo('10000000', 'CCD'); anchorWo(ccdWo);
  price = REQ_EU;
  try { assert.equal((await call(ccdWo, payment())).reason, 'budget_asset_mismatch'); } finally { price = REQ; }
  const euWo = makeWo('10000000', 'EUDemo'); anchorWo(euWo);
  assert.equal((await call(euWo, payment())).reason, 'budget_asset_mismatch');
});

test('EUDemo: the proxy pays only in its work order\'s asset', async () => {
  const payer = { accountAddress: {} as never, signer: {} as never };
  const euWo = makeWo('10000000', 'EUDemo');
  assert.equal(await payFor({ ...base, payer, workOrder: euWo }, { accepts: [REQ] }, 0n), 'no_supported_payment_option');
  assert.equal(await payFor({ ...base, payer, workOrder: makeWo('10000000', 'CCD') }, { accepts: [REQ_EU] }, 0n), 'no_supported_payment_option');
  assert.equal(await payFor({ ...base, payer, workOrder: euWo }, { accepts: [REQ_EU], budget: { asset: 'EUDemo', max: '1000000', spent: '800000' } }, 0n), 'budget_exceeded');
});

test('facilitator lookups survive a 502 from the public node; token decimals are cached; other errors are not retried', async () => {
  let calls = 0, balanceCalls = 0;
  const s = hardenSigner({
    async getTokenDecimals(_id: string) { calls++; if (calls === 1) throw new Error('Received HTTP status code 502'); return 6; },
    async getTokenBalance(_a: string, _t: string) { balanceCalls++; throw new Error('account not found'); },
  });
  assert.equal(await s.getTokenDecimals('EUDemo'), 6);
  assert.equal(await s.getTokenDecimals('EUDemo'), 6);
  assert.equal(calls, 2); // one 502, one success, then cached
  await assert.rejects(s.getTokenBalance('x', 'EUDemo'), /account not found/);
  assert.equal(balanceCalls, 1);
});

test('hardenSigner: waiting for finalization survives a rate limit (the transfer is already submitted)', async () => {
  let waits = 0;
  const s = hardenSigner({ async waitForFinalization(h: string) { waits++; if (waits === 1) throw new Error('Received HTTP status code 429'); return { hash: h, ok: true }; } });
  assert.deepEqual(await s.waitForFinalization('ab'), { hash: 'ab', ok: true });
  assert.equal(waits, 2);
});
