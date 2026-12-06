# Nộp bài Checkpoint 2 (bản nháp để dán, 02/12/2026)

> Hạn: **T5 10/12, 06:59 sáng giờ VN** (= T4 09/12 23:59 UTC). Nơi nộp: encodeclub.com → My Dashboard → Concordium Trusted Agents
> Hackathon → ô "Checkpoint 2/2: Final Submissions" → **Submit Now**. Bạn tự dán và bấm nộp; mình không nộp thay.
> Trước khi nộp: điền link video, kiểm mọi link bằng cửa sổ ẩn danh, cập nhật số liệu nếu có thay đổi (ID App, danh tính doanh nghiệp).

---

## Description

```text
MandateGate lets a company's AI DevOps agent work on a customer's infrastructure without the customer having to trust it blindly.

The agent stays unchanged (we run HolmesGPT, the open-source SRE agent; Claude Code works too). Every tool call goes through the customer's gateway, which checks on Concordium testnet, before anything runs:
1. Identity: the agent is registered in the Agent Registry (#1505), carries a valid Verified by Concordium badge, and signs each call with its CIS-8-bound key.
2. Mandate: its owner (Acme Ops) issued a scoped, time-limited work order, anchored on chain and revocable; the gateway follows revocations block by block and fails closed.
3. Skin in the game: the provider posts a performance bond per work order in our own smart contract (Rust, verifiable build), which checks with the Agent Registry that the provider owns the agent. Deploys are refused without a live bond. After each deploy the gateway checks the outcome on the customer's systems (right version, replicas ready, no errors since the deploy) and records it in the contract: unhealthy, the contract pays part of the bond to the customer at once; the rest always goes back to the provider when the work order ends. The contract keeps every agent's record across all customers, readable by any future customer. Privileged actions are also paid from the agent's own wallet via x402 (0.5 CCD, within the work order's budget, settled only after approval).
4. Human approval: deploys are held until the engineer named in the work order approves exactly that action with a Concordium ID proof from the ID App or the Browser Wallet (Verify & Access V1, the action's digest as ResourceID). The approval page recomputes that digest in the browser, so what the engineer reads is what they sign. Only age and, for a named engineer, first and last name are disclosed, to the customer's gateway only.
5. Record: every request, decision, approval, payment and execution is hash-chained and anchored on chain before risky actions run.

The customer also knows who stands behind the agents: the account that owns them signed and anchored on chain "Acme Ops operates agents #1505 and #1558", and a verified person confirmed it with the Concordium ID App; agents without such a record are refused.

Agents can delegate: HolmesGPT hands "watch Payments for 30 minutes, at most 2 restarts" to a registered sub-agent (#1558) with a signed delegation that can only narrow its own mandate; the gateway checks the chain on every call, and stopping the parent stops the child.

Each agent builds a track record: per customer from the anchored audit log, and across customers in the bond contract.

Judges can check everything without a wallet: `pnpm verify:testnet` re-checks 19 on-chain facts from a public node, and `pnpm attacks` runs 17 attacks against the real gateway and its dashboard (impersonation, tampering, replay, forged or revoked work orders, prompt injection, no bond, wrong engineer, proof for another action, compromised approval page, a viewer or an outside website pressing the kill switch, password guessing...), all refused. See JUDGING.md.

The customer's team sees it all live on a dashboard with sign-in and five roles enforced by the gateway (owner, approver, developer, auditor, viewer; people sign in with a password or with the Concordium ID App, and every sign-in and role change is in the audit log), in plain English or Vietnamese with an audit view, approves from it, chats with HolmesGPT in an Agent console, and can stop any agent with a kill switch whose stop is anchored on chain. Customer B's systems are a real Kubernetes cluster (kind).
```

## Code

```text
https://github.com/dholmes0207/concordium-trusted-agents-hackathon
```

## Demo Video

```text
<link YouTube/Loom, public or unlisted — điền sau khi quay>
```

## Testnet link

