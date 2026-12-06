import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeAnchor } from '@mandate-gate/core';
import { decodeAnchorType, CHECK_COUNT } from '../src/evidence.js';

// The browser build decodes anchors without cbor-x: it must read exactly what the gateway writes.
test('the hand-written anchor decoder reads every anchor type the gateway writes', () => {
  const hash = new Uint8Array(32).map((_, i) => i * 7);
  const hex = [...hash].map((b) => b.toString(16).padStart(2, '0')).join('');
  for (const type of ['MGATE-WO', 'MGATE-WOREV', 'MGATE-PROV'] as const) assert.deepEqual(decodeAnchorType(encodeAnchor({ type, version: 1, hash })), { type, hashHex: hex });
  for (const seq of [0, 23, 24, 255, 256, 70000]) assert.equal(decodeAnchorType(encodeAnchor({ type: 'MGATE-AUD', version: 1, hash, seq })).type, 'MGATE-AUD');
  assert.throws(() => decodeAnchorType(new Uint8Array([0xa1, 0x61, 0x78, 0x01])));
  assert.equal(CHECK_COUNT, 20);
});
