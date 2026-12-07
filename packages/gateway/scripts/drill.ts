// Incident Drill server (the hosted demo). Locally:  pnpm drill      Hosted: see deploy/drill/README.md
//
// Keys: on a host, give them as environment variables (the file contents, raw or base64); they are written to a
// private temporary folder (mode 700/600) and never logged. Locally, ~/ccd-keys is used as usual.
//   MGATE_KEY_GATEWAY_B   -> gateway-B.export     (customer B: VRA/VAA, audit anchors, fee sponsor, bond outcomes)
//   MGATE_KEY_AGENT_WALLET -> agent-wallet.export (pays 0.5 EUDemo per deploy, no CCD)
//   MGATE_KEY_AGENT_EVM   -> agent-evm.json       (agent #1505's CIS-8 signing key)
// Other settings: PORT (public, default 7500), MGATE_DATA_DIR (default .data/drill), MGATE_DRILL_DIR (default deploy/drill).
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const KEYS: Record<string, string> = { MGATE_KEY_GATEWAY_B: 'gateway-B.export', MGATE_KEY_AGENT_WALLET: 'agent-wallet.export', MGATE_KEY_AGENT_EVM: 'agent-evm.json' };
if (Object.keys(KEYS).some((k) => process.env[k])) {
  const dir = mkdtempSync(join(tmpdir(), 'mgate-keys-'));
  for (const [env, file] of Object.entries(KEYS)) {
    const v = process.env[env];
    if (!v) { console.error(`missing ${env}`); process.exit(1); }
    const text = v.trim().startsWith('{') ? v : Buffer.from(v, 'base64').toString('utf8');
    writeFileSync(join(dir, file), text, { mode: 0o600 });
    delete process.env[env];
  }
  process.env.CCD_KEYS_DIR = dir; // read by @mandate-gate/core at import time, so set before importing it
}

const { startDrill } = await import('../src/drill.js');
const { WorkOrderSchema, KEYS_DIR } = await import('@mandate-gate/core');
const { execFileSync } = await import('node:child_process');

const drillDir = resolve(process.env.MGATE_DRILL_DIR ?? join(root, 'deploy/drill'));
const dataDir = resolve(process.env.MGATE_DATA_DIR ?? join(root, '.data/drill'));
mkdirSync(dataDir, { recursive: true });
const cfg = JSON.parse(readFileSync(join(drillDir, 'gateway.config.json'), 'utf8'));
cfg.dataDir = dataDir;
cfg.providers.files = [join(drillDir, 'provider.json')];
const workOrder = WorkOrderSchema.parse(JSON.parse(readFileSync(join(drillDir, 'work-order.json'), 'utf8')));
const meta = JSON.parse(readFileSync(join(drillDir, 'work-order.meta.json'), 'utf8')) as { anchorHeight: string };
if (!existsSync(join(import.meta.dirname, '../dist-web/approve.js'))) execFileSync('node', [join(import.meta.dirname, '../web/build.mjs')], { stdio: 'inherit' });

const port = Number(process.env.PORT ?? 7500);
// Limits for visitors live in deploy/drill/limits.json (changed through a pull request like any code; see docs/ops/runbook.md).
const limitsFile = join(drillDir, 'limits.json');
const limits = existsSync(limitsFile) ? JSON.parse(readFileSync(limitsFile, 'utf8')) : undefined;
await startDrill({ port, gatewayPort: Number(process.env.MGATE_GATEWAY_PORT ?? 7600), opsPort: Number(process.env.MGATE_OPS_PORT ?? 7601), cfg, workOrder, anchorHeight: BigInt(meta.anchorHeight), limits,
  // The invite code for reserved runs is derived from the gateway key (scripts/drill-invite.ts prints the link).
  inviteSecret: readFileSync(join(KEYS_DIR, cfg.gatewayAccountKey)) });
console.log(`Incident Drill on http://127.0.0.1:${port}  (work order ${workOrder.id}, expires ${new Date(workOrder.expiresAt * 1000).toISOString()})`);
