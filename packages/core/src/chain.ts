import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  AccountAddress, CcdAmount, DataBlob, Transaction, TransactionExpiry, buildAccountSigner, parseWallet,
  Token, TokenId, TokenAmount, CborMemo,
} from '@concordium/web-sdk';
import { Encoder } from 'cbor-x';
import { ConcordiumGRPCNodeClient, credentials } from '@concordium/web-sdk/nodejs';
import { KEYS_DIR, CCD_GRPC } from './config.js';
import { encodeAnchor, decodeAnchor, type Anchor } from './anchor.js';
import { toHex } from './canonical.js';

/** Public nodes sometimes answer 502 / UNAVAILABLE for a moment. */
export const isTransient = (e: unknown) =>
  /\b(429|502|503|504)\b|UNAVAILABLE|unavailable|RESOURCE_EXHAUSTED|ECONNRESET|DEADLINE[ _]EXCEEDED|timed? ?out/i.test(String((e as Error)?.message) + ' ' + String((e as { code?: unknown })?.code));

/** Retries a read-only call on transient node errors (never used for submitting a transaction). */
export async function retryRead<T>(f: () => Promise<T>, tries = 4, delayMs = 400): Promise<T> {
  for (let i = 1; ; i++) {
    try { return await f(); } catch (e) {
      if (i >= tries || !isTransient(e)) throw e;
      // Linear backoff with jitter, so that calls refused together by a rate limit do not all come back together.
      await new Promise((r) => setTimeout(r, delayMs * i * (0.75 + Math.random() / 2)));
    }
  }
}

/**
 * Wraps a gRPC client so that its read-only calls (get…, invokeContract, waitFor…) that return a promise are retried on
 * transient node errors; streaming calls are passed through. Calls that send something (sendAccountTransaction, sendBlockItem, …) are passed through unchanged.
 */
export function withReadRetry<T extends object>(client: T): T {
  return new Proxy(client, {
    get(target, prop, receiver) {
      const v = Reflect.get(target, prop, receiver);
      if (typeof v !== 'function') return v;
      if (typeof prop !== 'string' || !/^(get|invoke|waitFor)/.test(prop)) return v.bind(target);
      // Only promise results are retried. Streaming calls (getBlockTransactionEvents, getFinalizedBlocks, …) return an
      // async iterable, which must be handed back unchanged.
      return (...a: unknown[]) => {
        const first = v.apply(target, a);
        if (!first || typeof (first as Promise<unknown>).then !== 'function') return first;
        return (first as Promise<unknown>).catch((e) => {
          if (!isTransient(e)) throw e;
          // About 15 s in all: on a host whose outgoing address is shared (Heroku), the public node's rate limit is spent
          // by other apps' traffic too and can refuse every call for several seconds; that must not refuse a run.
          return retryRead(() => v.apply(target, a) as Promise<unknown>, 7, 700);
        });
      };
    },
  });
}

/**
 * Transactions being sent or awaited right now. The chain follower pauses its catch-up while any are, so that sends and
 * finalization waits get the public node's rate limit first (a deep catch-up once starved an audit anchor of it).
 */
let inFlight = 0;
export const txInFlight = () => inFlight;
export async function withPriority<T>(f: () => Promise<T>): Promise<T> {
  inFlight++;
  try { return await f(); } finally { inFlight--; }
}

/**
 * A send refused by the node's rate limit (429 / RESOURCE_EXHAUSTED) never reached the node, so sending the same signed
 * transaction again is safe. Other errors (a timeout, a 502) may hide an accepted transaction and are not retried.
 */
const rateLimited = (e: unknown) => /\b429\b|RESOURCE_EXHAUSTED/i.test(String((e as Error)?.message) + ' ' + String((e as { code?: unknown })?.code));
export async function retrySend<T>(send: () => Promise<T>, tries = 7, delayMs = 700): Promise<T> {
  for (let i = 1; ; i++) {
    try { return await send(); } catch (e) {
      if (i >= tries || !rateLimited(e)) throw e;
      await new Promise((r) => setTimeout(r, delayMs * i * (0.75 + Math.random() / 2)));
    }
  }
}

type Hash = Parameters<ConcordiumGRPCNodeClient['waitForTransactionFinalization']>[0];
/**
 * Sends a transaction and waits for it with priority over the follower. The wait retries longer than other reads: once
 * sent, the transaction is on its way to the chain, and giving up early would lose its outcome.
 */
export const sendAndWait = <H extends Hash>(c: ConcordiumGRPCNodeClient, send: () => Promise<H>) => withPriority(async () => {
  const hash = await retrySend(send);
  return { hash, outcome: await retryRead(() => c.waitForTransactionFinalization(hash), 8, 1000) };
});

export const grpc = () => withReadRetry(new ConcordiumGRPCNodeClient(CCD_GRPC.host, CCD_GRPC.port, credentials.createSsl()));

/** Loads a Browser Wallet `.export` from ~/ccd-keys. Key material is never printed. */
export function loadAccount(file: string) {
  const w = parseWallet(readFileSync(join(KEYS_DIR, file), 'utf8'));
  return { address: AccountAddress.fromBase58(w.value.address), signer: buildAccountSigner(w), base58: w.value.address };
}

export interface AnchorResult {
  txHash: string; block: string; height?: string; sender: string; sponsor: string | null; costCcd: string | null; explorer: string;
}

/**
 * Sends a MandateGate anchor as a RegisterData transaction from `senderKey`.
 * With `sponsorKey`, the transaction is a V1 sponsored transaction: the sender signs as
 * sender, the sponsor signs as sponsor and pays the fee (Workshop 5: every type can be sponsored).
 */
