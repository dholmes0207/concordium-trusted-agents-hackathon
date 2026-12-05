# Concordium integration

> Judging focuses on **integration depth** and a **credible path to production**. This page is the
> evidence: for each component, what it does in MandateGate and the proof on testnet.

## Network and accounts

| | |
|---|---|
| Network | Concordium **testnet** (`ccd:4221332d34e1694168c2a0c0b3fd0f27`), gRPC `grpc.testnet.concordium.com:20000` |
| Agent | **#1505** in the Agent Registry (CIS-8004 `<12802,0>`), badge `JyP9Y8gnY2peWyyQMsrAk` |
| Agent Card | [agent-card/mandate-gate-devops-agent.json](../agent-card/mandate-gate-devops-agent.json), served from [raw.githubusercontent.com](https://raw.githubusercontent.com/dholmes0207/concordium-trusted-agents-hackathon/main/agent-card/mandate-gate-devops-agent.json), SHA-256 pinned on chain |
| Live verification page | https://dholmes0207.github.io/concordium-trusted-agents-hackathon/ (six checks run in the visitor's browser) |
| Company A (agent owner, work-order issuer) | [`3zKuq9cg…oXoNL6s`](https://ccdexplorer.io/testnet/account/3zKuq9cgzYgSs1cXE2ugGq3WkBNkPsAChj1fLSH8HhoQXoNL6s) |
| Customer B (gateway, fee sponsor, payment recipient) | [`2zmbEkwH…QLWch8`](https://ccdexplorer.io/testnet/account/2zmbEkwHcYCMz6369NicRQmu1bpxGS33KRM2PE4QAxUfQLWch8) |
| Agent wallet (x402 payer) | [`4WZGyWnH…6gZxPCaYb9`](https://ccdexplorer.io/testnet/account/4WZGyWnHBfXRPpv2BZLcXt3AKQADYjkpwNxkb6DL6gZxPCaYb9) |
| Agent signing key | EVM `0xA3198Ee065B9f633aa36030C34310836Bf37c650` (`eip155:84532`), bound with CIS-8 |
| Sub-agent | **#1558** "MandateGate Payments Watcher", card [agent-card/mandate-gate-payments-watcher.json](../agent-card/mandate-gate-payments-watcher.json), key `0x7bd7Bbf443Fdd5360E0C0A170f2C62D0903e470C` bound with CIS-8 |

## Components

### Agent Registry (CIS-8004) and Agent Card
- **Why:** the customer must know which agent is calling and who is accountable for it before anything runs.
- **How:** the agent was registered by script (`spikes/s0-agent-key`), its card hosted in this repo and its
  hash pinned with `setAgentURI`. On every call the gateway (`packages/gateway/src/agents.ts`) asks the hosted
  Agent Registry MCP (`agent-registry-mcp.concordium.com/mcp`) for `agent_of`, `check_badge` and the card
  hash, and refuses agents that are inactive, whose card bytes changed, or whose owner the customer has
  not onboarded. Level-2 actions re-check without cache.
- **Evidence:** [register](https://ccdexplorer.io/testnet/transaction/105b018650e557f75b1ebd940be2c2f5a2594b84ff2f80c8bd0558b24991bb65) ·
  [pin card](https://ccdexplorer.io/testnet/transaction/50eb19421df3173f9b2664f754d8d7a522b1d2aeaae594f53a91b2f583b72eba)

### Agent-to-agent delegation (sub-agent #1558)
- **Why:** real operations split work between agents; the customer must be able to check that a sub-agent only
  got a narrower part of a mandate it can trace back to the provider, and stop either of them.
- **How:** the sub-agent is registered like #1505 (CIS-8004, pinned card, CIS-8 key under the same owner). The lead
  signs a delegation with its CIS-8-bound key; the gateway runs L1 on the sub-agent and checks the chain back to the
  anchored root work order on every call (see [architecture.md](architecture.md#multi-level-delegation)).
- **Evidence:** [register #1558](https://ccdexplorer.io/testnet/transaction/86a49947b09dba549991ada0c2151422d8b9139cf68a4296e4ac0434aa831533) ·
  [pin card](https://ccdexplorer.io/testnet/transaction/d4b97fa8aa29ed4975d44d9e84aebeac7552017358df8233a1c7d767860b89da) ·
  [CIS-8 key](https://ccdexplorer.io/testnet/transaction/37121d6358a0c7b5deecdc271c281fd868cedef96d2a1fe006232241b435251c) ·
  root work order allowing delegation [26f9caa0…](https://ccdexplorer.io/testnet/transaction/26f9caa002c42d7ae0be2e82f9da6a8580bbb515edd19e0587e87c83c217d719)

### Verified by Concordium badge
- **Why:** one public, checkable signal that the registry entry, card URL, card bytes and owner agree.
- **How:** `check_badge` result is part of the L1 decision; the public page re-runs the checks in the browser.
- **Evidence:** `GET agent-registry-mcp.concordium.com/v1/check-badge/JyP9Y8gnY2peWyyQMsrAk?network=testnet` → `badge_valid: true`.

### CIS-8 external key binding (cross-chain identity)
- **Why:** the agent signs requests with an EVM key (it can keep one identity across chains), and the
  gateway must know that key belongs to the agent's owner.
- **How:** every request is an EIP-191 signature over a canonical JSON envelope (domain `MGATE/v1/request`);
  the gateway recovers the public key and checks on chain that its CIS-8 owner is the agent's owner.
  A different key claiming to be #1505 is denied (`agent_key_owner_differs_from_agent_owner`, seen live).
- **Evidence:** [CIS-8 binding](https://ccdexplorer.io/testnet/transaction/d219aef839d039136d67160d0053b83c90b7b86fb46c850f3f20fdbea39dd72a)

### Register Data anchors (work orders, revocations, audit)
- **Why:** the customer needs proof that the agent's owner authorised *this* scope, that it was not
  withdrawn, and that the gateway's records were not edited afterwards.
- **How:** CBOR `{hash, type, version}` payloads: `MGATE-WO` (hash of the JCS-canonical work order),
  `MGATE-WOREV` (revocation), `MGATE-AUD` (`{hash, seq}` of the audit head). The gateway follows finalized
  blocks by height, keeps a mandate index from trusted issuers, and fails closed when its view is older
  than 60 s. Revocations take effect about 15 s after finality. `verify-audit` recomputes the hash chain and
  checks every anchor on chain.
- **Evidence:** work order [sponsored issue](https://ccdexplorer.io/testnet/transaction/ffd8f75ffddebc1719a0d551dc53e1053532b8572c8e74c1687b35b46bd19030) ·
  [revocation](https://ccdexplorer.io/testnet/transaction/aa1cac7f1a2eb1802faedfef223ad35be2c990dba284a978ab33516cbe2c4ab9) ·
  demo work order [cf3f74e7…](https://ccdexplorer.io/testnet/transaction/cf3f74e7d60829c4c766134f6acd8bbc36eef50b7b0ce4118d15180192429b56) ·
  audit anchors [982d5ba2…](https://ccdexplorer.io/testnet/transaction/982d5ba23ab136a3fc4327aa703bd7ac5303a87734f487b9cb9fbd8cd250cb6d) (before the deploy) and
  [f4b0f60a…](https://ccdexplorer.io/testnet/transaction/f4b0f60a4a1c8e84dfb096c3e69a6941e42505d7fe7bdc0de6946467c1460b09) (at shutdown, records 0–43)

### Provider onboarding: who operates the agents
- **Why:** the registry tells the customer which account owns an agent, not which organisation operates it.
- **How:** the owner account (company A) signs a provider record ("Acme Ops operates #1505 and #1558") with its account keys and
  anchors its hash as `MGATE-PROV` **from itself**; the gateway checks the signature against the account's keys and the anchor's
  sender on chain, and with `providers.required` refuses agents not covered (`agent_provider_not_attested`). On `/onboarding` a person
  adds a Verify & Access V1 proof bound to the record's hash (ResourceID) with the ID App: a verified adult, or a business identity's
  `legalName` (implemented; business identities on testnet need KYB with real documents, so not obtained).
- **Evidence:** provider record Acme Ops [3e6cf0ac…](https://ccdexplorer.io/testnet/transaction/3e6cf0ac8d0529ef9113134d762043a79265be9576f451799d2a1fa42d66c649) (sender = owner account `3zKuq9…`, fee sponsored by the gateway). · verified person confirmed it with the ID App (identity credential from Concordium testnet IP, age ≥ 18): VRA [2bac341b…](https://ccdexplorer.io/testnet/transaction/2bac341bd7f6012352bc0a7e25bd877de52fa592ebdcdf63783b4fd975bc1f4e) · VAA [402ac4af…](https://ccdexplorer.io/testnet/transaction/402ac4af39b99d713396e99fa130a79151a8627987296cbb4e0e0bc3ad4ecd64)

### Concordium ID: Verify & Access V1 (human approval)
- **Statement requested:** an **account-based** credential from the testnet identity provider, age ≥ 18
  (a minimal statement; the point is a verified person and a stable credential id, not personal data).
- **Binding to the action:** `ResourceID` = approval digest D over audience, agent, work order, request,
  action, resource, params hash, nonce and expiry; `ConnectionID` = approval id; `ContextString` = the consent
  sentence. The request is anchored (VRA) by the gateway; spike S3a showed that changing only `ResourceID`
  changes the anchored hash. The gateway checks the presentation with `VerificationAuditRecordV1.createChecked`,
  requires `ResourceID == D` and an account credential, and anchors the audit record (VAA).
- **Why minimal disclosure matters here:** the provider's engineers approve actions on the customer's
  systems; the customer needs accountability (a stable credential id, verified issuer, optionally matched
  to a salted commitment in the work order) without collecting names or documents.
- **Named approver with the ID App:** a work order can name the engineer by a salted commitment to their first and
  last name (`wo issue --approver-name "First Last"`, `method: id-name`). The request then asks the identity to reveal
  `firstName` and `lastName` besides age ≥ 18; the names reach only the customer's gateway, which opens the commitment
  with the approver code (salt) and refuses anyone else (`approver_not_named_in_work_order`). The names are not anchored
  and not kept in the audit log (it records `named: true`). With the Browser Wallet the commitment can instead be to the
  account credential (`--approver`).
- **Evidence (live, Browser Wallet):** first run [VRA](https://ccdexplorer.io/testnet/transaction/0ac27871fda1d2b975d3a98dfbe2e83937cfe32ae18c7b41599dbd3cd7633227) →
  [VAA](https://ccdexplorer.io/testnet/transaction/ad4768043e829c66ef2c2c269fab3cb011eb3fa7dc5c789f573e193c452b241d) →
  [audit anchor](https://ccdexplorer.io/testnet/transaction/29908ace3784c9af96670eb11cf7a4ed8c24dc9f6b7a5ed355c2c0bd636bf37d) → deploy;
  Claude Code run [VRA](https://ccdexplorer.io/testnet/transaction/b4fadf927a88c26f46966aa5a2054060de9b8327b03fca75fabf1fe25fe259a8) →
  [VAA](https://ccdexplorer.io/testnet/transaction/1e77c5001816b5e0576eec7f4275ed64603c050583c783d5d4f2aaa40bd3de96).
- **Limit found:** the Browser Wallet does not display the request context, so the approval page shows the
  action and the digest; we call the result *approval evidence*. ID App approval is the next step.

### Payments: x402 in the EUDemo stablecoin, with sponsored transactions
- **Why:** privileged actions have a cost and the agent's spending needs a hard cap the customer can see.
- **How:** `@x402/concordium` exact scheme. Level-2 calls without payment get `payment_required`
  (0.5 EUDemo to B, fee payer B). The proxy signs a V1 sponsored token transfer from the agent wallet; the gateway,
  acting as facilitator, verifies it (9 rules) before the approval hold, and settles it (B co-signs as
  sponsor, pays the fee, waits for finality) only after approval, just before execution. The budget per
  work order (10 EUDemo by default) is enforced by both the gateway and the proxy; a payment cannot be reused.
- **Stablecoin (PLT):** EUDemo is a protocol-level token with an allow list: only accounts that proved an EU
  nationality with a ZK proof can hold it, so both the agent wallet and the customer are identity-checked holders.
  The agent wallet holds euros and **no CCD is spent from it**: the customer sponsors the fee. A work order's budget
  names its asset (`{ asset: "EUDemo", maxSpend }`, or the older `{ maxSpendMicroCcd }` for CCD); the price must be in
  that asset (`budget_asset_mismatch`), a sub-agent spends the same asset as its parent, and a stake refund is a
  token transfer back to the agent. Work orders anchored before this change keep their hash and still run in CCD.
- **Pay and get paid: the payment is a stake.** About 30 s after a deploy, the gateway checks the result on the customer's
  systems (deployed version running, all replicas ready, no errors in the latest logs) and writes the verdict to the audit
  log (`outcome`, anchored with it). Healthy: with `outcomes.refundStake` the stake goes back to the agent's wallet as a
  transfer with memo `MGATE stake refund <request>`; not healthy: the customer keeps it. The agent's track record of
  outcomes is therefore part of the anchored record. On mainnet this maps to Protocol-Level Locks (agent-to-agent
  settlement, Workshop 4): the stake would be locked on chain and released by the outcome instead of paid and refunded.
- **Evidence:** [payment in the Claude Code run](https://ccdexplorer.io/testnet/transaction/0f1a6ba92cc538fa1d9861d0777ecbe6f8354395006232e2fda84fe42d541425) ·
  [smoke test](https://ccdexplorer.io/testnet/transaction/ec5f414e40bf801bd8f833464ba1c247a108a2547292c95e87eafe2474e32cb4)

### Sponsored transactions (fees paid by the customer's gateway)
- **Why:** neither the agent nor the engineer should need CCD for fees; the party that benefits from the
  checks pays for them.
- **How:** `Transaction.registerData(...).addSponsor(B)`; company A signs, the gateway co-signs as sponsor.
- **Evidence:** [work order sponsored by B](https://ccdexplorer.io/testnet/transaction/ffd8f75ffddebc1719a0d551dc53e1053532b8572c8e74c1687b35b46bd19030), x402 payments above.

### MCP
- **Why:** agents already speak MCP; MandateGate adds trust without changing them.
- **How:** the agent talks stdio MCP to `agent-proxy`; the proxy talks streamable-HTTP MCP to the gateway with
  the same six tools plus a signed `auth` field. The gateway uses the hosted Agent Registry MCP for L1.

### Smart contracts: the performance bond (`mgate_bond`, our own)
- **Why:** an agent that can deploy to a customer's production should have something at stake, held by neither side.
  Contractors post performance bonds before working on a client's site; MandateGate does the same for AI agents.
- **How:** [`contracts/mgate-bond`](../contracts/mgate-bond/src/lib.rs) (Rust, concordium-std 11), instance
  [`<13261,0>`](https://ccdexplorer.io/testnet/instance/13261/0), module
  [`514a3eee…`](https://ccdexplorer.io/testnet/module/514a3eee61d83feb145467d9bcc7fca2cf8f523c1775a2c3be6e4df5eb1bc611)
  built as a **verifiable build** (source archive [`contracts/dist/mgate-bond-0.1.0.tar`](../contracts/dist/mgate-bond-0.1.0.tar),
  `cargo concordium verify-build` → "Source and module match").
  - `post` (payable): company A bonds agent #1505 for one work order and one customer. The contract calls the Agent
    Registry's `balanceOf` (cross-contract, read only) and refuses anyone who does not own the agent token
    (live test, 5 Dec: a `post` for agent #1505 sent from the customer's account was rejected with `NotAgentOwner`).
  - `record_outcome`: only the customer named in the bond; per action (approval digest), once; evidence = SHA-256 of the
    outcome record in the customer's audit log (which is anchored). Unhealthy: `slash_per_failure` goes to the customer at once.
  - `release`: the customer at any time, anyone after expiry + grace (1 h). The rest always goes back to the provider.
  - `view_agent`: an agent's record across **all** customers and bonds (bonds, customers, actions, healthy, failed,
    CCD paid out). The dashboard shows it on the agent card; any future customer can read it before onboarding.
- **Gateway:** `deploy.prod` needs a live bond for (agent, this customer, this work order); otherwise `bond_missing`,
  `bond_expired`, `bond_exhausted`, `bond_released` or `bond_unverifiable` (fail closed).
- **Evidence:** [deploy module](https://ccdexplorer.io/testnet/transaction/a31209048f6df7bdf79b985b63157931d024f74e130727977625049ab573b85c) ·
  [init](https://ccdexplorer.io/testnet/transaction/0db6e2ac7c06cbe1cd1826a31d202df3751f6a31dd4b54dc6540e33f83c8238a) ·
  [bond posted by the owner](https://ccdexplorer.io/testnet/transaction/57db5873f645b377498a743f8804d284a93928e833707452b259686e2410f969) ·
  [released by the customer](https://ccdexplorer.io/testnet/transaction/a5da908a6178783ef5d099d49758aedb841efd764d44bb3f2a4f965808badd4d).

We also use Concordium's deployed Agent Registry (`<12802,0>`) and CIS-8 key registry (`<12801,0>`), and protocol-level
features (Register Data, sponsored transactions, Verify & Access).

## All on-chain links

| What | Transaction |
|---|---|
| Agent #1505 registered | [105b0186…](https://ccdexplorer.io/testnet/transaction/105b018650e557f75b1ebd940be2c2f5a2594b84ff2f80c8bd0558b24991bb65) |
| Agent Card pinned | [50eb1942…](https://ccdexplorer.io/testnet/transaction/50eb19421df3173f9b2664f754d8d7a522b1d2aeaae594f53a91b2f583b72eba) |
| Sub-agent #1558 registered / card pinned / key bound | [86a49947…](https://ccdexplorer.io/testnet/transaction/86a49947b09dba549991ada0c2151422d8b9139cf68a4296e4ac0434aa831533) · [d4b97fa8…](https://ccdexplorer.io/testnet/transaction/d4b97fa8aa29ed4975d44d9e84aebeac7552017358df8233a1c7d767860b89da) · [37121d63…](https://ccdexplorer.io/testnet/transaction/37121d6358a0c7b5deecdc271c281fd868cedef96d2a1fe006232241b435251c) |
| Provider record Acme Ops (`MGATE-PROV`, sent by the owner account) | [3e6cf0ac…](https://ccdexplorer.io/testnet/transaction/3e6cf0ac8d0529ef9113134d762043a79265be9576f451799d2a1fa42d66c649) |
| Onboarding proof by a verified person (ID App, ResourceID = provider record hash) | [2bac341b…](https://ccdexplorer.io/testnet/transaction/2bac341bd7f6012352bc0a7e25bd877de52fa592ebdcdf63783b4fd975bc1f4e) (VRA) · [402ac4af…](https://ccdexplorer.io/testnet/transaction/402ac4af39b99d713396e99fa130a79151a8627987296cbb4e0e0bc3ad4ecd64) (VAA) |
| CIS-8 key binding | [d219aef8…](https://ccdexplorer.io/testnet/transaction/d219aef839d039136d67160d0053b83c90b7b86fb46c850f3f20fdbea39dd72a) |
| Work order (sponsored) | [ffd8f75f…](https://ccdexplorer.io/testnet/transaction/ffd8f75ffddebc1719a0d551dc53e1053532b8572c8e74c1687b35b46bd19030) |
| Work order revocation | [aa1cac7f…](https://ccdexplorer.io/testnet/transaction/aa1cac7f1a2eb1802faedfef223ad35be2c990dba284a978ab33516cbe2c4ab9) |
| Demo work order (Claude Code run) | [cf3f74e7…](https://ccdexplorer.io/testnet/transaction/cf3f74e7d60829c4c766134f6acd8bbc36eef50b7b0ce4118d15180192429b56) |
| Approval request (VRA) | [b4fadf92…](https://ccdexplorer.io/testnet/transaction/b4fadf927a88c26f46966aa5a2054060de9b8327b03fca75fabf1fe25fe259a8) |
| Approval verified (VAA) | [1e77c500…](https://ccdexplorer.io/testnet/transaction/1e77c5001816b5e0576eec7f4275ed64603c050583c783d5d4f2aaa40bd3de96) |
| x402 payment 0.5 CCD | [0f1a6ba9…](https://ccdexplorer.io/testnet/transaction/0f1a6ba92cc538fa1d9861d0777ecbe6f8354395006232e2fda84fe42d541425) |
| x402 payment 0.5 EUDemo (PLT), agent paid 0 CCD, fee sponsored by B (smoke test) | [d28dbd02…](https://ccdexplorer.io/testnet/transaction/d28dbd024acf54b8be15c6e6741d4ec26e6d3de9888c0572404c9c8c8413f21f) |
| **EUDemo deploy, end to end (6 Dec):** work order with a 10 EUDemo budget | [66b74763…](https://ccdexplorer.io/testnet/transaction/66b74763da5b2b89bcc9c70b35e4ced4fbf47248d9ad700bcbdd01d6bb3f5fa4) |
| Bond #1 posted for that work order (5 CCD) | [cee8c87f…](https://ccdexplorer.io/testnet/transaction/cee8c87fb1c7bcb18fff71516a45ce82d84ec53489c65410bcb2c28ea46fe37f) |
| Approval request (VRA) → approved with the ID App (VAA) | [dd2e2123…](https://ccdexplorer.io/testnet/transaction/dd2e2123898573eb7508cdf24741c999cce1025cc460eee1eb1bff1c05d9bfd7) → [5cf558fd…](https://ccdexplorer.io/testnet/transaction/5cf558fd56093b4e35933c23b83580854ab18bcfa37afef7c389aff0aa88de2b) |
| 0.5 EUDemo paid by the agent wallet (0 CCD spent by it), settled after approval | [0e4cec1b…](https://ccdexplorer.io/testnet/transaction/0e4cec1ba0fadfea8834a9d94533f814c70be6d6714219652bc5fbcf1c84e62b) |
| Audit head anchored before the deploy ran | [8ea72087…](https://ccdexplorer.io/testnet/transaction/8ea7208708e7e18a44b34ec5e8d2b68e0954fb15349b004bfefa930c8dfd5371) |
| Outcome (healthy: version, replicas, clean logs) recorded in bond #1, nothing paid out | [bac547d6…](https://ccdexplorer.io/testnet/transaction/bac547d6003a29f4f0a876ae8e36e61ef4010c6e3ceda60c235b3d0b0ba01b12) |
| Audit anchor before deploy | [982d5ba2…](https://ccdexplorer.io/testnet/transaction/982d5ba23ab136a3fc4327aa703bd7ac5303a87734f487b9cb9fbd8cd250cb6d) |
| Audit anchor at shutdown | [f4b0f60a…](https://ccdexplorer.io/testnet/transaction/f4b0f60a4a1c8e84dfb096c3e69a6941e42505d7fe7bdc0de6946467c1460b09) |
| S3a: ResourceID bound to the VRA anchor | [bcfb716f…](https://ccdexplorer.io/testnet/transaction/bcfb716f9d899b5b49faf1ec1e63c6090cc6693a2ac599d849ad1953e8a67861) |
