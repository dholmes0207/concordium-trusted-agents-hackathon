/* MandateGate public pages: read-only checks against Concordium testnet. No keys, no wallet. */
(() => {
  const RAW = 'https://raw.githubusercontent.com/dholmes0207/concordium-trusted-agents-hackathon/main/agent-card/';
  const TX = 'https://ccdexplorer.io/testnet/transaction/';
  const TRUSTED_REGISTRY = '12802,0';
  const AGENTS = {
    1505: { role: 'Lead DevOps agent', key: '0xA3198Ee065B9f633aa36030C34310836Bf37c650', badge: 'JyP9Y8gnY2peWyyQMsrAk', card: RAW + 'mandate-gate-devops-agent.json', txs: [
      ['Identity', 'Register agent', '105b018650e557f75b1ebd940be2c2f5a2594b84ff2f80c8bd0558b24991bb65', 'CIS-8004 register mints #1505 to company A'],
      ['Identity', 'Pin Agent Card', '50eb19421df3173f9b2664f754d8d7a522b1d2aeaae594f53a91b2f583b72eba', 'Card URL and SHA-256 on chain'],
      ['Identity', 'Bind signing key', 'd219aef839d039136d67160d0053b83c90b7b86fb46c850f3f20fdbea39dd72a', 'CIS-8 binds the EVM key to company A'],
      ['Bond', 'Create bond contract', '0db6e2ac7c06cbe1cd1826a31d202df3751f6a31dd4b54dc6540e33f83c8238a', '<13261,0>, bound to the Agent Registry'],
      ['Bond', 'Post a bond', '57db5873f645b377498a743f8804d284a93928e833707452b259686e2410f969', 'The contract checked company A owns #1505'],
      ['Bond', 'Release the bond', 'a5da908a6178783ef5d099d49758aedb841efd764d44bb3f2a4f965808badd4d', 'The rest returned to the provider'],
      ['Payment', 'Pay for a deploy in EUDemo (x402)', '0e4cec1ba0fadfea8834a9d94533f814c70be6d6714219652bc5fbcf1c84e62b', '0.5 EUDemo stablecoin for an approved deploy; the agent paid no CCD, the customer paid the fee']] },
    1558: { role: 'Payments watcher sub-agent', key: '0x7bd7Bbf443Fdd5360E0C0A170f2C62D0903e470C', badge: 'JyP9UJWGpyTLGwXtu4TKN', card: RAW + 'mandate-gate-payments-watcher.json', txs: [
      ['Identity', 'Register sub-agent', '86a49947b09dba549991ada0c2151422d8b9139cf68a4296e4ac0434aa831533', 'CIS-8004 register mints #1558 to company A'],
      ['Identity', 'Pin Agent Card', 'd4b97fa8aa29ed4975d44d9e84aebeac7552017358df8233a1c7d767860b89da', 'Card URL and SHA-256 on chain'],
      ['Identity', 'Bind signing key', '37121d6358a0c7b5deecdc271c281fd868cedef96d2a1fe006232241b435251c', 'Signs only under delegations from #1505']] },
  };
  const agentId = () => { const q = new URLSearchParams(location.search).get('agent'); return AGENTS[q] ? Number(q) : 1505; };
  const short = (s) => (s && s.length > 20 ? `${s.slice(0, 6)}…${s.slice(-4)}` : s || '—');

  // SHA-256: Web Crypto when available (https), otherwise a small pure-JS fallback.
  function sha256Fallback(bytes) {
    const K = new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
    const H = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
    const len = bytes.length, total = ((len + 9 + 63) >> 6) << 6;
    const m = new Uint8Array(total); m.set(bytes); m[len] = 0x80;
    const dv = new DataView(m.buffer); dv.setUint32(total - 4, len * 8 >>> 0); dv.setUint32(total - 8, Math.floor(len / 0x20000000));
    const w = new Uint32Array(64), r = (x, n) => (x >>> n) | (x << (32 - n));
    for (let o = 0; o < total; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
      for (let i = 16; i < 64; i++) {
        const s0 = r(w[i-15], 7) ^ r(w[i-15], 18) ^ (w[i-15] >>> 3), s1 = r(w[i-2], 17) ^ r(w[i-2], 19) ^ (w[i-2] >>> 10);
        w[i] = (w[i-16] + s0 + w[i-7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
        const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
    }
    return [...H].map((x) => x.toString(16).padStart(8, '0')).join('');
  }
  async function sha256Hex(buf) {
    if (globalThis.crypto?.subtle) {
      const d = await crypto.subtle.digest('SHA-256', buf);
      return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    return sha256Fallback(new Uint8Array(buf));
  }
  async function getJson(url) {
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  }

  /** The six identity checks, run in the browser against the Agent Registry indexer, the badge API and the card itself. */
  // Works for any agent in the registry: our two are known in advance, any other is looked up in the indexer first.
  async function runChecks(tokenId) {
    tokenId = String(tokenId).replace(/^#/, '').trim();
    const A = AGENTS[tokenId] || {};
    const INDEXER = `https://agent-registry-indexer.concordium.com/agents/${tokenId}?network=testnet`;
    let rec = null, cardBuf = null, card = null, badge = null;
    const r1 = await Promise.allSettled([getJson(INDEXER)]).then((x) => x[0]);
    if (r1.status === 'fulfilled') rec = r1.value.agent || r1.value;
    const cardUrl = A.card || rec?.agent_uri || '';
    const badgeRef = A.badge || rec?.owner_account || '';
    const [r2, r3] = await Promise.allSettled([
      cardUrl ? fetch(cardUrl, { cache: 'no-store' }).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }) : Promise.reject(new Error('no card url')),
      badgeRef ? getJson(`https://agent-registry-mcp.concordium.com/v1/check-badge/${badgeRef}?network=testnet`) : Promise.reject(new Error('no badge')),
    ]);
    if (r2.status === 'fulfilled') { cardBuf = r2.value; try { card = JSON.parse(new TextDecoder().decode(cardBuf)); } catch { card = null; } }
    if (r3.status === 'fulfilled') {
      const list = r3.value.agents || [r3.value];
      badge = list.find((b) => String(b.token_id ?? b.tokenId ?? b.agent_id ?? '') === tokenId) || list[0];
    }

    const ext = card?.capabilities?.extensions?.find((e) => String(e.uri || '').includes('concordium-badge'));
    const cardOwner = String(ext?.params?.owner?.account || '').split(':').pop();
    const localSha = cardBuf ? await sha256Hex(cardBuf) : null;
    const chainSha = String(rec?.metadata_hash_hex || '').toLowerCase();
    const cis8004 = String(ext?.params?.contracts?.cis8004 || '').split(':').pop().replace('.', ',');
    const checks = [
      { title: 'Trusted registry', source: 'card + badge API',
        state: cis8004 === TRUSTED_REGISTRY && badge?.checks?.contracts_match ? 'ok' : 'bad',
        detail: cis8004 ? `The badge points to the Concordium testnet registry <${cis8004}>.` : 'No registry in the card.' },
      { title: 'Active', source: 'indexer',
        state: rec?.status === 'Active' ? 'ok' : 'bad', detail: rec ? `On-chain status: ${rec.status}.` : 'Agent record not reachable.' },
      { title: 'Same URL', source: 'indexer + card',
        state: rec?.agent_uri && rec.agent_uri === cardUrl ? 'ok' : 'bad', detail: rec ? 'The URI on chain is the card this page fetched.' : '—' },
      { title: 'Same bytes', source: 'computed here',
        state: localSha && localSha === chainSha ? 'ok' : 'bad',
        detail: localSha ? `SHA-256 of the card ${short(localSha)} ${localSha === chainSha ? '=' : '≠'} on-chain hash ${short(chainSha)}.` : 'Card not reachable.' },
      { title: 'Same owner', source: 'indexer + card',
        state: cardOwner && cardOwner === rec?.owner_account ? 'ok' : 'bad',
        detail: rec ? `Card owner ${short(cardOwner)} ${cardOwner === rec.owner_account ? '=' : '≠'} on-chain owner ${short(rec.owner_account)}.` : '—' },
      { title: 'Concordium badge check', source: 'badge API',
        state: badge?.badge_valid ? 'ok' : 'bad',
        detail: badge ? (badge.badge_valid ? 'Concordium’s own badge check reports the badge as valid.' : `Issues: ${(badge.issues || []).join(', ') || 'unknown'}.`) : 'Badge API not reachable.' },
    ];
    const passed = checks.filter((c) => c.state === 'ok').length;
    return { checks, card, owner: rec?.owner_account || '', found: !!rec, cardUrl, passed, ok: passed === checks.length, at: new Date() };
  }

  // Minimal gRPC-web call to the node's InvokeInstance (read-only, no keys), with hand-rolled protobuf.
  const NODE = 'https://grpc.testnet.concordium.com:20000';
  const BOND = { index: 13261, subindex: 0 };
  const varint = (n) => { n = BigInt(n); const o = []; do { let b = Number(n & 0x7fn); n >>= 7n; if (n) b |= 0x80; o.push(b); } while (n); return o; };
  const fld = (no, bytes) => [...varint((no << 3) | 2), ...varint(bytes.length), ...bytes];
  const fvar = (no, v) => [...varint(no << 3), ...varint(v)];
  function readFields(buf) {
    const out = {}; let i = 0;
    const rv = () => { let r = 0n, s = 0n, b; do { b = buf[i++]; r |= BigInt(b & 0x7f) << s; s += 7n; } while (b & 0x80); return r; };
    while (i < buf.length) {
      const tag = Number(rv()), no = tag >> 3, wt = tag & 7;
      if (wt === 0) out[no] = rv();
      else if (wt === 2) { const n = Number(rv()); out[no] = buf.slice(i, i + n); i += n; }
      else if (wt === 1) i += 8; else if (wt === 5) i += 4; else break;
    }
    return out;
  }
  async function invoke(entrypoint, param) {
    const msg = [
      ...fld(1, fld(2, [])),                                             // block: last finalized
      ...fld(3, [...fvar(1, BOND.index), ...fvar(2, BOND.subindex)]),    // instance
      ...fld(4, []),                                                     // amount 0
      ...fld(5, fld(1, [...new TextEncoder().encode('mgate_bond.' + entrypoint)])), // entrypoint
      ...fld(6, fld(1, param)),                                          // parameter
      ...fld(7, fvar(1, 100000)),                                        // energy
    ];
    const body = new Uint8Array(5 + msg.length);
    new DataView(body.buffer).setUint32(1, msg.length); body.set(msg, 5);
    const r = await fetch(NODE + '/concordium.v2.Queries/InvokeInstance', {
      method: 'POST', headers: { 'content-type': 'application/grpc-web+proto', 'x-grpc-web': '1' }, body,
    });
    if (!r.ok) throw new Error('node HTTP ' + r.status);
    const buf = new Uint8Array(await r.arrayBuffer());
    if (buf.length < 5 || buf[0] !== 0) throw new Error('no answer from the node');
    const n = new DataView(buf.buffer, buf.byteOffset).getUint32(1);
    const res = readFields(buf.slice(5, 5 + n));
    if (!res[1]) throw new Error('the contract refused the query');
    const ok = readFields(res[1]);
    return ok[1];
  }
  async function bondRecord(tokenId) {
    const p = new Uint8Array(9); p[0] = 8; new DataView(p.buffer).setBigUint64(1, BigInt(tokenId), true);
    const [rec, cfg] = await Promise.all([invoke('view_agent', p), invoke('view_config', new Uint8Array())]);
    const a = new DataView(rec.buffer, rec.byteOffset), c = new DataView(cfg.buffer, cfg.byteOffset);
    return {
      bonds: a.getUint32(0, true), customers: a.getUint32(4, true), actions: a.getUint32(8, true),
      healthy: a.getUint32(12, true), failed: a.getUint32(16, true),
      bonded: Number(a.getBigUint64(20, true)) / 1e6, slashed: Number(a.getBigUint64(28, true)) / 1e6,
      registry: `${c.getBigUint64(0, true)},${c.getBigUint64(8, true)}`, graceSeconds: Number(c.getBigUint64(16, true)), totalBonds: Number(c.getBigUint64(24, true)),
    };
  }
  window.MG = { AGENTS, TX, agentId, short, runChecks, bondRecord };
})();
