// Checks a slice of MandateGate's audit log against Concordium testnet, in the browser (also runs in Node 20+).
// Nothing here trusts the gateway: every record hash is recomputed, the chain links are followed, the anchor bytes
// are rebuilt from the head hash, and the anchor transaction is read from a public node over gRPC-web.

/** RFC 8785 (JCS) canonical JSON for the values audit records hold (objects, arrays, strings, integers, booleans, null). */
export function canonicalJson(v) {
  if (v === null || typeof v === 'boolean' || typeof v === 'string') return JSON.stringify(v);
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new Error('number not allowed');
    return JSON.stringify(v);
  }
  if (Array.isArray(v)) return '[' + v.map((x) => (x === undefined ? 'null' : canonicalJson(x))).join(',') + ']';
  if (typeof v === 'object') {
    const keys = Object.keys(v).filter((k) => v[k] !== undefined).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJson(v[k])).join(',') + '}';
  }
  throw new Error('value cannot be canonicalized');
}

const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const fromHex = (h) => new Uint8Array(h.match(/../g).map((x) => parseInt(x, 16)));
const sha256Hex = async (text) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

/** Hash of one audit record, exactly as the gateway computes it (packages/core/src/audit.ts). */
export async function recordHash(rec) {
  const { hash: _h, ...rest } = rec;
  return sha256Hex('MGATE/v1/audit\n' + canonicalJson(rest));
}

/** The RegisterData payload of an MGATE-AUD anchor: CBOR map {hash, type, version, seq} (packages/core/src/anchor.ts). */
export function auditAnchorBytes(headHex, seq) {
  const text = (s) => { const b = new TextEncoder().encode(s); return [0x60 + b.length, ...b]; }; // short strings only
  const uint = (n) => (n < 24 ? [n] : n < 0x100 ? [0x18, n] : n < 0x10000 ? [0x19, n >> 8, n & 255]
    : [0x1a, (n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
  // cbor-x writes the map header with a 16-bit length (0xb9 0x0004), not the short form 0xa4.
  return new Uint8Array([0xb9, 0x00, 0x04, ...text('hash'), 0x58, 0x20, ...fromHex(headHex), ...text('type'), ...text('MGATE-AUD'),
    ...text('version'), 1, ...text('seq'), ...uint(seq)]);
}

const NODE = 'https://grpc.testnet.concordium.com:20000';
const contains = (hay, needle) => {
  outer: for (let i = 0; i + needle.length <= hay.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    return true;
  }
  return false;
};

/** GetBlockItemStatus over gRPC-web; returns the raw protobuf of the status (field 3 = finalized). */
export async function blockItemStatus(txHashHex, node = NODE) {
  const h = fromHex(txHashHex);
  const msg = new Uint8Array([0x0a, h.length, ...h]); // TransactionHash { bytes value = 1 }
  const body = new Uint8Array(5 + msg.length);
  new DataView(body.buffer).setUint32(1, msg.length); body.set(msg, 5);
  const r = await fetch(node + '/concordium.v2.Queries/GetBlockItemStatus', {
    method: 'POST', headers: { 'content-type': 'application/grpc-web+proto', 'x-grpc-web': '1' }, body,
  });
  if (!r.ok) throw new Error('node HTTP ' + r.status);
  const buf = new Uint8Array(await r.arrayBuffer());
  if (buf.length < 5 || buf[0] !== 0) throw new Error('no answer from the node');
  const n = new DataView(buf.buffer, buf.byteOffset).getUint32(1);
  return buf.slice(5, 5 + n);
}

/**
 * Verifies `records` (consecutive, ascending seq) and the anchor that covers the last one.
 * `anchor` = { seq, head, txHash }, where seq is the seq of the last record in `records`.
 * Returns { ok, steps: [{ ok, text }] }.
 */
export async function verifySlice(records, anchor, { node = NODE, fetchStatus = blockItemStatus } = {}) {
  const steps = [];
  const add = (ok, text) => { steps.push({ ok, text }); return ok; };
  let ok = true;
  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    const h = await recordHash(r);
    if (h !== r.hash) { ok = add(false, `record #${r.seq}: its hash does not match its content`); break; }
    if (i > 0 && (r.prev !== records[i - 1].hash || r.seq !== records[i - 1].seq + 1)) { ok = add(false, `record #${r.seq} does not follow #${records[i - 1].seq}`); break; }
  }
  if (ok) add(true, `${records.length} records recomputed in your browser: every hash matches and each one links to the one before`);
  const last = records[records.length - 1];
  if (ok && anchor) {
    if (anchor.seq !== last.seq || anchor.head !== last.hash) ok = add(false, `the anchor is for #${anchor.seq}, not for the last record #${last.seq}`);
    else add(true, `head of the log at #${last.seq} is ${last.hash.slice(0, 12)}…`);
    if (ok) {
      try {
        const raw = await fetchStatus(anchor.txHash, node);
        const finalized = raw[0] === 0x1a;
        const has = contains(raw, auditAnchorBytes(anchor.head, anchor.seq));
        ok = add(finalized && has, finalized
          ? (has ? `Concordium testnet: transaction ${anchor.txHash.slice(0, 10)}… is finalized and registers exactly this head (MGATE-AUD, seq ${anchor.seq})`
            : `transaction ${anchor.txHash.slice(0, 10)}… does not register this head`)
          : `transaction ${anchor.txHash.slice(0, 10)}… is not finalized`);
      } catch (e) { ok = add(false, 'could not read the anchor from the node: ' + e.message); }
    }
  } else if (ok) {
    add(false, 'not anchored on chain yet (the gateway anchors within a few minutes)'); ok = false;
  }
  return { ok, steps };
}
