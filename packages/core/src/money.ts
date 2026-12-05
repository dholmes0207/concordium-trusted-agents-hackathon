import { z } from 'zod';

/**
 * What a work order (or delegation) lets the agent spend through x402, and in which asset.
 *
 * Two shapes, both hashed as written:
 *  - `{ maxSpendMicroCcd }`: native CCD in microCCD (work orders anchored before EUDemo support keep this shape);
 *  - `{ asset, maxSpend }`: a protocol-level token (PLT) such as the EUDemo stablecoin, in its smallest unit.
 */
export const BudgetSchema = z.union([
  z.object({ maxSpendMicroCcd: z.string().regex(/^\d+$/) }).strict(),
  z.object({ asset: z.string().regex(/^[A-Za-z0-9._%-]{1,128}$/), maxSpend: z.string().regex(/^\d+$/) }).strict(),
]);
export type Budget = z.infer<typeof BudgetSchema>;

/** Asset of a budget: 'CCD' for the microCCD shape. */
export function budgetAsset(b: Budget): string {
  return 'maxSpendMicroCcd' in b ? 'CCD' : b.asset;
}

/** Spending limit of a budget, in the smallest unit of its asset. */
export function budgetMax(b: Budget): bigint {
  return BigInt('maxSpendMicroCcd' in b ? b.maxSpendMicroCcd : b.maxSpend);
}

/** Builds a budget for `asset` (CCD keeps the original microCCD shape). */
export function makeBudget(asset: string, max: bigint | string): Budget {
  return isCcd(asset) ? { maxSpendMicroCcd: String(max) } : { asset, maxSpend: String(max) };
}

export const isCcd = (asset?: string) => !asset || asset.toUpperCase() === 'CCD';
export const sameAsset = (a?: string, b?: string) => (isCcd(a) && isCcd(b)) || a === b;

/** Decimals of the assets this project uses; CCD and EUDemo both have 6. */
export const ASSET_DECIMALS: Record<string, number> = { CCD: 6, EUDemo: 6 };

/** "0.5 EUDemo" from ("500000", "EUDemo"). Display only. */
export function formatAmount(amount: string | bigint, asset = 'CCD'): string {
  const d = ASSET_DECIMALS[isCcd(asset) ? 'CCD' : asset] ?? 6;
  const v = BigInt(amount);
  const whole = v / 10n ** BigInt(d);
  const frac = (v % 10n ** BigInt(d)).toString().padStart(d, '0').replace(/0+$/, '');
  return `${whole}${frac ? '.' + frac : ''} ${isCcd(asset) ? 'CCD' : asset}`;
}

/** "0.5" → 500000n for an asset with 6 decimals. */
export function parseAmount(text: string, asset = 'CCD'): bigint {
  const d = ASSET_DECIMALS[isCcd(asset) ? 'CCD' : asset] ?? 6;
  const m = /^(\d+)(?:\.(\d+))?$/.exec(text.trim());
  if (!m || (m[2] ?? '').length > d) throw new Error(`not an amount with at most ${d} decimals: ${text}`);
  return BigInt(m[1]) * 10n ** BigInt(d) + BigInt((m[2] ?? '').padEnd(d, '0') || '0');
}
