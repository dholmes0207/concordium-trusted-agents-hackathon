# Path to production

> What it would take to run MandateGate on mainnet in front of real users, with dates. Winners can apply to
> Concordium's Grants Program, so this page is also the outline of a grant plan.
> Dates are our targets as of 6 Dec 2026. Rows that depend on Concordium say which release they wait for,
> and Concordium's own roadmap dates can move.

## 1. Target users and market

- **Who uses it:** managed-service providers and platform teams that let AI agents (HolmesGPT, Claude Code,
  in-house agents) operate customer infrastructure, and the customers who have to allow it.
- **Who pays:** the customer runs the gateway and pays the on-chain fees (it is the party protected); the
  provider gets a way to win customers that do not accept "trust our agent".
- **Why now:** agents already ask a human before mutating actions, but that approval and the agent's
  identity live inside the provider's tooling, where the customer cannot check them. Record-keeping
  expectations such as EU AI Act Article 12 push towards logs a third party can verify.
- **How we differ:** policy engines and approval bots inside the agent stack are trusted by the side that
  runs them. MandateGate moves the checks to the customer's side and makes identity, mandate, approval,
  payment, money at stake and records verifiable on a public chain, without changing the agent.

## 2. Where we are (6 Dec 2026, testnet)

Works end to end on Concordium testnet, each step checkable from a public node
([20 checks in your browser](https://dholmes0207.github.io/concordium-trusted-agents-hackathon/dashboard/#/verify),
or `pnpm verify:testnet`; details in [concordium-integration.md](concordium-integration.md)):

- **Identity:** agents #1505 and #1558 in the Agent Registry with the Verified by Concordium badge; every call signed
  with a CIS-8-bound EVM key; a provider record anchored by the owner account and confirmed by a verified person.
- **Mandate:** signed work orders anchored on chain, revocable at any block, narrowing delegations to a sub-agent,
  a fail-closed chain follower.
- **Approval:** Verify & Access V1 from the Browser Wallet or the ID App, bound to the action digest; a work order can
  name the one engineer allowed to approve (name revealed to the customer's gateway only).
- **Payment:** x402 in the EUDemo stablecoin (a protocol-level token); the agent wallet holds no CCD, the customer
  sponsors the fee.
- **Money at stake:** our bond contract `<13261,0>` checks the Agent Registry owner before it accepts a bond and pays
  the customer when a deploy turns out unhealthy.
- **Records:** hash-chained audit anchored before each privileged action; customer dashboard with five roles and
  sign-in with the ID App; a kill switch.
- **Quality:** real Kubernetes (kind) and the real HolmesGPT, unchanged; 114 TypeScript tests and 7 contract tests in
  CI; 17 attacks refused (`pnpm attacks`).
- **Operations:** the public drill runs as a service with a [threat model](security/threat-model.md) (11 threats,
  each with its control and its test), per-visitor and global limits load-tested
  ([report](ops/load-test-2026-12-07.md)), a [release process](ops/release.md) (PR, CI, local staging, tag, deploy,
  smoke test, rollback), a [runbook](ops/runbook.md) and a [changelog](../CHANGELOG.md).

## 3. Mainnet facts we checked

| Fact | Value | How we know |
|---|---|---|
| Agent Registry on mainnet | CIS-8004 `<10082,0>`, CIS-8 `<10081,0>` | Read from a mainnet node (`GetInstanceInfo`), 6 Dec 2026 |
| Fee rate on mainnet | €1 per 50,000 NRG (€0.00002 per NRG), paid in CCD at the current rate | Mainnet chain parameters (`euroPerEnergy`), 6 Dec 2026 |
| Energy per transaction | The protocol charges the same energy on both networks; we measured ours on testnet (table in section 7) | Our own testnet transactions |
| Agent registration | Sponsored by Concordium's sponsor service, so a provider needs no CCD to register | Workshops 2 and 3 |
| Business identity | Global FinReg issues company identities (legal name, country, business number, LEI) to the Browser Wallet and the ID App | Concordium team on Discord, 3 Dec 2026 |
| Euro stablecoin | EURQ (MiCA-licensed) planned on mainnet for December 2026 | Concordium roadmap, Workshop 3 |

## 4. Roadmap

| By | Milestone | What ships | Waits for | Done when |
|---|---|---|---|---|
| 31 Dec 2026 | **M0. Testnet hardening** | Incident Drill hosted for anyone to try; drill quotas per verified person with the Concordium ID App (sybil resistance) and a CDN/WAF in front; external review of our envelope, digest and anchor formats; gateway packaged as a container with a Helm chart; EURQ on testnet next to EUDemo | — | A stranger can run the drill and `verify:testnet` passes from the hosted page |
| 31 Jan 2027 | **M1. Mainnet identity and contract** | Agents registered on the mainnet registry `<10082,0>` by an account created from the provider's Global FinReg business identity; gateway requires the `legalName`/LEI proof at onboarding; bond contract reviewed by an independent auditor, then deployed on mainnet with caps (section 5); approval through Human Consent Request when it ships, Verify & Access V1 until then | Human Consent Request (in testing) | `verify:mainnet` (same checks, mainnet addresses) passes against our own pilot agents |
| 28 Feb 2027 | **M2. Keys out of files** | Gateway and agent keys in a KMS or an MPC custodian such as Dfns; agent key in Concordium Signer once it ships; x402 hot wallet with a balance limit; company account as a multi-signature account | Concordium Signer (planned Feb 2027) | No signing key is readable by the gateway process |
| 31 Mar 2027 | **M3. Closed mainnet pilot** | One provider and one customer, on a real cluster, within the limits in section 5; prices and budgets in EURQ; payments settled in one batch per day | EURQ on mainnet | 30 days of pilot with every privileged action approved, paid, anchored and checkable |
| 30 Jun 2027 | **M4. Money held by the protocol** | Bonds and work-order budgets in Protocol-Level Locks instead of our contract; Verify & Pay for agents; dispute step before a payout above a threshold (a second verdict from the provider's own health check); gateway replicas with a database and our own nodes | Protocol-Level Locks (planned Jan 2027), Verify & Pay | A failed deploy pays the customer from a protocol lock |
| H2 2027 | **M5. General availability** | Self-hosted gateway package, provider onboarding tool, adapters for CI/CD and cloud APIs besides Kubernetes, SSO for the customer's operators | — | Three paying customer environments |

If a Concordium release slips, the milestone ships with the current component (V&A V1 instead of Human Consent Request,
KMS instead of Concordium Signer, our bond contract instead of Protocol-Level Locks) and swaps it in later; each
integration lives in one module (`agents.ts`, `verifier.ts`, `payments.ts`, `bonds.ts`, `chain.ts`).

## 5. Limits for the mainnet pilot (M3)

Chosen by us to keep the first real money small and every failure cheap:

| Limit | Value |
|---|---|
| Parties | One provider, one customer, one cluster |
| Actions | Read-only actions plus restart, scale and deploy to named services; delete and data actions stay out of scope |
| Work order | At most 7 days; one named approver (or a list of up to 3) required for every level-2 action |
| Spending | At most €20 of EURQ per work order for x402 prices |
| Bond | At most €500 per work order; at most €50 paid to the customer per failed deploy |
| Volume | At most 50 privileged actions per day |
| Failure mode | Fail closed: if the chain view is stale, the anchor fails or the approval is missing, nothing runs |
| Exit | The customer's kill switch, or the provider's revocation, stops the work order within one block |

## 6. Gaps between the hackathon build and production

| Area | Hackathon | Production (milestone) |
|---|---|---|
| Company identity | Provider record signed and anchored by the owner account, confirmed by a verified person; the business-name proof is implemented, but the testnet business identity needs real company documents | Agents owned by a Global FinReg business account, `legalName`/LEI required (M1) |
| Approval | V&A V1; the wallet does not show the request context, so our page shows the action and recomputes its digest | Human Consent Request, which shows the context in the wallet (M1) |
| Approver binding | Salted commitment to one approver in the work order | Approver lists, rotation and break-glass rules (M1) |
| Keys | Files with mode 600, or hosting secrets for the hosted drill | KMS, then Concordium Signer; multi-signature company account (M2) |
| Payments | EUDemo on testnet; one sponsored transfer per action | EURQ; one settlement per day per work order (M3) |
| Bond | Our contract trusts the customer's verdict, capped per failure and by the bond | Independent audit (M1); dispute step and Protocol-Level Locks (M4) |
| Storage and scale | One gateway process, JSON-lines files | Database, replicas sharing one transaction queue per account (M4) |
| Chain access | Public nodes and the hosted Agent Registry services | Our own nodes, the hosted services as fallback, alerts on chain lag (M4) |
| Compliance and privacy (GDPR, EU AI Act) | Audit records stay off chain, only hashes are anchored; no personal data stored, only salted hashes | Retention policy, data-processing agreement between provider and customer, mapping to Article 12 (M3) |
| Public demo abuse | Per-visitor limits, escalating temporary bans, a reserved pool of runs behind an invite link for judges, a fallback page ([threat model](security/threat-model.md)) | **Sybil resistance with Concordium ID**: each verified person gets their own quota, keyed on a salted hash of an identity attribute proven with Verify & Access, so many IP addresses no longer means many visitors; a CDN/WAF in front (M0) |
| Security review | Internal tests and `pnpm attacks`; `pnpm audit` leaves two advisories: zod 3 (memory use on oversized input, which request size caps of 64 KB and 4 KB keep out) and uuid in the Concordium SDK (a code path we do not call) | External review of formats (M0) and of the contract (M1); move to zod 4 (M0); penetration test of the gateway (M3) |

## 7. Costs per privileged action on mainnet

Energy measured from our own testnet transactions; euros at the mainnet rate of €0.00002 per NRG.

| Transaction (who pays) | Energy (NRG) | Mainnet cost | Frequency |
|---|---|---|---|
| Approval request, VRA (customer's gateway) | 547 | €0.011 | Per approved action |
| Approval verified, VAA (customer's gateway) | 547 | €0.011 | Per approved action |
| x402 payment in a PLT, sponsored (customer) | 791 | €0.016 | Per action today; per day when batched |
| Audit anchor before execution (customer's gateway) | 536 | €0.011 | Per action today; one per burst when batched |
| Outcome recorded in the bond (customer's gateway) | 1,483 | €0.030 | Per bonded deploy; per day when batched |
| Work order anchor, sponsored (provider) | 662 | €0.013 | Once per work order |
| Bond posted, with the Agent Registry check (provider) | 2,341 | €0.047 | Once per work order |
| Bond released (customer, or anyone after expiry) | 1,373 | €0.027 | Once per work order |

- **Today:** about 3,900 NRG, **€0.08 per approved deploy**, plus €0.09 once per work order.
- **With batching** (daily settlement, one anchor per burst, outcomes recorded once a day; 10 deploys a day): about
  1,400 NRG, **€0.03 per deploy**, of which the two proofs (VRA, VAA) are most.
- Read-only actions cost nothing beyond the periodic audit anchor (€0.011 every 5 minutes while the gateway is busy).
- Because fees are pegged to the euro, these costs do not move with the CCD price.

## 8. Business model

- **Revenue:** a subscription for the gateway per customer environment (self-hosted or hosted), priced per number of
  agents; optional hosted verification and dashboard.
- **x402 price per privileged action:** a stake the customer keeps, not our revenue; it makes a runaway agent cost its
  provider money before the bond is touched.
- **Unit economics:** on-chain cost stays under €0.10 per approved deploy (section 7), small next to the cost of a
  bad production deploy or an engineer's time to review it.

## 9. Risks

- **Concordium releases slip** (Human Consent Request, Concordium Signer, EURQ, Protocol-Level Locks): every milestone
  ships with the current component and swaps the new one in later (section 4).
- **Wallets do not show the approval context soon:** our approval page recomputes the action digest in the browser;
  Human Consent Request removes the gap.
- **Providers resist a customer-side gateway:** the agent needs no change, and the provider gains a selling point
  ("our agent carries a bond and a public record").
- **The customer's verdict decides payouts from the bond:** capped per failure and per bond in the pilot; a dispute
  step with a second verdict before larger payouts (M4).
- **New formats change:** each integration is one module, covered by tests and by `verify:testnet`.
