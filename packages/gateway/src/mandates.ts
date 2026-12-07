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

  /**
   * The view is confirmed current up to `height`, the chain tip (no newer finalized block exists). A source may skip
   * blocks it knows hold nothing from a trusted issuer; the heartbeat then moves the view past them.
   */
  heartbeat(height?: bigint): void {
    this.lastBlockAt = this.clock();
    if (height !== undefined && height > this.lastHeight) this.lastHeight = height;
  }

  /** Runs the follow loop until the source ends. */
  async follow(src: ChainSource, fromHeight?: bigint): Promise<void> {
    for await (const b of src.blocks(fromHeight)) {
      if ('heartbeat' in b) this.heartbeat(b.height); else this.ingest(b);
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
  const eventsOf = (hash: any) => retryRead(() => readEvents(hash));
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

/**
 * The heights in [lo, hi] whose block holds a transaction sent by one of the watched accounts, found by bisection on
 * their nonces. Every transaction raises its sender's nonce (a sponsored one too), so where the nonces are the same at
 * two heights, nothing between them was sent by those accounts. `before` is the nonces after block lo - 1, `after`
 * after block hi, `nonceAt(h)` after block h. About 2·log2(hi - lo) reads per block found, none for the rest.
 */
export async function heightsWithTxs(lo: bigint, hi: bigint, before: string, after: string,
  nonceAt: (h: bigint) => Promise<string>): Promise<bigint[]> {
  if (before === after || lo > hi) return [];
  if (lo === hi) return [lo];
  const mid = (lo + hi) / 2n;
  const m = await nonceAt(mid);
  return [...await heightsWithTxs(lo, mid, before, m, nonceAt), ...await heightsWithTxs(mid + 1n, hi, m, after, nonceAt)];
}

/** The node calls the issuer source needs (a ConcordiumGRPCNodeClient has them). */
export interface IssuerSourceClient {
  getConsensusStatus(): Promise<{ lastFinalizedBlockHeight: bigint; lastFinalizedBlock: any }>;
  getBlocksAtHeight(h: bigint): Promise<any[]>;
  getAccountInfo(account: any, blockHash?: any): Promise<{ accountNonce: { value: bigint } }>;
  getBlockTransactionEvents(blockHash: any): AsyncIterable<any>;
}

/**
 * Chain source (default) that reads only the blocks holding a transaction from a trusted issuer: the only blocks the
 * mandate index can learn anything from (MGATE-WO, MGATE-WOREV). Each poll asks for the chain tip and the issuers'
 * nonces at it; when a nonce moved, the blocks are found by bisection (heightsWithTxs). Catching up thousands of blocks
 * after a restart takes a few dozen reads instead of hours of reading every block, so a revocation anchored while the
 * gateway was down is seen within seconds of the restart; at the tip it is about 2 reads per poll.
 */
export function issuerChainSourceFrom(client: IssuerSourceClient, issuers: string[], toAccount: (a: string) => unknown,
  intervalMs = POLL_MS): ChainSource {
  const hashAt = async (h: bigint) => (await client.getBlocksAtHeight(h))[0];
  const noncesIn = async (block: unknown) => (await Promise.all(issuers.map(async (a) => {
    try { return String((await client.getAccountInfo(toAccount(a), block)).accountNonce.value); } catch (e) {
      // An account that did not exist yet at that block has sent nothing.
      if (/not.?found/i.test(String((e as Error)?.message))) return '0';
      throw e;
    }
  }))).join(',');
  const eventsOf = (hash: unknown) => retryRead(async () => {
    const out: RegisterDataEvent[] = [];
    for await (const item of client.getBlockTransactionEvents(hash)) {
      const s = item as any;
      if (s.transactionType === 'registerData' && s.dataRegistered?.data) {
        out.push({ sender: s.sender.address, dataHex: s.dataRegistered.data, txHash: s.hash.toString() });
      }
    }
    return out;
  });
  return {
    async *blocks(fromHeight?: bigint) {
      let next = fromHeight ?? (await client.getConsensusStatus()).lastFinalizedBlockHeight;
      let before = next > 0n ? await noncesIn(await hashAt(next - 1n)) : issuers.map(() => '0').join(',');
      for (;;) {
        const st = await client.getConsensusStatus();
        const tip = st.lastFinalizedBlockHeight;
        if (next <= tip) {
          const after = await noncesIn(st.lastFinalizedBlock);
          const nonceAt = async (h: bigint) => (h === tip ? after : noncesIn(await hashAt(h)));
          for (const h of await heightsWithTxs(next, tip, before, after, nonceAt)) {
            const hash = await hashAt(h);
            yield { height: h, hash: hash.toString(), events: await eventsOf(hash) };
          }
          before = after;
          next = tip + 1n;
        }
        yield { heartbeat: true as const, height: tip };
        await new Promise((r) => setTimeout(r, intervalMs));
      }
    },
  };
}

export async function issuerChainSource(host: string, port: number, issuers: string[]): Promise<ChainSource> {
  const { ConcordiumGRPCNodeClient, credentials } = await import('@concordium/web-sdk/nodejs');
  const { AccountAddress } = await import('@concordium/web-sdk');
  const client = withReadRetry(new ConcordiumGRPCNodeClient(host, port, credentials.createSsl()));
  return issuerChainSourceFrom(client as unknown as IssuerSourceClient, issuers, (a) => AccountAddress.fromBase58(a));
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
