# Runbook: the public drill

For whoever is on call for https://demo.mandategate.ryzn.pro/ (Heroku app `mandategate-drill`). First look:
`/status` (events, node errors, runs by visitors and by us), Heroku → More → View logs.

| Symptom | Likely cause | Do |
|---|---|---|
| `/healthz` does not answer | Dyno crashed or restarting | Heroku → Activity: if a deploy just happened, **Roll back**. Else More → Restart all dynos. A restart catches up the chain in under a minute |
| Requests refused with `revocation_status_stale` | Public node failing or rate-limiting (429) for longer than the retries cover | Wait: the follower resumes every 10 s. `/status` events show `node error`. Nothing to do unless it lasts > 10 minutes; then restart the dyno |
| Visitors see `daily_limit` early in the day | Someone used the 40 daily runs (many addresses) | Check `/status` → runs by visitors. If it is abuse: leave it (the wallets lose nothing more) or, during judging, raise `runsPerDay` in `deploy/drill/limits.json` by PR and deploy |
| Many `too_many_requests` or `busy` (503) | A flood (T2/T3 in the threat model) | Nothing breaks: limits answer before any work. If the dyno is saturated: Heroku → Settings → **Maintenance mode on** (a static page), off again when it stops |
| `audit_anchor_failed` or `infrastructure_unreachable` after a payment | Node failure at the wrong moment | The gateway refunds the agent (`refund` in `/status`). Check the refund transaction on CCDExplorer |
| Payments refused (insufficient balance) | Agent wallet out of EUDemo, or customer B out of CCD for fees | Top up from the testnet faucet / EUDemo issuer; no deploy needed |
| Work order expired or budget used up | `deploy/drill/work-order.json` past `expiresAt` or 150 EUDemo spent | Issue a new work order with `packages/issuer` (company A's tool), commit `work-order.json` and its meta, deploy |
| A key may have leaked | — | Move the funds, create new testnet accounts, replace the `MGATE_KEY_*` config vars (the dyno restarts), rotate the agent's CIS-8 key on chain |

## Escalation
One operator (the team lead). Changes go through [release.md](release.md); an emergency rollback or maintenance mode
does not wait for a PR, but is written up in the PR that follows.
