// Post-deploy smoke test of a drill (step 6 of docs/ops/release.md). Read-only: starts no run, sends no transaction.
//   npx tsx packages/gateway/scripts/drill-smoke.ts https://demo.mandategate.ryzn.pro [expected release]
// Exit code 0 when every check passes; otherwise roll back (Heroku → Activity → Roll back to the previous release).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = (process.argv[2] ?? 'http://127.0.0.1:7500').replace(/\/$/, '');
const root = join(import.meta.dirname, '../../..');
const EXPECT = process.argv[3] ?? JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const LIMITS = JSON.parse(readFileSync(join(root, 'deploy/drill/limits.json'), 'utf8')) as Record<string, unknown>;
let failed = 0;
const check = (name: string, ok: boolean, detail = '') => { if (!ok) failed++; console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ': ' + detail : ''}`); };
const get = async (path: string, init?: RequestInit) => { const r = await fetch(BASE + path, init); return { r, text: await r.text() }; };

const h = await get('/healthz');
const health = JSON.parse(h.text) as { ok: boolean; release?: string };
check('healthz', h.r.status === 200 && health.ok, `HTTP ${h.r.status}`);
check('release', health.release === EXPECT, `running ${health.release}, expected ${EXPECT}`);

// The chain follower must reach the tip (it refuses requests until then). Up to 3 minutes after a restart.
let caught = false, detail = '';
for (let i = 0; i < 36 && !caught; i++) {
  const s = JSON.parse((await get('/status.json')).text) as { chain?: { caughtUp?: boolean; behindBlocks?: number | null; followerHeight?: string | null; tip?: string | null } };
  caught = !!s.chain?.caughtUp;
  detail = `follower at ${s.chain?.followerHeight ?? '-'}, chain tip ${s.chain?.tip ?? '?'}`;
  if (!caught) await new Promise((r) => setTimeout(r, 5000));
}
check('chain follower at the tip', caught, detail);

const page = await get('/');
const hd = page.r.headers;
check('drill page', page.r.status === 200 && page.text.includes('<html'), `HTTP ${page.r.status}`);
check('security headers', hd.get('x-frame-options') === 'DENY' && /frame-ancestors 'none'/.test(hd.get('content-security-policy') ?? '') && hd.get('x-content-type-options') === 'nosniff',
  `x-frame-options ${hd.get('x-frame-options')}`);
if (BASE.startsWith('https://')) check('HTTPS', true, 'served over TLS');

const st = JSON.parse((await get('/drill/state')).text) as { limits: Record<string, unknown>; workOrder: { id: string; expiresAt: number } };
const diff = Object.keys(LIMITS).filter((k) => JSON.stringify(st.limits[k]) !== JSON.stringify(LIMITS[k]));
check('limits match deploy/drill/limits.json', !diff.length, diff.length ? `differ: ${diff.join(', ')}` : `${Object.keys(LIMITS).length} limits`);
const days = (st.workOrder.expiresAt * 1000 - Date.now()) / 86_400_000;
check('work order valid', days > 1, `${st.workOrder.id}, ${days.toFixed(1)} days left`);

const td = await get('/approvals/ap_0123456789abcdef/team-demo', { method: 'POST' });
check('TEAM DEMO not reachable without a run token', td.r.status === 404, `HTTP ${td.r.status}`);

console.log(failed ? `\n${failed} check(s) failed: roll back (docs/ops/release.md)` : '\nsmoke test passed');
process.exit(failed ? 1 : 0);
