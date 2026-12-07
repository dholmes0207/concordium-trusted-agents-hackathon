// Request guards for a server that strangers use (the hosted Incident Drill): per-visitor rate limits with bounded
// memory, and a cap on requests in flight. See docs/security/threat-model.md (T1–T4).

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

  get size() { return this.hits.size; }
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
