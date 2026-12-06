/**
 * MandateGate's evidence on Concordium testnet, re-checked from a public node. Shared by `pnpm verify:testnet`
 * (Node, gRPC) and the public site's "Run the checks here" button (browser, gRPC-web): the same code and the same
 * list of transactions, with no keys and no schema WASM (contract parameters and return values are encoded by hand).
 */
import { AccountAddress, ContractAddress, Parameter, ReceiveName, ReturnValue, TransactionHash, type ConcordiumGRPCClient } from '@concordium/web-sdk';

export const COMPANY_A = '3zKuq9cgzYgSs1cXE2ugGq3WkBNkPsAChj1fLSH8HhoQXoNL6s';
export const CUSTOMER_B = '2zmbEkwHcYCMz6369NicRQmu1bpxGS33KRM2PE4QAxUfQLWch8';
export const AGENT_WALLET = '4WZGyWnHBfXRPpv2BZLcXt3AKQADYjkpwNxkb6DL6gZxPCaYb9';
export const REGISTRY = { index: 12802, subindex: 0 };
export const BOND = { index: 13261, subindex: 0 };
export const BOND_MODULE = '514a3eee61d83feb145467d9bcc7fca2cf8f523c1775a2c3be6e4df5eb1bc611';

type AnchorType = 'MGATE-WO' | 'MGATE-WOREV' | 'MGATE-AUD' | 'MGATE-PROV';
export type Expect = { label: string; tx: string; type: string; sender?: string; anchor?: AnchorType; sponsor?: string;
  /** A PLT transfer: token, recipient and amount (smallest unit) that must appear as a TokenTransfer event. */
  token?: { id: string; to: string; amount: string } };

// The transactions behind each layer (also listed in docs/concordium-integration.md).
export const EVIDENCE: Expect[] = [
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

export interface CheckResult { label: string; ok: boolean; detail: string; link?: string }
export const CHECK_COUNT = 2 + EVIDENCE.length + 3;

const short = (a: string) => `${a.slice(0, 8)}…`;
const txLink = (h: string) => `https://ccdexplorer.io/testnet/transaction/${h}`;
const fromHex = (h: string) => new Uint8Array((h.match(/../g) ?? []).map((x) => parseInt(x, 16)));
const toHex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const b58 = (x: unknown) => (!x ? '' : typeof x === 'string' ? x : AccountAddress.toBase58(x as AccountAddress.Type));
const u64le = (n: bigint | number) => { const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, BigInt(n), true); return b; };

/** Public nodes sometimes answer 502 / UNAVAILABLE for a moment: try again a few times before calling it a failure. */
async function retry<T>(f: () => Promise<T>, tries = 4): Promise<T> {
  for (let i = 1; ; i++) {
    try { return await f(); } catch (e) {
      const msg = String((e as Error).message) + String((e as { code?: unknown }).code);
      if (i >= tries || !/502|503|504|UNAVAILABLE|unavailable|ECONNRESET|timeout|fetch|network/i.test(msg)) throw e;
      await new Promise((r) => setTimeout(r, 1500 * i));
    }
  }
}

/** The few CBOR shapes an MGATE anchor uses: a map of short text keys to text, byte strings and unsigned integers. */
export function decodeAnchorType(bytes: Uint8Array): { type: string; hashHex: string } {
  let i = 0;
  const len = (info: number) => {
    if (info < 24) return info;
    const n = info === 24 ? 1 : info === 25 ? 2 : info === 26 ? 4 : 0;
    if (!n) throw new Error('unsupported CBOR length');
    let v = 0; for (let k = 0; k < n; k++) v = v * 256 + bytes[i++]; return v;
  };
  const item = (): unknown => {
    const b = bytes[i++], major = b >> 5, info = b & 31, n = len(info);
    if (major === 0) return n;
    if (major === 2) { const v = bytes.slice(i, i + n); i += n; return v; }
    if (major === 3) { const v = new TextDecoder().decode(bytes.slice(i, i + n)); i += n; return v; }
    if (major === 5) { const o: Record<string, unknown> = {}; for (let k = 0; k < n; k++) { const key = item() as string; o[key] = item(); } return o; }
    throw new Error('unexpected CBOR item');
  };
  const v = item() as Record<string, unknown>;
  if (!v || typeof v.type !== 'string' || !(v.hash instanceof Uint8Array) || v.hash.length !== 32 || v.version !== 1) throw new Error('not an MGATE anchor');
  return { type: v.type, hashHex: toHex(v.hash) };
}

