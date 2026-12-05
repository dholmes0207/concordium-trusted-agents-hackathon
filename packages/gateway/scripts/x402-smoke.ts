// x402 on testnet without the gateway pipeline: the agent wallet signs a sponsored 0.5 transfer (CCD, or a PLT such as
// the EUDemo stablecoin), the gateway's facilitator verifies it (9 rules), co-signs as sponsor, submits and waits for finality.
//   pnpm --filter @mandate-gate/gateway exec tsx scripts/x402-smoke.ts [--asset EUDemo]
import { loadAccount, grpc, makeBudget, isCcd, formatAmount } from '@mandate-gate/core';
import { payFor } from '@mandate-gate/agent-proxy';
import { X402Processor } from '../src/payments.js';
import { SerialQueue } from '../src/txqueue.js';

const i = process.argv.indexOf('--asset');
const asset = i > 0 ? process.argv[i + 1] : 'CCD';
const B = '2zmbEkwHcYCMz6369NicRQmu1bpxGS33KRM2PE4QAxUfQLWch8';
const wallet = loadAccount('agent-wallet.export');

/** CCD and, for a PLT, the token balance of an account (display units). */
async function bal(file: string) {
  const info = await grpc().getAccountInfo(loadAccount(file).address);
  const out: Record<string, number> = { CCD: Number(info.accountAmount.microCcdAmount) / 1e6 };
  if (!isCcd(asset)) {
    const t = (info.accountTokens ?? []).find((x) => x.id.toString() === asset);
    out[asset] = t ? Number(t.state.balance.value) / 10 ** t.state.balance.decimals : 0;
  }
  return out;
}
const before = { wallet: await bal('agent-wallet.export'), gateway: await bal('gateway-B.export') };

const fac = new X402Processor({ asset, amount: '500000', payTo: B, maxTimeoutSeconds: 540 }, 'gateway-B.export', new SerialQueue());
const req = fac.requirements();
// The agent pays only in the asset its work order budgets; a stand-in work order carries a 10-unit budget in `asset`.
const payment = await payFor({ gatewayUrl: '', audience: '', agentTokenId: '', agentAddress: '', privateKey: '0x',
  workOrder: { budget: makeBudget(asset, 10_000_000n) } as never, payer: { accountAddress: wallet.address, signer: wallet.signer } },
  { accepts: [req], budget: { asset, max: '10000000', spent: '0' } }, 0n);
if (typeof payment === 'string') throw new Error(payment);
console.log('price        :', formatAmount(req.amount, req.asset), '→', B, '(fee paid by', String(req.extra?.feePayer) + ')');
const v = await fac.verify(payment, req);
console.log('verify       :', JSON.stringify(v));
if (!v.ok) process.exit(1);
const s = await fac.settle(payment, req);
console.log('settle       :', JSON.stringify(s));
if (s.ok) console.log('explorer     : https://ccdexplorer.io/testnet/transaction/' + s.txHash);
const after = { wallet: await bal('agent-wallet.export'), gateway: await bal('gateway-B.export') };
console.log('balances     :', JSON.stringify({ before, after }));
console.log('re-settle    :', JSON.stringify(await fac.settle(payment, req).catch((e) => ({ ok: false, reason: (e as Error).message }))), '(must fail: same transaction)');
process.exit(0);
