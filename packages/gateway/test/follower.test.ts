// The issuer chain source: finds the blocks holding a trusted issuer's transactions by bisection on its nonce, instead
// of reading every block. Runs against a simulated chain (no network).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeAnchor, toHex } from '@mandate-gate/core';
import { MandateIndex, heightsWithTxs, issuerChainSourceFrom, type IssuerSourceClient } from '../src/mandates.js';

const ISSUER = '3zKuq9cgzYgSs1cXE2ugGq3WkBNkPsAChj1fLSH8HhoQXoNL6s';
const OTHER = '2zmbEkwHcYCMz6369NicRQmu1bpxGS33KRM2PE4QAxUfQLWch8';
const WO = new Uint8Array(32).fill(7);

test('heightsWithTxs: finds exactly the blocks with a transaction, with a few reads per block', async () => {
  // Several transactions in one block, adjacent blocks, and the ends of the range.
  const txs = [1000n, 1000n, 1001n, 17_777n, 29_999n, 30_000n];
  const nonce = (h: bigint) => String(txs.filter((t) => t <= h).length);
  let reads = 0;
  const found = await heightsWithTxs(1000n, 30_000n, nonce(999n), nonce(30_000n), async (h) => { reads++; return nonce(h); });
  assert.deepEqual(found, [1000n, 1001n, 17_777n, 29_999n, 30_000n]);
  assert.ok(reads <= 5 * 2 * 15, `${reads} reads`);
  // Nothing sent in the range: no read at all.
  reads = 0;
  assert.deepEqual(await heightsWithTxs(2000n, 17_000n, nonce(1999n), nonce(17_000n), async (h) => { reads++; return nonce(h); }), []);
  assert.equal(reads, 0);
});

/** A simulated chain: registerData transactions at given heights, by sender. */
function chain(txs: { height: bigint; sender: string; type: 'MGATE-WO' | 'MGATE-WOREV' }[], tip: { h: bigint }) {
  const calls = { status: 0, accountInfo: 0, blocksAt: 0, events: 0 };
  const heightOf = (hash: unknown) => BigInt(String(hash).slice(1));
  const client: IssuerSourceClient = {
    async getConsensusStatus() { calls.status++; return { lastFinalizedBlockHeight: tip.h, lastFinalizedBlock: 'h' + tip.h }; },
    async getBlocksAtHeight(h) { calls.blocksAt++; return [{ toString: () => 'h' + h }]; },
    async getAccountInfo(account, block) {
      calls.accountInfo++;
      const at = heightOf(block);
      return { accountNonce: { value: BigInt(txs.filter((t) => t.sender === account && t.height <= at).length) } };
    },
    async *getBlockTransactionEvents(block) {
      calls.events++;
      for (const [i, t] of txs.entries()) if (t.height === heightOf(block)) {
        yield { transactionType: 'registerData', sender: { address: t.sender }, hash: { toString: () => `tx${i}` },
          dataRegistered: { data: toHex(encodeAnchor({ type: t.type, version: 1, hash: WO })) } };
      }
    },
  };
  return { client, calls };
}

test('issuer source: after a long gap, a revocation is seen at once, reading only the issuer\'s blocks', async () => {
  const tip = { h: 30_000n };
  const { client, calls } = chain([
    { height: 100n, sender: ISSUER, type: 'MGATE-WO' },
    { height: 200n, sender: OTHER, type: 'MGATE-WOREV' }, // not a trusted issuer: ignored, and its block is never read
    { height: 25_000n, sender: ISSUER, type: 'MGATE-WOREV' },
  ], tip);
  const index = new MandateIndex(new Set([ISSUER]), 30);
  const blocks = issuerChainSourceFrom(client, [ISSUER], (a) => a, 0).blocks(50n)[Symbol.asyncIterator]();
  const seen: bigint[] = [];
  for (;;) {
    const b = (await blocks.next()).value!;
    if ('heartbeat' in b) { index.heartbeat(b.height); break; }
    seen.push(b.height); index.ingest(b);
  }
  assert.deepEqual(seen, [100n, 25_000n]);
  assert.equal(calls.events, 2);
  assert.equal(index.lastHeight, 30_000n);
  assert.equal(index.status(toHex(WO), ISSUER).status, 'revoked');
  const reads = calls.status + calls.accountInfo + calls.blocksAt + calls.events;
  assert.ok(reads < 80, `${reads} node reads for 30,000 blocks`);

  // At the tip: a new block from the issuer is found on the next poll; quiet polls cost two reads.
  tip.h = 30_010n;
  const before = calls.accountInfo + calls.status;
  assert.ok('heartbeat' in (await blocks.next()).value!);
  assert.equal(calls.accountInfo + calls.status - before, 2);
});

test('issuer source: a work order issued while the gateway was down is found', async () => {
  const tip = { h: 5_000n };
  const { client } = chain([{ height: 4_321n, sender: ISSUER, type: 'MGATE-WO' }], tip);
  const index = new MandateIndex(new Set([ISSUER]), 30);
  const blocks = issuerChainSourceFrom(client, [ISSUER], (a) => a, 0).blocks(4_000n)[Symbol.asyncIterator]();
  for (;;) {
    const b = (await blocks.next()).value!;
    if ('heartbeat' in b) { index.heartbeat(b.height); break; }
    index.ingest(b);
  }
  assert.equal(index.status(toHex(WO), ISSUER).status, 'active');
});
