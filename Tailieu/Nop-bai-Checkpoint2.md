# Nộp bài Checkpoint 2 (bản để dán, cập nhật 08/12/2026)

> Hạn: **T5 10/12, 06:59 sáng giờ VN** (= T4 09/12 23:59 UTC). Nơi nộp: encodeclub.com → My Dashboard → Concordium Trusted Agents
> Hackathon → "Checkpoint 2/2: Final Submissions" → **Submit Now** (đã thấy nút này ngày 08/12). Bạn tự dán và bấm nộp.
> Mỗi ô dưới đây là một khối `text`: copy nguyên khối. Hai chỗ `<…>` cần điền: link video, và link mời cho giám khảo
> (chạy `npx tsx packages/gateway/scripts/drill-invite.ts` trên máy; **link mời chỉ dán vào form, không đưa vào repo hay Discord**).

---

## Description

```text
AI agents now restart services and deploy to production for their owners' customers. The customer cannot check which agent is calling, what it was allowed to do, or whether a human really approved a risky action. MandateGate is a gateway on the customer's side that answers all three on Concordium before anything runs: no proof on Concordium, no action.

The agent stays unchanged: any MCP agent works. We run the open-source SRE agent HolmesGPT on a real Kubernetes cluster, and OpenAI's Codex over MCP on our hosted drill; Claude Code works the same way. Every tool call is checked:
1. Identity: agent #1505 in the Agent Registry, Verified by Concordium badge, each call signed with its CIS-8-bound key.
2. Mandate: a scoped, time-limited work order anchored on chain by its owner, revocable at once; the gateway follows revocations and fails closed.
3. Human approval: a production deploy is held until a verified person approves exactly that action with the Concordium ID App (Verify & Access V1, the action digest as ResourceID; a work order can name the one engineer allowed).
4. Payment: 0.5 EUDemo per deploy via x402 from the agent's own wallet, inside the work order's budget; the agent holds no CCD, the customer sponsors the fee.
5. Accountability: a performance bond per work order in our own Rust contract, which checks the Agent Registry owner; an unhealthy deploy pays part of it to the customer. Every request, decision, approval and payment is hash-chained and anchored on chain before the action runs.

Try it in 5 minutes, no wallet: the live Incident Drill puts you in the on-call seat (approve with your own ID App or TEAM DEMO, fire five attacks, pull the kill switch, verify the run's anchor in your browser), or bring your own agent over MCP. Your browser can re-check 20 on-chain facts against a public node; `pnpm attacks` runs 17 attacks, all refused.

It already runs as a public service: threat model, load test, per-visitor limits and automatic bans, a runbook, tagged releases. Testing with real agents (Codex) found two bugs in our bond outcome logic; both are fixed, with every transaction linked in the repo.
```

## Code

```text
https://github.com/dholmes0207/concordium-trusted-agents-hackathon (start with JUDGING.md)
```

## Demo Video

```text
<link YouTube, Unlisted hoặc Public — điền sau khi quay>
```

## Testnet link

```text
Approval with a real Concordium ID App on the hosted drill (7 Dec): request https://ccdexplorer.io/testnet/transaction/b3f6dbc2fd51a35105cf6d32b5e3d11ffd5ae3ee0091f888de6a88d5e7dd668d · verified approval https://ccdexplorer.io/testnet/transaction/d7b26952b12fc1cd2e150fdf38c618279e51feca02d7d4f066653967ecaa987b · 0.5 EUDemo payment https://ccdexplorer.io/testnet/transaction/505545cb68c4e09d9f215d057742af30e7da76dacbe699cfd789f1626b31545f · audit anchor https://ccdexplorer.io/testnet/transaction/ac0c377aa5c158f959d01bf001f0d732dc05d42d033094d204991d0ea265e5e3 · bond outcome https://ccdexplorer.io/testnet/transaction/d78bed51dc5848213140fe2d4cdea6c1415e773a2be19df5f906958fe051aeec
Bond contract: https://ccdexplorer.io/testnet/instance/13261/0
Agent #1505 registration: https://ccdexplorer.io/testnet/transaction/105b018650e557f75b1ebd940be2c2f5a2594b84ff2f80c8bd0558b24991bb65
All evidence, linked: https://github.com/dholmes0207/concordium-trusted-agents-hackathon/blob/main/docs/concordium-integration.md
```

