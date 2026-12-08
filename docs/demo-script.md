# Demo video script (≤ 3 minutes)

> Requirement: *up to 3 minutes, showing your core flow working.* Two settings, both live on Concordium testnet:
> **A.** the full demo on a real Kubernetes cluster with the real HolmesGPT (`pnpm demo:prep`, `pnpm demo:up`,
> `HOLMES_MODEL=gpt-5.4 sh demo/holmes/holmes.sh --console`; guide: `Tailieu/Huong-dan-demo-HolmesGPT.md`), and
> **B.** the hosted Incident Drill at https://demo.mandategate.ryzn.pro (approval with a real Concordium ID App on a phone,
> attacks, kill switch, an OpenAI Codex agent over MCP). Shot list and checklist: `Tailieu/Kich-ban-quay-video.md`.
> Narration is about 400 words (≈150 words a minute).

| Time | Scene | On screen | Narration |
|---|---|---|---|
| 0:00–0:15 | **Problem** | Title card: "No proof on Concordium, no action." Then one line diagram: provider's AI agent → customer's production | "AI agents now restart services and deploy to production for customers. The customer can't check which agent is calling, what it was allowed to do, or whether a human really approved." |
| 0:15–0:30 | **Product** | `docs/img/mandategate-flow.svg`, the five checks lit one by one | "MandateGate is a gateway on the customer's side. Every call is checked on Concordium: the agent's registry identity, its work order, a human approval with a Concordium ID proof, an x402 payment in a euro stablecoin, and an audit anchor, before anything runs." |
| 0:30–1:00 | **Real agent, real cluster** (A) | HolmesGPT terminal (left) and customer B's dashboard (right). Prompt: "Service payments is failing. Investigate and fix it." Calls appear on the dashboard with green checks; ask it to restart customer-db → red card `work_order_out_of_scope` | "This is HolmesGPT, unchanged, on a real Kubernetes cluster. It can only act through the gateway, as agent #1505 from the Agent Registry. Reads are allowed. Outside its work order it is refused, and the reason is logged." (speed up the agent's thinking ×4) |
| 1:00–1:15 | **Payment** (A) | Dashboard: `payment_required` → paid 0.5 EUDemo; CCDExplorer tab of the payment | "A production deploy costs 0.5 EUDemo, paid by the agent over x402 inside the work order's budget. Its wallet holds no CCD: the customer sponsors the fee." |
| 1:15–1:45 | **Human approval** (B) | Hosted drill: Start the incident → held for approval → "Approve with your Concordium ID" → phone screen: Concordium ID App opens, shows the request, Approve → drill page: verified approval, audit anchored, deployed, bond outcome healthy | "The deploy is held until a verified person approves exactly this action. I approve with my own Concordium ID App: a zero-knowledge proof, no personal data shared. The decision is anchored on chain before the deploy runs, and the provider's performance bond, held by our contract, records the outcome." |
| 1:45–2:05 | **Break it, stop it** (B) | Drill page: press two attacks (tampered version, prompt injection) → "refused" with reasons; next run: **Kill switch** → stopped, stop anchored, nothing paid | "While it waits, anyone can attack it: tampered parameters, replay, a forged work order, prompt injection. Each one is refused. And the customer can stop the agent at any time; the stop is on chain too." |
| 2:05–2:25 | **Any agent** (B) | Drill page "Bring your own agent" tabs; Codex terminal working the incident; its approval link; result | "It isn't tied to one agent. Here OpenAI's Codex works the same incident over MCP, under the same checks. Testing with real agents also found two bugs in our bond logic; we fixed them, and every run is linked in the repo." |
| 2:25–2:45 | **Check it yourself** | Homepage → "Run the 20 checks in your browser" → all green; one CCDExplorer tab | "You don't have to trust us. Your browser re-checks twenty facts against a public Concordium node: ownership, work orders, approvals, payments, anchors and the bond." |
| 2:45–3:00 | **Path to production** | One slide: hosted drill with a threat model, load test, runbook · mainnet registry and Global FinReg business identity · keys in KMS · closed pilot | "The drill already runs as a public service, load-tested and with a runbook. Next: mainnet registration with a business identity, keys in a KMS, and a pilot with a real provider. MandateGate: no proof on Concordium, no action." |

## Recording checklist
- [ ] Hosted drill free and healthy: `/status` shows no run in progress, follower at the tip
- [ ] Phone: Concordium ID App on **testnet** with an identity; screen recording on
- [ ] For setting A: `pnpm demo:prep` (fresh work order, payments back on the faulty release) and `pnpm demo:up`; do not
      record A while a hosted run is in progress (both send from customer B's account)
- [ ] `HOLMES_MODEL=gpt-5.4` (about 40–60k tokens per run)
- [ ] Nothing secret on screen: no keys, `.export` files, `.env`, API keys, Heroku config vars, or the judges' invite link
- [ ] Speed up waits (finality, model thinking); never cut a step out of the middle of a flow
- [ ] Upload public or unlisted; the link must open while logged out
