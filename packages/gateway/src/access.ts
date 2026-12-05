/**
 * Who may use the customer's dashboard, and what each person may do there.
 *
 * - Users live in `<dataDir>/users.json` (mode 600): username, display name, role, scrypt password hash.
 * - Sign-in gives an opaque session token in an HttpOnly, SameSite=Strict cookie; only its SHA-256 is kept in memory.
 * - Every state-changing request also needs the session's CSRF token in the `x-csrf-token` header.
 * - Failed sign-ins are rate-limited: 5 per username and 20 per IP in 15 minutes; sessions expire.
 * - Permissions are checked on the server for every route; the page only hides what the server would refuse anyway.
 *
 * - Sign-in with Concordium ID (optional, per person): a person links their Concordium identity once while signed in;
 *   the proof reveals first name, last name and date of birth to this gateway, which keeps only a salted SHA-256 of
 *   them. Later a fresh proof with the same attributes signs them in, no password needed.
 *
 * The agent's own path (/mcp) is not affected: agents are authenticated by their signatures and work orders.
 */
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import type { IncomingMessage } from 'node:http';

export const ROLES = ['owner', 'approver', 'developer', 'auditor', 'viewer'] as const;
export type Role = (typeof ROLES)[number];
export const PERMISSIONS = ['dashboard.view', 'audit.read', 'errors.read', 'agents.stop', 'console.use', 'approvals.decide', 'providers.onboard', 'users.manage'] as const;
export type Permission = (typeof PERMISSIONS)[number];

/** The access matrix. Owner: everything. Viewer: the plain overview only. */
export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  owner: PERMISSIONS,
  approver: ['dashboard.view', 'audit.read', 'agents.stop', 'approvals.decide'],
  developer: ['dashboard.view', 'audit.read', 'errors.read', 'console.use'],
  auditor: ['dashboard.view', 'audit.read'],
  viewer: ['dashboard.view'],
};

export interface AccessConfig {
  /** Off by default: without it the dashboard is open to whoever can reach the gateway (local demo, tests). */
  enabled: boolean;
  sessionHours?: number;
  /** Mark cookies Secure. 'auto' (default): when the request arrived over https (or x-forwarded-proto says so). */
  secureCookies?: boolean | 'auto';
}

export interface User {
  id: string; username: string; name: string; role: Role; passwordHash: string;
  disabled: boolean; mustChangePassword: boolean; createdAt: string; createdBy: string; lastLoginAt: string | null;
  /** Concordium identity linked for sign-in: salted hash of first name, last name and date of birth (never the values). */
  idBinding?: { salt: string; hash: string; linkedAt: string; via: 'account' | 'identity'; issuer: string } | null;
}
export type PublicUser = Omit<User, 'passwordHash' | 'idBinding'> & { idLinked: boolean; idLinkedAt: string | null };
export interface Session { userId: string; csrf: string; expires: number; ip: string }
export interface AccessEvent { event: string; actor?: string; target?: string; ip?: string; detail?: Record<string, unknown> }