export async function sendAnchor(anchor: Anchor, senderKey: string, sponsorKey?: string): Promise<AnchorResult> {
  const r = await sendRegisterData(encodeAnchor(anchor), senderKey, sponsorKey);
  const back = decodeAnchor(r.data);
  if (toHex(back.hash) !== toHex(anchor.hash) || back.type !== anchor.type) throw new Error('anchor read back does not match');
  return r.result;
}

/** Sends raw bytes (≤ 256) as RegisterData; returns the result and the bytes read back from chain. */
export async function sendRegisterData(bytes: Uint8Array, senderKey: string, sponsorKey?: string): Promise<{ result: AnchorResult; data: Uint8Array }> {
  const c = grpc();
  const sender = loadAccount(senderKey);
  const blob = new DataBlob(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  const { nonce } = await c.getNextAccountNonce(sender.address);
  const configured = Transaction.registerData({ data: blob }).addMetadata({ sender: sender.address, nonce, expiry: TransactionExpiry.futureMinutes(5) });

  let finalized;
  let sponsorB58: string | null = null;
  if (sponsorKey) {
    const sponsor = loadAccount(sponsorKey);
    sponsorB58 = sponsor.base58;
    const unsigned = configured.addSponsor(sponsor.address).build();
    const senderSigned = await Transaction.sign(unsigned, sender.signer);
    const bothSigned = await Transaction.sponsor(senderSigned as typeof unsigned, sponsor.signer);
    finalized = Transaction.finalize(bothSigned);
  } else {
    finalized = await Transaction.signAndFinalize(configured.build(), sender.signer);
  }
  const { hash, outcome } = await sendAndWait(c, () => c.sendTransaction(finalized));
  const s = outcome.summary as any;
  if (s.transactionType !== 'registerData') throw new Error(`transaction failed: ${JSON.stringify(s.rejectReason ?? s).slice(0, 300)}`);
  const data = new Uint8Array(Buffer.from(s.dataRegistered.data, 'hex'));
  if (toHex(data) !== toHex(bytes)) throw new Error('registered data read back does not match');
  const cost = s.cost !== undefined ? (Number(BigInt(s.cost.microCcdAmount ?? s.cost)) / 1e6).toString() : null;
  return { data, result: {
    txHash: hash.toString(), block: outcome.blockHash.toString(), sender: sender.base58, sponsor: sponsorB58, costCcd: cost,
    explorer: `https://ccdexplorer.io/testnet/transaction/${hash.toString()}`,
  } };
}

/**
 * Sends `microCcd` from `senderKey` to `to` as a transfer with a short CBOR text memo (shown on CCDExplorer),
 * e.g. "MGATE stake refund <requestId>". Waits for finalization.
 */
export async function sendTransfer(to: string, microCcd: bigint, senderKey: string, memo: string): Promise<{ txHash: string; block: string; explorer: string }> {
  const c = grpc();
  const sender = loadAccount(senderKey);
  const memoBytes = new Uint8Array(new Encoder().encode(memo.slice(0, 200)));
  const blob = new DataBlob(memoBytes.buffer.slice(memoBytes.byteOffset, memoBytes.byteOffset + memoBytes.byteLength) as ArrayBuffer);
  const { nonce } = await c.getNextAccountNonce(sender.address);
  const tx = Transaction.transfer({ amount: CcdAmount.fromMicroCcd(microCcd), toAddress: AccountAddress.fromBase58(to) }, blob)
    .addMetadata({ sender: sender.address, nonce, expiry: TransactionExpiry.futureMinutes(5) }).build();
  const { hash, outcome } = await sendAndWait(c, async () => c.sendTransaction(await Transaction.signAndFinalize(tx, sender.signer)));
  const s = outcome.summary as any;
  if (s.transactionType !== 'transferWithMemo') throw new Error(`transfer failed: ${JSON.stringify(s.rejectReason ?? s).slice(0, 300)}`);
  return { txHash: hash.toString(), block: outcome.blockHash.toString(), explorer: `https://ccdexplorer.io/testnet/transaction/${hash.toString()}` };
}

/**
 * Sends `amount` (smallest unit) of a protocol-level token such as EUDemo from `senderKey` to `to`, with a CBOR
 * text memo, e.g. "MGATE stake refund <requestId>". Both accounts must be on the token's allow list. The sender
 * pays the fee in CCD. Waits for finalization.
 */
export async function sendTokenTransfer(to: string, amount: bigint, tokenId: string, senderKey: string, memo: string): Promise<{ txHash: string; block: string; explorer: string }> {
  const c = grpc();
  const sender = loadAccount(senderKey);
  const token = await Token.fromId(c, TokenId.fromString(tokenId));
  const { hash, outcome } = await sendAndWait(c, () => Token.transfer(token, sender.address, {
    recipient: AccountAddress.fromBase58(to),
    amount: TokenAmount.create(amount, token.info.state.decimals),
    memo: CborMemo.fromString(memo.slice(0, 200)),
  }, sender.signer, undefined, { autoScale: false, validate: true }));
  const s = outcome.summary as any;
  if (s.transactionType !== 'tokenUpdate') throw new Error(`token transfer failed: ${JSON.stringify(s.rejectReason ?? s, (_k, v) => (typeof v === 'bigint' ? v.toString() : v)).slice(0, 300)}`);
  return { txHash: hash.toString(), block: outcome.blockHash.toString(), explorer: `https://ccdexplorer.io/testnet/transaction/${hash.toString()}` };
}
