/**
 * `pnpm verify:testnet` — re-checks MandateGate's evidence on Concordium testnet from a public node.
 * Needs no keys, no wallet and no running gateway: every check reads the chain (gRPC) only.
 * Exit code 0 when every check passes; `--json` prints machine-readable results.
 */
import {
  AccountAddress, ContractAddress, ContractName, EntrypointName, ReceiveName, ReturnValue, TransactionHash,
  deserializeReceiveReturnValue, serializeUpdateContractParameters,
} from '@concordium/web-sdk';
import { grpc, decodeAnchor, tokenIdHex, BOND_CONTRACT_TESTNET, BondClient, type AnchorType } from '@mandate-gate/core';

const COMPANY_A = '3zKuq9cgzYgSs1cXE2ugGq3WkBNkPsAChj1fLSH8HhoQXoNL6s';
const CUSTOMER_B = '2zmbEkwHcYCMz6369NicRQmu1bpxGS33KRM2PE4QAxUfQLWch8';
const AGENT_WALLET = '4WZGyWnHBfXRPpv2BZLcXt3AKQADYjkpwNxkb6DL6gZxPCaYb9';
const REGISTRY = ContractAddress.create(12802, 0);
const BOND_MODULE = '514a3eee61d83feb145467d9bcc7fca2cf8f523c1775a2c3be6e4df5eb1bc611';

type Expect = { label: string; tx: string; type: string; sender?: string; anchor?: AnchorType; sponsor?: string;
  /** A PLT transfer: token, recipient and amount (smallest unit) that must appear as a TokenTransfer event. */
  token?: { id: string; to: string; amount: string } };
// The transactions behind each layer (also listed in docs/concordium-integration.md).
const EVIDENCE: Expect[] = [
  { label: 'L1 agent #1505 registered in the Agent Registry', tx: '105b018650e557f75b1ebd940be2c2f5a2594b84ff2f80c8bd0558b24991bb65', type: 'update', sender: COMPANY_A },
  { label: 'L1 CIS-8 binding of the agent key', tx: 'd219aef839d039136d67160d0053b83c90b7b86fb46c850f3f20fdbea39dd72a', type: 'update' },
  { label: 'L1 provider record anchored by the agents\' owner (MGATE-PROV)', tx: '3e6cf0ac8d0529ef9113134d762043a79265be9576f451799d2a1fa42d66c649', type: 'registerData', sender: COMPANY_A, anchor: 'MGATE-PROV' },
  { label: 'L1 provider confirmed by a verified person with the ID App (VAA)', tx: '402ac4af39b99d713396e99fa130a79151a8627987296cbb4e0e0bc3ad4ecd64', type: 'registerData', sender: CUSTOMER_B },
  { label: 'L2 work order anchored by company A, fee sponsored by the customer (MGATE-WO)', tx: 'ffd8f75ffddebc1719a0d551dc53e1053532b8572c8e74c1687b35b46bd19030', type: 'registerData', sender: COMPANY_A, anchor: 'MGATE-WO', sponsor: CUSTOMER_B },
  { label: 'L2 work order revoked (MGATE-WOREV)', tx: 'aa1cac7f1a2eb1802faedfef223ad35be2c990dba284a978ab33516cbe2c4ab9', type: 'registerData', sender: COMPANY_A, anchor: 'MGATE-WOREV' },
  { label: 'L3 approval request bound to the action digest (VRA)', tx: 'b4fadf927a88c26f46966aa5a2054060de9b8327b03fca75fabf1fe25fe259a8', type: 'registerData', sender: CUSTOMER_B },
  { label: 'L3 engineer\'s proof verified (VAA)', tx: '1e77c5001816b5e0576eec7f4275ed64603c050583c783d5d4f2aaa40bd3de96', type: 'registerData', sender: CUSTOMER_B },
  { label: 'x402 payment from the agent wallet, fee sponsored by the customer', tx: '0f1a6ba92cc538fa1d9861d0777ecbe6f8354395006232e2fda84fe42d541425', type: 'transfer', sender: AGENT_WALLET, sponsor: CUSTOMER_B },
  { label: 'x402 payment in the EUDemo stablecoin (PLT) for an approved deploy: 0.5 EUDemo from the agent wallet, which paid no CCD; fee sponsored by the customer',
    tx: '0e4cec1ba0fadfea8834a9d94533f814c70be6d6714219652bc5fbcf1c84e62b', type: 'tokenUpdate', sender: AGENT_WALLET, sponsor: CUSTOMER_B,
    token: { id: 'EUDemo', to: CUSTOMER_B, amount: '500000' } },
  { label: 'L4 audit head anchored before the deploy ran (MGATE-AUD)', tx: '982d5ba23ab136a3fc4327aa703bd7ac5303a87734f487b9cb9fbd8cd250cb6d', type: 'registerData', sender: CUSTOMER_B, anchor: 'MGATE-AUD' },
  { label: 'Bond contract module deployed (verifiable build)', tx: 'a31209048f6df7bdf79b985b63157931d024f74e130727977625049ab573b85c', type: 'deployModule' },
  { label: 'Bond contract instance created, bound to the Agent Registry', tx: '0db6e2ac7c06cbe1cd1826a31d202df3751f6a31dd4b54dc6540e33f83c8238a', type: 'initContract' },
  { label: 'Bond posted by the agent\'s owner (registry owner check passed)', tx: '57db5873f645b377498a743f8804d284a93928e833707452b259686e2410f969', type: 'update', sender: COMPANY_A },
  { label: 'Bond released by the customer: the rest went back to the provider', tx: 'a5da908a6178783ef5d099d49758aedb841efd764d44bb3f2a4f965808badd4d', type: 'update', sender: CUSTOMER_B },
];

