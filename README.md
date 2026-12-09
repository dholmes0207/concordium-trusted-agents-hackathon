# MandateGate

**No proof on Concordium, no action.** A gateway on the customer's side for AI agents that operate someone else's
production: before an agent's call runs, it checks on Concordium **who the agent is**, **what it was allowed to do**,
and **which verified person approved the risky step**, then anchors the record on chain.

> *Concordium Trusted Agents Hackathon 2026 (Encode Club × Concordium): add trust and accountability to the AI agents you already have.*

![CI](https://github.com/dholmes0207/concordium-trusted-agents-hackathon/actions/workflows/ci.yml/badge.svg)

### Check it in five minutes, no wallet
| | |
|---|---|
| 🎥 **Watch** | [Demo video (2:57)](https://www.youtube.com/watch?v=-rEfkMN4OEs): HolmesGPT on a real Kubernetes cluster, approval with the Concordium ID App, attacks and the kill switch, OpenAI Codex over MCP, the 20 on-chain checks |
| 🚨 **Try it live** | [demo.mandategate.ryzn.pro](https://demo.mandategate.ryzn.pro/): you're on call, an agent wants to deploy to production. Approve with your Concordium ID App (or TEAM DEMO), fire five attacks, pull the kill switch, or [bring your own agent over MCP](https://demo.mandategate.ryzn.pro/#byo) · [live status](https://demo.mandategate.ryzn.pro/status) |
| ✅ **Verify it yourself** | [20 on-chain checks in your browser](https://dholmes0207.github.io/concordium-trusted-agents-hackathon/dashboard/#/verify) against a public node, or `pnpm verify:testnet` · `pnpm attacks` (17 attacks, all refused) |
| 🧑‍⚖️ **Judges** | [JUDGING.md](JUDGING.md) · [path to production](docs/path-to-production.md) · [threat model](docs/security/threat-model.md) |

### What is real (testnet, 8 Dec 2026)
- **Real agents, unchanged:** HolmesGPT on a real Kubernetes cluster, and OpenAI's Codex over MCP on the hosted drill. Any MCP agent works.
- **Real human approval:** deploys held until a person approves *that exact action* with the Concordium ID App ([approved on the hosted drill](https://ccdexplorer.io/testnet/transaction/d7b26952b12fc1cd2e150fdf38c618279e51feca02d7d4f066653967ecaa987b)).
- **Real money flows:** 0.5 EUDemo (a protocol-level euro token) per deploy via x402 ([payment](https://ccdexplorer.io/testnet/transaction/505545cb68c4e09d9f215d057742af30e7da76dacbe699cfd789f1626b31545f)); a performance bond in our own contract [`<13261,0>`](https://ccdexplorer.io/testnet/instance/13261/0) pays the customer when a deploy goes wrong.
- **Run as a public service:** load-tested limits, automatic bans, a fallback page, a [runbook](docs/ops/runbook.md) and [tagged releases](CHANGELOG.md). Testing with Codex found two bugs in our bond logic; both fixed, [every transaction linked](deploy/drill/README.md).
- **Also built:** signed, narrowing delegation to a registered sub-agent (#1558); a work order can name the one engineer allowed to approve; a provider record anchored by the agents' owner; a customer dashboard (English/Vietnamese) with five roles, sign-in with the ID App, and a kill switch; drill test logs of [138 runs](deploy/drill/README.md) with every transaction linked.
- **114 TypeScript tests and 7 contract tests** in CI.

| On chain | |
|---|---|
| Agent **#1505** | [register](https://ccdexplorer.io/testnet/transaction/105b018650e557f75b1ebd940be2c2f5a2594b84ff2f80c8bd0558b24991bb65) · [pin card](https://ccdexplorer.io/testnet/transaction/50eb19421df3173f9b2664f754d8d7a522b1d2aeaae594f53a91b2f583b72eba) · [CIS-8 key binding](https://ccdexplorer.io/testnet/transaction/d219aef839d039136d67160d0053b83c90b7b86fb46c850f3f20fdbea39dd72a) · badge `JyP9Y8gnY2peWyyQMsrAk` · [Agent Card](agent-card/mandate-gate-devops-agent.json) (hash pinned) |
| Live agent page | [lead agent #1505](https://dholmes0207.github.io/concordium-trusted-agents-hackathon/) · [sub-agent #1558](https://dholmes0207.github.io/concordium-trusted-agents-hackathon/?agent=1558) |
| Bond contract | [`<13261,0>`](https://ccdexplorer.io/testnet/instance/13261/0), Rust, verifiable build ([source](contracts/mgate-bond/src/lib.rs)) |
| Everything else | [docs/concordium-integration.md](docs/concordium-integration.md): every transaction, linked |

---

## 1. What we built

### The problem
Managed-service providers increasingly let AI agents operate on their customers' infrastructure (read logs, restart services, deploy). The customer has no way to check **which agent** is calling, **who is accountable** for it, **what it was authorised to do**, or **whether a human approved** a risky action. Agents such as HolmesGPT already ask a human before mutating actions, but that approval lives inside the provider's agent, where the customer cannot verify it.

### The solution
MandateGate moves the checks to the customer's side and anchors them on Concordium:

| Layer | Check | Concordium |
|---|---|---|
| **L1 Agent identity** | The agent is registered, active, its Agent Card is unchanged, and each request is signed by its key | Agent Registry (CIS-8004), Verified by Concordium badge, CIS-8 key binding (EVM key, `eip155:84532`) |
| **L1 Operator** | The account that owns the agents has signed and anchored which organisation operates them; a verified person confirmed it | Register Data anchor sent by the owner account, account message signature, Verify & Access V1 |
| **L2 Mandate** | The agent's owner issued a signed, scoped, revocable work order | Register Data anchors; revocation watched on chain, fail-closed |
| **L3 Human approval** | A named engineer approved this exact high-risk action | Concordium ID / Verify & Access V1 (Browser Wallet, ID App) |
| **L4 Audit** | Every request, decision, approval and execution is logged and anchored | Hash-chained log, Register Data anchors, sponsored transactions |
| **Bond** | The provider has a performance bond at stake for this work order; after each deploy the gateway checks the outcome on the customer's systems and records it in the bond contract, which pays the customer from the bond if it was unhealthy | Our smart contract `mgate_bond` (Rust): reads the Agent Registry, holds the CCD, keeps each agent's record across all customers |
| *(Extension)* Payments | The agent pays per privileged action from its own wallet in a euro stablecoin, within its work-order budget | x402 (`@x402/concordium`) in the EUDemo PLT, fee sponsored by the gateway |

### Why Concordium, and not just an API gateway?
An API gateway or an approval button inside the provider's tooling asks the customer to trust the provider's configuration.
MandateGate asks for **proofs the customer can check itself**, across two companies that share no login system:

- **Who is acting** is not a name in a config file: it is a registered agent whose card, owner and signing key are checked on chain on every call.
- **Who allowed it** is the owner's own anchored work order, and **withdrawing** it is a public on-chain fact the gateway follows block by block (fail closed).
- **Who approved the risky step** is a zero-knowledge proof from a government-verified identity, bound to the digest of *that exact action*, from the engineer's own phone (ID App), with no personal data shared beyond what the customer asked for.
- **What happened** is a hash-chained log whose head is anchored before every risky action runs, so neither side can rewrite it later (EU AI Act Article 12 style).
- **What is at stake** is CCD held by a contract, not a promise: the provider bonds its agent per work order, the contract checks with the Agent Registry that the provider owns the agent, pays the customer when a deploy turns out unhealthy, and returns the rest to the provider afterwards (the customer cannot keep it). Any future customer can read the agent's record across all customers from the contract.
- **Paying** for privileged actions uses the same chain (x402) in a euro stablecoin (EUDemo, a protocol-level token that only identity-verified accounts can hold), within a budget written into the mandate. The agent's wallet needs no CCD: the customer sponsors the fee.

### A deploy, step by step (what the demo shows)
| Step | What the customer sees | Proof on Concordium |
|---|---|---|
| 1 | HolmesGPT (Acme Ops) reads Payments logs: pool exhausted | Agent #1505 checked: registry, badge, CIS-8 key, operator record |
| 2 | It asks to deploy Payments v2.2.1 | Work order anchored by Acme Ops, not revoked, in scope; a live bond from Acme Ops in the bond contract |
| 3 | 0.5 EUDemo paid from the agent's wallet | x402 payment in the EUDemo stablecoin (PLT), fee sponsored by the gateway |
| 4 | The named on-call engineer scans a QR code and approves in the ID App | Verify & Access request (VRA) and verified result (VAA), ResourceID = action digest |
| 5 | Deploy runs; the dashboard shows six green steps | Audit head anchored *before* execution |
| 6 | 30 s later the gateway checks Payments: right version, replicas ready, no errors since the deploy | Outcome recorded in the bond contract with the hash of the audit record (unhealthy: part of the bond goes to the customer) |
| 7 | The customer presses **Stop this agent now** | The stop is anchored; the agent and its sub-agent are refused from then on |

## 2. How it works

![MandateGate: an unchanged agent calls the customer's gateway, which checks every call on Concordium](docs/img/mandategate-flow.svg)

```text
Any MCP agent (HolmesGPT, Claude Code, Codex CLI)
   │ MCP (stdio)
   ▼
agent-proxy (company A) ── signed request ──▶ MandateGate (customer B, MCP over HTTP) ──▶ customer infrastructure
   holds the agent key                          L1 → L2 → L3 → execute → L4
                                                          │
                                                          ▼
                                                Concordium testnet
```

The agent itself is not modified: it sees ordinary MCP tools (`logs_read`, `service_restart`, `deploy_prod`, …). Details: [docs/architecture.md](docs/architecture.md) (pipeline, trust model, threats and tests) · on-chain evidence: [docs/concordium-integration.md](docs/concordium-integration.md).

## 3. Repository layout

```text
packages/
  core/          shared code: request envelope (EIP-191 signing), JCS hashing, CBOR anchors,
                 idempotency ledger, hash-chained audit log, tool catalogue, hosted MCP client
  gateway/       MandateGate: the customer's MCP server and decision pipeline (+ e2e tests)
  agent-proxy/   company A's local MCP server; signs every call with the agent key
  mock-ops/      simulated customer infrastructure (services, logs, deploys)
  issuer/        company A's tool: work orders, provider record, performance bonds
contracts/
  mgate-bond/    performance bond smart contract (Rust, concordium-std), integration tests
  dist/          the deployed module, its schema and the verifiable-build source archive
spikes/
  s0-agent-key/  agent EVM key + CIS-8 registration payload
  s1-anchor/     Register Data anchors, chain watcher (fail-closed)
  s3a/           Verify & Access V1 test with an account credential (done, see README there)
docs/            architecture, Concordium integration, path to production, security, operations
```

## 4. Run it locally

Prerequisites: Node.js 22 (`.nvmrc`), pnpm 12. Keys never live in the repository: they go in `~/ccd-keys/` (override with `CCD_KEYS_DIR`).

```bash
pnpm install
pnpm test             # 93 offline tests: envelope, audit chain, work orders, gateway end to end (L1–L4, bond, sign-in and roles, fake chain)
pnpm typecheck
pnpm verify:testnet   # re-checks the on-chain evidence from a public node (no keys)
pnpm attacks          # judge mode: 17 attacks against the gateway and its dashboard, each refused
(cd contracts/mgate-bond && cargo test)   # 7 contract tests (Rust; modules are in contracts/dist, rebuild with contracts/build.sh)
```

Run the pieces by hand:

```bash
pnpm mock-ops                                             # customer infrastructure on 127.0.0.1:7401
cp packages/gateway/gateway.config.example.json packages/gateway/gateway.config.json
GATEWAY_CONFIG=gateway.config.json pnpm gateway           # MandateGate on 127.0.0.1:7400/mcp
pnpm --filter spike-s0-agent-key keygen                   # creates ~/ccd-keys/agent-evm.json
```

Company A issues a work order (anchored on testnet). To name the only engineer who may approve, add
`--approver-name "First Last"` (as on their Concordium identity; works with the ID App) or `--approver <credId>`
(Browser Wallet account credential); the engineer enters the printed approver code on the approval page:

```bash
pnpm --filter @mandate-gate/issuer wo issue --hours 3 --sponsor --bond 5 --slash 0.5
pnpm --filter @mandate-gate/issuer wo bond-show       # the bond and the agent's record across all customers
```

`--bond 5` posts a 5 CCD performance bond from company A for the new work order (0.5 CCD paid to the customer per
unhealthy deploy). The live gateway config requires it for `deploy.prod`.

Live run against testnet with the approval flow (sends VRA, VAA and `MGATE-AUD` transactions from the gateway account): the deploy is held and the script prints an approval link to open in a browser with the Concordium Browser Wallet (testnet).

```bash
LIVE_APPROVAL=1 pnpm --filter @mandate-gate/gateway exec tsx scripts/testnet-e2e.ts <work-order.json> <start height>
pnpm --filter @mandate-gate/gateway verify-audit <audit dir>      # log vs. on-chain anchors, read only
```

### Dashboard sign-in and roles

With `"access": { "enabled": true }` in the gateway config (on in `gateway.config.live.json`), the dashboard at
`/dashboard` needs sign-in. At the first start the gateway creates the owner account `admin` with a one-time password
in `.data/gateway/initial-admin.txt` (mode 600). The owner adds people under **Team & access**, or from the shell:

```bash
pnpm users list
pnpm users add minh.tran --role approver --name "Minh Tran"   # one-time password goes to .data/gateway/new-passwords.txt
pnpm users demo                                               # one account per role for a demo (.data/gateway/demo-accounts.txt)
```

| Role | Can |
|---|---|
| Owner | everything: team and roles, provider onboarding, kill switch, agent console, approvals, audit, error log |
| Approver | approval requests (the approval itself still needs the named engineer's Concordium ID proof), kill switch, audit |
| Developer | agent console, audit view, error log |
| Auditor | read-only audit view and on-chain proofs |
| Viewer | the plain overview, with a guide for newcomers |

**Sign in with Concordium ID.** A signed-in person can link their Concordium identity (menu → *Link Concordium ID*):
the ID App or the Browser Wallet proves first name, last name and date of birth to this gateway (Verify & Access V1,
request and result anchored on chain), and the gateway keeps only a salted SHA-256 of them. From then on *Sign in with
Concordium ID* on `/login` signs that person in with a fresh proof, no password. Each sign-in costs two testnet
transactions from the gateway account (VRA and VAA), so requests are single use and rate-limited.

Every check is done by the gateway, not the page. Passwords are scrypt hashes; sessions are HttpOnly, SameSite=Strict
cookies with a CSRF token on every write; failed sign-ins are rate-limited; sign-ins, refusals and every change to
people or roles are audit records in the same hash chain as the agents' actions. The agents' own path (`/mcp`) is not
affected: agents prove themselves with their signatures and work orders.

Then register `packages/agent-proxy` as a stdio MCP server in your agent (for Claude Code: `claude mcp add mandate-gate -- pnpm --dir packages/agent-proxy start`).

## 5. Concordium components used

| Component | Used for | Status |
|---|---|---|
| Agent Registry (CIS-8004) + Agent Card | L1 agent identity: agent #1505, card hosted in this repo | ✅ Live on testnet |
| Verified by Concordium badge | L1 five checks (registry, active, URL, bytes, owner) | ✅ `badge_valid: true`; gateway check `ok: true` |
| CIS-8 external key binding | L1: EVM key (`eip155:84532`) that signs every request | ✅ Bound to the agent owner |
| Register Data | L2 work orders and revocations ([issue, sponsored](https://ccdexplorer.io/testnet/transaction/ffd8f75ffddebc1719a0d551dc53e1053532b8572c8e74c1687b35b46bd19030) · [revoke](https://ccdexplorer.io/testnet/transaction/aa1cac7f1a2eb1802faedfef223ad35be2c990dba284a978ab33516cbe2c4ab9)), L4 audit anchors (`MGATE-AUD`, before each level-2 action) | ✅ L2 and L4 live on testnet |
| Verify & Access V1 | L3 human approval bound to the action (`ResourceID` = action digest; VRA anchored by the gateway, proof checked with `VerificationAuditRecordV1.createChecked`, VAA anchored) | ✅ Live on testnet with Browser Wallet |
| Sponsored transactions | Fees paid by the gateway, not the agent or engineer | ✅ Work-order anchor sponsored by the gateway account |
| x402 (`@x402/concordium`) | 0.5 per level-2 action from the agent wallet, gateway as facilitator and fee sponsor, budget per work order in the same asset | ✅ Live on testnet, in CCD and in EUDemo |
| Protocol-level token (PLT) | Prices and budgets in the EUDemo euro stablecoin; the agent wallet and the customer are on its allow list (EU nationality proved with a ZK proof); the agent pays no CCD | ✅ [0.5 EUDemo paid for an approved deploy](https://ccdexplorer.io/testnet/transaction/0e4cec1ba0fadfea8834a9d94533f814c70be6d6714219652bc5fbcf1c84e62b), sponsored by the customer |
| Smart contract (our own, Rust) | Performance bond per work order: Agent Registry owner check by cross-contract call, payout to the customer on an unhealthy deploy, release to the provider, per-agent record across customers | ✅ `<13261,0>` live on testnet, [verifiable build](contracts/dist/mgate-bond-0.1.0.tar) |
| Concordium ID App | L3 approval and provider onboarding from a phone (WalletConnect QR, deep link); named approver by first and last name | ✅ Live on testnet |

## 6. Team

| Name | Role | GitHub |
|---|---|---|
| D. Holmes | Lead | dholmes0207 |
| *(teammate)* | | |

## 7. License

[Apache-2.0](LICENSE). Concordium SDKs and APIs remain under their own licenses.
