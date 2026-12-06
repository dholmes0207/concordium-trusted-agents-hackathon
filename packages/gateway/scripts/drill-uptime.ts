// Uptime monitor for the hosted drill: checks the public URL's /healthz once a minute, from outside the drill process,
// and appends each result to <data dir>/uptime.jsonl, which /status reads. A check that takes over 10 s counts as down.
//   npx tsx scripts/drill-uptime.ts https://<public origin> [data dir, default .data/drill]
import { appendFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const url = (process.argv[2] ?? '').replace(/\/$/, '');
if (!/^https?:\/\//.test(url)) { console.error('usage: drill-uptime.ts <public origin> [data dir]'); process.exit(1); }
const dir = resolve(process.argv[3] ?? join(import.meta.dirname, '../../../.data/drill'));
mkdirSync(dir, { recursive: true });
const file = join(dir, 'uptime.jsonl');
let up = 0, all = 0;
async function check() {
  const t0 = Date.now();
  let ok = false, status = 0, err = '';
  try {
    const r = await fetch(url + '/healthz', { signal: AbortSignal.timeout(10_000), cache: 'no-store' });
    status = r.status; ok = r.ok && (await r.json()).ok === true;
  } catch (e) { err = (e as Error).message.slice(0, 120); }
  const line = { at: new Date().toISOString(), url, ok, status, ms: Date.now() - t0, ...(err ? { err } : {}) };
  appendFileSync(file, JSON.stringify(line) + '\n');
  all++; if (ok) up++;
  console.log(`${line.at} ${ok ? 'up  ' : 'DOWN'} ${line.ms} ms${err ? ' ' + err : ''}  (${((up / all) * 100).toFixed(1)}% of ${all} checks)`);
}
await check();
setInterval(check, 60_000);
