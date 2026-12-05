/**
 * Performance bonds (contracts/mgate-bond) as seen from the customer's gateway.
 *
 * Before a bonded action (default: deploy.prod) runs, the agent's owner must have a live bond for this customer and
 * this work order in the bond contract. After the action, the gateway records the outcome there; an unhealthy outcome
 * pays part of the bond to the customer at once (the contract does the transfer). The rest goes back to the provider
 * when the work order ends: the customer cannot keep it. The contract also keeps each agent's record across every
 * customer, which the dashboard and the onboarding page show.
 */
import { BondClient, type AgentBondRecord, type BondAddress } from '@mandate-gate/core';

export interface BondConfig {
  /** Bond contract instance, e.g. "<13261,0>". */
  contract: string;
  /** Refuse bonded actions without a live bond (default true when the section is present). */
  required?: boolean;
  /** Actions that need a bond and get their outcome recorded in it (default: outcomes.actions or ["deploy.prod"]). */
  actions?: string[];
}

export interface BondInfo {
  id: number; provider: string; posted: bigint; remaining: bigint; slashPerFailure: bigint; expiresAt: number; status: 'Active' | 'Released';
}
export interface BondOutcomeTx { txHash: string; slashedMicroCcd: string; remainingMicroCcd: string }

export interface BondBackend {
  readonly contract: string;
  /** This customer's latest bond for (agent, work order). */
  find(agentTokenId: string, workOrderHash: string): Promise<BondInfo | null>;
  recordOutcome(bondId: number, actionHex: string, healthy: boolean, evidenceHex: string): Promise<BondOutcomeTx>;
  agentRecord(agentTokenId: string): Promise<AgentBondRecord>;
}

export function parseContract(s: string): BondAddress {
  const m = /^<?\s*(\d+)\s*,\s*(\d+)\s*>?$/.exec(s.trim());
  if (!m) throw new Error(`bad contract address ${s}`);
  return { index: m[1], subindex: m[2] };
}

/** Why a bond does not cover an action right now, or null if it does. */
export function bondProblem(b: BondInfo | null, now = Date.now()): string | null {
  if (!b) return 'bond_missing';
  if (b.status !== 'Active') return 'bond_released';
  if (b.expiresAt <= now) return 'bond_expired';
  if (b.remaining <= 0n) return 'bond_exhausted';
  return null;
}

/** Live backend: reads and writes the deployed contract as the customer's gateway account. */
export class ChainBondBackend implements BondBackend {
  private client: BondClient;
  private records = new Map<string, { at: number; rec: AgentBondRecord }>();
  constructor(readonly contract: string, private customer: string, private senderKey: string,
    private serial: <T>(f: () => Promise<T>) => Promise<T>) {
    this.client = new BondClient(parseContract(contract));
  }
  async find(agentTokenId: string, workOrderHash: string): Promise<BondInfo | null> {
    return this.client.find(this.customer, agentTokenId, workOrderHash);
  }
  async recordOutcome(bondId: number, actionHex: string, healthy: boolean, evidenceHex: string): Promise<BondOutcomeTx> {
    const r = await this.serial(() => this.client.recordOutcome(this.senderKey, bondId, actionHex, healthy, evidenceHex));
    this.records.clear();
    return { txHash: r.txHash, slashedMicroCcd: r.slashed.toString(), remainingMicroCcd: r.remaining.toString() };
  }
  /** Cached for 30 s: the dashboard polls it. */
  async agentRecord(agentTokenId: string): Promise<AgentBondRecord> {
    const hit = this.records.get(agentTokenId);
    if (hit && Date.now() - hit.at < 30_000) return hit.rec;
    const rec = await this.client.agent(agentTokenId);
    this.records.set(agentTokenId, { at: Date.now(), rec });
    return rec;
  }
}
