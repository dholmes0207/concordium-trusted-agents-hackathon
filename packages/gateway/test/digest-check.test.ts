import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { approvalDigest, canonicalJson, paramsHash, type ApprovalSubject } from '@mandate-gate/core';
import { checkApprovalDigest, jcs, sha256Hex, resourceIdOf } from '../web/digest-check.js';

// The approval page's own check ("what you see is what you sign") must agree with the gateway's digest exactly.
const params = { service: 'payments', version: 'v2.2.1' };
const subject: ApprovalSubject = {
  audience: 'mgate:customer-b', agentTokenId: '1505', workOrderHash: 'ab'.repeat(32), requestHash: 'cd'.repeat(32),
  action: 'deploy.prod', resource: 'svc:payments', paramsHash: paramsHash(params), nonce: randomBytes(32).toString('hex'),
  expiresAt: 1_800_000_000,
};
const request = { type: 'ConcordiumVerificationRequestV1', context: { given: [{ label: 'Nonce', context: 'x' }, { label: 'ResourceID', context: approvalDigest(subject) }] } };

test('browser SHA-256 and canonical JSON match Node and the core library', () => {
  for (const s of ['', 'abc', 'x'.repeat(1000), 'Tiếng Việt ✓ 🛡']) assert.equal(sha256Hex(s), createHash('sha256').update(s).digest('hex'));
  const obj = { b: [1, 'a', { z: null, a: true }], a: 'é', A: -3, n: 0 };
  assert.equal(jcs(obj), canonicalJson(obj));
});

test('the page accepts a request whose ResourceID is the digest of what it shows', () => {
  const r = checkApprovalDigest(subject as never, params, request);
  assert.deepEqual(r, { ok: true, digest: approvalDigest(subject) });
  assert.equal(resourceIdOf(request), approvalDigest(subject));
});

test('the page refuses a shown version, service or agent that differs from what was anchored', () => {
  assert.deepEqual(checkApprovalDigest(subject as never, { ...params, version: 'v9.9.9' }, request), { ok: false, why: 'params' });
  const other = { ...subject, agentTokenId: '1558' };
  assert.equal(checkApprovalDigest(other as never, params, request).ok, false);
  const otherAction = { ...subject, action: 'data.delete' };
  assert.equal((checkApprovalDigest(otherAction as never, params, request) as { why: string }).why, 'digest');
  assert.equal((checkApprovalDigest(subject as never, params, { context: {} }) as { why: string }).why, 'request');
});
