// Load and abuse test of the drill's guards, against a LOCAL drill only (local staging, see docs/ops/release.md):
//   pnpm drill            (in another terminal)
//   npx tsx packages/gateway/scripts/drill-load-test.ts [base] [--out file.md]
// Requests carry X-Forwarded-For, as the Heroku router adds it, so the drill treats them as visitors (not as our own
// tests from the host). Nothing here starts a run, approves or attacks: no transaction is sent, only reads.
import { randomUUID } from 'node:crypto';
import { writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { KEYS_DIR } from '@mandate-gate/core';
import { inviteCode } from '../src/guard.js';

const args = process.argv.slice(2);
const BASE = (args.find((a) => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--out') ?? 'http://127.0.0.1:7500').replace(/\/$/, '');
const OUT = args.includes('--out') ? args[args.indexOf('--out') + 1] : undefined;
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(BASE)) {
  console.error('Load tests run against a local drill only (never the hosted one, nor the public node behind it).');
  process.exit(2);
}

type Res = { status: number; ms: number };
async function hit(path: string, ip: string, init: RequestInit = {}): Promise<Res> {
  const t = performance.now();
  try {
    const r = await fetch(BASE + path, { ...init, headers: { 'x-forwarded-for': ip, ...(init.headers ?? {}) } });
    await r.arrayBuffer();
    return { status: r.status, ms: performance.now() - t };
  } catch { return { status: 0, ms: performance.now() - t }; }
}
/** Runs `total` requests with `concurrency` at a time. */
async function pool(total: number, concurrency: number, f: (i: number) => Promise<Res>) {
  const out: Res[] = []; let next = 0;
  const t = performance.now();
  await Promise.all(Array.from({ length: concurrency }, async () => { while (next < total) { const i = next++; out.push(await f(i)); } }));
  return { out, seconds: (performance.now() - t) / 1000 };
}
const pct = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p / 100 * s.length))]! : 0; };
const count = (rs: Res[], st: number) => rs.filter((r) => r.status === st).length;
const ipN = (n: number) => `198.51.100.${n % 250}`;
const rows: string[] = [];
let failed = 0;
function check(name: string, ok: boolean, detail: string) {
  if (!ok) failed++;
  rows.push(`| ${ok ? 'pass' : '**FAIL**'} | ${name} | ${detail} |`);
  console.log(`${ok ? '✔' : '✘'} ${name}: ${detail}`);
}

const health = await (await fetch(BASE + '/healthz')).json() as { release?: string };
const limits = ((await (await fetch(BASE + '/drill/state', { headers: { 'x-forwarded-for': '203.0.113.250' } })).json()) as { limits: Record<string, number> }).limits;
const perMin = limits.requestsPerMinutePerIp!;
console.log(`drill ${BASE}, release ${health.release}, ${perMin} requests/min per visitor\n`);

