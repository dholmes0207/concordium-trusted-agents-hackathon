import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import type { Server } from 'node:http';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { startMockOps } from '@mandate-gate/mock-ops';
import { signedCall, connectGateway, type ProxyConfig } from '@mandate-gate/agent-proxy';
import {
  toolByName, encodeAnchor, toHex, providerHash, providerHashBytes, providerSigningMessage, CCD_TESTNET_CAIP2,
  type ProviderAttestation, type ProviderRecord,
} from '@mandate-gate/core';
import { Gateway } from '../src/gateway.js';
import { ProviderBook, type ProviderChain } from '../src/providers.js';
import type { ProofBackend, ProofRequestSpec } from '../src/verifier.js';

// Provider onboarding (A+): owner signature + anchor from the owner, L1 policy, and proofs by people.
const OPS_PORT = 17481, GW_PORT = 17480;
const OWNER = '3zKuq9cgzYgSs1cXE2ugGq3WkBNkPsAChj1fLSH8HhoQXoNL6s';
const OTHER = '2zmbEkwHcYCMz6369NicRQmu1bpxGS33KRM2PE4QAxUfQLWch8';
const agentKey = generatePrivateKey();
const agentAddr = privateKeyToAccount(agentKey).address;
const strangerKey = generatePrivateKey();
const dataDir = mkdtempSync(join(tmpdir(), 'mgate-onb-'));

function attestation(over: Partial<ProviderAttestation> = {}): ProviderAttestation {
  const now = Math.floor(Date.now() / 1000);
  return {
    v: 1, kind: 'provider', id: `pv_test_${randomBytes(3).toString('hex')}`, provider: { name: 'Acme Ops', legalName: 'Acme Ops Ltd' },
    owner: { network: CCD_TESTNET_CAIP2, account: OWNER }, agents: [{ registry: '<12802,0>', tokenId: '42' }],
    issuedAt: now - 60, expiresAt: now + 3600, nonce: randomBytes(16).toString('hex'), ...over,
  };
}

/** A fake chain: signatures are "valid" when they sign the expected message; anchors are kept by tx hash. */
class FakeChain implements ProviderChain {
  txs = new Map<string, { sender: string; dataHex: string }>();
  async verifyOwnerSignature(message: string, sig: ProviderRecord['ownerSignature'], account: string) { return sig['0']?.['0'] === toHex(Buffer.from(`${account}|${message}`)); }
  async registerData(h: string) { return this.txs.get(h) ?? null; }
  record(a: ProviderAttestation, opts: { sender?: string; anchorHash?: Uint8Array; signer?: string } = {}): ProviderRecord {
    const hash = providerHash(a);
    const txHash = randomBytes(32).toString('hex');
    this.txs.set(txHash, { sender: opts.sender ?? a.owner.account, dataHex: toHex(encodeAnchor({ type: 'MGATE-PROV', version: 1, hash: opts.anchorHash ?? providerHashBytes(a) })) });
    return { attestation: a, hash, ownerSignature: { 0: { 0: toHex(Buffer.from(`${opts.signer ?? a.owner.account}|${providerSigningMessage(hash)}`)) } }, anchor: { txHash } };
  }
}

const write = (name: string, rec: unknown) => { const f = join(dataDir, name); writeFileSync(f, JSON.stringify(rec)); return f; };

test('a record signed by and anchored from the owner is accepted', async () => {
  const chain = new FakeChain();
  const book = new ProviderBook([write('ok.json', chain.record(attestation()))], chain);
  const [st] = await book.refresh();
  assert.equal(st.ok, true, st.reasons.join());
  assert.ok(await book.covers(OWNER, '42'));
  assert.equal(await book.covers(OWNER, '43'), null, 'agent not listed');
  assert.equal(await book.covers(OTHER, '42'), null, 'other owner');
});

test('altered, wrongly signed, wrongly anchored, expired and withdrawn records are refused', async () => {
  const chain = new FakeChain();
  const altered = chain.record(attestation());
  altered.attestation.provider.name = 'Evil Corp';
  const wrongSigner = chain.record(attestation(), { signer: OTHER });
  const notFromOwner = chain.record(attestation(), { sender: OTHER });
  const wrongHash = chain.record(attestation(), { anchorHash: new Uint8Array(32) });
  const now = Math.floor(Date.now() / 1000);
  const expired = chain.record(attestation({ issuedAt: now - 7200, expiresAt: now - 60 }));
  const withdrawn = chain.record(attestation());
  const book = new ProviderBook(
    [write('a.json', altered), write('b.json', wrongSigner), write('c.json', notFromOwner), write('d.json', wrongHash), write('e.json', expired), write('f.json', withdrawn)],
    chain, undefined, (h) => h === withdrawn.hash);
  const out = await book.refresh();
  const reasons = out.map((s) => s.reasons);
  assert.ok(reasons[0].includes('provider_hash_mismatch'));
  assert.ok(reasons[1].includes('provider_signature_invalid'));
  assert.ok(reasons[2].includes('provider_anchor_not_from_owner'));
  assert.ok(reasons[3].includes('provider_anchor_mismatch'));
  assert.ok(book.list().find((s) => s.hash === expired.hash)!.reasons.includes('provider_attestation_expired'));
  assert.ok(book.list().find((s) => s.hash === withdrawn.hash)!.reasons.includes('provider_attestation_revoked'));
  assert.equal(await book.covers(OWNER, '42'), null);
});

