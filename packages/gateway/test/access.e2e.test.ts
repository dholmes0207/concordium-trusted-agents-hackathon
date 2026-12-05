import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Server } from 'node:http';
import { startMockOps } from '@mandate-gate/mock-ops';
import { Gateway } from '../src/gateway.js';
import { AccessControl, ROLE_PERMISSIONS, hashPassword, verifyPassword } from '../src/access.js';

// Sign-in and roles on the real gateway routes (no chain needed).
const OPS_PORT = 17461, GW_PORT = 17460, BASE = `http://127.0.0.1:${GW_PORT}`;
let ops: Server, gw: Server, gateway: Gateway, dataDir: string;
const WO = 'a'.repeat(64);

type Jar = { cookie?: string; csrf?: string };
async function req(path: string, jar: Jar = {}, init: { method?: string; body?: unknown; csrf?: boolean } = {}) {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (jar.cookie) headers.cookie = jar.cookie;
  if (init.csrf !== false && jar.csrf && init.method && init.method !== 'GET') headers['x-csrf-token'] = jar.csrf;
  const r = await fetch(BASE + path, { method: init.method ?? 'GET', headers, body: init.body === undefined ? undefined : JSON.stringify(init.body), redirect: 'manual' });
  const text = await r.text();
  let json: any = null; try { json = JSON.parse(text); } catch { /* html */ }
  return { status: r.status, json, text, headers: r.headers };
}
async function login(username: string, password: string): Promise<Jar & { status: number; json: any; setCookie: string | null }> {
  const r = await req('/auth/login', {}, { method: 'POST', body: { username, password } });
  const setCookie = r.headers.get('set-cookie');
  return { status: r.status, json: r.json, setCookie, cookie: setCookie?.split(';')[0], csrf: r.json?.csrf };
}
const accessRecords = () => readFileSync(join(dataDir, 'audit.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((r) => r.kind === 'access');

let adminPassword = '';
before(async () => {
  ops = await startMockOps(OPS_PORT);
  dataDir = mkdtempSync(join(tmpdir(), 'mgate-access-'));
  gateway = new Gateway({ audience: 'mgate:customer-b', mockOpsUrl: `http://127.0.0.1:${OPS_PORT}`, dataDir, trustedAgents: [], access: { enabled: true } });
  const boot = gateway.access!.bootstrap()!;
  adminPassword = /password: (\S+)/.exec(readFileSync(boot.file, 'utf8'))![1];
  gw = await gateway.listen(GW_PORT);
});
after(() => { gw.close(); ops.close(); });

test('passwords are scrypt hashes; the first owner is created once, in a file only its owner can read', () => {
  const h = hashPassword('correct horse battery');
  assert.match(h, /^scrypt\$16384\$8\$1\$/);
  assert.equal(verifyPassword('correct horse battery', h), true);
  assert.equal(verifyPassword('wrong', h), false);
  assert.equal(statSync(join(dataDir, 'initial-admin.txt')).mode & 0o777, 0o600);
  assert.equal(statSync(join(dataDir, 'users.json')).mode & 0o777, 0o600);
  assert.equal(gateway.access!.bootstrap(), null);
  assert.ok(!readFileSync(join(dataDir, 'users.json'), 'utf8').includes(adminPassword));
});

test('without a session: pages redirect to sign-in, the API answers 401, the agent path is untouched', async () => {
  const page = await req('/dashboard');
  assert.equal(page.status, 302);
  assert.match(page.headers.get('location')!, /^\/login\?next=/);
  assert.equal((await req('/dashboard/state')).status, 401);
  assert.equal((await req('/dashboard/suspend', {}, { method: 'POST', body: { workOrderHash: WO } })).status, 401);
  assert.equal((await req('/agent/health')).status, 401);
  assert.equal((await req('/dashboard/users')).status, 401);
  assert.equal((await req('/login')).status, 200);
  assert.equal((await req('/mcp')).status, 405); // agents authenticate by signature, not by session
});

test('sign-in sets an HttpOnly SameSite=Strict cookie; wrong passwords are refused and recorded', async () => {
  const bad = await login('admin', 'not-the-password');
  assert.equal(bad.status, 401);
  assert.equal(bad.setCookie, null);
  const ok = await login('admin', adminPassword);
  assert.equal(ok.status, 200);
  assert.match(ok.setCookie!, /HttpOnly/); assert.match(ok.setCookie!, /SameSite=Strict/); assert.match(ok.setCookie!, /Path=\//);
  assert.equal(ok.json.mustChangePassword, true);
  const me = await req('/auth/me', ok);
  assert.equal(me.json.user.role, 'owner');
  assert.equal(me.json.user.passwordHash, undefined);
  assert.deepEqual(me.json.permissions, [...ROLE_PERMISSIONS.owner]);
  const ev = accessRecords().map((r) => r.data.event);
  assert.ok(ev.includes('login_failed') && ev.includes('login'));
});

test('owner adds people; each role gets exactly its permissions, enforced on the server', async () => {
  const owner = await login('admin', adminPassword);
  const make = async (username: string, role: string) => {
    const r = await req('/dashboard/users', owner, { method: 'POST', body: { username, name: username, role } });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.user.mustChangePassword, true);
    return login(username, r.json.password);
  };
  const viewer = await make('vy', 'viewer');
  const approver = await make('an', 'approver');
  const dev = await make('dung', 'developer');
  const auditor = await make('kiem', 'auditor');

  // Viewer: sees the overview, nothing else.
  assert.equal((await req('/dashboard/state', viewer)).status, 200);
  assert.equal((await req('/dashboard/state', viewer)).json.errors, null);
  assert.equal((await req('/dashboard/suspend', viewer, { method: 'POST', body: { workOrderHash: WO } })).status, 403);
  assert.equal((await req('/dashboard/errors', viewer)).status, 403);
  assert.equal((await req('/dashboard/users', viewer)).status, 403);
  assert.equal((await req('/agent/health', viewer)).status, 403);
  // Auditor: read-only too.
  assert.equal((await req('/dashboard/suspend', auditor, { method: 'POST', body: { workOrderHash: WO } })).status, 403);
  // Developer: error log and console path, but no kill switch.
  assert.equal((await req('/dashboard/errors', dev)).status, 200);
  assert.notEqual((await req('/agent/health', dev)).status, 403); // passes the access check (404: no console configured here)
  assert.equal((await req('/dashboard/suspend', dev, { method: 'POST', body: { workOrderHash: WO } })).status, 403);
  // Approver: kill switch, and only with the session's CSRF token.
  assert.equal((await req('/dashboard/suspend', approver, { method: 'POST', body: { workOrderHash: WO }, csrf: false })).status, 403);
  const stop = await req('/dashboard/suspend', approver, { method: 'POST', body: { workOrderHash: WO } });
  assert.equal(stop.status, 200);
  assert.equal(stop.json.ok, true);
  const rev = readFileSync(join(dataDir, 'audit.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((r) => r.kind === 'revocation').at(-1);
  assert.equal(rev.data.actor, 'an');
  assert.equal(rev.data.actorRole, 'approver');
  // Refusals are recorded with who and what was missing.
  const forbidden = accessRecords().filter((r) => r.data.event === 'forbidden');
  assert.ok(forbidden.some((r) => r.data.actor === 'vy' && r.data.detail.need === 'agents.stop'));
});

test('owner changes roles, disables people (their sessions end), and cannot lock the team out', async () => {
  const owner = await login('admin', adminPassword);
  const list = (await req('/dashboard/users', owner)).json.users as Array<{ id: string; username: string }>;
  const id = (u: string) => list.find((x) => x.username === u)!.id;
  const made = await req('/dashboard/users', owner, { method: 'POST', body: { username: 'temp.user', name: 'Temp', role: 'viewer' } });
  const temp = await login('temp.user', made.json.password);
  assert.equal((await req('/auth/me', temp)).status, 200);
  assert.equal((await req('/dashboard/users/' + made.json.user.id, owner, { method: 'POST', body: { role: 'auditor' } })).json.user.role, 'auditor');
  assert.equal((await req('/dashboard/users/' + made.json.user.id, owner, { method: 'POST', body: { disabled: true } })).status, 200);
  assert.equal((await req('/auth/me', temp)).status, 401);
  assert.equal((await login('temp.user', made.json.password)).status, 401);
  // The only owner cannot be demoted or disabled, and nobody disables themselves.
  assert.equal((await req('/dashboard/users/' + id('admin'), owner, { method: 'POST', body: { role: 'viewer' } })).status, 400);
  assert.equal((await req('/dashboard/users/' + id('admin'), owner, { method: 'POST', body: { disabled: true } })).status, 400);
  // Bad input is refused.
  assert.equal((await req('/dashboard/users', owner, { method: 'POST', body: { username: 'Bad Name!', role: 'viewer' } })).status, 400);
  assert.equal((await req('/dashboard/users', owner, { method: 'POST', body: { username: 'x.y', role: 'superuser' } })).status, 400);
  const ev = accessRecords().map((r) => r.data.event);
  for (const e of ['user_created', 'role_changed', 'user_disabled']) assert.ok(ev.includes(e), e);
});

test('people change their own password; a reset gives a new one-time password and ends old sessions', async () => {
  const owner = await login('admin', adminPassword);
  const made = await req('/dashboard/users', owner, { method: 'POST', body: { username: 'linh', name: 'Linh', role: 'developer' } });
  const s1 = await login('linh', made.json.password);
  assert.equal((await req('/auth/password', s1, { method: 'POST', body: { current: 'wrong', next: 'a-new-password-1' } })).status, 400);
  assert.equal((await req('/auth/password', s1, { method: 'POST', body: { current: made.json.password, next: 'short' } })).status, 400);
  assert.equal((await req('/auth/password', s1, { method: 'POST', body: { current: made.json.password, next: 'a-new-password-1' }, csrf: false })).status, 403);
  assert.equal((await req('/auth/password', s1, { method: 'POST', body: { current: made.json.password, next: 'a-new-password-1' } })).status, 200);
  const s2 = await login('linh', 'a-new-password-1');
  assert.equal(s2.json.mustChangePassword, false);
  const reset = await req('/dashboard/users/' + made.json.user.id, owner, { method: 'POST', body: { resetPassword: true } });
  assert.ok(reset.json.password);
  assert.equal((await req('/auth/me', s2)).status, 401);
  assert.equal((await login('linh', 'a-new-password-1')).status, 401);
  assert.equal((await login('linh', reset.json.password)).json.mustChangePassword, true);
});

test('sign-out ends the session; repeated wrong passwords lock the account for a while', async () => {
  const owner = await login('admin', adminPassword);
  await req('/auth/logout', owner, { method: 'POST' });
  assert.equal((await req('/auth/me', owner)).status, 401);
  for (let i = 0; i < 5; i++) assert.equal((await login('vy', 'guess-' + i)).status, 401);
  const locked = await login('vy', 'guess-again');
  assert.equal(locked.status, 429);
  assert.ok(locked.json.retryAfterSeconds > 0);
  assert.ok(accessRecords().some((r) => r.data.event === 'login_locked'));
});

test('sessions expire', () => {
  let t = 1_000_000;
  const dir = mkdtempSync(join(tmpdir(), 'mgate-access-exp-'));
  const ac = new AccessControl({ enabled: true, sessionHours: 1 }, dir, () => t);
  const { password } = ac.addUser({ username: 'ex', name: 'Ex', role: 'viewer' }, 'test');
  const r = ac.login('ex', password, '1.2.3.4');
  assert.ok(r.ok);
  const fakeReq = { headers: { cookie: 'mg_session=' + (r.ok ? r.token : '') }, socket: {} } as never;
  assert.ok(ac.who(fakeReq));
  t += 3_600_001;
  assert.equal(ac.who(fakeReq), null);
});
