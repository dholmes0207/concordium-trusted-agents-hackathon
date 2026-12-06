// Browser build of `pnpm verify:testnet` for the public site (site/assets/verify-testnet.js): the same checks
// (src/evidence.ts), read from Concordium's public testnet node over gRPC-web. No keys, no wallet, nothing sent.
import { ConcordiumGRPCWebClient } from '@concordium/web-sdk';
import { checkEvidence, CHECK_COUNT, EVIDENCE, type CheckResult } from '../src/evidence.js';

export const count = CHECK_COUNT;
export const labels = (): string[] => [
  'L1 company A owns agent #1505 in the Agent Registry <12802,0>', 'L1 company A owns agent #1558 in the Agent Registry <12802,0>',
  ...EVIDENCE.map((e) => e.label),
  'Bond contract <13261,0> runs the published module', 'Bond contract asks the Agent Registry <12802,0> who owns an agent',
  'Agent #1505\'s record across all customers, read from the bond contract',
];
export function run(onResult?: (i: number, r: CheckResult) => void): Promise<CheckResult[]> {
  return checkEvidence(new ConcordiumGRPCWebClient('https://grpc.testnet.concordium.com', 20000), onResult);
}
