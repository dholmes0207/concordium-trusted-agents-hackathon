# Threat model: the public Incident Drill

Scope: the hosted demo at https://demo.mandategate.ryzn.pro/ (Heroku, one Basic dyno), which anyone on the internet
can use without an account. The gateway's own model (agents, work orders, approvals, payments, audit) is in
[architecture.md](../architecture.md) and is exercised by `pnpm attacks`; this page is about running it in public.

## What we protect
| Asset | Why it matters |
|---|---|
| The drill being up during judging | A demo that is down, or used up by one visitor, cannot be checked |
| Customer B's testnet wallet (fees, VRA/VAA, anchors, bond outcomes) and the agent wallet (0.5 EUDemo per deploy) | Testnet only, but running dry stops every run |
| The work order's budget (150 EUDemo) | Spent, the agent cannot pay and every deploy is refused |
| Each visitor's own run | Another visitor must not approve, stop or take over a run that is not theirs |
| The keys | On the dyno only (config vars → a mode-600 temporary folder, removed from the environment) |
| The audit trail | Anchored on chain; the dyno's disk is not kept across restarts |

## Who
Curious visitors and judges; someone running a script in a loop; someone with many addresses (a botnet or cloud IPs);
someone who reads the source (it is public) and looks for a way around the limits.

## Entry points
`/` and `/status` (pages), `/drill/*` (state, runs, approve-demo and kill with the run's token, attacks, audit slice),
`/mcp` (bring your own agent), `/approvals/*` and `/approve.js` (passed through to the gateway), `/healthz`.

## Threats and controls
The numbers below are the defaults in [`deploy/drill/limits.json`](../../deploy/drill/limits.json).

| # | Threat (STRIDE) | Control | Checked by |
|---|---|---|---|
| T1 | **Spoofing a visitor address** to get around per-visitor limits, e.g. a made-up `CF-Connecting-IP` on every request (found 7 Dec: Heroku has no Cloudflare in front, so that header came from the client) | The address is the last `X-Forwarded-For` entry, appended by the router; `CF-Connecting-IP` only with `MGATE_TRUST_CF_IP=1` behind a Cloudflare tunnel | `test/guard.test.ts`; load test 3 |
| T2 | **Request flood from one visitor** (DoS) | 240 requests/min per visitor on every path, answered 429 with `Retry-After` before any work | `test/guard.test.ts`; load test 2 |
| T3 | **Flood from many addresses** (DDoS, application level) | At most 200 requests in flight, then 503 at once; per-visitor counters bounded at 50,000 keys and pruned every minute | `test/guard.test.ts`; load test 4 |
| T4 | **Using up the shared drill**: runs, MCP slots | One run at a time, 45 s apart, 40 public runs/day, 4/hour per visitor, plus a **reserved pool of 15 runs/day behind an invite link** (judges), so used-up public runs do not lock judges out; MCP: 20 sessions, 3 per visitor, closed after 10 idle minutes, 40 calls per run; a quiet agent's run ends after 3 minutes | load test 6; `limits.json` |
| T5 | **Draining the wallets or the budget** | Every transaction comes from a run or a valid identity proof, and both are capped (T4; 20 proofs/hour per visitor). Daily worst case: 40 runs ≈ 200 testnet transactions and 20 EUDemo. A payment for an action that never ran is refunded | `test/x402.e2e.test.ts` (refunds) |
| T6 | **Tampering with another visitor's run**: approving it as TEAM DEMO, or stopping it (found 7 Dec: the gateway's `/approvals/<id>/team-demo` was passed through without the run's token, and the id is public) | Only the approval page, its data and an identity proof pass through to the gateway; TEAM DEMO and the kill switch need the run's token. Anyone may still approve with their own Concordium ID, by design | `test/guard.test.ts`; load test 5 |
| T7 | **Large or slow bodies** | 4 KB for drill actions, 64 KB for MCP (413 by `Content-Length` or as soon as it is passed); the Heroku router cuts requests at 30 s | load test 7 |
| T8 | **Clickjacking** the approve and kill buttons | `X-Frame-Options: DENY`, `frame-ancestors 'none'` | headers on every response |
| T9 | **Information disclosure** | `/status` shows no addresses, tokens or keys; run tokens are never logged or kept on disk; `nosniff`, `no-referrer`, `no-store` | review |
| T10 | **Elevation**: a visitor's agent doing more than the drill allows | The same gateway checks every call: work order scope, rate limits per action, human approval for deploy, bond required | `pnpm attacks` (17 attacks), `test/drill.e2e.test.ts` |
| T12 | **A visitor who keeps attacking**: floods past the limits, scans for paths (`/wp-admin`, `/.env`), guesses invite codes | Escalating temporary bans: 120 refused requests or 30 unknown paths in 10 minutes, or 5 wrong invite codes in an hour, block that address for 15 minutes, then 60, then 24 hours within a day (403 with `Retry-After`); counts only on `/status` | `test/guard.test.ts`; load test 8–9 |
| T13 | **The drill is down when a judge looks** (crash, restart, overload) | The evidence does not depend on it: the drill page and a [static fallback page](https://dholmes0207.github.io/concordium-trusted-agents-hackathon/drill-unavailable.html) on GitHub Pages link to the in-browser checks and the test logs; Heroku serves the fallback page as its error and maintenance page | `JUDGING.md` |
| T11 | **The public node rate-limits us** (429 on Heroku's shared address) | Reads retried ~15 s with jitter, rate-limited sends resent, transactions before the follower; the gateway refuses when its view of the chain is stale (fail closed) and refunds a paid action that cannot run | `test/follower.test.ts`, `test/core.test.ts` |

## What is not covered (accepted for a testnet demo)
- **Volumetric DDoS** (bandwidth, SYN floods): Heroku's router absorbs some of it, but there is no WAF in front.
  For production: a CDN/WAF (e.g. Cloudflare proxying the domain) with `MGATE_TRUST_CF_IP=1`.
- **Someone with many real addresses** can use the 40 public runs of the day (each address stays under the limits and
  the bans); visitors then see `daily_limit` until the next day, while judges keep the reserved pool. The wallets lose
  nothing more than that day's caps. The fix is to count people, not addresses: quotas per verified person with the
  Concordium ID App (roadmap M0, [path to production](../path-to-production.md)). Response today: [runbook](../ops/runbook.md).
- **State is in memory and on the dyno's disk**: a restart resets the counters and the local audit log (anchors stay on
  chain). For production: a database and a shared rate-limit store (e.g. Redis) when there is more than one dyno.