interface Result { label: string; ok: boolean; detail: string; link?: string }
const results: Result[] = [];
const add = (label: string, ok: boolean, detail: string, link?: string) => results.push({ label, ok, detail, link });
const short = (a: string) => `${a.slice(0, 8)}…`;
const txLink = (h: string) => `https://ccdexplorer.io/testnet/transaction/${h}`;

const c = grpc();

/** Public nodes sometimes answer 502 / UNAVAILABLE for a moment: try again a few times before calling it a failure. */
async function retry<T>(f: () => Promise<T>, tries = 4): Promise<T> {
  for (let i = 1; ; i++) {
    try { return await f(); } catch (e) {
      if (i >= tries || !/502|503|504|UNAVAILABLE|unavailable|ECONNRESET|timeout/i.test(String((e as Error).message) + String((e as any).code))) throw e;
      await new Promise((r) => setTimeout(r, 1500 * i));
    }
  }
}

async function checkTx(e: Expect) {
  try {
    const st: any = await retry(() => c.getBlockItemStatus(TransactionHash.fromHexString(e.tx)));
    if (st.status !== 'finalized') return add(e.label, false, `not finalized (${st.status})`, txLink(e.tx));
    const s = st.outcome.summary;
    const kind = String(s.transactionType ?? s.type ?? '');
    const okType = e.type === 'transfer' ? /^transfer/.test(kind) : kind === e.type;
    const sender = s.sender ? (typeof s.sender === 'string' ? s.sender : AccountAddress.toBase58(s.sender)) : '';
    const okSender = !e.sender || sender === e.sender;
    let anchorTxt = '';
    let okAnchor = true;
    if (e.anchor) {
      try {
        const a = decodeAnchor(new Uint8Array(Buffer.from(s.dataRegistered.data, 'hex')));
        okAnchor = a.type === e.anchor; anchorTxt = ` · ${a.type} ${Buffer.from(a.hash).toString('hex').slice(0, 12)}…`;
      } catch { okAnchor = false; anchorTxt = ' · anchor not decodable'; }
    }
    const sp = s.sponsor?.sponsor ?? s.sponsorDetails?.sponsor;
    const sponsorAddr = sp ? (typeof sp === 'string' ? sp : AccountAddress.toBase58(sp)) : '';
    const sponsor = sponsorAddr ? ` · fee paid by ${short(sponsorAddr)} (sponsored)` : '';
    const okSponsor = !e.sponsor || sponsorAddr === e.sponsor;
    let okToken = true, tokenTxt = '';
    if (e.token) {
      const addr = (x: any) => (typeof x?.address === 'string' ? x.address : x?.address ? AccountAddress.toBase58(x.address) : '');
      const ev = (s.events ?? []).find((x: any) => x.tag === 'TokenTransfer' && String(x.tokenId) === e.token!.id);
      const amount = ev ? String(ev.amount?.value ?? '') : '';
      // With a sponsor, the sender's own cost is zero: the agent wallet needs no CCD.
      okToken = !!ev && addr(ev.to) === e.token.to && amount === e.token.amount && String(s.cost ?? '0') === '0';
      tokenTxt = ev ? ` · ${Number(amount) / 10 ** Number(ev.amount?.decimals ?? 6)} ${e.token.id} to ${short(addr(ev.to))} · sender paid ${Number(s.cost ?? 0) / 1e6} CCD` : ' · no token transfer';
    }
    add(e.label, okType && okSender && okAnchor && okSponsor && okToken, `${kind || 'unknown'} from ${sender ? short(sender) : '?'}${sponsor}${anchorTxt}${tokenTxt}`, txLink(e.tx));
  } catch (err) { add(e.label, false, (err as Error).message.slice(0, 120), txLink(e.tx)); }
}

