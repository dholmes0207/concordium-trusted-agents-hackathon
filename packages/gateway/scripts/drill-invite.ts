// Prints the invite link for the drill's reserved runs (for judges; put it in the submission, not in public posts).
//   npx tsx packages/gateway/scripts/drill-invite.ts [https://demo.mandategate.ryzn.pro]
// The code is an HMAC of the gateway key (the same key the hosted drill holds), so nothing new is stored anywhere.
// Rotating the gateway key rotates the code.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { KEYS_DIR } from '@mandate-gate/core';
import { inviteCode } from '../src/guard.js';

const base = (process.argv[2] ?? 'https://demo.mandategate.ryzn.pro').replace(/\/$/, '');
const cfg = JSON.parse(readFileSync(join(import.meta.dirname, '../../../deploy/drill/gateway.config.json'), 'utf8')) as { gatewayAccountKey: string };
const code = inviteCode(readFileSync(join(KEYS_DIR, cfg.gatewayAccountKey)));
console.log(`Drill page:      ${base}/?invite=${code}`);
console.log(`Your own agent:  claude mcp add --transport http mandategate "${base}/mcp?invite=${code}"`);
