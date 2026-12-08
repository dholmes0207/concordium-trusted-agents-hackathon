# Changelog

Releases of the hosted drill and the gateway. Versions follow semver; `/healthz` reports the running one.
How a release is made: [docs/ops/release.md](docs/ops/release.md).

## 1.2.1 (7 Dec 2026)
- Fix (found by the second Codex run): a tool call after an agent's run had ended silently started a new incident,
  which puts the service back on the faulty release; Codex read that as a rollback and redeployed. Now reads still go to
  the service under the run's mandate, other calls answer `incident_closed`, and only `start_incident` starts a new one.

## 1.2.0 (7 Dec 2026)
- Bring your own agent: the drill page shows the setup for Claude Code, Codex CLI, Gemini CLI, Cursor, VS Code and any
  other MCP client. Tested end to end with Codex CLI (OpenAI) on the hosted drill (`deploy/drill/README.md`).
- Fix: a new run no longer starts while the last deploy's health check is pending. Found by the Codex test: a run started
  6 s after a deploy put the service back on the faulty release, and the check recorded the healthy deploy as unhealthy
  (0.5 CCD of the bond paid to the customer, twice). The bond outcome is the money at stake, so this mattered.

## 1.1.0 (7 Dec 2026)
- T4: a reserved pool of 15 runs a day behind an invite link (for judges), apart from the 40 public runs; the code is an
  HMAC of the gateway key (`drill-invite.ts` prints the link), so no new secret is stored. Works for MCP agents too.
- T12: escalating temporary bans (15 min, 1 h, 24 h) for addresses that keep going past the limits, scan unknown paths
  or guess invite codes; counts on `/status`.
- T13: when the drill is busy, used up or unreachable, its page links to the evidence that does not depend on it; a
  static fallback page on GitHub Pages for Heroku's error and maintenance pages; JUDGING.md says what to do.
- Roadmap: quotas per verified person with the Concordium ID App (sybil resistance), kept for M0.

## 1.0.0 (7 Dec 2026)
First tagged release, running at https://demo.mandategate.ryzn.pro/.

Security (public drill, see [threat model](docs/security/threat-model.md)):
- T1: a client-sent `CF-Connecting-IP` no longer gets around the per-visitor limits on Heroku.
- T6: the gateway's TEAM DEMO shortcut is no longer reachable from outside without the run's token.
- T2/T3: every path is limited per visitor (240/min, 429 with `Retry-After`); at most 200 requests in flight (503);
  rate-limit memory is bounded and pruned.
- T4: at most 3 MCP sessions per visitor, closed after 10 idle minutes (one visitor could hold all 20 for 30 minutes).
- T5: identity proofs to approval pages limited to 20 per visitor and hour.
- T7: oversized bodies get a clean 413 instead of a reset connection.

Operations:
- Visitor limits in `deploy/drill/limits.json`; `/healthz` reports the release.
- Load test (`drill-load-test.ts`, local only) and post-deploy smoke test (`drill-smoke.ts`); release process and runbook.

Earlier the same day (before versioning): chain follower by issuer nonce bisection, refunds for paid actions that never
ran, retries for the public node's rate limits, hosting on Heroku with a custom domain.
