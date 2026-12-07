import { readFileSync, existsSync } from 'node:fs';
import type { PaymentPayload, PaymentRequirements } from '@x402/core/types';
import { ExactConcordiumScheme } from '@x402/concordium/exact/facilitator';
import { toConcordiumFacilitatorSigner } from '@x402/concordium';
import { CCD_GRPC, CCD_TESTNET_CAIP2, loadAccount, retryRead, withPriority } from '@mandate-gate/core';
import type { SerialQueue } from './txqueue.js';

/**
 * x402 extension: level-2 actions cost a fixed price, paid from the agent's own wallet in CCD or in a
 * protocol-level token (PLT) such as the EUDemo stablecoin, capped by the work order's budget in that asset.
 * With a PLT, the agent's wallet needs no CCD at all: the customer sponsors the fee. The gateway runs its own facilitator: the agent's payment is a
 * V1 sponsored transfer signed by the agent wallet only; the gateway account (customer B) verifies it
 * (9 rules), co-signs as sponsor (pays the fee), submits it and waits for finalization.
 *
 * Order in the pipeline: verified before the approval hold (a bad payment never bothers a human),
 * settled only after approval and just before execution (a rejected action costs nothing; the
 * unsettled transaction simply expires).
 */
export interface PaymentsConfig {
  /** Asset of the price: "CCD" (default) or a PLT token id such as "EUDemo". Both payer and payee must be allowed to hold it. */
  asset?: string;
  /** Price of one level-2 action in the asset's smallest unit, e.g. "500000" = 0.5 EUDemo (6 decimals). */
  amount?: string;
  /** Older form of the price, in microCCD (used when `amount` is absent). */
  priceMicroCcd?: string;
  /** Recipient (customer B). */
  payTo: string;
  /** Seconds the signed transfer stays valid: hold time + margin, at most 600 (facilitator rule 7). */
  maxTimeoutSeconds?: number;
}

/** Price of one level-2 action from the config: asset and amount in its smallest unit. */
export function priceOf(cfg: PaymentsConfig): { asset: string; amount: string } {
  const amount = cfg.amount ?? cfg.priceMicroCcd;
  if (!amount || !/^\d+$/.test(amount)) throw new Error('payments: set "amount" (smallest unit of "asset") or "priceMicroCcd"');
  return { asset: cfg.amount ? (cfg.asset ?? 'CCD') : 'CCD', amount };
}

export interface PaymentProcessor {
  requirements(): PaymentRequirements;
  verify(payload: PaymentPayload, req: PaymentRequirements): Promise<{ ok: true; payer: string } | { ok: false; reason: string }>;
  settle(payload: PaymentPayload, req: PaymentRequirements): Promise<{ ok: true; payer: string; txHash: string } | { ok: false; reason: string }>;
}

/**
 * The facilitator signer's read-only lookups (account info, token balance, token decimals) retried on transient node
 * errors, and token decimals cached: a single 502 from the public node must not refuse a valid payment.
 * Waiting for finalization is retried longer: by then the transfer is submitted, and a rate limit (429) while waiting
 * must not refuse an action that was in fact paid.
 */
export function hardenSigner<S extends { getAccountInfo?: Function; getTokenBalance?: Function; getTokenDecimals?: Function; waitForFinalization?: Function }>(signer: S): S {
  const s = signer as any;
  for (const k of ['getAccountInfo', 'getTokenBalance'] as const) {
    if (typeof s[k] === 'function') { const f = s[k].bind(s); s[k] = (...a: unknown[]) => retryRead(() => f(...a), 7, 700); }
  }
  if (typeof s.waitForFinalization === 'function') {
    const f = s.waitForFinalization.bind(s);
    s.waitForFinalization = (...a: unknown[]) => retryRead(() => f(...a), 8, 1000);
  }
  if (typeof s.getTokenDecimals === 'function') {
    const f = s.getTokenDecimals.bind(s), cache = new Map<string, number>();
    s.getTokenDecimals = async (id: string) => {
      if (!cache.has(id)) cache.set(id, await retryRead(() => f(id), 7, 700));
      return cache.get(id)!;
    };
  }
  return signer;
}

