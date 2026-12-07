import { Gateway, type GatewayConfig } from './gateway.js';
import { MandateIndex, issuerChainSource } from './mandates.js';
import { RegistryAgentVerifier } from './agents.js';
import { ApprovalService } from './approvals.js';
import { SdkApprovalBackend } from './verifier.js';
import { SerialQueue } from './txqueue.js';
import type { AnchorSender } from './anchorer.js';
import { X402Processor, priceOf } from './payments.js';
import { ProviderBook } from './providers.js';
import { CCD_GRPC, sendAnchor, sendTransfer, sendTokenTransfer, loadAccount, isCcd, formatAmount } from '@mandate-gate/core';
import { ChainBondBackend } from './bonds.js';
import { join } from 'node:path';

/** Builds a gateway from its config in chain mode: on-chain agent checks, mandate index, L3, L4. */
export async function startGateway(cfg: GatewayConfig, port: number, opts: { startHeight?: bigint } = {}) {
  const verifier = cfg.onboardedOwners?.length ? new RegistryAgentVerifier(new Set(cfg.onboardedOwners)) : undefined;
  let index: MandateIndex | undefined;
  if (cfg.mandates) {
    index = new MandateIndex(new Set(cfg.mandates.trustedIssuers), cfg.mandates.maxStalenessSeconds ?? 30);
    const src = await issuerChainSource(CCD_GRPC.host, CCD_GRPC.port, cfg.mandates.trustedIssuers);
    const from = opts.startHeight ?? (cfg.mandates.startHeight !== undefined ? BigInt(cfg.mandates.startHeight) : undefined);
    // If the node fails for longer than the read retries cover, the gateway fails closed (the view goes stale) and the
    // follower starts again from the next block after a pause.
    const follow = (h: bigint | undefined): void => void index!.follow(src, h).catch((e) => {
      console.error(`chain follower paused for 10 s after a node error (the gateway refuses only once its view of the chain is older than ${cfg.mandates!.maxStalenessSeconds ?? 30} s):`, e.message);
      setTimeout(() => follow(index!.lastHeight >= 0n ? index!.lastHeight + 1n : h), 10_000).unref();
    });
    follow(from);
  }
  // One queue for every transaction sent from the gateway account (audit anchors, VRA, VAA, sponsorship).
  const txq = new SerialQueue();
  const key = cfg.gatewayAccountKey;
  const anchorSender: AnchorSender | undefined = key && cfg.audit ? (a) => txq.run(() => sendAnchor(a, key)) : undefined;
  // One Verify & Access V1 backend for action approvals (L3) and onboarding proofs.
  const proofs = key ? new SdkApprovalBackend(key, txq, cfg.approvals?.idpIndexes ?? [0], cfg.providers?.businessIdpIndexes ?? [4]) : undefined;
  const approvals = proofs && cfg.approvals
    ? new ApprovalService(proofs, cfg.approvals.holdSeconds ?? 300, join(cfg.dataDir, 'approvals.jsonl')) : undefined;
  // Provider onboarding: records signed by and anchored from the agents' owner; withdrawn with MGATE-WOREV of their hash.
  const providers = cfg.providers
    ? new ProviderBook(cfg.providers.files, undefined, join(cfg.dataDir, 'providers.jsonl'), (h) => index?.revocation(h) === 'revoked') : undefined;

  const payments = key && cfg.payments ? new X402Processor(cfg.payments, key, txq) : undefined;
  // Refunds (a stake after a healthy outcome, or a payment for an action that never ran) are transfers from the
  // gateway's account, in the same transaction queue.
  const refunder = key && (cfg.outcomes?.refundStake || payments)
    ? (to: string, amount: bigint, asset: string, memo: string) => txq.run(() => (isCcd(asset) ? sendTransfer(to, amount, key, memo) : sendTokenTransfer(to, amount, asset, key, memo)))
    : undefined;
  // Performance bonds: read the bond contract as this customer; outcomes are recorded from the gateway account.
  const bonds = key && cfg.bond ? new ChainBondBackend(cfg.bond.contract, loadAccount(key).base58, key, (f) => txq.run(f)) : undefined;
  const gw = new Gateway(cfg, index, verifier, anchorSender, approvals, payments, { providers, proofs, refunder, bonds });
  if (cfg.outcomes) gw.onOutcome = (o: any) => console.log(`outcome ${o.action} ${o.resource} ${o.version ?? ''}: ${o.healthy ? 'healthy' : 'NOT healthy'} · stake ${o.stake}${o.refundTx ? ' · refund ' + o.refundTx : ''}` +
    (o.bond ? ` · bond #${o.bond.id} ${o.bond.tx ? 'recorded ' + o.bond.tx + (o.bond.slashedMicroCcd !== '0' ? `, ${Number(o.bond.slashedMicroCcd) / 1e6} CCD paid to the customer` : '') : 'NOT recorded: ' + o.bond.error}` : ''));
  if (bonds) console.log(`performance bonds: contract ${cfg.bond!.contract}${cfg.bond!.required === false ? ' (optional)' : ' (required for ' + (cfg.bond!.actions ?? cfg.outcomes?.actions ?? ['deploy.prod']).join(', ') + ')'}`);
  gw.onApprovalPending = (p, url) => console.log(`\n⏸  ${p.subject.action} on ${p.subject.resource} is waiting for approval (${cfg.approvals?.holdSeconds ?? 300} s):\n   ${url}\n   ${p.consent}\n`);
  if (providers) {
    const list = await providers.refresh().catch((e) => { console.error('provider records not checked:', e.message); return []; });
    for (const p of list) console.log(`provider ${p.name}: ${p.ok ? 'confirmed by owner account on chain' : 'NOT accepted (' + p.reasons.join(', ') + ')'} · agents ${p.agents.map((a) => '#' + a).join(', ')}`);
    if (!list.length) console.log('provider records: none found' + (cfg.providers?.required ? ' (agents will be refused: providers.required)' : ''));
  }
  // Sign-in: on first start with no users, create the owner account `admin` with a one-time password in a 600 file.
  if (gw.access) {
    const boot = gw.access.bootstrap();
    if (boot) console.log(`\n🔑 dashboard sign-in is on. First owner account: admin · one-time password in ${boot.file} (change it at first sign-in)\n`);
    else console.log(`dashboard sign-in on: ${gw.access.list().filter((u) => !u.disabled).length} active account(s)`);
  }
  // Default: this computer only. MGATE_LISTEN_HOST (e.g. the LAN address) lets a phone on the same network open the
  // approval and onboarding pages, so the ID App can be opened by deep link.
  const host = process.env.MGATE_LISTEN_HOST ?? '127.0.0.1';
  if (host !== '127.0.0.1') console.warn(gw.access
    ? `listening on ${host}: the dashboard needs sign-in; use https (a reverse proxy) outside a trusted network.`
    : `⚠  listening on ${host}: anyone on this network can open the dashboard (and its kill switch). Turn on "access" or use only on a trusted network.`);
  const server = await gw.listen(port, host);
  console.log(`MandateGate listening on http://127.0.0.1:${port}/mcp (audience ${cfg.audience})` +
    `${approvals ? ', approvals on' : ''}${anchorSender ? ', audit anchors on' : ''}` +
    `${payments ? `, x402 ${formatAmount(priceOf(cfg.payments!).amount, priceOf(cfg.payments!).asset)} per level-2 action` : ''}`);
  // Anything that escapes a handler is written to the error log (and printed) instead of being lost.
  process.on('uncaughtException', (e) => { console.error(e); gw.logError('gateway', 'uncaught: ' + e.message, { stack: e.stack }); });
  process.on('unhandledRejection', (e) => { const err = e as Error; console.error(err); gw.logError('gateway', 'unhandled rejection: ' + (err?.message ?? String(e)), { stack: err?.stack }); });
  if (anchorSender) gw.anchorer!.onError = (e: Error) => gw.logError('anchor', e.message);
  // Ctrl+C: anchor the tail of the audit log before leaving, so every record is covered on chain.
  let closing = false;
  const stop = async () => {
    if (closing) process.exit(1);
    closing = true;
    console.log('\nstopping: anchoring the rest of the audit log…');
    try { await gw.flushAnchors(); console.log('audit anchored up to seq', gw.anchorer?.lastFinalized?.seq ?? '-'); }
    catch (e) { console.error('final anchor failed:', (e as Error).message); }
    process.exit(0);
  };
  process.once('SIGINT', stop); process.once('SIGTERM', stop);
  return { gw, server, index, txq };
}
