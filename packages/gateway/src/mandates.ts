import { decodeAnchor, retryRead, toHex, txInFlight, withReadRetry } from '@mandate-gate/core';

/**
 * L2 chain index. Follows finalized blocks and records MandateGate anchors sent by the
 * trusted issuer accounts (company A): MGATE-WO marks a work order hash as issued,
 * MGATE-WOREV revokes it. Revocation is pull-based and fail-closed: if the index has not
 * seen a finalized block recently, `status()` answers `stale` and the gateway refuses.
 */
export interface RegisterDataEvent { sender: string; dataHex: string; txHash: string }
export interface FinalizedBlock { height: bigint; hash: string; events: RegisterDataEvent[] }
/** Emitted by polling sources when the node confirms there is no newer finalized block. */
export interface TipHeartbeat { heartbeat: true; height: bigint }

/** Source of finalized blocks; the real one wraps the Concordium gRPC client. */
export interface ChainSource { blocks(fromHeight?: bigint): AsyncIterable<FinalizedBlock | TipHeartbeat> }

export type MandateStatus =
  | { status: 'active'; issuedAtHeight: bigint; txHash: string }
  | { status: 'revoked'; revokedAtHeight: bigint; txHash: string }
  | { status: 'unknown' }
  | { status: 'stale'; ageSeconds: number };

export class MandateIndex {
  private issued = new Map<string, { height: bigint; txHash: string; issuer: string }>();
  private revoked = new Map<string, { height: bigint; txHash: string }>();
  private lastBlockAt = 0; // local time (ms) the last finalized block was processed
  lastHeight: bigint = -1n;

  constructor(private trustedIssuers: Set<string>, private maxStalenessSeconds = 30, private clock = () => Date.now()) {}

  /** Feeds one finalized block (in order). */
  ingest(b: FinalizedBlock): void {
    for (const e of b.events) {
      if (!this.trustedIssuers.has(e.sender)) continue;
      let a;
      try { a = decodeAnchor(new Uint8Array(Buffer.from(e.dataHex, 'hex'))); } catch { continue; }
      const h = toHex(a.hash);
      if (a.type === 'MGATE-WO' && !this.issued.has(h)) this.issued.set(h, { height: b.height, txHash: e.txHash, issuer: e.sender });
      if (a.type === 'MGATE-WOREV') {
        // Only the issuer of a work order may revoke it; revocations of unknown orders are kept
        // (an order revoked before it is seen must never become active).
        const iss = this.issued.get(h);
        if (!iss || iss.issuer === e.sender) this.revoked.set(h, { height: b.height, txHash: e.txHash });
      }
    }
    this.lastHeight = b.height;
    this.lastBlockAt = this.clock();
  }

  status(woHash: string, issuer: string): MandateStatus {
    const age = (this.clock() - this.lastBlockAt) / 1000;
    if (this.lastBlockAt === 0 || age > this.maxStalenessSeconds) return { status: 'stale', ageSeconds: Math.round(age) };
    const rev = this.revoked.get(woHash);
    if (rev) return { status: 'revoked', revokedAtHeight: rev.height, txHash: rev.txHash };
    const iss = this.issued.get(woHash);
    if (!iss || iss.issuer !== issuer) return { status: 'unknown' };
    return { status: 'active', issuedAtHeight: iss.height, txHash: iss.txHash };
  }

  /**
   * Revocation only, for links that are never anchored themselves (delegations): any trusted issuer
   * may revoke them on chain with MGATE-WOREV. Fails closed when the view is stale.
   */
  revocation(hash: string): 'ok' | 'revoked' | 'stale' {
    const age = (this.clock() - this.lastBlockAt) / 1000;
    if (this.lastBlockAt === 0 || age > this.maxStalenessSeconds) return 'stale';
    return this.revoked.has(hash) ? 'revoked' : 'ok';
  }

  /** The view is confirmed current up to the chain tip (no newer finalized block exists). */
  heartbeat(): void { this.lastBlockAt = this.clock(); }

  /** Runs the follow loop until the source ends. */
  async follow(src: ChainSource, fromHeight?: bigint): Promise<void> {
    for await (const b of src.blocks(fromHeight)) {
      if ('heartbeat' in b) this.heartbeat(); else this.ingest(b);
    }
  }
}

