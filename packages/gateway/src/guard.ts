// Request guards for a server that strangers use (the hosted Incident Drill): per-visitor rate limits with bounded
// memory, a cap on requests in flight, escalating temporary bans and invite codes. See docs/security/threat-model.md.
import { createHmac, timingSafeEqual } from 'node:crypto';

/** Sliding-window counters per key (e.g. "run:<ip>"). Memory stays bounded: empty keys are dropped as they expire, and
 *  past `maxKeys` the oldest keys are evicted first (an attacker with many addresses cannot grow the map without end). */
export class RateLimiter {
  private hits = new Map<string, number[]>();
  constructor(private maxKeys = 50_000) {}

  /** Counts one hit for `key` if fewer than `limit` happened within `windowMs`; otherwise says when the next one is allowed. */
  take(key: string, limit: number, windowMs: number, now = Date.now()): { ok: true } | { ok: false; retryAfterSeconds: number } {
    const list = (this.hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (list.length >= limit) {
      this.hits.set(key, list);
      return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((list[0]! + windowMs - now) / 1000)) };
    }
    list.push(now);
    this.hits.delete(key); // re-insert: Map order is then least recently used first
    this.hits.set(key, list);
    while (this.hits.size > this.maxKeys) this.hits.delete(this.hits.keys().next().value!);
    return { ok: true };
  }

  /** Drops keys with no hit inside `windowMs` (run on a timer). */
  prune(windowMs: number, now = Date.now()) {
    for (const [k, list] of this.hits) if (!list.length || now - list[list.length - 1]! >= windowMs) this.hits.delete(k);
  }

  /** Forgets a key (e.g. a visitor's strikes once they are banned). */
  clear(key: string) { this.hits.delete(key); }

  get size() { return this.hits.size; }
}

/** When a visitor is banned: so many refused (429) requests or unknown paths within 10 minutes, or wrong invite codes
 *  within an hour. Each ban in the same 24 hours lasts longer (`banMinutes`, e.g. 15, 60, 1440). */
export interface BanRules { banAfterRefusalsPer10Min: number; banAfterNotFoundPer10Min: number; banAfterBadInvitesPerHour: number; banMinutes: number[] }
export type Strike = 'refused' | 'not_found' | 'bad_invite';

/** Escalating temporary bans for visitors who keep hitting the limits, scan for paths or guess invite codes. An ordinary
 *  visitor never comes near: the drill page polls ~24 times a minute, far below the per-minute limit. */
export class Banlist {
  private strikes = new RateLimiter();
  private bans = new Map<string, { until: number; reason: Strike; minutes: number }>();
  private history = new Map<string, { level: number; at: number }>();
  private banned24h: number[] = [];
  constructor(private rules: BanRules, private maxKeys = 50_000) {}

  /** Seconds left on a visitor's ban, or undefined when not banned. */
  blocked(ip: string, now = Date.now()): number | undefined {
    const b = this.bans.get(ip);
    if (!b) return undefined;
    if (b.until <= now) { this.bans.delete(ip); return undefined; }
    return Math.ceil((b.until - now) / 1000);
  }

  /** Records a strike; returns the new ban when this strike crosses the threshold. */
  strike(ip: string, kind: Strike, now = Date.now()): { minutes: number; reason: Strike } | undefined {
    if (this.blocked(ip, now) !== undefined) return undefined;
    const [limit, windowMs] = kind === 'refused' ? [this.rules.banAfterRefusalsPer10Min, 600_000]
      : kind === 'not_found' ? [this.rules.banAfterNotFoundPer10Min, 600_000] : [this.rules.banAfterBadInvitesPerHour, 3_600_000];
    if (this.strikes.take(`${kind}:${ip}`, limit, windowMs, now).ok) return undefined;
    // Crossed: ban, longer each time within 24 hours.
    for (const k of ['refused', 'not_found', 'bad_invite']) this.strikes.clear(`${k}:${ip}`);
    const prev = this.history.get(ip);
    const level = prev && now - prev.at < 86_400_000 ? Math.min(prev.level + 1, this.rules.banMinutes.length - 1) : 0;
    const minutes = this.rules.banMinutes[level] ?? 15;
    this.history.set(ip, { level, at: now });
    this.bans.set(ip, { until: now + minutes * 60_000, reason: kind, minutes });
    this.banned24h.push(now);
    while (this.bans.size > this.maxKeys) this.bans.delete(this.bans.keys().next().value!);
    while (this.history.size > this.maxKeys) this.history.delete(this.history.keys().next().value!);
    return { minutes, reason: kind };
  }

  /** Drops expired bans, strikes and history (run on a timer). */
  prune(now = Date.now()) {
    for (const [ip, b] of this.bans) if (b.until <= now) this.bans.delete(ip);
    for (const [ip, h] of this.history) if (now - h.at >= 86_400_000) this.history.delete(ip);
    this.strikes.prune(3_600_000, now);
    this.banned24h = this.banned24h.filter((t) => now - t < 86_400_000);
  }

  /** For /status: counts only, never addresses. */
  stats(now = Date.now()) { return { activeBans: [...this.bans.values()].filter((b) => b.until > now).length, bansLast24h: this.banned24h.filter((t) => now - t < 86_400_000).length }; }
}

/** The invite code for reserved runs (judges): derived from a secret the server already holds, so there is no extra
 *  config var to set and nothing to commit. 16 characters of an HMAC; rotating the secret rotates the code. */
export function inviteCode(secret: string | Buffer): string {
  return createHmac('sha256', secret).update('mandategate-drill-invite-v1').digest('base64url').slice(0, 16);
}

/** Compares a code someone sent with the real one in constant time. */
export function inviteMatches(given: unknown, code: string): boolean {
  if (typeof given !== 'string' || given.length !== code.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(code));
}

/** Requests being handled right now, with a ceiling: past it new requests get 503 at once instead of queueing up. */
export class InFlight {
  private n = 0;
  constructor(private max: number) {}
  /** Returns a release function, or undefined when the server is full. */
  enter(): (() => void) | undefined {
    if (this.n >= this.max) return undefined;
    this.n++;
    let done = false;
    return () => { if (!done) { done = true; this.n--; } };
  }
  get count() { return this.n; }
}

/**
 * The visitor's address for the per-visitor limits. Behind a proxy (Heroku router, Cloudflare tunnel) it is the address
 * the proxy appended last to X-Forwarded-For; the first entries are whatever the client sent, so they never count.
 * CF-Connecting-IP is used only when the server is known to sit behind Cloudflare (MGATE_TRUST_CF_IP=1): anywhere else a
 * client can send that header itself, with a new address on every request, and get around every per-visitor limit.
 */
export function clientIp(headers: Record<string, string | string[] | undefined>, socketAddress: string | undefined, trustCf: boolean): string {
  const cf = headers['cf-connecting-ip'];
  if (trustCf && typeof cf === 'string' && cf) return cf;
  const fwd = String(headers['x-forwarded-for'] ?? '').split(',').pop()?.trim();
  return fwd || socketAddress || '';
}

/** The gateway paths the public drill may pass through: the approval page, its data and an identity proof. Everything
 *  else under /approvals (the TEAM DEMO shortcut, reject, the list) is the drill's own business, behind the run's token. */
export function isPublicApprovalPath(method: string | undefined, path: string): boolean {
  if (path === '/approve.js') return method === 'GET';
  const m = path.match(/^\/approvals\/([A-Za-z0-9_-]{1,64})(?:\/(data|presentation))?$/);
  if (!m) return false;
  return m[2] === 'presentation' ? method === 'POST' : method === 'GET';
}