/** Real facilitator on Concordium testnet, sponsoring with the gateway account. */
export class X402Processor implements PaymentProcessor {
  private scheme: ExactConcordiumScheme;
  private sponsor: string;
  constructor(private cfg: PaymentsConfig, gatewayKeyFile: string, private queue: SerialQueue) {
    const acct = loadAccount(gatewayKeyFile);
    this.sponsor = acct.base58;
    const signer = hardenSigner(toConcordiumFacilitatorSigner(acct.base58, acct.signer, {
      host: CCD_GRPC.host, port: CCD_GRPC.port, useTls: true, network: CCD_TESTNET_CAIP2 as `${string}:${string}`,
    }));
    this.scheme = new ExactConcordiumScheme({ signer, requireFinalization: true, finalizationTimeoutMs: 60_000 });
  }
  requirements(): PaymentRequirements {
    const { asset, amount } = priceOf(this.cfg);
    return {
      scheme: 'exact', network: CCD_TESTNET_CAIP2 as `${string}:${string}`, asset, amount,
      payTo: this.cfg.payTo, maxTimeoutSeconds: this.cfg.maxTimeoutSeconds ?? 540, extra: { feePayer: this.sponsor },
    };
  }
  async verify(payload: PaymentPayload, req: PaymentRequirements) {
    const v = await this.scheme.verify(payload, req);
    return v.isValid ? { ok: true as const, payer: v.payer ?? '' } : { ok: false as const, reason: v.invalidReason ?? 'invalid_payment' };
  }
  async settle(payload: PaymentPayload, req: PaymentRequirements) {
    // The sponsor signature uses the gateway account's nonce: same queue as anchors, VRA and VAA.
    const s = await this.queue.run(() => withPriority(() => this.scheme.settle(payload, req)));
    // On failure the transaction hash, if it was submitted, goes into the reason so the audit record can be checked on chain.
    return s.success ? { ok: true as const, payer: s.payer ?? '', txHash: s.transaction } : { ok: false as const, reason: (s.errorReason ?? 'settle_failed') + (s.transaction ? ` (tx ${s.transaction})` : '') };
  }
}

/** Spend per work order, rebuilt from the audit log on start (records of kind "payment"). */
export class BudgetBook {
  private spent = new Map<string, bigint>();
  private used = new Set<string>(); // sender signatures of payments already settled or in flight
  constructor(auditFile?: string) {
    if (auditFile && existsSync(auditFile)) {
      for (const l of readFileSync(auditFile, 'utf8').split('\n')) {
        if (!l.trim()) continue;
        const r = JSON.parse(l) as { kind: string; data: { workOrderHash?: string; chain?: string[]; amount?: string; amountMicroCcd?: string; signature?: string; txHash?: string | null } };
        // `amountMicroCcd`: records written before PLT support (always CCD). A work order has one asset, so
        // spending is counted per work order in that asset's smallest unit.
        const amount = r.data.amount ?? r.data.amountMicroCcd;
        if (r.kind === 'payment' && r.data.workOrderHash && amount) {
          // A sub-agent's payment counts against every link of its delegation chain.
          for (const h of r.data.chain ?? [r.data.workOrderHash]) this.add(h, BigInt(amount));
          if (r.data.signature) this.used.add(r.data.signature);
        }
        // A payment returned because the action never ran (kind "refund", sent) no longer counts against the budget.
        if (r.kind === 'refund' && r.data.txHash && r.data.workOrderHash && r.data.amount) {
          for (const h of r.data.chain ?? [r.data.workOrderHash]) this.add(h, -BigInt(r.data.amount));
        }
      }
    }
  }
  spentOf(wo: string) { return this.spent.get(wo) ?? 0n; }
  add(wo: string, amount: bigint) { this.spent.set(wo, this.spentOf(wo) + amount); }
  /** Marks a payment's sender signature as used; false if it was used before (replay). */
  claim(sig: string) { if (this.used.has(sig)) return false; this.used.add(sig); return true; }
  release(sig: string) { this.used.delete(sig); }
}

/** A stable id for a payment payload: the sender's signature over the transaction. */
export function paymentSignature(payload: PaymentPayload): string {
  const tx = (payload.payload as { signedTransaction?: { signatures?: { sender?: unknown } } }).signedTransaction;
  return JSON.stringify(tx?.signatures?.sender ?? null);
}