const CATCH_UP_BATCH = Number(process.env.MGATE_CATCH_UP_BATCH ?? 3);
const CATCH_UP_PAUSE_MS = Number(process.env.MGATE_CATCH_UP_PAUSE_MS ?? 250);

/**
 * Polling chain source (default): asks the node for the last finalized height every `intervalMs`
 * and reads any new blocks by height. Detects a revocation within about one poll after the block
 * is finalized, and emits heartbeats so the staleness check reflects "confirmed at tip".
 */
// Testnet finalizes a block about every 2 s; asking every 4 s keeps us well under the public node's rate limit (shared
// with other apps on a host like Heroku) and still sees a revocation within seconds.
const POLL_MS = Number(process.env.MGATE_POLL_MS ?? 4000);

export async function pollingChainSource(host: string, port: number, intervalMs = POLL_MS): Promise<ChainSource> {
  const { ConcordiumGRPCNodeClient, credentials } = await import('@concordium/web-sdk/nodejs');
  const client = withReadRetry(new ConcordiumGRPCNodeClient(host, port, credentials.createSsl()));
  // The events of a block come as a stream, which the client wrapper cannot retry; read it whole and retry that.
  const eventsOf = (hash: any) => retryRead(() => readEvents(hash), 6, 500);
  const readEvents = async (hash: any): Promise<RegisterDataEvent[]> => {
    const out: RegisterDataEvent[] = [];
    for await (const item of client.getBlockTransactionEvents(hash)) {
      const s = item as any;
      if (s.transactionType === 'registerData' && s.dataRegistered?.data) {
        out.push({ sender: s.sender.address, dataHex: s.dataRegistered.data, txHash: s.hash.toString() });
      }
    }
    return out;
  };
  return {
    async *blocks(fromHeight?: bigint) {
      let next = fromHeight ?? (await client.getConsensusStatus()).lastFinalizedBlockHeight;
      for (;;) {
        const tip = (await client.getConsensusStatus()).lastFinalizedBlockHeight;
        // Catching up (e.g. after a restart): read up to CATCH_UP_BATCH blocks in parallel, then hand them over in order.
        // One block at a time was barely faster than the chain grows (about 0.7 vs 0.5 blocks/s on testnet).
        while (next <= tip) {
          // A transaction of ours is being sent or awaited: let it have the node first.
          while (txInFlight() > 0) await new Promise((r) => setTimeout(r, 250));
          const end = next + BigInt(CATCH_UP_BATCH) - 1n < tip ? next + BigInt(CATCH_UP_BATCH) - 1n : tip;
          const heights: bigint[] = [];
          for (let h = next; h <= end; h++) heights.push(h);
          const blocks = await Promise.all(heights.map(async (h) => {
            const [hash] = await client.getBlocksAtHeight(h);
            return { height: h, hash: hash.toString(), events: await eventsOf(hash) };
          }));
          for (const b of blocks) yield b;
          next = end + 1n;
          // Stay under the public node's rate limit: the gateway's own transactions (anchors, approvals) use it too.
          if (next <= tip) await new Promise((r) => setTimeout(r, CATCH_UP_PAUSE_MS));
        }
        yield { heartbeat: true as const, height: tip };
        await new Promise((r) => setTimeout(r, intervalMs));
      }
    },
  };
}

/** Streaming chain source over the Concordium node gRPC API (kept for comparison). */
export async function grpcChainSource(host: string, port: number): Promise<ChainSource> {
  const { ConcordiumGRPCNodeClient, credentials } = await import('@concordium/web-sdk/nodejs');
  const client = withReadRetry(new ConcordiumGRPCNodeClient(host, port, credentials.createSsl()));
  return {
    async *blocks(fromHeight?: bigint) {
      const iter = fromHeight !== undefined
        ? client.getFinalizedBlocksFrom(fromHeight)
        : client.getFinalizedBlocks();
      for await (const blk of iter as AsyncIterable<any>) {
        const events: RegisterDataEvent[] = [];
        for await (const item of client.getBlockTransactionEvents(blk.hash)) {
          const s = item as any;
          if (s.transactionType === 'registerData' && s.dataRegistered?.data) {
            events.push({ sender: s.sender.address, dataHex: s.dataRegistered.data, txHash: s.hash.toString() });
          }
        }
        yield { height: BigInt(blk.height.toString()), hash: blk.hash.toString(), events };
      }
    },
  };
}
