// The drill's per-visitor limits key on the visitor's address: a header the client sends itself must not change it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clientIp } from '../src/drill.js';

test('clientIp: behind Heroku, the last X-Forwarded-For entry counts and a client-sent CF-Connecting-IP is ignored', () => {
  // Heroku appends the address it saw; the client made up the first entry and the Cloudflare header.
  const h = { 'x-forwarded-for': '1.1.1.1, 203.0.113.7', 'cf-connecting-ip': '9.9.9.9' };
  assert.equal(clientIp(h, '10.1.2.3', false), '203.0.113.7');
  // Behind a Cloudflare tunnel (MGATE_TRUST_CF_IP=1) Cloudflare sets the header itself.
  assert.equal(clientIp(h, '127.0.0.1', true), '9.9.9.9');
  // No proxy: the socket address.
  assert.equal(clientIp({}, '127.0.0.1', false), '127.0.0.1');
});