async function invoke(c: ConcordiumGRPCClient, at: { index: number; subindex: number }, method: string, param: Uint8Array): Promise<Uint8Array> {
  const r = await retry(() => c.invokeContract({
    contract: ContractAddress.create(at.index, at.subindex), method: ReceiveName.fromString(method), parameter: Parameter.fromBuffer(param.buffer.slice(param.byteOffset, param.byteOffset + param.byteLength) as ArrayBuffer),
  }));
  if (r.tag !== 'success' || !r.returnValue) throw new Error(`${method} was refused by the contract`);
  return new Uint8Array(ReturnValue.toBuffer(r.returnValue));
}

/** CIS-2 style balanceOf on the Agent Registry: [count u16][token id: len u8 + u64 LE][Account tag 0 + 32 bytes]. */
export async function registryOwns(c: ConcordiumGRPCClient, owner: string, tokenId: string): Promise<boolean> {
  const addr = AccountAddress.fromBase58(owner).decodedAddress;
  const p = new Uint8Array([1, 0, 8, ...u64le(BigInt(tokenId)), 0, ...addr]);
  const out = await invoke(c, REGISTRY, 'CIS-8004.balanceOf', p);
  if (out.length < 3 || out[0] + out[1] * 256 !== 1) throw new Error('unexpected balanceOf answer');
  return out[2] >= 1; // ULEB128: any non-zero first byte is a balance of at least 1
}

async function checkTx(c: ConcordiumGRPCClient, e: Expect): Promise<CheckResult> {
  try {
    const st = await retry(() => c.getBlockItemStatus(TransactionHash.fromHexString(e.tx))) as any;
    if (st.status !== 'finalized') return { label: e.label, ok: false, detail: `not finalized (${st.status})`, link: txLink(e.tx) };
    const s = st.outcome.summary;
    const kind = String(s.transactionType ?? s.type ?? '');
    const okType = e.type === 'transfer' ? /^transfer/.test(kind) : kind === e.type;
    const sender = b58(s.sender);
    const okSender = !e.sender || sender === e.sender;
    let anchorTxt = '', okAnchor = true;
    if (e.anchor) {
      try {
        const a = decodeAnchorType(fromHex(String(s.dataRegistered.data)));
        okAnchor = a.type === e.anchor; anchorTxt = ` · ${a.type} ${a.hashHex.slice(0, 12)}…`;
      } catch { okAnchor = false; anchorTxt = ' · anchor not decodable'; }
    }
    const sponsorAddr = b58(s.sponsor?.sponsor ?? s.sponsorDetails?.sponsor);
    const sponsor = sponsorAddr ? ` · fee paid by ${short(sponsorAddr)} (sponsored)` : '';
    const okSponsor = !e.sponsor || sponsorAddr === e.sponsor;
    let okToken = true, tokenTxt = '';
    if (e.token) {
      const ev = (s.events ?? []).find((x: any) => x.tag === 'TokenTransfer' && String(x.tokenId) === e.token!.id);
      const to = ev ? b58(ev.to?.address) : '';
      const amount = ev ? String(ev.amount?.value ?? '') : '';
      // With a sponsor, the sender's own cost is zero: the agent wallet needs no CCD.
      okToken = !!ev && to === e.token.to && amount === e.token.amount && String(s.cost ?? '0') === '0';
      tokenTxt = ev ? ` · ${Number(amount) / 10 ** Number(ev.amount?.decimals ?? 6)} ${e.token.id} to ${short(to)} · sender paid ${Number(s.cost ?? 0) / 1e6} CCD` : ' · no token transfer';
    }
    return { label: e.label, ok: okType && okSender && okAnchor && okSponsor && okToken,
      detail: `${kind || 'unknown'} from ${sender ? short(sender) : '?'}${sponsor}${anchorTxt}${tokenTxt}`, link: txLink(e.tx) };
  } catch (err) { return { label: e.label, ok: false, detail: String((err as Error).message).slice(0, 120), link: txLink(e.tx) }; }
}