```text
Agent #1505 (registered): https://ccdexplorer.io/testnet/transaction/105b018650e557f75b1ebd940be2c2f5a2594b84ff2f80c8bd0558b24991bb65
All on-chain evidence (agent, sub-agent, work orders, approvals, payments, audit anchors): https://github.com/dholmes0207/concordium-trusted-agents-hackathon/blob/main/docs/concordium-integration.md
Live agent verification page: https://dholmes0207.github.io/concordium-trusted-agents-hackathon/
```

## Which Concordium components does your project use?

```text
- Agent Registry (CIS-8004) and Agent Card: agent #1505 and sub-agent #1558, cards pinned by hash; the gateway checks them on every call (hosted Agent Registry MCP).
- Verified by Concordium badge: part of the identity check; re-run live on our public agent page.
- CIS-8 external key registry: the agents' EVM signing keys (eip155:84532) bound to their owner; requests and delegations are signed with them.
- Concordium ID / Verify & Access V1: human approval of each risky action from the Concordium ID App (WalletConnect, identity credential) or the Browser Wallet (account credential); the action digest is the ResourceID, the request (VRA) and the verified result (VAA) are anchored. Also used at provider onboarding, bound to the provider record (business legalName proof implemented).
- x402 (@x402/concordium) with sponsored transactions: 0.5 CCD per privileged action from the agent's wallet; the customer's gateway is the facilitator and pays the fees.
- Register Data anchors: work orders, revocations, the provider record (sent by the agents' owner account) and the audit log head (EU AI Act Article 12 style record keeping).
- Sponsored transactions: the gateway pays fees for work-order anchors and payments.
- MCP: agents reach the gateway over MCP without modification.
- Smart contract (our own, Rust/concordium-std, verifiable build): the performance bond contract <13261,0>; cross-contract call to the Agent Registry (balanceOf) to check the provider owns the agent; holds CCD, pays the customer on unhealthy outcomes, releases the rest to the provider; per-agent record across customers.
```

## Your path to mainnet

```text
Full plan: https://github.com/dholmes0207/concordium-trusted-agents-hackathon/blob/main/docs/path-to-production.md

Users: managed-service providers whose AI agents operate customer systems, and the customers who must allow it (the customer runs the gateway and pays the fees; the provider posts the bond).

Dated plan (targets as of 6 Dec 2026):
- Dec 2026, testnet hardening: hosted Incident Drill, external review of our envelope/digest/anchor formats, gateway as a container + Helm chart, EURQ on testnet.
- Jan 2027, mainnet identity and contract: agents on the mainnet Agent Registry <10082,0> (registration is sponsored), owned by an account from the provider's Global FinReg business identity with legal name/LEI required; bond contract independently audited, then deployed with caps; Human Consent Request for approvals when it ships.
- Feb 2027, keys out of files: KMS, then Concordium Signer for the agent key; multi-signature company account.
- Mar 2027, closed mainnet pilot: one provider, one customer, one cluster; EURQ prices with daily settlement; limits: work orders up to 7 days, up to EUR 20 of spending and a EUR 500 bond per work order, up to EUR 50 paid per failed deploy, 50 privileged actions a day, fail closed.
- Jun 2027: bonds and budgets in Protocol-Level Locks, Verify & Pay, a dispute step before larger payouts.
- H2 2027: self-hosted product with onboarding and CI/CD/cloud adapters.

Costs: energy measured on testnet, priced at the mainnet rate (EUR 1 per 50,000 NRG): about EUR 0.08 per approved deploy today, about EUR 0.03 with batching, plus EUR 0.09 once per work order. Fees are pegged to the euro, so they do not move with the CCD price.
```

## Slides (tuỳ chọn)

```text
<link slide nếu làm>
```

## Live Demo (tuỳ chọn)

```text
Runs locally (gateway on the customer's side); see the README "Run it locally" section and the demo video.
```

---

### Kiểm trước khi bấm nộp
- [ ] Link video mở được khi chưa đăng nhập.
- [ ] Repo public, README có link video.
- [ ] Mở 2–3 link CCDExplorer ở trên bằng cửa sổ ẩn danh.
- [ ] Nếu đã làm ID App hoặc danh tính doanh nghiệp: thêm một câu vào Description và Which components.
- [ ] Nộp sớm, ít nhất vài giờ trước hạn.