## Which Concordium components does your project use?

```text
- Agent Registry (CIS-8004) + Agent Card: agents #1505 and #1558, cards pinned by hash, checked on every call (hosted Agent Registry MCP).
- Verified by Concordium badge: part of the identity check.
- CIS-8 external keys: the agents' EVM signing keys bound to their owner; every request and delegation is signed with them.
- Concordium ID / Verify & Access V1: per-action human approval from the Concordium ID App (WalletConnect) or the Browser Wallet; the request (VRA) and the verified result (VAA) are on chain; also provider onboarding and dashboard sign-in.
- Protocol-level token EUDemo + x402 (@x402/concordium): the agent pays 0.5 EUDemo per deploy; our gateway is the facilitator.
- Sponsored transactions: the customer pays the fees; the agent's wallet holds no CCD.
- Register Data anchors: work orders, revocations, the provider record, and the audit log head before each privileged action.
- Smart contract (our own, Rust/concordium-std): performance bond <13261,0>, cross-contract check of the Agent Registry owner, pays the customer on unhealthy outcomes, keeps each agent's record across customers.
- MCP: any MCP agent (HolmesGPT, Codex, Claude Code…) reaches the gateway unchanged.
```

## Your path to mainnet

```text
Full plan: https://github.com/dholmes0207/concordium-trusted-agents-hackathon/blob/main/docs/path-to-production.md

Users: managed-service providers whose AI agents operate customer systems, and the customers who must allow it (the customer runs the gateway and pays the fees; the provider posts the bond).

Today: the hosted drill runs as a public service with a threat model, load test, runbook, release process and changelog (docs/security, docs/ops).
- Dec 2026: testnet hardening (container + Helm chart, external review of our formats, drill quotas per verified person with the ID App, EURQ on testnet).
- Jan 2027: agents on the mainnet Agent Registry <10082,0> (sponsored registration) owned by a Global FinReg business identity with legal name/LEI; bond contract audited, then deployed with caps; Human Consent Request for approvals when it ships.
- Feb 2027: keys in a KMS, then Concordium Signer; multi-signature company account.
- Mar 2027: closed mainnet pilot, one provider and one customer, EURQ prices; caps: 7-day work orders, EUR 20 spend and a EUR 500 bond per work order, EUR 50 max payout per failed deploy, 50 privileged actions a day, fail closed.
- Jun 2027: bonds and budgets in Protocol-Level Locks, Verify & Pay, a dispute step.
Costs at the mainnet rate (EUR 1 per 50,000 NRG): about EUR 0.08 per approved deploy (EUR 0.03 batched), euro-pegged.
```

## Slides (tuỳ chọn)

```text
<link slide nếu làm>
```

## Live Demo

```text
https://demo.mandategate.ryzn.pro/ (Incident Drill on live testnet; status: https://demo.mandategate.ryzn.pro/status)
For judges, a reserved pool of runs that public visitors cannot use up: <LINK MỜI — dán từ drill-invite.ts>
If the drill is ever down, everything it does is on chain: https://dholmes0207.github.io/concordium-trusted-agents-hackathon/dashboard/#/verify
```

---

### Kiểm trước khi bấm nộp
- [ ] Đã điền link video và link mời (2 chỗ `<…>`).
- [ ] Link video mở được trong cửa sổ ẩn danh; README có link video.
- [ ] Mở thử link mời trong cửa sổ ẩn danh: trang drill hiện "reserved runs left today".
- [ ] Mở 2–3 link CCDExplorer ở trên bằng cửa sổ ẩn danh.
- [ ] Nộp sớm (tối 09/12 giờ VN là muộn nhất); sau đó không deploy gì nữa.
