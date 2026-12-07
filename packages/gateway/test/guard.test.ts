// Guards of the public drill: the visitor's address, rate limits with bounded memory, the in-flight cap, and which
// approval paths are passed through to the gateway. See docs/security/threat-model.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clientIp, RateLimiter, InFlight, isPublicApprovalPath, Banlist, inviteCode, inviteMatches } from '../src/guard.js';

test('clientIp: behind Heroku, the last X-Forwarded-For entry counts and a client-sent CF-Connecting-IP is ignored', () => {
  // Heroku appends the address it saw; the client made up the first entry and the Cloudflare header.
  const h = { 'x-forwarded-for': '1.1.1.1, 203.0.113.7', 'cf-connecting-ip': '9.9.9.9' };
  assert.equal(clientIp(h, '10.1.2.3', false), '203.0.113.7');
  // Behind a Cloudflare tunnel (MGATE_TRUST_CF_IP=1) Cloudflare sets the header itself.
  assert.equal(clientIp(h, '127.0.0.1', true), '9.9.9.9');
  // No proxy: the socket address.
  assert.equal(clientIp({}, '127.0.0.1', false), '127.0.0.1');
});

test('RateLimiter: a window per key, the wait until the next allowed hit, and bounded memory', () => {
  const r = new RateLimiter(3);
  const t0 = 1_000_000;
  for (let i = 0; i < 4; i++) assert.equal(r.take('run:a', 4, 3_600_000, t0 + i).ok, true);
  const no = r.take('run:a', 4, 3_600_000, t0 + 10);
  assert.equal(no.ok, false);
  assert.equal(!no.ok && no.retryAfterSeconds, 3600);
  assert.equal(r.take('run:b', 4, 3_600_000, t0).ok, true, 'another visitor is not affected');
  assert.equal(r.take('run:a', 4, 3_600_000, t0 + 3_600_000).ok, true, 'the window slides');
  // Many addresses: the map never holds more than maxKeys; the least recently used go first.
  for (let i = 0; i < 100; i++) r.take('k' + i, 1, 60_000, t0);
  assert.equal(r.size, 3);
  r.prune(60_000, t0 + 60_000);
  assert.equal(r.size, 0);
});

test('InFlight: past the ceiling new requests are turned away; release is idempotent', () => {
  const f = new InFlight(2);
  const a = f.enter()!, b = f.enter()!;
  assert.equal(f.enter(), undefined);
  a(); a();
  assert.equal(f.count, 1);
  assert.ok(f.enter());
  b();
});

test('isPublicApprovalPath: only the approval page, its data and a proof pass; TEAM DEMO and reject do not', () => {
  assert.ok(isPublicApprovalPath('GET', '/approve.js'));
  assert.ok(isPublicApprovalPath('GET', '/approvals/ap_0123456789abcdef'));
  assert.ok(isPublicApprovalPath('GET', '/approvals/ap_0123456789abcdef/data'));
  assert.ok(isPublicApprovalPath('POST', '/approvals/ap_0123456789abcdef/presentation'));
  assert.ok(!isPublicApprovalPath('POST', '/approvals/ap_0123456789abcdef/team-demo'), 'TEAM DEMO needs the run token');
  assert.ok(!isPublicApprovalPath('POST', '/approvals/ap_0123456789abcdef/reject'));
  assert.ok(!isPublicApprovalPath('GET', '/approvals/'));
  assert.ok(!isPublicApprovalPath('POST', '/approvals/ap_0123456789abcdef/data'));
  assert.ok(!isPublicApprovalPath('GET', '/approvals/../dashboard'));
});

test('Banlist: a visitor who keeps going past the limits is blocked, longer each time; others are not', () => {
  const b = new Banlist({ banAfterRefusalsPer10Min: 3, banAfterNotFoundPer10Min: 2, banAfterBadInvitesPerHour: 2, banMinutes: [15, 60, 1440] });
  const t0 = 5_000_000;
  for (let i = 0; i < 3; i++) assert.equal(b.strike('a', 'refused', t0 + i), undefined);
  assert.deepEqual(b.strike('a', 'refused', t0 + 3), { minutes: 15, reason: 'refused' });
  assert.equal(b.blocked('a', t0 + 4), 15 * 60);
  assert.equal(b.blocked('b', t0 + 4), undefined, 'another visitor is not blocked');
  // Expired, then caught again within 24 h: 60 minutes, then a day.
  const t1 = t0 + 15 * 60_000 + 10;
  assert.equal(b.blocked('a', t1), undefined);
  b.strike('a', 'not_found', t1); b.strike('a', 'not_found', t1);
  assert.deepEqual(b.strike('a', 'not_found', t1), { minutes: 60, reason: 'not_found' });
  const t2 = t1 + 60 * 60_000 + 10;
  b.strike('a', 'bad_invite', t2); b.strike('a', 'bad_invite', t2);
  assert.deepEqual(b.strike('a', 'bad_invite', t2), { minutes: 1440, reason: 'bad_invite' });
  assert.deepEqual(b.stats(t2), { activeBans: 1, bansLast24h: 3 });
  // A day after the last ban the slate is clean.
  b.prune(t2 + 2 * 86_400_000);
  assert.deepEqual(b.stats(t2 + 2 * 86_400_000), { activeBans: 0, bansLast24h: 0 });
});

test('invite code: derived from the secret, compared in constant time, wrong codes and types refused', () => {
  const code = inviteCode(Buffer.from('gateway key file contents'));
  assert.equal(code.length, 16);
  assert.equal(code, inviteCode(Buffer.from('gateway key file contents')), 'stable for the same secret');
  assert.notEqual(code, inviteCode(Buffer.from('another key')), 'a new key gives a new code');
  assert.ok(inviteMatches(code, code));
  assert.ok(!inviteMatches(code.slice(0, 15) + (code[15] === 'a' ? 'b' : 'a'), code));
  assert.ok(!inviteMatches(code + 'x', code));
  assert.ok(!inviteMatches(undefined, code));
  assert.ok(!inviteMatches(['x'], code));
});