const USERNAME = /^[a-z0-9][a-z0-9._-]{1,31}$/;
const MIN_PASSWORD = 10;
const FAIL_WINDOW_MS = 15 * 60_000, MAX_FAILS_USER = 5, MAX_FAILS_IP = 20;
const COOKIE = 'mg_session';

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const key = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${salt.toString('base64')}$${key.toString('base64')}`;
}
export function verifyPassword(password: string, stored: string): boolean {
  const [alg, n, r, p, salt, key] = stored.split('$');
  if (alg !== 'scrypt' || !salt || !key) return false;
  const want = Buffer.from(key, 'base64');
  const got = scryptSync(password, Buffer.from(salt, 'base64'), want.length, { N: Number(n), r: Number(r), p: Number(p) });
  return got.length === want.length && timingSafeEqual(got, want);
}
/** A readable random password: 4 groups of 4 from an alphabet without look-alike characters (~80 bits). */
export function generatePassword(): string {
  const A = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const b = randomBytes(16);
  return [0, 1, 2, 3].map((g) => [0, 1, 2, 3].map((i) => A[b[g * 4 + i] % A.length]).join('')).join('-');
}
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const pub = ({ passwordHash: _h, idBinding, ...u }: User): PublicUser => ({ ...u, idLinked: !!idBinding, idLinkedAt: idBinding?.linkedAt ?? null });
/** The attributes a sign-in proof reveals, normalised (case, spaces, accents kept). */
export const ID_ATTRIBUTES = ['firstName', 'lastName', 'dob'] as const;
export function identityHash(revealed: Record<string, string>, salt: string): string {
  const parts = ID_ATTRIBUTES.map((k) => String(revealed[k] ?? '').trim().replace(/\s+/g, ' ').toUpperCase());
  if (parts.some((p) => !p)) throw new Error('the proof did not reveal first name, last name and date of birth');
  return createHash('sha256').update('MGATE/v1/login-id|' + salt + '|' + parts.join('|')).digest('hex');
}

export class AccessControl {
  private users: User[] = [];
  private sessions = new Map<string, Session>();
  private fails = new Map<string, number[]>();
  private readonly file: string;
  private readonly dummyHash = hashPassword(randomBytes(8).toString('hex'));
  onEvent: (e: AccessEvent) => void = () => undefined;

  constructor(readonly cfg: AccessConfig, private dataDir: string, private now: () => number = Date.now) {
    this.file = join(dataDir, 'users.json');
    if (existsSync(this.file)) this.users = JSON.parse(readFileSync(this.file, 'utf8')).users ?? [];
  }

  get enabled() { return this.cfg.enabled; }
  hasUsers() { return this.users.length > 0; }

  private save() {
    const tmp = this.file + '.tmp';
    writeFileSync(tmp, JSON.stringify({ v: 1, users: this.users }, null, 2), { mode: 0o600 });
    renameSync(tmp, this.file);
    try { chmodSync(this.file, 0o600); } catch { /* best effort */ }
  }

  /**
   * First start with no users: create the owner account `admin` with a random password, written once to
   * `<dataDir>/initial-admin.txt` (mode 600). The owner must change it at first sign-in.
   */
  bootstrap(): { file: string } | null {
    if (this.users.length) return null;
    const password = generatePassword();
    this.addUser({ username: 'admin', name: 'Administrator', role: 'owner' }, 'setup', password, true);
    const file = join(this.dataDir, 'initial-admin.txt');
    writeFileSync(file, `MandateGate first owner account\nusername: admin\npassword: ${password}\nChange it at first sign-in, then delete this file.\n`, { mode: 0o600 });
    return { file };
  }

  /* ---------- users ---------- */
  list(): PublicUser[] { return this.users.map(pub); }
  publicUser(u: User): PublicUser { return pub(u); }
  get(id: string) { return this.users.find((u) => u.id === id); }

  addUser(u: { username: string; name: string; role: Role }, by: string, password = generatePassword(), mustChange = true): { user: PublicUser; password: string } {
    const username = String(u.username ?? '').trim().toLowerCase();
    if (!USERNAME.test(username)) throw new Error('username: 2–32 characters, lowercase letters, digits, dot, dash or underscore');
    if (this.users.some((x) => x.username === username)) throw new Error('username already exists');
    if (!ROLES.includes(u.role)) throw new Error('unknown role');
    const name = String(u.name ?? '').trim().slice(0, 80) || username;
    if (password.length < MIN_PASSWORD) throw new Error(`password: at least ${MIN_PASSWORD} characters`);
    const user: User = { id: 'u_' + randomBytes(6).toString('hex'), username, name, role: u.role, passwordHash: hashPassword(password),
      disabled: false, mustChangePassword: mustChange, createdAt: new Date(this.now()).toISOString(), createdBy: by, lastLoginAt: null };
    this.users.push(user);
    this.save();
    this.onEvent({ event: 'user_created', actor: by, target: username, detail: { role: u.role } });
    return { user: pub(user), password };
  }

  /** Change role, enable/disable, or reset the password (a new random one, returned once). Owners cannot lock themselves out. */
  updateUser(id: string, change: { role?: Role; disabled?: boolean; resetPassword?: boolean; name?: string; unlinkId?: boolean }, by: User): { user: PublicUser; password?: string } {
    const u = this.get(id);
    if (!u) throw new Error('no such user');
    const owners = () => this.users.filter((x) => x.role === 'owner' && !x.disabled);
    if (change.role !== undefined) {
      if (!ROLES.includes(change.role)) throw new Error('unknown role');
      if (u.role === 'owner' && change.role !== 'owner' && owners().length === 1) throw new Error('keep at least one active owner');
    }
    if (change.disabled === true && u.role === 'owner' && owners().length === 1 && !u.disabled) throw new Error('keep at least one active owner');
    if (change.disabled === true && u.id === by.id) throw new Error('you cannot disable your own account');
    let password: string | undefined;
    if (change.role !== undefined && change.role !== u.role) { this.onEvent({ event: 'role_changed', actor: by.username, target: u.username, detail: { from: u.role, to: change.role } }); u.role = change.role; }
    if (change.disabled !== undefined && change.disabled !== u.disabled) {
      u.disabled = change.disabled;
      if (u.disabled) this.endSessionsOf(u.id);
      this.onEvent({ event: u.disabled ? 'user_disabled' : 'user_enabled', actor: by.username, target: u.username });
    }
    if (change.unlinkId) this.unlinkIdentity(u, by.username);
    if (change.name !== undefined) u.name = String(change.name).trim().slice(0, 80) || u.name;
    if (change.resetPassword) {
      password = generatePassword(); u.passwordHash = hashPassword(password); u.mustChangePassword = true;
      this.endSessionsOf(u.id);
      this.onEvent({ event: 'password_reset', actor: by.username, target: u.username });
    }
    this.save();
    return { user: pub(u), password };
  }

  changeOwnPassword(user: User, current: string, next: string) {
    if (!verifyPassword(current, user.passwordHash)) throw new Error('current password is wrong');
    if (next.length < MIN_PASSWORD) throw new Error(`password: at least ${MIN_PASSWORD} characters`);
    if (next === current) throw new Error('choose a different password');
    user.passwordHash = hashPassword(next); user.mustChangePassword = false;
    this.save();
    this.onEvent({ event: 'password_changed', actor: user.username, target: user.username });
  }

  /* ---------- sign-in and sessions ---------- */
  private recentFails(key: string) {
    const t = this.now();
    const list = (this.fails.get(key) ?? []).filter((x) => t - x < FAIL_WINDOW_MS);
    this.fails.set(key, list);
    return list;
  }

  login(username: string, password: string, ip: string):
    { ok: true; token: string; session: Session; user: User } | { ok: false; error: 'locked' | 'invalid'; retryAfterSeconds?: number } {
    const name = String(username ?? '').trim().toLowerCase();
    const keys = ['ip:' + ip, 'user:' + name];
    const locked = keys.map((k) => this.recentFails(k)).find((l, i) => l.length >= (i === 0 ? MAX_FAILS_IP : MAX_FAILS_USER));
    if (locked) {
      this.onEvent({ event: 'login_locked', target: name, ip });
      return { ok: false, error: 'locked', retryAfterSeconds: Math.ceil((locked[0] + FAIL_WINDOW_MS - this.now()) / 1000) };
    }
    const u = this.users.find((x) => x.username === name);
    // Always spend the same work, so a missing user cannot be told from a wrong password by timing.
    const good = verifyPassword(String(password ?? ''), u?.passwordHash ?? this.dummyHash) && !!u && !u.disabled;
    if (!good || !u) {
      for (const k of keys) this.recentFails(k).push(this.now());
      this.onEvent({ event: 'login_failed', target: name, ip });
      return { ok: false, error: 'invalid' };
    }
    for (const k of keys) this.fails.delete(k);
    return { ok: true, ...this.startSession(u, ip, 'password'), user: u };
  }

  private startSession(u: User, ip: string, method: 'password' | 'concordium-id') {
    const token = randomBytes(32).toString('base64url');
    const session: Session = { userId: u.id, csrf: randomBytes(24).toString('base64url'), expires: this.now() + (this.cfg.sessionHours ?? 8) * 3_600_000, ip };
    this.sessions.set(sha(token), session);
    u.lastLoginAt = new Date(this.now()).toISOString();
    this.save();
    this.onEvent({ event: 'login', actor: u.username, ip, detail: { role: u.role, method } });
    return { token, session };
  }

  /* ---------- Concordium ID ---------- */
  /** Links a verified Concordium identity to this user (replacing an earlier link). Refused if another person already has it. */
  linkIdentity(user: User, revealed: Record<string, string>, proof: { credentialType: 'account' | 'identity'; issuer: string }) {
    if (this.findByIdentity(revealed)?.id && this.findByIdentity(revealed)!.id !== user.id) throw new Error('this Concordium identity is already linked to another account');
    const salt = randomBytes(16).toString('hex');
    user.idBinding = { salt, hash: identityHash(revealed, salt), linkedAt: new Date(this.now()).toISOString(), via: proof.credentialType, issuer: proof.issuer };
    this.save();
    this.onEvent({ event: 'id_linked', actor: user.username, target: user.username, detail: { via: proof.credentialType } });
  }
  unlinkIdentity(user: User, by: string) {
    if (!user.idBinding) return;
    user.idBinding = null; this.save();
    this.onEvent({ event: 'id_unlinked', actor: by, target: user.username });
  }
  findByIdentity(revealed: Record<string, string>): User | undefined {
    return this.users.find((u) => u.idBinding && identityHash(revealed, u.idBinding.salt) === u.idBinding.hash);
  }
  /** Sign-in from a verified Concordium ID proof: the person must have linked that identity before. */
  loginWithIdentity(revealed: Record<string, string>, ip: string): { ok: true; token: string; session: Session; user: User } | { ok: false; error: 'not_linked' | 'disabled' } {
    const u = this.findByIdentity(revealed);
    if (!u) { this.onEvent({ event: 'login_failed', ip, detail: { method: 'concordium-id', reason: 'not_linked' } }); return { ok: false, error: 'not_linked' }; }
    if (u.disabled) { this.onEvent({ event: 'login_failed', target: u.username, ip, detail: { method: 'concordium-id', reason: 'disabled' } }); return { ok: false, error: 'disabled' }; }
    return { ok: true, ...this.startSession(u, ip, 'concordium-id'), user: u };
  }

  private endSessionsOf(userId: string) { for (const [k, s] of this.sessions) if (s.userId === userId) this.sessions.delete(k); }

  logout(req: IncomingMessage) {
    const t = tokenOf(req);
    if (!t) return;
    const s = this.sessions.get(sha(t));
    this.sessions.delete(sha(t));
    if (s) this.onEvent({ event: 'logout', actor: this.get(s.userId)?.username });
  }

  /** The signed-in user behind this request, or null. Disabled users and expired sessions do not count. */
  who(req: IncomingMessage): { user: User; session: Session } | null {
    const t = tokenOf(req);
    if (!t) return null;
    const s = this.sessions.get(sha(t));
    if (!s) return null;
    if (s.expires < this.now()) { this.sessions.delete(sha(t)); return null; }
    const user = this.get(s.userId);
    if (!user || user.disabled) return null;
    return { user, session: s };
  }

  can(user: User | undefined | null, p: Permission): boolean { return !!user && ROLE_PERMISSIONS[user.role].includes(p); }
  permissionsOf(user: User): readonly Permission[] { return ROLE_PERMISSIONS[user.role]; }

  cookie(req: IncomingMessage, token: string, maxAgeSeconds: number): string {
    const secure = this.cfg.secureCookies === true || ((this.cfg.secureCookies ?? 'auto') === 'auto' && isHttps(req));
    return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSeconds}${secure ? '; Secure' : ''}`;
  }
  clearCookie(): string { return `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`; }
}

function tokenOf(req: IncomingMessage): string | null {
  const c = req.headers.cookie ?? '';
  for (const part of c.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE) return v.join('=') || null;
  }
  return null;
}
const isHttps = (req: IncomingMessage) => (req.socket as { encrypted?: boolean }).encrypted === true || String(req.headers['x-forwarded-proto'] ?? '').split(',')[0].trim() === 'https';
export const clientIp = (req: IncomingMessage) => req.socket.remoteAddress ?? 'unknown';
