/**
 * Client for the MandateGate performance bond contract (contracts/mgate-bond).
 *
 * A provider posts a bond in CCD for one work order (only the agent's owner in the Agent Registry can);
 * the customer's gateway records each privileged action's outcome, and an unhealthy one pays part of the bond
 * to the customer at once; after expiry the rest goes back to the provider. The contract also keeps each agent's
 * record across every customer, so a new customer can read it from the chain.
 *
 * Values are (de)serialised with the schema embedded in the deployed module.
 */
import { readFileSync } from 'node:fs';
import {
  AccountAddress, CcdAmount, ContractAddress, ContractName, Energy, EntrypointName, ModuleReference, Parameter, ReceiveName,
  ReturnValue, Transaction, TransactionExpiry, deserializeReceiveReturnValue, serializeInitContractParameters,
  serializeUpdateContractParameters,
} from '@concordium/web-sdk';
import { grpc, loadAccount, sendAndWait } from './chain.js';

export const BOND_CONTRACT = 'mgate_bond';
const NAME = () => ContractName.fromString(BOND_CONTRACT);
const ENERGY = Energy.create(30_000n);

export interface BondAddress { index: string | number | bigint; subindex?: string | number | bigint }
export const bondAddressString = (a: BondAddress) => `<${a.index},${a.subindex ?? 0}>`;

/** Agent Registry token id (decimal) as the contract's TokenIdU64 (8 bytes, little endian, hex). */
export function tokenIdHex(tokenId: string | number | bigint): string {
  const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(tokenId)); return b.toString('hex');
}
const tokenIdFromHex = (hex: string) => Buffer.from(hex, 'hex').readBigUInt64LE().toString();

export interface BondState {
  id: number; provider: string; customer: string; agent: string; workOrder: string;
  posted: bigint; remaining: bigint; slashPerFailure: bigint; postedAt: number; expiresAt: number;
  actions: number; healthy: number; failed: number; status: 'Active' | 'Released';
}
export interface AgentBondRecord {
  bonds: number; customers: number; actions: number; healthy: number; failed: number; bonded: bigint; slashed: bigint;
}
export interface BondTx { txHash: string; block: string; explorer: string; energy?: string; costCcd?: string }

const ms = (t: unknown) => (typeof t === 'string' ? Date.parse(t) : Number(t));
const big = (v: unknown) => BigInt(String(v));
function toBond(id: number, b: any): BondState {
  return {
    id, provider: String(b.provider), customer: String(b.customer), agent: tokenIdFromHex(String(b.agent)), workOrder: String(b.work_order),
    posted: big(b.posted), remaining: big(b.remaining), slashPerFailure: big(b.slash_per_failure), postedAt: ms(b.posted_at),
    expiresAt: ms(b.expires_at), actions: Number(b.actions), healthy: Number(b.healthy), failed: Number(b.failed),
    status: 'Released' in (b.status ?? {}) ? 'Released' : 'Active',
  };
}
const some = (o: any) => (o && Array.isArray(o.Some) ? o.Some[0] : null);

export class BondClient {
  private schema?: Promise<ArrayBuffer>;
  readonly address: ContractAddress.Type;
  constructor(address: BondAddress) {
    this.address = ContractAddress.create(BigInt(address.index), BigInt(address.subindex ?? 0));
  }

  private loadSchema(): Promise<ArrayBuffer> {
    this.schema ??= (async () => {
      const c = grpc();
      const info: any = await c.getInstanceInfo(this.address);
      const s = await c.getEmbeddedSchema(info.sourceModule);
      if (!s) throw new Error('bond module has no embedded schema');
      return s.buffer;
    })();
    // A failed load (the node's rate limit, say) must not be kept: the next lookup tries again.
    this.schema.catch(() => { this.schema = undefined; });
    return this.schema;
  }

  private async param(entry: string, value: unknown): Promise<Parameter.Type> {
    return serializeUpdateContractParameters(NAME(), EntrypointName.fromString(entry), value, await this.loadSchema());
  }

  private async view(entry: string, value: unknown): Promise<any> {
    const r: any = await grpc().invokeContract({
      contract: this.address, method: ReceiveName.create(NAME(), EntrypointName.fromString(entry)), parameter: await this.param(entry, value),
    });
    if (r.tag !== 'success' || !r.returnValue) throw new Error(`bond view ${entry} failed: ${JSON.stringify(r.reason ?? r).slice(0, 200)}`);
    const bytes = ReturnValue.toBuffer(r.returnValue);
    return deserializeReceiveReturnValue(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
      await this.loadSchema(), NAME(), EntrypointName.fromString(entry));
  }

  /** The latest bond for (customer, agent, work order), or null. */
  async find(customer: string, agentTokenId: string, workOrderHash: string): Promise<BondState | null> {
    const v = some(await this.view('find', { customer, agent: tokenIdHex(agentTokenId), work_order: workOrderHash }));
    return v ? toBond(Number(v.id), v.bond) : null;
  }

  async bond(id: number): Promise<BondState | null> {
    const v = some(await this.view('view_bond', id));
    return v ? toBond(id, v) : null;
  }

  /** An agent's record across every customer and bond. */
  async agent(agentTokenId: string): Promise<AgentBondRecord> {
    const r = await this.view('view_agent', tokenIdHex(agentTokenId));
    return {
      bonds: Number(r.bonds), customers: Number(r.customers), actions: Number(r.actions), healthy: Number(r.healthy),
      failed: Number(r.failed), bonded: big(r.bonded), slashed: big(r.slashed),
    };
  }

