# Incident Drill: hosting

The public demo (`pnpm drill`) is one Node process with one public port: the drill page and API, plus the gateway's
approval pages. The gateway itself, the simulated infrastructure and the mandate follower run inside it on local ports.

## What is in this folder
| File | What it is |
|---|---|
| `gateway.config.json` | Gateway settings for the drill (EUDemo price, bond required, TEAM DEMO approvals on, no dashboard) |
| `work-order.json`, `work-order.meta.json` | The drill's work order for agent #1505 and the block it was anchored in (public) |
| `provider.json` | The provider record signed and anchored by the agents' owner (public) |

No keys are in the repository.

## Heroku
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

## Limits
One run at a time, at least 45 s apart, 40 per day, 4 per hour per visitor; 30 attacks per hour per visitor.
Each run costs customer B about 5 testnet transactions and the agent wallet 0.5 EUDemo.
