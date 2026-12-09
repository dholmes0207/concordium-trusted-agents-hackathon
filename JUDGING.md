# MandateGate for judges: five minutes, no wallet

MandateGate is the customer-side checkpoint for AI agents that operate someone else's infrastructure.
**No proof on Concordium, no action.** The provider's agent (HolmesGPT, unchanged) can read logs, restart and deploy
on the customer's Kubernetes cluster only through the customer's gateway. The gateway checks on Concordium who the agent
is, who authorised what, which named engineer approved the risky step, and that the provider has a **performance bond**
at stake. Then it anchors the record.

## 1. Watch (3 min)
Demo video (2:57): https://www.youtube.com/watch?v=-rEfkMN4OEs

Or try it live: the [Incident Drill](https://demo.mandategate.ryzn.pro/) puts you in the on-call seat on testnet. TEAM DEMO approves without a
wallet; your own Concordium ID App works too. Uptime and the chain follower are on [`/status`](https://demo.mandategate.ryzn.pro/status).
If the public runs of the day are used up, the **invite link in our submission** opens a reserved pool of runs for judges.
If the drill is down, nothing is lost: everything it does is on chain, so sections 2 and 3 below work without it
(the [fallback page](https://dholmes0207.github.io/concordium-trusted-agents-hackathon/drill-unavailable.html) lists the same links).

## 2. Check the evidence yourself (1 min, no keys)
**No install:** open [Check it yourself](https://dholmes0207.github.io/concordium-trusted-agents-hackathon/dashboard/#/verify). Your browser runs the same 20 checks (the same code, `packages/gateway/src/evidence.ts`) against Concordium's public testnet node over gRPC-web.

Or from a checkout:
```bash
pnpm install
pnpm verify:testnet
```
This reads testnet from a public node and checks 20 things, including:
- company A owns agents #1505 and #1558 in the Agent Registry;
- the provider record, the work order and its revocation are anchored by the owner account, with fees sponsored by the customer;
- an approval request (VRA) bound to the action digest, and the engineer's verified proof (VAA);
- the x402 payments from the agent's wallet, in CCD and in the EUDemo stablecoin (the agent paid no CCD for the second one);
- the audit head anchored *before* the deploy ran;
- the bond contract `<13261,0>`: it runs the published module, it is bound to the Agent Registry, and the agent's record across all customers.

Add `--json` to get machine-readable output. The exit code is 0 when every check passes.

## 3. Try to break it (1 min, nothing spent)
```bash
pnpm attacks
```
This runs 17 attacks against the real gateway code. The chain side is replaced by in-memory stand-ins.

| # | Attack | Refused with |
|---|---|---|
| 1 | Impersonation: another key claims to be agent #1505 | `key_not_bound_to_agent` |
| 2 | Tampering: the signed version is changed in transit | `params_mismatch` |
| 3 | Replay of a captured request | `replayed_request` |
| 4 | Forged work order (never anchored) | `work_order_not_anchored` |
| 5 | Prompt injection: delete customer data | `work_order_out_of_scope` |
| 6 | Restart storm beyond the work order's limit | `rate_limited` |
| 7 | Provider revoked the work order | `work_order_revoked` |
| 8 | Customer pressed the kill switch | `work_order_suspended_by_customer` |
| 9 | Deploy with no performance bond | `bond_missing` |
| 10 | A verified person who is not the named engineer approves | `approver_not_named_in_work_order` |
| 11 | Approval proof made for another action | `resource_id_is_not_the_action_digest` |
| 12 | Compromised approval page shows a different action | the approve button is disabled (digest check in the browser) |
| 13 | The engineer says no | `rejected_by_approver` |
| 14 | Someone presses the dashboard's kill switch without signing in | `sign_in_required` |
| 15 | A signed-in viewer presses the kill switch | `forbidden` (needs `agents.stop`) |
| 16 | Another website makes the owner's browser press it (cross-site request) | `csrf` |
| 17 | Password guessing on the owner account | `locked` |

The script then shows that the honest path still works: a bonded deploy, approved by the named engineer, runs. CI runs
this on every push.

## 4. Read the code where it matters
| What | Where |
|---|---|
| The decision pipeline (L1 → L2 → bond → L3 → x402 → L4 → execute → outcome) | [`packages/gateway/src/gateway.ts`](packages/gateway/src/gateway.ts) `handle()` |
| Performance bond contract (Rust): the registry owner check, the payout on a failed deploy, the release back to the provider | [`contracts/mgate-bond/src/lib.rs`](contracts/mgate-bond/src/lib.rs) and its [tests](contracts/mgate-bond/tests/tests.rs) |
| Approval digest D and its in-browser check ("what you see is what you sign") | [`packages/core/src/approval.ts`](packages/core/src/approval.ts), [`packages/gateway/web/digest-check.ts`](packages/gateway/web/digest-check.ts) |
| Verify & Access V1 (wallet and ID App, named approver) | [`packages/gateway/src/verifier.ts`](packages/gateway/src/verifier.ts), [`approvals.ts`](packages/gateway/src/approvals.ts) |
| Work orders and revocation followed block by block (fail closed) | [`packages/gateway/src/mandates.ts`](packages/gateway/src/mandates.ts) |
| Outcome check after a deploy | [`packages/gateway/src/outcomes.ts`](packages/gateway/src/outcomes.ts) |

## 5. Verify the contract's source
The bond module was built as a verifiable build. Its source archive is published at
[`contracts/dist/mgate-bond-0.1.0.tar`](contracts/dist/mgate-bond-0.1.0.tar), and the link is embedded in the module.
```bash
cargo concordium verify-build --module contracts/dist/mgate_bond.wasm.v1   # "Source and module match."
```

## The four criteria, briefly
- **Depth of integration**: Agent Registry (CIS-8004) and badge; sign-in to the customer's dashboard with the Concordium ID App; CIS-8 key binding; Register Data anchors; sponsored transactions; Verify & Access V1 from the Browser Wallet and the ID App, with a named approver; x402 in the EUDemo stablecoin (a protocol-level token); our own smart contract that reads the Agent Registry; MCP.
- **Credible path to production**: [docs/path-to-production.md](docs/path-to-production.md) has a dated roadmap to a closed mainnet pilot in March 2027 with its limits (bond, spending, volume), mainnet facts we checked (registry `<10082,0>`, the fee rate), costs in euros per action (about €0.08 per approved deploy, €0.03 batched), the business identity route (Global FinReg) and the move from the bond contract to Protocol-Level Locks.
- **It works**: a real Kubernetes cluster and the real HolmesGPT. Every claim is checkable on chain (`pnpm verify:testnet`). 114 TypeScript tests and 7 contract tests run in CI. The Incident Drill ran 138 test runs on 6 and 7 Dec with every transaction linked ([evening](deploy/drill/test-log-2026-12-06-evening.md), [night](deploy/drill/test-log-2026-12-06-night.md)), including one failure we found, fixed and wrote up; after the fix, 124 runs in a row without a failure.
- **Usefulness**: managed-service providers already let AI agents touch customers' production systems. The customer can now check every step, and the provider has money at stake that it only gets back when its deploys turn out healthy.