// 1. Baseline: one visitor polling like the drill page.
{
  const { out } = await pool(60, 1, () => hit('/drill/state', '203.0.113.1'));
  check('Baseline, one visitor polling /drill/state', count(out, 200) === 60, `60 requests, p50 ${pct(out.map((r) => r.ms), 50).toFixed(1)} ms, p95 ${pct(out.map((r) => r.ms), 95).toFixed(1)} ms`);
}
// 2. One visitor floods: everything past the per-minute limit is refused, quickly.
{
  const { out, seconds } = await pool(2000, 50, () => hit('/drill/state', '203.0.113.2'));
  const ok = count(out, 200), lim = count(out, 429), blocked = count(out, 403);
  const limMs = out.filter((r) => r.status === 429 || r.status === 403).map((r) => r.ms);
  check('One visitor floods (2,000 requests, 50 at a time)', ok <= perMin && ok + lim + blocked === 2000,
    `${ok} served, ${lim} refused (429), then ${blocked} blocked (403) in ${seconds.toFixed(1)} s (${Math.round(2000 / seconds)} req/s); refusals p95 ${pct(limMs, 95).toFixed(1)} ms`);
  const after = await hit('/drill/state', '203.0.113.2');
  check('The flooding visitor is then blocked', after.status === 403, `HTTP ${after.status} on the next request (15 minutes, longer if it comes back)`);
}
// 3. The same visitor makes up a new CF-Connecting-IP on every request: still one visitor.
{
  const { out } = await pool(perMin + 60, 20, () => hit('/healthz', '203.0.113.3', { headers: { 'cf-connecting-ip': `10.${Math.random() * 255 | 0}.${Math.random() * 255 | 0}.1` } }));
  check('Made-up CF-Connecting-IP on every request', count(out, 200) <= perMin, `${count(out, 200)} served, ${count(out, 429)} refused of ${perMin + 60}`);
}
// 4. Many visitors at once, and one ordinary visitor in the middle of it.
{
  const flood = pool(4000, 100, (i) => hit(['/drill/state', '/status.json', '/', '/healthz'][i % 4]!, ipN(i % 200)));
  await new Promise((r) => setTimeout(r, 200));
  const me = await pool(20, 1, () => hit('/drill/state', '203.0.113.4'));
  const { out, seconds } = await flood;
  const errors = out.filter((r) => r.status === 0 || r.status >= 500 && r.status !== 503).length;
  check('200 visitors, 4,000 requests, 100 at a time', errors === 0,
    `${Math.round(4000 / seconds)} req/s; ${count(out, 200)} served, ${count(out, 429)} limited, ${count(out, 503)} busy (503), ${errors} errors; p95 ${pct(out.map((r) => r.ms), 95).toFixed(1)} ms`);
  check('An ordinary visitor during that load', count(me.out, 200) === 20, `20 of 20 served, p95 ${pct(me.out.map((r) => r.ms), 95).toFixed(1)} ms`);
}
// 5. TEAM DEMO straight on the gateway path, without the run's token.
{
  const r = await hit('/approvals/ap_0123456789abcdef/team-demo', '203.0.113.5', { method: 'POST' });
  check('TEAM DEMO on the gateway path without the run token', r.status === 404, `HTTP ${r.status}`);
}
// 6. One visitor opens MCP sessions and leaves them open.
{
  const init = () => hit('/mcp', '203.0.113.6', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: randomUUID(), method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'load-test', version: '1' } } }) });
  const st: number[] = [];
  for (let i = 0; i < limits.mcpSessionsPerIp! + 1; i++) st.push((await init()).status);
  check(`One visitor opens ${st.length} MCP sessions`, st.slice(0, -1).every((s) => s === 200) && st.at(-1) === 429, `HTTP ${st.join(', ')}`);
}
// 8. A scanner probing for paths gets blocked; ordinary 404s (the favicon) do not count.
{
  const probes = ['/wp-admin', '/.env', '/admin', '/phpmyadmin', '/.git/config', '/backup.zip'];
  const st: number[] = [];
  for (let i = 0; i < limits.banAfterNotFoundPer10Min! + 2; i++) st.push((await hit(probes[i % probes.length]!, '203.0.113.8')).status);
  const fav: number[] = [];
  for (let i = 0; i < limits.banAfterNotFoundPer10Min! + 2; i++) fav.push((await hit('/favicon.ico', '203.0.113.9')).status);
  check(`Scanner probing ${st.length} unknown paths`, st.at(-1) === 403 && st.slice(0, limits.banAfterNotFoundPer10Min!).every((s) => s === 404), `404 × ${st.filter((s) => s === 404).length}, then 403`);
  check('A browser asking for /favicon.ico is not blocked', fav.every((s) => s === 404), `${fav.length} × HTTP 404, no block`);
}
// 9. Invite codes: a wrong one is refused (no run starts) and guessing gets blocked; the right one is accepted.
{
  const st: number[] = [];
  for (let i = 0; i < limits.banAfterBadInvitesPerHour! + 1; i++) st.push((await hit('/drill/run', '203.0.113.10', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ invite: 'guess' + i.toString().padStart(11, '0') }) })).status);
  const then = (await hit('/healthz', '203.0.113.10')).status;
  check(`Guessing invite codes (${st.length} tries)`, st.every((s) => s === 403) && then === 403, `HTTP ${st.join(', ')}; then ${then} on any path`);
  const cfg = JSON.parse(readFileSync(join(import.meta.dirname, '../../../deploy/drill/gateway.config.json'), 'utf8')) as { gatewayAccountKey: string };
  const code = inviteCode(readFileSync(join(KEYS_DIR, cfg.gatewayAccountKey)));
  const ok = await hit('/mcp?invite=' + code, '203.0.113.11', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'load-test', version: '1' } } }) });
  check('The real invite code (own agent over MCP)', ok.status === 200, `HTTP ${ok.status}: session opened in the reserved pool (no run started)`);
}
// 7. Oversized bodies.
{
  const r = await hit('/mcp', '203.0.113.7', { method: 'POST', headers: { 'content-type': 'application/json' }, body: 'x'.repeat(200_000) });
  check('200 KB body to /mcp', r.status === 413, `HTTP ${r.status}`);
}

const report = `# Drill load test, ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC\n\nLocal drill (release ${health.release}) on a developer laptop, ${perMin} requests/min per visitor, testnet reads only. The numbers show how\nthe limits behave (who is served, refused or blocked, how fast); throughput on the Heroku dyno is lower. Script:\n\`packages/gateway/scripts/drill-load-test.ts\`.\n\n| Result | Test | Measured |\n|---|---|---|\n${rows.join('\n')}\n`;
if (OUT) writeFileSync(OUT, report);
console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
