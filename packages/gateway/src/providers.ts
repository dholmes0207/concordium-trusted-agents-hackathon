import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { AccountAddress, TransactionHash, verifyMessageSignature } from '@concordium/web-sdk';
import {
  ProviderRecordSchema, providerHash, providerSigningMessage, decodeAnchor, grpc, toHex, type ProviderRecord,
} from '@mandate-gate/core';

/**
 * Provider onboarding ("A+"): which organisation operates which agents, stated by the account that
 * owns them. The gateway accepts a provider record only if
 *   1. the record is well formed and its hash matches the attestation,
 *   2. the owner account's message signature over `MGATE/v1/provider\n<hash>` verifies against the
 *      account's keys on chain,
 *   3. the anchor transaction is a finalized RegisterData whose sender is the owner account and whose
 *      data is MGATE-PROV with that hash,
 *   4. it has not expired and the owner has not revoked it (MGATE-WOREV of the same hash).
 * Proofs by people (a verified representative, or the business's legal name from a business identity)
 * are added on the onboarding page and kept in a journal.
 */
export interface ProviderChain {
  verifyOwnerSignature(message: string, signature: ProviderRecord['ownerSignature'], account: string): Promise<boolean>;
  /** Finalized RegisterData transaction: its sender and data, or null. */
  registerData(txHash: string): Promise<{ sender: string; dataHex: string } | null>;
}

export class GrpcProviderChain implements ProviderChain {
  async verifyOwnerSignature(message: string, signature: ProviderRecord['ownerSignature'], account: string) {
    const info = await grpc().getAccountInfo(AccountAddress.fromBase58(account));
    return verifyMessageSignature(message, signature as never, info);
  }
  async registerData(txHash: string) {
    const st = await grpc().getBlockItemStatus(TransactionHash.fromHexString(txHash)) as any;
    if (st?.status !== 'finalized') return null;
    const s = st.outcome?.summary;
    if (s?.transactionType !== 'registerData') return null;
    const sender = typeof s.sender === 'string' ? s.sender : AccountAddress.toBase58(s.sender);
    return { sender, dataHex: String(s.dataRegistered?.data ?? '') };
  }
}

export interface ProviderProof {
  kind: 'person' | 'business';
  at: string;
  credentialType: 'account' | 'identity';
  issuer: string; // identity provider DID
  vraTx: string;
  vaaTx?: string;
  legalName?: string;
}

export interface ProviderStatus {
  ok: boolean;
  reasons: string[];
  id: string;
  hash: string;
  name: string;
  legalName: string | null;
  owner: string;
  agents: string[];
  expiresAt: number;
  anchorTx: string;
  proofs: ProviderProof[];
  checkedAt: number;
}

export class ProviderBook {
  private status = new Map<string, ProviderStatus>();
  private records = new Map<string, ProviderRecord>();
  private proofs = new Map<string, ProviderProof[]>();
  private refreshing?: Promise<ProviderStatus[]>;

  constructor(
    private files: string[],
    private chain: ProviderChain = new GrpcProviderChain(),
    private journal?: string,
    /** Owner-side revocation of a provider record (MGATE-WOREV of its hash), from the mandate index. */
    private isRevoked: (hash: string) => boolean = () => false,
    private clock = () => Date.now(),
  ) {
    if (journal && existsSync(journal)) {
      for (const l of readFileSync(journal, 'utf8').split('\n')) {
        if (!l.trim()) continue;
        const { hash, proof } = JSON.parse(l) as { hash: string; proof: ProviderProof };
        this.proofs.set(hash, [...(this.proofs.get(hash) ?? []), proof]);
      }
    }
  }

  /** Re-reads the record files and checks each against the chain. */
  refresh(): Promise<ProviderStatus[]> {
    this.refreshing ??= this.doRefresh().finally(() => { this.refreshing = undefined; });
    return this.refreshing;
  }

