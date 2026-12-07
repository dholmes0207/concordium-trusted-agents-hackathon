# Changelog

Releases of the hosted drill and the gateway. Versions follow semver; `/healthz` reports the running one.
How a release is made: [docs/ops/release.md](docs/ops/release.md).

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