  private async update(senderKey: string, entry: string, value: unknown, microCcd = 0n): Promise<BondTx> {
    const c = grpc();
    const sender = loadAccount(senderKey);
    const { nonce } = await c.getNextAccountNonce(sender.address);
    const tx = Transaction.updateContract({
      amount: CcdAmount.fromMicroCcd(microCcd), address: this.address,
      receiveName: ReceiveName.create(NAME(), EntrypointName.fromString(entry)), message: await this.param(entry, value),
    }, ENERGY).addMetadata({ sender: sender.address, nonce, expiry: TransactionExpiry.futureMinutes(5) }).build();
    const { hash, outcome } = await sendAndWait(c, async () => c.sendTransaction(await Transaction.signAndFinalize(tx, sender.signer)));
    const s = outcome.summary as any;
    if (s.transactionType !== 'update') throw new Error(`bond ${entry} rejected (tx ${hash.toString()}): ${JSON.stringify(s.rejectReason ?? s, (_k, v) => (typeof v === 'bigint' ? String(v) : v)).slice(0, 300)}`);
    return {
      txHash: hash.toString(), block: outcome.blockHash.toString(), explorer: `https://ccdexplorer.io/testnet/transaction/${hash.toString()}`,
      energy: s.energyCost !== undefined ? String(s.energyCost.value ?? s.energyCost) : undefined,
      costCcd: s.cost !== undefined ? (Number(BigInt(s.cost.microCcdAmount ?? s.cost)) / 1e6).toString() : undefined,
    };
  }

  /** The provider (the agent's owner account) posts a bond for one work order. */
  async post(senderKey: string, p: { customer: string; agentTokenId: string; workOrderHash: string; expiresAtMs: number; slashMicroCcd: bigint }, microCcd: bigint): Promise<BondTx & { bond: BondState }> {
    const tx = await this.update(senderKey, 'post', {
      customer: p.customer, agent: tokenIdHex(p.agentTokenId), work_order: p.workOrderHash,
      expires_at: new Date(p.expiresAtMs).toISOString(), slash_per_failure: p.slashMicroCcd.toString(),
    }, microCcd);
    const bond = await this.find(p.customer, p.agentTokenId, p.workOrderHash);
    if (!bond) throw new Error('bond posted but not found');
    return { ...tx, bond };
  }

  /** The customer records an action's outcome; returns the micro-CCD paid to the customer from the bond. */
  async recordOutcome(senderKey: string, bondId: number, actionHex: string, healthy: boolean, evidenceHex: string): Promise<BondTx & { slashed: bigint; remaining: bigint }> {
    const before = await this.bond(bondId);
    const tx = await this.update(senderKey, 'record_outcome', { bond_id: bondId, action: actionHex, healthy, evidence: evidenceHex });
    const after = await this.bond(bondId);
    return { ...tx, slashed: (before?.remaining ?? 0n) - (after?.remaining ?? 0n), remaining: after?.remaining ?? 0n };
  }

  async release(senderKey: string, bondId: number): Promise<BondTx> {
    return this.update(senderKey, 'release', bondId);
  }

  /** Deploys the module (a versioned `.wasm.v1` file) and creates an instance bound to the Agent Registry. */
  static async deploy(wasmFile: string, senderKey: string, registry: BondAddress, graceSeconds: number): Promise<{ moduleRef: string; deployTx: string; address: BondAddress; initTx: string }> {
    const c = grpc();
    const sender = loadAccount(senderKey);
    const source = new Uint8Array(readFileSync(wasmFile));
    let { nonce } = await c.getNextAccountNonce(sender.address);
    const dep = Transaction.deployModule({ source }).addMetadata({ sender: sender.address, nonce, expiry: TransactionExpiry.futureMinutes(5) }).build();
    const depHash = await c.sendTransaction(await Transaction.signAndFinalize(dep, sender.signer));
    const depOut: any = (await c.waitForTransactionFinalization(depHash)).summary;
    let moduleRef: string;
    if (depOut.transactionType === 'deployModule') moduleRef = String(depOut.moduleDeployed.contents);
    else if (JSON.stringify(depOut.rejectReason ?? {}).includes('ModuleHashAlreadyExists')) moduleRef = String(depOut.rejectReason.contents);
    else throw new Error(`deploy failed: ${JSON.stringify(depOut.rejectReason ?? depOut).slice(0, 300)}`);

    const schemaBuf = await c.getEmbeddedSchema(ModuleReference.fromHexString(moduleRef));
    if (!schemaBuf) throw new Error('module has no embedded schema');
    const param = serializeInitContractParameters(NAME(), { registry: { index: Number(registry.index), subindex: Number(registry.subindex ?? 0) }, grace_seconds: graceSeconds },
      schemaBuf.buffer);
    ({ nonce } = await c.getNextAccountNonce(sender.address));
    const init = Transaction.initContract({ amount: CcdAmount.zero(), moduleRef: ModuleReference.fromHexString(moduleRef), initName: NAME(), param }, ENERGY)
      .addMetadata({ sender: sender.address, nonce, expiry: TransactionExpiry.futureMinutes(5) }).build();
    const initHash = await c.sendTransaction(await Transaction.signAndFinalize(init, sender.signer));
    const initOut: any = (await c.waitForTransactionFinalization(initHash)).summary;
    if (initOut.transactionType !== 'initContract') throw new Error(`init failed: ${JSON.stringify(initOut.rejectReason ?? initOut).slice(0, 300)}`);
    const a = initOut.contractInitialized.address;
    return { moduleRef, deployTx: depHash.toString(), address: { index: String(a.index), subindex: String(a.subindex) }, initTx: initHash.toString() };
  }
}

/** Same address check without importing the SDK in callers. */
export const isAccountAddress = (s: string) => { try { AccountAddress.fromBase58(s); return true; } catch { return false; } };