// Gateway: L1 policy and the onboarding routes with a fake Verify & Access backend.
class FakeProofs implements ProofBackend {
  specs = new Map<string, ProofRequestSpec>();
  legalName = 'Acme Ops Ltd';
  async createProof(spec: ProofRequestSpec) { this.specs.set(spec.id, spec); return { requestJson: { fake: spec.id }, vraTx: 'aa'.repeat(32) }; }
  async verifyProof(id: string, pres: unknown) {
    const spec = this.specs.get(id)!;
    if ((pres as { resourceId?: string }).resourceId !== spec.resourceId) throw new Error('resource_id_is_not_the_action_digest');
    return { credentialId: 'did:ccd:testnet:encidcred:x', issuer: 'did:ccd:testnet:idp:0', credentialType: 'identity' as const,
      revealed: (spec.mode === 'business' ? { legalName: this.legalName } : {}) as Record<string, string>, vaaTx: 'bb'.repeat(32) };
  }
}

let ops: Server, gw: Server, gateway: Gateway, proofs: FakeProofs, recHash: string;
const cfg: ProxyConfig = {
  gatewayUrl: `http://127.0.0.1:${GW_PORT}/mcp`, audience: 'mgate:customer-b',
  agentTokenId: '42', agentAddress: agentAddr, privateKey: agentKey, runtime: { model: 'test' },
};
const base = `http://127.0.0.1:${GW_PORT}`;
const post = (path: string, body: unknown) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

async function call(c: ProxyConfig, name: string, params: Record<string, unknown>) {
  const client = await connectGateway(c.gatewayUrl);
  const res = await client.callTool({ name, arguments: { params, auth: await signedCall(c, toolByName(name)!, params) } });
  await client.close();
  return JSON.parse((res.content as Array<{ text: string }>)[0].text);
}

before(async () => {
  const chain = new FakeChain();
  const rec = chain.record(attestation());
  recHash = rec.hash;
  const file = write('current.json', rec);
  proofs = new FakeProofs();
  ops = await startMockOps(OPS_PORT);
  gateway = new Gateway({
    audience: 'mgate:customer-b', mockOpsUrl: `http://127.0.0.1:${OPS_PORT}`, dataDir,
    trustedAgents: [{ tokenId: '42', address: agentAddr, owner: OWNER }, { tokenId: '77', address: privateKeyToAccount(strangerKey).address, owner: OTHER }],
    providers: { files: [file], required: true },
  }, undefined, undefined, undefined, undefined, undefined, { providers: new ProviderBook([file], chain, join(dataDir, 'providers.jsonl')), proofs });
  gw = await gateway.listen(GW_PORT);
});
after(() => { gw.close(); ops.close(); });

test('L1 policy: an agent covered by its owner\'s provider record is let through; others are refused', async () => {
  assert.equal((await call(cfg, 'logs_read', { service: 'payments' })).status, 'ok');
  const stranger = { ...cfg, agentTokenId: '77', agentAddress: privateKeyToAccount(strangerKey).address, privateKey: strangerKey };
  const out = await call(stranger, 'logs_read', { service: 'payments' });
  assert.deepEqual([out.status, out.reason], ['denied', 'agent_provider_not_attested']);
});

test('onboarding: a verified person confirms the record; the proof is kept, audited and shown', async () => {
  const page = await fetch(base + '/onboarding');
  assert.equal(page.status, 200);
  const r = await (await post('/onboarding/request', { hash: recHash, mode: 'person' })).json();
  assert.match(r.context, /Acme Ops operates agents #42 owned by account 3zKuq9/);
  assert.equal(proofs.specs.get(r.id)!.resourceId, recHash, 'proof bound to the provider record');
  const bad = await post('/onboarding/presentation', { id: r.id, presentation: { resourceId: 'f'.repeat(64) } });
  assert.equal(bad.status, 422);
  const r2 = await (await post('/onboarding/request', { hash: recHash, mode: 'person' })).json();
  const ok = await (await post('/onboarding/presentation', { id: r2.id, presentation: { resourceId: recHash } })).json();
  assert.equal(ok.ok, true);
  const data = await (await fetch(base + '/onboarding/data')).json();
  assert.equal(data.providers[0].proofs.length, 1);
  assert.equal(data.providers[0].proofs[0].kind, 'person');
  assert.ok(readFileSync(join(dataDir, 'audit.jsonl'), 'utf8').includes('"kind":"onboarding"'));
  const state = gateway.dashboardState();
  assert.equal(state.providers[0].name, 'Acme Ops');
});

test('onboarding: a business proof must reveal the legal name the owner stated', async () => {
  proofs.legalName = 'Someone Else GmbH';
  const r = await (await post('/onboarding/request', { hash: recHash, mode: 'business' })).json();
  const out = await post('/onboarding/presentation', { id: r.id, presentation: { resourceId: recHash } });
  assert.equal(out.status, 422);
  assert.equal((await out.json()).error, 'legal_name_differs');
  proofs.legalName = 'Acme Ops Ltd';
  const r2 = await (await post('/onboarding/request', { hash: recHash, mode: 'business' })).json();
  const ok = await (await post('/onboarding/presentation', { id: r2.id, presentation: { resourceId: recHash } })).json();
  assert.equal(ok.proof.legalName, 'Acme Ops Ltd');
  assert.equal((await post('/onboarding/request', { hash: 'f'.repeat(64), mode: 'person' })).status, 404);
});