async function registryOwns(owner: string, tokenId: string): Promise<boolean> {
  const info: any = await c.getInstanceInfo(REGISTRY);
  const schema = await c.getEmbeddedSchema(info.sourceModule);
  const name = ContractName.fromString('CIS-8004'), ep = EntrypointName.fromString('balanceOf');
  const param = serializeUpdateContractParameters(name, ep, [{ address: { Account: [owner] }, token_id: tokenIdHex(tokenId) }], schema!.buffer);
  const r: any = await c.invokeContract({ contract: REGISTRY, method: ReceiveName.create(name, ep), parameter: param });
  if (r.tag !== 'success') return false;
  const b = ReturnValue.toBuffer(r.returnValue);
  const v = deserializeReceiveReturnValue(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, schema!.buffer, name, ep) as unknown[];
  return Array.isArray(v) && BigInt(String(v[0])) >= 1n;
}

async function main() {
  // Agent Registry: company A owns both agents.
  for (const t of ['1505', '1558']) {
    try { add(`L1 company A owns agent #${t} in the Agent Registry <12802,0>`, await retry(() => registryOwns(COMPANY_A, t)), `balanceOf(${short(COMPANY_A)}, #${t})`); }
    catch (e) { add(`L1 company A owns agent #${t}`, false, (e as Error).message.slice(0, 120)); }
  }
  for (const e of EVIDENCE) await checkTx(e);

  // The bond contract: module, registry binding, and the agent's record across all customers.
  const addr = ContractAddress.create(BigInt(BOND_CONTRACT_TESTNET.index), BigInt(BOND_CONTRACT_TESTNET.subindex));
  try {
    const info: any = await c.getInstanceInfo(addr);
    const mod = String(info.sourceModule);
    add(`Bond contract <${BOND_CONTRACT_TESTNET.index},${BOND_CONTRACT_TESTNET.subindex}> runs the published module`, mod === BOND_MODULE,
      `module ${mod.slice(0, 12)}… · source: contracts/dist/mgate-bond-0.1.0.tar (check: cargo concordium verify-build --module contracts/dist/mgate_bond.wasm.v1)`,
      `https://ccdexplorer.io/testnet/module/${mod}`);
    const name = ContractName.fromString('mgate_bond'), ep = EntrypointName.fromString('view_config');
    const r: any = await c.invokeContract({ contract: addr, method: ReceiveName.create(name, ep) });
    const schema = await c.getEmbeddedSchema(info.sourceModule);
    const b = ReturnValue.toBuffer(r.returnValue);
    const cfg: any = deserializeReceiveReturnValue(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, schema!.buffer, name, ep);
    add('Bond contract asks the Agent Registry <12802,0> who owns an agent', String(cfg.registry.index) === '12802' && String(cfg.registry.subindex) === '0',
      `registry <${cfg.registry.index},${cfg.registry.subindex}> · grace ${cfg.grace_seconds} s · ${cfg.bonds} bonds so far`);
    const rec = await new BondClient(BOND_CONTRACT_TESTNET).agent('1505');
    add('Agent #1505\'s record across all customers, read from the bond contract', true,
      `${rec.bonds} bonds · ${rec.customers} customers · ${rec.actions} actions (${rec.healthy} healthy, ${rec.failed} failed) · ${Number(rec.slashed) / 1e6} CCD paid to customers`);
  } catch (e) { add('Bond contract', false, (e as Error).message.slice(0, 160)); }

  if (process.argv.includes('--json')) {
    console.log(JSON.stringify({ ok: results.every((r) => r.ok), results }, null, 2));
  } else {
    console.log('MandateGate evidence on Concordium testnet (read from grpc.testnet.concordium.com, no keys)\n');
    for (const r of results) console.log(`${r.ok ? '✓' : '✗'} ${r.label}\n    ${r.detail}${r.link ? '\n    ' + r.link : ''}`);
    const bad = results.filter((r) => !r.ok).length;
    console.log(`\n${results.length - bad}/${results.length} checks passed`);
  }
  process.exit(results.every((r) => r.ok) ? 0 : 1);
}
main();
