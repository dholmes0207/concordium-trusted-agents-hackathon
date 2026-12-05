import {
  VerificationRequestV1, VerifiablePresentationV1, VerificationAuditRecordV1, IdentityProviderDID,
} from '@concordium/web-sdk';
import { grpc, loadAccount } from '@mandate-gate/core';
import type { ApprovalBackend, PendingApproval } from './approvals.js';
import type { SerialQueue } from './txqueue.js';

/** What a person is asked to prove: a verified adult (approvals, representatives) or a business's legal name. */
export type ProofMode = 'person' | 'named-person' | 'business' | 'login';

export interface ProofRequestSpec {
  id: string; // ConnectionID
  nonceHex: string; // 32 bytes
  resourceId: string; // what the proof is bound to (approval digest D, provider attestation hash)
  context: string; // ContextString shown by wallets that display it
  mode: ProofMode;
  tag: string; // anchor info tag
}

export interface ProofResult {
  credentialId: string;
  issuer: string;
  credentialType: 'account' | 'identity';
  /** Attributes revealed by the proof (business mode: legalName). */
  revealed: Record<string, string>;
  vaaTx?: string;
}

/** Chain side of a Verify & Access V1 proof, implemented with the Concordium SDK or faked in tests. */
export interface ProofBackend {
  createProof(spec: ProofRequestSpec): Promise<{ requestJson: unknown; vraTx: string }>;
  verifyProof(id: string, presentationJson: unknown, opts?: { requireAccount?: boolean }): Promise<ProofResult>;
}

/**
 * Real Verify & Access V1 backend on Concordium testnet:
 *  - request: ResourceID = what is being agreed to, ConnectionID = request id, ContextString = the consent
 *    sentence; person mode asks for age ≥ 18 from the allowed IdPs, business mode asks the business identity
 *    to reveal its legalName; proved either from an account credential (Browser Wallet) or directly from an
 *    identity credential (Concordium ID App); anchored as a VRA by the gateway's account.
 *  - verification: VerificationAuditRecordV1.createChecked (presentation matches the anchored request,
 *    ZK proofs valid against the chain), plus an explicit ResourceID check; then anchored as a VAA.
 * L3 approvals use person mode with ResourceID = approval digest D.
 */
export class SdkApprovalBackend implements ApprovalBackend, ProofBackend {
  private requests = new Map<string, { req: VerificationRequestV1.Type; resourceId: string; tag: string }>();
  constructor(private gatewayKeyFile: string, private queue: SerialQueue, private idpIndexes: number[] = [0], private businessIdpIndexes: number[] = [4]) {}

  async createProof(spec: ProofRequestSpec) {
    const acct = loadAccount(this.gatewayKeyFile);
    const ctx = VerificationRequestV1.createSimpleContext(new Uint8Array(Buffer.from(spec.nonceHex, 'hex')), spec.id, spec.resourceId, spec.context);
    const { type: _type, ...context } = ctx;
    const idps = (spec.mode === 'business' ? this.businessIdpIndexes : this.idpIndexes).map((i) => new IdentityProviderDID('Testnet', i));
    const claims = VerificationRequestV1.claimsBuilder()
      .addAccountOrIdentityClaims(idps, (b) => {
        if (spec.mode === 'business') { b.revealAttribute('legalName'); return; }
        // Dashboard sign-in: name and date of birth, revealed to this gateway only, which keeps just a salted hash.
        if (spec.mode === 'login') { b.revealAttribute('firstName').revealAttribute('lastName').revealAttribute('dob'); return; }
        b.addMinimumAge(18);
        // A named approver: first and last name are revealed to this gateway (to match the work order's commitment).
        if (spec.mode === 'named-person') b.revealAttribute('firstName').revealAttribute('lastName');
      })
      .getClaims();
    const req = await this.queue.run(() =>
      VerificationRequestV1.createAndAnchor(grpc(), { sender: acct.address, signer: acct.signer }, context, claims, { mgate: spec.tag }));
    this.requests.set(spec.id, { req, resourceId: spec.resourceId, tag: spec.tag });
    return { requestJson: req.toJSON(), vraTx: req.transactionRef.toString() };
  }

  async verifyProof(id: string, presentationJson: unknown, opts: { requireAccount?: boolean } = {}): Promise<ProofResult> {
    const entry = this.requests.get(id);
    if (!entry) throw new Error('request not found');
    const pres = VerifiablePresentationV1.fromJSON(presentationJson as any);
    const pj = JSON.parse(JSON.stringify(pres.toJSON())) as any;
    const given = (pj.presentationContext?.given ?? []) as Array<{ label: string; context: string }>;
    if (given.find((g) => g.label === 'ResourceID')?.context !== entry.resourceId) throw new Error('resource_id_is_not_the_action_digest');
    const cred = pj.verifiableCredential?.[0];
    const types: string[] = cred?.type ?? [];
    const kind = types.includes('ConcordiumAccountBasedCredential') ? 'account' : types.includes('ConcordiumIdBasedCredential') ? 'identity' : null;
    if (!cred || !kind) throw new Error('unsupported_credential_type');
    // A named approver (salted commitment in the work order) is matched on the stable account credential id;
    // an identity-based proof carries an ephemeral id, so it cannot satisfy that commitment.
    if (opts.requireAccount && kind !== 'account') throw new Error('named_approver_needs_account_credential');

    const checked = await VerificationAuditRecordV1.createChecked(id, entry.req, pres, grpc(), 'Testnet');
    if (checked.type !== 'success') throw checked.error;
    const revealed = revealedAttributes(cred);

    let vaaTx: string | undefined;
    try {
      const acct = loadAccount(this.gatewayKeyFile);
      vaaTx = (await this.queue.run(() =>
        VerificationAuditRecordV1.registerAnchor(checked.result, grpc(), { sender: acct.address, signer: acct.signer }, { mgate: entry.tag }))).toString();
    } catch { /* the proof stands; the VAA is retried by the audit anchor */ }
    return { credentialId: String(cred.credentialSubject.id), issuer: String(cred.issuer), credentialType: kind, revealed, vaaTx };
  }

  // L3 approvals (ApprovalBackend): person mode bound to the approval digest.
  createRequest(p: PendingApproval) {
    const named = !!p.approverCommitment && p.approverMethod === 'id-name';
    return this.createProof({ id: p.id, nonceHex: p.subject.nonce, resourceId: p.digest, context: p.consent, mode: named ? 'named-person' : 'person', tag: 'approval' });
  }
  async verifyPresentation(p: PendingApproval, presentationJson: unknown) {
    // account-cred commitments need the stable account credential id; id-name works with the ID App too.
    const r = await this.verifyProof(p.id, presentationJson, { requireAccount: !!p.approverCommitment && p.approverMethod !== 'id-name' });
    return { credentialId: r.credentialId, issuer: r.issuer, vaaTx: r.vaaTx, revealed: r.revealed };
  }
}

/** Revealed attributes of a verified credential: statements of type AttributeValue (tag → value). */
export function revealedAttributes(cred: any): Record<string, string> {
  const out: Record<string, string> = {};
  for (const s of cred?.credentialSubject?.statement ?? []) {
    if (s?.type === 'AttributeValue' && typeof s.attributeTag === 'string') out[s.attributeTag] = String(s.attributeValue);
  }
  return out;
}
