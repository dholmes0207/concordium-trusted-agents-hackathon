# Release process

How a change reaches the public drill (https://demo.mandategate.ryzn.pro/). Every step leaves a record you can check.

| # | Step | How | Record |
|---|---|---|---|
| 1 | Branch | `git switch -c <topic>` from `main`; one topic per branch | branch |
| 2 | Pull request | Describe the change, its risk and how it was tested; link the threat (T1–T11 in [threat-model.md](../security/threat-model.md)) when it is a security change | PR |
| 3 | CI | GitHub Actions: type check, 114 TypeScript tests, 7 contract tests (`.github/workflows/ci.yml`). Merge only when green | CI run on the PR |
| 4 | Local staging | `MGATE_DATA_DIR=<empty folder> pnpm drill`, then `npx tsx packages/gateway/scripts/drill-load-test.ts` and `drill-smoke.ts http://127.0.0.1:7500`. Testnet reads only: no run is started and no transaction is sent, so it does not clash with the hosted drill's wallets | `docs/ops/load-test-*.md` |
| 5 | Merge and tag | Squash-merge; bump `version` in `package.json` (semver) and add a [CHANGELOG](../../CHANGELOG.md) entry; `git tag vX.Y.Z && git push --tags` | tag, CHANGELOG |
| 6 | Deploy | Heroku → `mandategate-drill` → Deploy → Deploy Branch `main` (automatic deploys are off on purpose: a deploy restarts the dyno). Not during judging unless it fixes an outage | Heroku Activity |
| 7 | Smoke test | `npx tsx packages/gateway/scripts/drill-smoke.ts https://demo.mandategate.ryzn.pro` within 5 minutes of the deploy: release, follower at the tip, headers, limits, work order | output in the PR |
| 8 | Roll back if 7 fails | Heroku → Activity → **Roll back to** the previous release (seconds, no rebuild); then fix forward on a branch | Heroku Activity |
| 9 | Watch | `/status` (node errors, refusals, runs by visitors), the outside uptime check (`drill-uptime.ts`) | `/status`, `uptime.jsonl` |

## Configuration
- Visitor limits: [`deploy/drill/limits.json`](../../deploy/drill/limits.json), changed by pull request like code.
- Gateway settings: `deploy/drill/gateway.config.json`. Work order: `deploy/drill/work-order*.json`.
- Secrets: Heroku config vars only (three `MGATE_KEY_*`); never in the repository, never shown in logs.

## Versions
`/healthz` reports the running release (`package.json` version), so step 7 checks that the deploy is the one tagged.
