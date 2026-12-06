/**
 * `pnpm verify:testnet` — re-checks MandateGate's evidence on Concordium testnet from a public node.
 * Needs no keys, no wallet and no running gateway: every check reads the chain (gRPC) only.
 * The checks live in ./evidence.ts; the public site runs the same code in the browser over gRPC-web.
 * Exit code 0 when every check passes; `--json` prints machine-readable results.
 */
import { grpc } from '@mandate-gate/core';
import { checkEvidence } from './evidence.js';

const results = await checkEvidence(grpc());
if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ ok: results.every((r) => r.ok), results }, null, 2));
} else {
  console.log('MandateGate evidence on Concordium testnet (read from grpc.testnet.concordium.com, no keys)\n');
  for (const r of results) console.log(`${r.ok ? '✓' : '✗'} ${r.label}\n    ${r.detail}${r.link ? '\n    ' + r.link : ''}`);
  const bad = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - bad}/${results.length} checks passed`);
}
process.exit(results.every((r) => r.ok) ? 0 : 1);
