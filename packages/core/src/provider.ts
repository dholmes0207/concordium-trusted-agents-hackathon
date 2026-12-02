import { z } from 'zod';
import { taggedHash, toHex } from './canonical.js';
import { CCD_TESTNET_CAIP2 } from './config.js';

/**
 * Provider attestation (onboarding, "A+"): the account that owns the agents states, once, which
 * organisation it belongs to and which of its agents that organisation operates.
 *
 * Two independent proofs that the owner account itself made the statement:
 *  - an account message signature over `MGATE/v1/provider\n<hash>` (checkable offline against the
 *    account's keys on chain), and
 *  - an MGATE-PROV anchor (RegisterData) whose *sender* is the owner account.
 *
 * Optionally a person answers a Verify & Access V1 request whose ResourceID is the attestation hash:
 * a verified representative (age ≥ 18 from a Concordium identity) or, once a business identity is
 * available, the organisation's own legal name revealed from a business identity provider.
 */
export const ProviderAttestationSchema = z.object({
  v: z.literal(1),
  kind: z.literal('provider'),
  id: z.string().regex(/^pv_[\w-]{4,40}$/),
  provider: z.object({
    name: z.string().min(1).max(80),
    /** Legal name the organisation expects a business identity to reveal (checked if proved). */
    legalName: z.string().min(1).max(120).optional(),
    website: z.string().url().max(200).optional(),
  }),
  owner: z.object({ network: z.literal(CCD_TESTNET_CAIP2), account: z.string().min(40).max(60) }),
  agents: z.array(z.object({ registry: z.literal('<12802,0>'), tokenId: z.string().regex(/^\d{1,12}$/) })).min(1).max(32),
  issuedAt: z.number().int(),
  expiresAt: z.number().int(),
  nonce: z.string().regex(/^[0-9a-f]{32}$/),
}).refine((a) => a.expiresAt > a.issuedAt, 'expiresAt must be after issuedAt');
export type ProviderAttestation = z.infer<typeof ProviderAttestationSchema>;

export const PROVIDER_TAG = 'MGATE/v1/provider';
export const providerHashBytes = (a: ProviderAttestation) => taggedHash(PROVIDER_TAG, a);
export const providerHash = (a: ProviderAttestation) => toHex(providerHashBytes(a));
/** The exact text the owner account signs (Concordium account message signature). */
export const providerSigningMessage = (hash: string) => `${PROVIDER_TAG}\n${hash}`;

/** What company A hands to customers: the attestation, the owner's signature and the anchor tx. */
export const ProviderRecordSchema = z.object({
  attestation: ProviderAttestationSchema,
  hash: z.string().regex(/^[0-9a-f]{64}$/),
  /** AccountTransactionSignature JSON: { credentialIndex: { keyIndex: hexSignature } }. */
  ownerSignature: z.record(z.string(), z.record(z.string(), z.string().regex(/^[0-9a-f]+$/))),
  anchor: z.object({ txHash: z.string().regex(/^[0-9a-f]{64}$/), block: z.string().optional() }),
});
export type ProviderRecord = z.infer<typeof ProviderRecordSchema>;
