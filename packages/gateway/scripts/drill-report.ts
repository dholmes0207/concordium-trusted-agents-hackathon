// Test log of the drill, built from its data folder: one row per run with every transaction linked, refused attacks,
// totals and the measured uptime. Reads only; nothing is sent. Used by drill-exercise.ts after each round.
//   npx tsx scripts/drill-report.ts [since ISO] [until ISO] [--out file] [--dir data dir] [--operator-only]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const TX = 'https://ccdexplorer.io/testnet/transaction/';
const read = (f: string): any[] => existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }) : [];
const link = (label: string, h?: string | null) => h ? `[${label}](${TX}${h})` : '';
const hhmm = (ms: number) => new Date(ms).toISOString().slice(11, 16);

export interface ReportOptions { dir: string; since: number; until: number; operatorOnly?: boolean }

export function buildReport(o: ReportOptions): { markdown: string; txHashes: string[] } {
  const audit = read(join(o.dir, 'audit.jsonl'));
  const anchors = read(join(o.dir, 'anchors.jsonl')).filter((a) => a.status === 'finalized' && a.txHash).sort((a, b) => a.seq - b.seq);
  const runs = read(join(o.dir, 'drill-runs.jsonl')).filter((r) => r.startedAt >= o.since && r.startedAt < o.until && r.status !== 'running' && (!o.operatorOnly || r.operator));
  const uptime = read(join(o.dir, 'uptime.jsonl')).filter((u) => { const t = Date.parse(u.at); return t >= o.since && t < o.until; });
  const anchorFor = (seq: number) => anchors.find((a) => a.seq >= seq);
  const txs: string[] = [];
  const t = { runs: 0, ok: 0, kill: 0, refusedScope: 0, attacks: 0, attacksRefused: 0, paid: 0, healthy: 0, other: 0, viaMcp: 0 };
  const rows: string[] = [];

  for (const r of runs) {
    t.runs++; if (r.source === 'mcp') t.viaMcp++;
    const ids = new Set<string>(r.requestIds ?? []);
    const recs = audit.filter((a) => a.data?.requestId && ids.has(a.data.requestId));
    const by = (kind: string) => recs.filter((a) => a.kind === kind);
    const asked = by('approval_requested').at(-1);
    const approval = by('approval').at(-1);
    const payment = by('payment').at(-1);
    const outcome = by('outcome').at(-1);
    const denies = by('decision').filter((d) => d.data.decision === 'deny');
    const allowDeploy = by('decision').find((d) => d.data.decision === 'allow' && d.data.action === 'deploy.prod');
    const killed = r.reason === 'work_order_suspended_by_customer';
    const scopeRefusals = denies.filter((d) => d.data.reason === 'work_order_out_of_scope');
    const attacks: any[] = r.attacks ?? [];
    t.attacks += attacks.length; t.attacksRefused += attacks.filter((a) => a.refused).length;
    t.refusedScope += scopeRefusals.length;

    const what: string[] = [];
    const links: string[] = [];
    if (asked) links.push(link('approval request', asked.data.vraTx));
    for (const a of attacks) what.push(`attack ${a.name} ${a.refused ? 'refused' : 'NOT refused'} (\`${a.reason}\`)`);
    if (scopeRefusals.length) what.push(`${scopeRefusals.map((d) => '`' + d.data.action + '`').join(', ')} refused (\`work_order_out_of_scope\`)`);
    if (killed) {
      t.kill++; what.push('kill switch stopped the held deploy; nothing paid');
      const d = denies.find((x) => x.data.reason === 'work_order_suspended_by_customer');
      if (d) links.push(link('kill switch anchor', anchorFor(d.seq)?.txHash));
    } else if (r.status === 'ok') {
      t.ok++;
      what.push(`approved with ${approval?.data?.approver?.teamDemo ? 'TEAM DEMO' : 'a Concordium ID'}, paid, deployed`);
      if (payment) { t.paid += Number(payment.data.amount ?? 0) / 1e6; links.push(link(`payment ${Number(payment.data.amount) / 1e6} ${payment.data.asset}`, payment.data.txHash)); }
      if (allowDeploy) links.push(link('audit anchor', anchorFor(allowDeploy.seq)?.txHash));
      if (outcome) { if (outcome.data.healthy) t.healthy++; what.push(outcome.data.healthy ? 'recorded healthy' : 'recorded unhealthy, bond paid the customer'); links.push(link('bond outcome', outcome.data.bond?.tx)); }
    } else {
      if (!scopeRefusals.length) t.other++;
      what.push(r.reason === 'agent_disconnected' || r.reason === 'agent_went_quiet' ? 'the agent left; run released' : `ended: ${r.status}${r.reason ? ` (\`${r.reason}\`)` : ''}`);
    }
    const clean = links.filter(Boolean);
    for (const l of clean) txs.push(l.slice(l.indexOf(TX) + TX.length, -1));
    rows.push(`| ${hhmm(r.startedAt)} | ${r.source === 'mcp' ? 'own agent (MCP)' : 'drill page'}${r.operator ? '' : ' · **visitor**'} | \`${r.id}\` | ${what.join('; ')} | ${clean.join(' · ') || 'nothing sent'} |`);
  }

  const up = uptime.filter((u) => u.ok).length;
  const ms = uptime.map((u) => u.ms).sort((a, b) => a - b);
  const median = ms.length ? ms[Math.floor(ms.length / 2)] : 0;
  const md = [
    `| Start (UTC) | Who | Run | What happened | On chain (testnet) |`,
    `|---|---|---|---|---|`,
    ...rows,
    '',
    `**Totals:** ${t.runs} runs (${t.viaMcp} by an agent over MCP). ${t.ok} deploys approved and paid (${t.paid} EUDemo), ` +
      `${t.healthy} recorded healthy in the bond; ${t.kill} stopped by the kill switch with nothing paid; ` +
      `${t.attacksRefused} of ${t.attacks} attacks and ${t.refusedScope} out-of-scope calls refused` +
      `${t.other ? `; ${t.other} other endings` : ''}.`,
    '',
    uptime.length
      ? `**Availability:** outside check of \`/healthz\` through the public URL once a minute: ${up} of ${uptime.length} up (${((up / uptime.length) * 100).toFixed(1)}%), median ${median} ms.`
      : '**Availability:** no outside checks in this window.',
  ].join('\n');
  return { markdown: md, txHashes: txs };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const flag = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
  const out = flag('--out'), dir = resolve(flag('--dir') ?? join(import.meta.dirname, '../../../.data/drill'));
  const operatorOnly = args.includes('--operator-only'); if (operatorOnly) args.splice(args.indexOf('--operator-only'), 1);
  const since = args[0] ? Date.parse(args[0]) : Date.now() - 86_400_000, until = args[1] ? Date.parse(args[1]) : Date.now() + 60_000;
  const { markdown } = buildReport({ dir, since, until, operatorOnly });
  if (out) writeFileSync(out, markdown + '\n'); else console.log(markdown);
}