async function bondChecks(c: ConcordiumGRPCClient): Promise<CheckResult[]> {
  const out: CheckResult[] = [];
  try {
    const info = await retry(() => c.getInstanceInfo(ContractAddress.create(BOND.index, BOND.subindex)));
    const mod = String(info.sourceModule);
    out.push({ label: `Bond contract <${BOND.index},${BOND.subindex}> runs the published module`, ok: mod === BOND_MODULE,
      detail: `module ${mod.slice(0, 12)}… · source: contracts/dist/mgate-bond-0.1.0.tar (check: cargo concordium verify-build --module contracts/dist/mgate_bond.wasm.v1)`,
      link: `https://ccdexplorer.io/testnet/module/${mod}` });
    const cfg = new DataView((await invoke(c, BOND, 'mgate_bond.view_config', new Uint8Array())).buffer);
    const reg = `${cfg.getBigUint64(0, true)},${cfg.getBigUint64(8, true)}`;
    out.push({ label: 'Bond contract asks the Agent Registry <12802,0> who owns an agent', ok: reg === `${REGISTRY.index},${REGISTRY.subindex}`,
      detail: `registry <${reg}> · grace ${cfg.getBigUint64(16, true)} s · ${cfg.getBigUint64(24, true)} bonds so far` });
    const a = new DataView((await invoke(c, BOND, 'mgate_bond.view_agent', new Uint8Array([8, ...u64le(1505)]))).buffer);
    out.push({ label: 'Agent #1505\'s record across all customers, read from the bond contract', ok: true,
      detail: `${a.getUint32(0, true)} bonds · ${a.getUint32(4, true)} customers · ${a.getUint32(8, true)} actions (${a.getUint32(12, true)} healthy, ${a.getUint32(16, true)} failed) · ${Number(a.getBigUint64(28, true)) / 1e6} CCD paid to customers` });
  } catch (e) { out.push({ label: 'Bond contract', ok: false, detail: String((e as Error).message).slice(0, 160) }); }
  return out;
}

/**
 * Runs every check. `onResult(i, r)` is called as each one finishes (index in the final order), so a page can fill
 * its list as answers arrive. Transactions are read a few at a time to stay polite to the public node.
 */
export async function checkEvidence(c: ConcordiumGRPCClient, onResult?: (i: number, r: CheckResult) => void): Promise<CheckResult[]> {
  const results: CheckResult[] = new Array(CHECK_COUNT);
  const put = (i: number, r: CheckResult) => { results[i] = r; onResult?.(i, r); };
  const jobs: Array<() => Promise<void>> = [];
  ['1505', '1558'].forEach((t, i) => jobs.push(async () => {
    const label = `L1 company A owns agent #${t} in the Agent Registry <12802,0>`;
    try { put(i, { label, ok: await registryOwns(c, COMPANY_A, t), detail: `balanceOf(${short(COMPANY_A)}, #${t})` }); }
    catch (e) { put(i, { label, ok: false, detail: String((e as Error).message).slice(0, 120) }); }
  }));
  EVIDENCE.forEach((e, k) => jobs.push(async () => put(2 + k, await checkTx(c, e))));
  jobs.push(async () => (await bondChecks(c)).forEach((r, k) => put(2 + EVIDENCE.length + k, r)));
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (next < jobs.length) await jobs[next++](); }));
  return results.filter(Boolean);
}
