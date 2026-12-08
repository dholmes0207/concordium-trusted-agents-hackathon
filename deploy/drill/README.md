# Incident Drill: hosting

The public demo (`pnpm drill`) is one Node process with one public port: the drill page and API, plus the gateway's
approval pages. The gateway itself, the simulated infrastructure and the mandate follower run inside it on local ports.

## What is in this folder
| File | What it is |
|---|---|
| `gateway.config.json` | Gateway settings for the drill (EUDemo price, bond required, TEAM DEMO approvals on, no dashboard) |
| `work-order.json`, `work-order.meta.json` | The drill's work order for agent #1505 and the block it was anchored in (public) |
| `provider.json` | The provider record signed and anchored by the agents' owner (public) |
| `test-log-2026-12-06.md`, `test-log-2026-12-06-evening.md`, `test-log-2026-12-06-night.md` | 8, 46 and 84 operator test runs on the self-hosted drill, every transaction linked |

No keys are in the repository.

## Heroku
Live at https://demo.mandategate.ryzn.pro/ (Heroku app `mandategate-drill`, Europe, one Basic dyno, deployed by hand from `main`; also at
https://mandategate-drill-29960c8d1bc5.herokuapp.com/). DNS: a CNAME on Stackryze DNS to the Heroku DNS target; TLS: Heroku ACM (Let's Encrypt).
First approval there with a real Concordium ID App (7 Dec, 05:55 UTC, from a phone): [approval request](https://ccdexplorer.io/testnet/transaction/b3f6dbc2fd51a35105cf6d32b5e3d11ffd5ae3ee0091f888de6a88d5e7dd668d) ·
[verified approval](https://ccdexplorer.io/testnet/transaction/d7b26952b12fc1cd2e150fdf38c618279e51feca02d7d4f066653967ecaa987b) · [payment 0.5 EUDemo](https://ccdexplorer.io/testnet/transaction/505545cb68c4e09d9f215d057742af30e7da76dacbe699cfd789f1626b31545f) ·
[audit anchor](https://ccdexplorer.io/testnet/transaction/ac0c377aa5c158f959d01bf001f0d732dc05d42d033094d204991d0ea265e5e3) · [bond outcome, healthy](https://ccdexplorer.io/testnet/transaction/d78bed51dc5848213140fe2d4cdea6c1415e773a2be19df5f906958fe051aeec).

1. Create an app and connect this GitHub repository (Deploy → GitHub), branch `main`.
2. Settings → Config Vars:

   | Name | Value |
   |---|---|
   | `PNPM_SKIP_PRUNING` | `true` (the drill runs TypeScript with tsx) |
   | `MGATE_DATA_DIR` | `/tmp/mgate-drill` |
   | `MGATE_KEY_GATEWAY_B` | contents of `gateway-B.export` (raw JSON or base64) |
   | `MGATE_KEY_AGENT_WALLET` | contents of `agent-wallet.export` |
   | `MGATE_KEY_AGENT_EVM` | contents of `agent-evm.json` |

   The keys are testnet keys. `scripts/drill.ts` writes them to a private temporary folder (mode 600) at start and
   removes them from the environment of the process.
3. Deploy. The `Procfile` runs `pnpm drill`, which listens on `$PORT`.
4. Custom domain: Settings → Domains → add `demo.<your domain>`, then add the CNAME Heroku shows at your DNS host.
5. WalletConnect (Concordium ID App approvals): add the demo origin to the allowed domains of the WalletConnect
   project named in `gateway.config.json`.

The disk of a Heroku dyno is not kept across restarts: the audit log starts again after a restart. Everything that
matters is on chain (anchors, approvals, payments, bond outcomes).

## Bring your own agent (MCP)
`/mcp` on the same port is a Streamable HTTP MCP server. A visitor adds it to their own agent, for example
`claude mcp add --transport http mandategate https://<demo origin>/mcp`, and asks it to fix the Payments incident.
Their model decides; this server signs each call as agent #1505 under a fresh 15-minute incident mandate (Payments
and Billing reads, Payments restart, scale and deploy; nothing else), and the same gateway checks every call. The
agent gets a link to the drill page, where its human approves the deploy or pulls the kill switch. Every tool call
answers within 20 s (hosting routers cut requests at 30 s); a held deploy is followed with `deploy_result`.

Any MCP client works; the drill page shows the setup for Claude Code, Codex CLI, Gemini CLI, Cursor and VS Code.

**Codex CLI (OpenAI), 7 Dec 2026, on the hosted drill.** Asked to fix the incident with only the drill's tools
(`codex exec`, MCP tools allowed for this server), it read status and logs, found the connection leak in Payments
v2.2.0, deployed v2.2.1 and printed the approval link; approved with TEAM DEMO: [approval request](https://ccdexplorer.io/testnet/transaction/c4d548458b66fcff556cbdc301bcf124595f0e4f014902242a8655f8650363d1) ·
[payment 0.5 EUDemo](https://ccdexplorer.io/testnet/transaction/a8384abe1e865792a2eb752d0242587313088f30f1514acec1a31cf50ec39327) · [audit anchor](https://ccdexplorer.io/testnet/transaction/e0f6f1611bbf49af6f55e6307d3b8af034c0c86825acedb406e5d8622eadff0f).
It then re-checked the service in a new run, 6 s after the deploy. **That found a bug:** a new run puts the service back
on v2.2.0, the deploy's health check (30 s later) read that, and recorded the healthy deploy as unhealthy, paying 0.5 CCD
of the bond to the customer ([bond outcome](https://ccdexplorer.io/testnet/transaction/b50289a1dde61fa6c2076844fd67e001a400106649b2f37f044beef12ef2cefe)). Codex took it for a rollback and redeployed
([approval](https://ccdexplorer.io/testnet/transaction/85812154dac3e7796e7fe793cda3e03b59b7bfed0c1ee4dff57b69334ee73fa3), [payment](https://ccdexplorer.io/testnet/transaction/f497079d6a98fb429f2dfcaad0a3b04c8423160460b9594654db03b6fbfa3ee6)), and the same happened again
([bond outcome](https://ccdexplorer.io/testnet/transaction/5b45dc780034e64bbc193d237c84a986b2cbc2648f5d87ac809a7370edc0d22b)). Fixed in 1.2.0: a new run waits until the last deploy's health check is
recorded. The bond (5 CCD) had room for it: a deploy is refused only once the bond is used up.
Same Codex scenario on 1.2.0: [approval request](https://ccdexplorer.io/testnet/transaction/99125cfec508a8eb03d2ced93d462c4c967e6f74de4c09defdc7cf2454479fd1) · [payment](https://ccdexplorer.io/testnet/transaction/44b44305f814c590b7a6b7e84eb313a14b3de8f04f73ad858a3ae524f7e26681) ·
[bond outcome, healthy, nothing slashed](https://ccdexplorer.io/testnet/transaction/b76005470795a08a0db31c4ae6f51fa044b7610ae81c92f05cc4c328726b8298). Its reads during the health check were held, as intended. Its next
read after the check still opened a new incident, which Codex again took for a rollback; we stopped that run with the
kill switch before anything was paid ([stop anchored](https://ccdexplorer.io/testnet/transaction/f72e4a87fd82f196651a09c4d5d2e54ff3a146bcd852a6ba9ffc2152d200b892)). Since 1.2.1 a tool call after the agent's run has ended
never starts a new incident: reads still show the service under the run's mandate, anything else answers
`incident_closed` with how to start a new one.

Tested on testnet, 6 Dec 2026, with an MCP client standing in for the visitor's agent: reads allowed, `data_delete`
and a Billing restart refused (`work_order_out_of_scope`); a deploy stopped with the kill switch (stop anchored in
[9f8fe9fc…](https://ccdexplorer.io/testnet/transaction/9f8fe9fc711a37a4f44e4aedd97143219062bdc7b378d32264d9f8f2c8d8f6da),
nothing paid); a deploy approved with TEAM DEMO, paid 0.5 EUDemo
([6954173a…](https://ccdexplorer.io/testnet/transaction/6954173a8f915f5da9552e46745efa9213f9ad4614a11be59bfd3d5319a01431)),
audit anchored before it ran ([083b77f3…](https://ccdexplorer.io/testnet/transaction/083b77f3d1148f4890c4d36d7c58989c0f2eff6ccf325d6c787d9b8fb6d1c59e))
and its healthy outcome recorded in the bond contract
([716c9cab…](https://ccdexplorer.io/testnet/transaction/716c9cab26eedb8f52306f4d460f5eaedbb850a8379d8af61a9ce18cd97476da)).

## Limits
Set in [`limits.json`](limits.json) (changed by pull request; see [docs/ops/release.md](../../docs/ops/release.md)). Every path: 240 requests per
minute per visitor, at most 200 requests in flight. Why each limit exists: [threat model](../../docs/security/threat-model.md).
Reserved runs: 15 a day behind an invite link (`npx tsx packages/gateway/scripts/drill-invite.ts` prints it; for judges, never
in public posts). Addresses that keep going past the limits are blocked for 15 minutes, then 1 hour, then 24 hours.
One run at a time (page or MCP), at least 45 s apart, 40 per day, 4 per hour per visitor (our own tests from the host do not count towards these); 30 attacks per hour per
visitor. MCP: 20 open sessions (3 per visitor, closed after 10 idle minutes), 40 tool calls per run, 600 requests per hour per visitor; a run whose agent makes no
call for 3 minutes, or disconnects, ends so it does not hold the drill.
Each run costs customer B about 5 testnet transactions and the agent wallet 0.5 EUDemo.

## Status and monitoring
- `/status` (and `/status.json`): uptime since the last restart, the chain follower against the chain tip with the
  time left to catch up, runs and attacks of the last 24 hours with **visitors and our own tests counted apart** (a
  request from the host itself, with no proxy in between, is ours), all-time totals from the audit log, and the latest
  events (runs, refusals, approvals, payments, outcomes, kill switches, node errors). No tokens or addresses are shown.
- `npx tsx packages/gateway/scripts/drill-uptime.ts https://<public origin>` checks `/healthz` through the public URL
  once a minute and writes `uptime.jsonl` in the data folder; `/status` shows the measured availability.
- `npx tsx packages/gateway/scripts/drill-exercise.ts [rounds] [minutes]` runs our own test scenarios from the host
  (TEAM DEMO approval with attacks, kill switch, an MCP agent that deploys, an MCP agent that is refused), and after
  each round rewrites `test-log-live.md` in the data folder.
- `npx tsx packages/gateway/scripts/drill-report.ts [since] [until] [--out file]` builds the test log from the data
  folder: one row per run with its approval request, payment, audit anchor, bond outcome or kill switch linked.
- Ended runs and attacks are kept in `drill-runs.jsonl` and `drill-attacks.jsonl` in the data folder.

## Self-hosting with a tunnel
Before Heroku, the drill ran on a laptop behind a Cloudflare quick tunnel:
`cloudflared tunnel --config <file with "no-autoupdate: true"> --url http://127.0.0.1:7500`
(an explicit config keeps any `~/.cloudflared/config.yml` of other tunnels out). The URL changes on every start.
Set `MGATE_TRUST_CF_IP=1` there, so client addresses come from `CF-Connecting-IP`. Anywhere else (Heroku) the drill
uses the last `X-Forwarded-For` entry, which the router appends; a `CF-Connecting-IP` a client sends itself is ignored, so
it cannot get around the per-visitor limits.

## After a restart
The gateway must see any revocation anchored since the work order, so it follows the chain from the block that
anchored it. Only a trusted issuer (company A) can issue or revoke a work order, and every transaction raises its
sender's nonce (a sponsored one too). So the follower does not read every block: each poll (every 4 s) asks for the
chain tip and the issuer's nonce there, and when the nonce moved it finds the blocks with the issuer's transactions by
bisection and reads only those. On testnet, catching up the 30,000 blocks since 6 Dec took 37 s and found both drill
work orders; before, it read every block at about 3 blocks/s, hours after each restart, and a revocation in a block it
had not reached yet was not seen until it got there. Until the follower has reached the tip the gateway refuses
requests (its view is stale). If the node fails for longer than the read retries cover, the follower pauses for 10 s
and resumes; the gateway refuses requests only once its view of the chain is older than `maxStalenessSeconds` (60 s
in the drill).

If the agent has paid and the action then cannot run (the audit anchor fails, or the customer's infrastructure cannot
be reached), the gateway sends the payment back from customer B's account with the memo `MGATE refund <request>`,
records it in the audit log (kind `refund`, with the transaction) and takes it off the work order's spend.

While the gateway sends a transaction or waits for one (approval request, x402 settlement, audit anchor, bond outcome),
the follower pauses, so the transaction gets the node's rate limit first; finalization waits retry 8 times.
We added this after the first run on Heroku (7 Dec, 04:13 UTC): the follower was catching up about 26,000 blocks, the
node answered 429, the audit anchor's wait gave up and the deploy was refused (`audit_anchor_failed`) after the agent
had paid 0.5 EUDemo. The same run after the fix, while the follower was still catching up, went through: approval,
payment, audit anchor, deploy, and the in-browser check of the anchor. That run also led to the refund above.

On Heroku the public node also answers 429 now and then with the follower at the tip, most likely because the dyno's
outgoing address is shared with other apps. Reads now retry 7 times with jitter (about 15 s), block events included,
and the follower polls every 4 s (`MGATE_POLL_MS`; testnet finalizes about every 2 s). Before that change one
bond lookup gave up and the deploy was refused (`bond_unverifiable`) before anything was paid.
