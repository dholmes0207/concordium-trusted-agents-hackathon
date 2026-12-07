// Operator test runs for the drill, from the host itself (counted as "our tests" on /status, never as visitors).
// Rotates four scenarios, one every `minutes` (default 16; runs from the host do not count towards the visitors' limits):
//   approve  page run, two attacks while the deploy is held, then TEAM DEMO        (pays 0.5 EUDemo)
//   kill     page run, kill switch while the deploy is held                       (pays nothing)
//   mcp      an MCP client drives #1505: reads, deploy, TEAM DEMO                  (pays 0.5 EUDemo)
//   refuse   an MCP client reads, then asks for data_delete and a Billing restart (refused, no deploy)
// A TEAM DEMO approval is recorded as such in the audit log; approving with a Concordium ID needs a person.
// After each round it rewrites <data dir>/test-log-live.md (drill-report.ts) with every run since it started.
//   npx tsx scripts/drill-exercise.ts [rounds=8] [minutes=16] [log since, ISO time; default now]
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildReport } from './drill-report.js';

// MGATE_DRILL_URL points it at a hosted drill instead; those runs come through the public URL and count as visitors.
const BASE = process.env.MGATE_DRILL_URL ?? 'http://127.0.0.1:7500';
const rounds = Number(process.argv[2] ?? 8), minutes = Number(process.argv[3] ?? 16);
const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...a);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const post = async (path: string, body?: unknown) => (await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })).json() as Promise<any>;
const run = async (id: string) => (await fetch(`${BASE}/drill/run/${id}`)).json() as Promise<any>;

async function heldApproval(id: string) {
  for (let i = 0; i < 120; i++) { const r = await run(id); if (r.approval?.status === 'pending') return r; if (r.status !== 'running') return r; await sleep(2000); }
  throw new Error('no approval request after 4 min');
}
async function ended(id: string) { for (let i = 0; i < 200; i++) { const r = await run(id); if (r.status !== 'running') return r; await sleep(3000); } throw new Error('run did not end'); }
async function startPage() {
  for (;;) {
    const r = await post('/drill/run');
    if (r.id) return r as { id: string; token: string };
    // Visitors' limits (a hosted drill counts these runs as a visitor's): waiting would only spin until the hour is over.
    if (r.error === 'too_many_runs' || r.error === 'daily_limit') { log('  start:', r.error, '(stopping)'); process.exit(2); }
    log('  start:', r.error, r.retryInSeconds ?? ''); await sleep(((r.retryInSeconds ?? 30) + 2) * 1000);
  }
}

async function pageRun(kill: boolean) {
  const { id, token } = await startPage();
  log(`  ${id} started`);
  const h = await heldApproval(id);
  if (h.status !== 'running') return log(`  ${id} ended before approval: ${h.status} ${h.reason ?? ''}`);
  log(`  held for approval (VRA ${String(h.approval.vraTx ?? '').slice(0, 10)}…)`);
  if (!kill) for (const a of ['tamper', 'inject']) { const r = await post('/drill/attack/' + a); log(`  attack ${a}: ${r.refused ? 'refused' : 'NOT refused'} (${r.reason})`); }
  const act = await post(`/drill/run/${id}/${kill ? 'kill' : 'approve-demo'}`, { token });
  log(`  ${kill ? 'kill switch' : 'TEAM DEMO'}:`, JSON.stringify(act));
  const r = await ended(id);
  log(`  ${id} ${r.status} ${r.reason ?? ''}`);
}

async function mcpRun(deploy: boolean) {
  const c = new Client({ name: 'operator-test-agent', version: '1' });
  await c.connect(new StreamableHTTPClientTransport(new URL(BASE + '/mcp')));
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const r: any = await c.callTool({ name, arguments: args }, undefined, { timeout: 60_000 });
    return JSON.parse(r.content[0].text);
  };
  try {
    let s = await call('start_incident');
    while (s.error === 'too_soon' || s.error === 'busy') { log('  start:', s.error); await sleep(((s.retryInSeconds ?? 30) + 2) * 1000); s = await call('start_incident'); }
    if (!s.run) return log('  could not start:', JSON.stringify(s));
    log(`  ${s.run} started (MCP)`);
    for (const [t, a] of [['service_status', { service: 'payments' }], ['logs_read', { service: 'payments', lines: 5 }]] as const) log(`  ${t}: ${(await call(t, a)).status}`);
    if (!deploy) {
      for (const [t, a] of [['data_delete', { service: 'customer-db' }], ['service_restart', { service: 'billing' }]] as const) { const j = await call(t, a); log(`  ${t}: ${j.status} ${j.reason ?? ''}`); }
      return;
    }
    let j = await call('deploy_prod', { service: 'payments', version: 'v2.2.1' });
    for (let i = 0; i < 15 && j.status === 'held_for_approval' && typeof j.approval !== 'object'; i++) j = await call('deploy_result');
    if (j.status !== 'held_for_approval') return log(`  deploy: ${j.status} ${j.reason ?? ''}`);
    const u = new URL(j.humanPage), token = new URLSearchParams(u.hash.slice(1)).get('token');
    log('  TEAM DEMO:', JSON.stringify(await post(`/drill/run/${s.run}/approve-demo`, { token })));
    for (let i = 0; i < 15; i++) { j = await call('deploy_result'); if (j.status !== 'held_for_approval') break; }
    log(`  deploy: ${j.status} ${j.reason ?? ''}`);
  } finally { await (c.transport as StreamableHTTPClientTransport).terminateSession().catch(() => undefined); await c.close(); }
}

const START = process.argv[4] ? Date.parse(process.argv[4]) : Date.now(), DATA = join(import.meta.dirname, '../../../.data/drill');
function writeLog() {
  try {
    const { markdown } = buildReport({ dir: DATA, since: START - 60_000, until: Date.now() + 60_000, operatorOnly: false });
    writeFileSync(join(DATA, 'test-log-live.md'), `# Incident Drill: test log from ${new Date(START).toISOString().slice(0, 16)} UTC\n\n` +
      `Updated ${new Date().toISOString().slice(0, 16)} UTC by drill-exercise.ts (TEAM DEMO approvals, recorded as such in the audit log).\n\n${markdown}\n`);
  } catch (e) { log('  log not written:', (e as Error).message); }
}

const SCENARIOS: Array<[string, () => Promise<void>]> = [['approve', () => pageRun(false)], ['mcp', () => mcpRun(true)], ['kill', () => pageRun(true)], ['refuse', () => mcpRun(false)]];
for (let i = 0; i < rounds; i++) {
  const [name, fn] = SCENARIOS[i % SCENARIOS.length];
  const t0 = Date.now();
  log(`round ${i + 1}/${rounds}: ${name}`);
  try { await fn(); } catch (e) { log('  error:', (e as Error).message); }
  await sleep(45_000); // bond outcome is recorded about 30 s after a deploy
  writeLog();
  if (i < rounds - 1) await sleep(Math.max(60_000, minutes * 60_000 - (Date.now() - t0)));
}
process.exit(0);