  private async doRefresh(): Promise<ProviderStatus[]> {
    const out: ProviderStatus[] = [];
    for (const f of this.files) {
      if (!existsSync(f)) continue;
      let raw: unknown;
      try { raw = JSON.parse(readFileSync(f, 'utf8')); } catch { continue; }
      const st = await this.check(raw);
      if (!st) continue;
      if (out.some((o) => o.hash === st.hash)) continue; // same record in two files (e.g. current.json)
      this.status.set(st.hash, st);
      out.push(st);
    }
    return out;
  }

  private async check(raw: unknown): Promise<ProviderStatus | null> {
    const parsed = ProviderRecordSchema.safeParse(raw);
    if (!parsed.success) return null;
    const rec = parsed.data;
    const a = rec.attestation;
    const hash = providerHash(a);
    const reasons: string[] = [];
    if (hash !== rec.hash) reasons.push('provider_hash_mismatch');
    try {
      if (!(await this.chain.verifyOwnerSignature(providerSigningMessage(hash), rec.ownerSignature, a.owner.account))) reasons.push('provider_signature_invalid');
    } catch { reasons.push('provider_signature_unverifiable'); }
    try {
      const tx = await this.chain.registerData(rec.anchor.txHash);
      if (!tx) reasons.push('provider_anchor_not_found');
      else {
        if (tx.sender !== a.owner.account) reasons.push('provider_anchor_not_from_owner');
        let ok = false;
        try { const an = decodeAnchor(new Uint8Array(Buffer.from(tx.dataHex, 'hex'))); ok = an.type === 'MGATE-PROV' && toHex(an.hash) === hash; } catch { /* not ours */ }
        if (!ok) reasons.push('provider_anchor_mismatch');
      }
    } catch { reasons.push('provider_anchor_unverifiable'); }
    this.records.set(hash, rec);
    return this.view(hash, rec, reasons);
  }

  private view(hash: string, rec: ProviderRecord, chainReasons: string[]): ProviderStatus {
    const a = rec.attestation;
    const reasons = [...chainReasons];
    if (a.expiresAt * 1000 < this.clock()) reasons.push('provider_attestation_expired');
    if (this.isRevoked(hash)) reasons.push('provider_attestation_revoked');
    return {
      ok: reasons.length === 0, reasons, id: a.id, hash, name: a.provider.name, legalName: a.provider.legalName ?? null,
      owner: a.owner.account, agents: a.agents.map((x) => x.tokenId), expiresAt: a.expiresAt, anchorTx: rec.anchor.txHash,
      proofs: this.proofs.get(hash) ?? [], checkedAt: this.clock(),
    };
  }

  /** Current view (expiry, revocation and proofs re-evaluated; chain checks from the last refresh). */
  list(): ProviderStatus[] {
    return [...this.status.values()].map((s) => this.view(s.hash, this.records.get(s.hash)!, s.reasons.filter((r) => r !== 'provider_attestation_expired' && r !== 'provider_attestation_revoked')));
  }

  get(hash: string): ProviderStatus | undefined { return this.list().find((s) => s.hash === hash); }
  attestation(hash: string) { return this.records.get(hash)?.attestation; }

  /** L1 policy: is this agent of this owner covered by a valid provider record? Fails closed. */
  async covers(owner: string, tokenId: string): Promise<ProviderStatus | null> {
    if (this.status.size === 0) await this.refresh();
    return this.list().find((s) => s.ok && s.owner === owner && s.agents.includes(tokenId)) ?? null;
  }

  /** Which provider operates this agent (for display), valid or not. */
  forAgent(tokenId: string): ProviderStatus | null {
    return this.list().find((s) => s.agents.includes(tokenId)) ?? null;
  }

  addProof(hash: string, proof: ProviderProof) {
    this.proofs.set(hash, [...(this.proofs.get(hash) ?? []), proof]);
    if (this.journal) appendFileSync(this.journal, JSON.stringify({ hash, proof }) + '\n');
  }
}
