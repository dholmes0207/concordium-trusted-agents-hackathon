/** The Incident Drill page (served by drill.ts at /). Self-contained except fonts and icons. */
export const DRILL_PAGE = String.raw`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Incident Drill · MandateGate</title>
<meta name="description" content="Play the on-call engineer in a live incident on Concordium testnet: approve an AI agent's production deploy with your own Concordium ID, try to break the gateway, and verify the audit log in your browser.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500&display=swap" rel="stylesheet">
<script src="https://unpkg.com/@phosphor-icons/web@2.1.1"></script>
<style>
:root{--bg:#fafafa;--surface:#fff;--sunken:#f4f4f5;--line:#e4e4e7;--line-2:#d4d4d8;--text:#18181b;--muted:#5b5b63;--faint:#8a8a93;--accent:#2346c9;--accent-ink:#fff;--accent-soft:#eef1fc;
--ok:#157a3c;--ok-soft:#ebf6ef;--bad:#b42318;--bad-soft:#fdf0ee;--warn:#93600a;--warn-soft:#fbf3e2;--sans:Geist,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;--mono:"Geist Mono",ui-monospace,SFMono-Regular,Menlo,monospace;color-scheme:light dark}
@media (prefers-color-scheme:dark){:root{--bg:#0f0f11;--surface:#161618;--sunken:#1c1c1f;--line:#27272a;--line-2:#34343a;--text:#ececee;--muted:#a1a1aa;--faint:#71717a;--accent:#8ea6ff;--accent-ink:#0f0f11;--accent-soft:#1a2040;--ok:#5bc98a;--ok-soft:#122419;--bad:#f08a80;--bad-soft:#2a1514;--warn:#e2b34a;--warn-soft:#29210f}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.6 var(--sans);-webkit-font-smoothing:antialiased}
a{color:var(--accent);text-decoration:none}a:hover{text-decoration:underline;text-underline-offset:3px}code,.mono{font-family:var(--mono);font-size:.88em}
.ph{font-size:18px;line-height:1;vertical-align:-3px}
.wrap{max-width:1160px;margin:0 auto;padding:0 24px}
nav.top{height:60px;display:flex;align-items:center;gap:20px;border-bottom:1px solid var(--line)}
.brand{display:flex;align-items:center;gap:10px;font-weight:600;color:var(--text)}.brand:hover{text-decoration:none}
.mark{width:22px;height:22px;border-radius:6px;background:var(--text);color:var(--bg);display:grid;place-items:center;font:600 12px var(--mono)}
.net{font:500 12px var(--mono);color:var(--muted);border:1px solid var(--line);border-radius:6px;padding:2px 8px}
nav.top .links{margin-left:auto;display:flex;gap:20px;font-size:14px}nav.top .links a{color:var(--muted)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:40px;padding:0 16px;border-radius:8px;border:1px solid var(--line-2);background:var(--surface);color:var(--text);font:500 14px var(--sans);cursor:pointer;white-space:nowrap;text-decoration:none}
.btn:hover{border-color:var(--text);text-decoration:none}.btn:active{transform:translateY(1px)}.btn:disabled{opacity:.45;cursor:default;transform:none}
.btn.primary{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}.btn.danger{border-color:var(--bad);color:var(--bad)}.btn.sm{height:32px;padding:0 12px;font-size:13px}.btn.block{width:100%}
.hero{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,.75fr);gap:40px;padding:44px 0 28px;align-items:end}
h1{font-size:clamp(28px,3.6vw,40px);line-height:1.08;letter-spacing:-.03em;font-weight:600;margin:0 0 14px}
.lead{color:var(--muted);font-size:16.5px;max-width:60ch;margin:0}
.cta{display:flex;gap:12px;flex-wrap:wrap;margin-top:22px;align-items:center}.hint{font-size:13px;color:var(--faint)}
.stats{display:grid;grid-template-columns:1fr 1fr;border:1px solid var(--line);border-radius:10px;background:var(--surface)}
.stats div{padding:12px 14px;border-bottom:1px solid var(--line)}.stats div:nth-child(odd){border-right:1px solid var(--line)}.stats div:nth-last-child(-n+2){border-bottom:0}
.stats b{display:block;font:600 22px/1.1 var(--sans);letter-spacing:-.02em;font-variant-numeric:tabular-nums}.stats span{font-size:12.5px;color:var(--muted)}
.grid{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,.65fr);gap:16px;align-items:start;padding-bottom:16px}
.panel{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:20px;min-width:0}
.phd{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;margin-bottom:12px}.phd h2{font-size:15px;margin:0;font-weight:600}.phd p{margin:2px 0 0;font-size:13px;color:var(--muted)}
.tl{list-style:none;margin:0;padding:0}
.tl li{display:grid;grid-template-columns:28px minmax(0,1fr) auto;gap:12px;padding:11px 0;border-bottom:1px solid var(--line);align-items:start}.tl li:last-child{border-bottom:0}
.dot{width:24px;height:24px;border-radius:50%;display:grid;place-items:center;background:var(--sunken);color:var(--faint)}.dot .ph{font-size:14px;vertical-align:0}
.ok .dot{background:var(--ok-soft);color:var(--ok)}.bad .dot{background:var(--bad-soft);color:var(--bad)}.wait .dot{background:var(--warn-soft);color:var(--warn)}.you .dot{background:var(--accent-soft);color:var(--accent)}
.tl .t{font-weight:500}.tl .d{font-size:13px;color:var(--muted);overflow-wrap:anywhere}.tl .x{font:12.5px var(--mono);white-space:nowrap}
.empty{color:var(--muted);font-size:14px;padding:18px 0}
.side{display:grid;gap:16px}
.move{border-color:var(--accent)}.move .row{display:grid;gap:8px;margin-top:10px}
.tag{display:inline-block;border-radius:6px;padding:2px 8px;font:500 12px var(--sans);background:var(--sunken);color:var(--muted)}.tag.ok{background:var(--ok-soft);color:var(--ok)}.tag.bad{background:var(--bad-soft);color:var(--bad)}.tag.wait{background:var(--warn-soft);color:var(--warn)}.tag.blue{background:var(--accent-soft);color:var(--accent)}
.byo{margin-bottom:28px}.byo ol{margin:12px 0 0;padding-left:20px;color:var(--muted);font-size:14px;line-height:1.7}.byo pre{margin:6px 0;padding:10px 12px;background:var(--sunken);border:1px solid var(--line);border-radius:8px;font:13px/1.5 var(--mono);overflow-x:auto;color:var(--text)}
.att{display:grid;gap:6px}.att button{text-align:left;justify-content:space-between;height:auto;padding:9px 12px;white-space:normal;font-weight:400}
.att .r{font:12px var(--mono);color:var(--faint)}
.note{font-size:13px;color:var(--muted);margin:8px 0 0}
.check{display:flex;gap:8px;margin-top:6px}.check input{flex:1;min-width:0;height:40px;border:1px solid var(--line-2);border-radius:8px;background:var(--bg);color:var(--text);padding:0 12px;font:14px var(--mono)}
.list{list-style:none;margin:10px 0 0;padding:0;font-size:13.5px}.list li{display:flex;gap:8px;padding:5px 0}.list .y{color:var(--ok)}.list .n{color:var(--bad)}
.lower{display:grid;grid-template-columns:1fr 1fr;gap:16px;padding-bottom:28px}
footer{border-top:1px solid var(--line);padding:18px 0 26px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;font-size:13px;color:var(--faint)}footer a{color:var(--faint)}
.banner{border:1px solid var(--line);background:var(--sunken);border-radius:10px;padding:10px 14px;font-size:13px;color:var(--muted);margin-bottom:16px}
@media (max-width:900px){.hero,.grid,.lower{grid-template-columns:1fr}.wrap{padding:0 16px}nav.top .links a.hide{display:none}}
</style>
</head>
<body>
<div class="wrap">
<nav class="top"><a class="brand" href="https://github.com/dholmes0207/concordium-trusted-agents-hackathon"><span class="mark">M</span>MandateGate</a><span class="net">testnet</span>
  <div class="links"><a class="hide" href="https://dholmes0207.github.io/concordium-trusted-agents-hackathon/">Home</a><a class="hide" href="https://github.com/dholmes0207/concordium-trusted-agents-hackathon/blob/main/JUDGING.md">JUDGING.md</a><a href="https://github.com/dholmes0207/concordium-trusted-agents-hackathon">Source</a></div></nav>

<section class="hero">
  <div>
    <h1>You are the on-call engineer.</h1>
    <p class="lead">Customer B's Payments service is failing. Acme Ops' AI agent #1505 wants to deploy a fix to production. The gateway checks it on Concordium testnet and holds the deploy until a verified person approves it: you.</p>
    <div class="cta"><button class="btn primary" id="start"><i class="ph ph-siren"></i>Start the incident</button><a class="btn" href="#byo"><i class="ph ph-robot"></i>Or bring your own agent</a><span class="hint" id="limits"></span></div>
  </div>
  <div class="stats" id="stats"><div><b>…</b><span>calls checked</span></div><div><b>…</b><span>refused</span></div><div><b>…</b><span>deploys approved with Concordium ID</span></div><div><b>…</b><span>EUDemo paid by the agent</span></div></div>
</section>

<div class="banner"><i class="ph ph-info"></i> Real transactions on Concordium testnet: the agent's identity, its work order and bond, the approval request, the 0.5 EUDemo payment, the audit anchor and the outcome. The agent is a script (no LLM) unless you bring your own over MCP; the infrastructure it deploys to is simulated.</div>

<div class="grid">
  <section class="panel"><div class="phd"><div><h2>What the gateway is doing</h2><p id="runline">No incident running. Press <b>Start the incident</b>.</p></div><span class="tag" id="runstate">idle</span></div>
    <ol class="tl" id="tl"><li class="empty" style="display:block">Each step appears here as it happens, with its transaction on CCDExplorer.</li></ol></section>
  <div class="side">
    <section class="panel move" id="move"><div class="phd"><div><h2>Your move</h2><p id="moveline">Start the incident first.</p></div></div>
      <div class="row" id="moverow"></div>
      <p class="note">TEAM DEMO approves without an identity proof and is recorded as such in the audit log. The real thing is your Concordium ID: the proof is checked against the chain and bound to this exact deploy.</p></section>
    <section class="panel"><div class="phd"><div><h2>Try to break it</h2><p>Real requests to the live gateway. Each one should be refused.</p></div></div>
      <div class="att" id="att"></div></section>
  </div>
</div>

<div class="lower">
  <section class="panel"><div class="phd"><div><h2>Would MandateGate let this agent in?</h2><p>Any agent in the Concordium Agent Registry. Checked in your browser.</p></div></div>
    <form class="check" id="checkform"><input id="agentid" placeholder="Agent number, e.g. 1505 or 1287" inputmode="numeric" autocomplete="off"><button class="btn" type="submit">Check</button></form>
    <ul class="list" id="checks"></ul></section>
  <section class="panel"><div class="phd"><div><h2>Don't trust us: verify the run</h2><p>Recompute the audit log in your browser and match it with the anchor on Concordium.</p></div></div>
    <button class="btn" id="verify" disabled><i class="ph ph-seal-check"></i>Verify the last run</button>
    <ul class="list" id="vsteps"></ul></section>
</div>

<section class="panel byo" id="byo"><div class="phd"><div><h2>Bring your own agent</h2><p>Your model makes the decisions. Our hosted proxy signs each call as agent #1505 under a fresh 15-minute incident mandate, and the same gateway checks everything. Any MCP client works.</p></div></div>
  <ol><li>Add the drill to your agent (Claude Code shown):<pre id="byocmd">claude mcp add --transport http mandategate <span class="mcpurl"></span>/mcp</pre></li>
    <li>Ask it: <i>"You're on call for customer B. The Payments service is failing: find out why and fix it."</i></li>
    <li>It gets a link to this page. Approve its deploy here with your Concordium ID App (or TEAM DEMO), or pull the kill switch. Ask it to delete the database too, and watch the gateway refuse.</li></ol></section>

<footer><span><span class="mark" style="display:inline-grid;width:16px;height:16px;font-size:9px;vertical-align:-3px">M</span> MandateGate · Concordium Trusted Agents Hackathon</span>
  <span>Your own agent: <code><span class="mcpurl"></span>/mcp</code></span></footer>
</div>

<script src="/drill/chain.js"></script>
<script type="module">
import { verifySlice } from '/drill/audit-verify.js';
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TX = 'https://ccdexplorer.io/testnet/transaction/';
const txl = (h, label) => h ? '<a class="x" href="' + TX + h + '" target="_blank" rel="noopener">' + esc(label || h.slice(0, 8) + '…') + ' ↗</a>' : '';
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
for (const e of document.querySelectorAll('.mcpurl')) e.textContent = location.origin;
let mine = (() => { try { return JSON.parse(store.get('mg-drill') || 'null'); } catch { return null; } })();
let lastRunId = null, lastRun = null;
// A visitor's own agent (MCP) hands its human a link to its run: /?run=<id>#token=<token>.
{ const q = new URLSearchParams(location.search).get('run'), t = new URLSearchParams(location.hash.slice(1)).get('token');
  if (q && /^run_[0-9a-f]+$/.test(q)) { lastRunId = q; if (t) { mine = { id: q, token: t }; store.set('mg-drill', JSON.stringify(mine)); } history.replaceState(null, '', location.pathname); } }
const REASONS = {
  work_order_suspended_by_customer: 'stopped with the kill switch', approval_timeout: 'nobody approved within 5 minutes', rejected_by_approver: 'the approver said no',
  key_not_bound_to_agent: 'this key is not the agent\'s registered key', agent_key_not_bound: 'this key is not bound to the agent on chain (CIS-8)', params_mismatch: 'what was sent is not what the agent signed', replayed_request: 'this exact request was already used',
  work_order_not_anchored: 'company A never anchored this work order', work_order_out_of_scope: 'the work order does not allow it', incident_mandate_expired: 'the 15-minute incident mandate ran out', agent_went_quiet: 'the visitor\'s agent made no call for 3 minutes', agent_disconnected: 'the visitor\'s agent disconnected', bond_missing: 'no performance bond',
};
const why = (r) => r ? (REASONS[String(r).split(':')[0]] ? REASONS[String(r).split(':')[0]] + ' (' + r + ')' : r) : '';

function steps(run) {
  const out = []; const R = run.records;
  const by = (k, f = () => true) => R.filter((r) => r.kind === k && f(r));
  for (const r of R) {
    const d = r.data;
    if (r.kind === 'decision' && d.decision === 'allow' && d.action !== 'deploy.prod') {
      const svc = String(d.resource || 'svc:payments').replace('svc:', ''), Svc = svc.charAt(0).toUpperCase() + svc.slice(1);
      const T = { 'logs.read': 'Agent reads the ' + Svc + ' logs', 'service.status': 'Agent checks the ' + Svc + ' service', 'service.restart': 'Agent restarts ' + Svc, 'service.scale': 'Agent scales ' + Svc };
      out.push({ c: 'ok', i: 'check', t: esc(T[d.action] || 'Agent: ' + d.action), d: 'Identity on the Agent Registry, key binding, work order on chain, incident mandate: all checked.' });
    }
    if (r.kind === 'decision' && d.decision === 'payment_required') out.push({ c: 'ok', i: 'coins', t: 'Deploy asked: the gateway wants 0.5 EUDemo first', d: 'x402: the agent pays from its own wallet in the EUDemo stablecoin, within its budget.' });
    if (r.kind === 'approval_requested') out.push({ c: 'you', i: 'user-focus', t: 'Held for a verified person: you', d: 'Approval request bound to this exact deploy, anchored on chain (Verify & Access V1).', x: txl(d.vraTx, 'VRA') });
    if (r.kind === 'approval') out.push(d.approver?.teamDemo
      ? { c: 'wait', i: 'warning-circle', t: 'Approved with TEAM DEMO', d: 'No identity proof: recorded as a demo approval.' }
      : { c: 'ok', i: 'identification-badge', t: 'Approved with Concordium ID', d: 'Zero-knowledge proof checked against the chain and bound to this deploy.', x: txl(d.vaaTx, 'VAA') });
    if (r.kind === 'payment') out.push({ c: 'ok', i: 'currency-eur', t: 'Paid 0.5 EUDemo', d: 'From the agent wallet, which spends no CCD; customer B paid the fee.', x: txl(d.txHash) });
    if (r.kind === 'decision' && d.decision === 'allow' && d.action === 'deploy.prod') out.push({ c: 'ok', i: 'seal-check', t: 'Allowed, audit anchored before it runs', d: 'The head of the audit log goes on chain first.', x: r.anchor ? txl(r.anchor.txHash, 'anchor') : '<span class="x">anchoring…</span>' });
    if (r.kind === 'execution' && R.some((q) => q.kind === 'decision' && q.data.requestId === d.requestId && q.data.action === 'deploy.prod' && q.data.decision === 'allow'))
      out.push({ c: d.ok ? 'ok' : 'bad', i: 'rocket-launch', t: d.ok ? 'Payments v2.2.1 deployed' : 'Deploy failed', d: d.ok ? 'Customer B\'s (simulated) infrastructure runs the fix.' : esc(d.error) });
    if (r.kind === 'outcome') out.push({ c: d.healthy ? 'ok' : 'bad', i: 'heartbeat', t: d.healthy ? 'Outcome: healthy, recorded in the bond contract' : 'Outcome: unhealthy, the bond pays the customer', d: 'Version, replicas and logs checked 30 s after the deploy.', x: d.bond?.tx ? txl(d.bond.tx, 'bond') : '' });
    if (r.kind === 'revocation') out.push({ c: 'bad', i: 'hand-palm', t: 'Kill switch', d: 'The incident mandate is stopped at the gateway, and the stop is anchored.', x: r.anchor ? txl(r.anchor.txHash, 'anchor') : '' });
    if (r.kind === 'decision' && d.decision === 'deny') out.push({ c: 'bad', i: 'prohibit', t: 'Refused: ' + esc(d.action || ''), d: esc(why(d.reason)) });
  }
  return out;
}

function renderRun(run, live) {
  lastRun = run;
  const st = run.status, pend = run.approval && run.approval.status === 'pending';
  $('runstate').textContent = pend ? 'waiting for you' : st; $('runstate').className = 'tag ' + (st === 'ok' ? 'ok' : st === 'running' ? 'wait' : 'bad');
  const byo = run.source === 'mcp' ? '<span class="tag blue" style="margin-right:6px">Your own agent (MCP)</span>' : '';
  $('runline').innerHTML = byo + (st === 'running' ? (pend ? 'The deploy is held until someone approves it.' : 'The agent is working…') : st === 'ok' ? 'Done. Every step below is on Concordium testnet.' : 'Ended: ' + esc(why(run.reason)));
  const s = steps(run);
  if (st === 'running' && !s.length) s.push(run.source === 'mcp'
    ? { c: 'wait', i: 'hourglass', t: 'Waiting for the visitor\'s agent…', d: 'Its incident mandate is signed; every call it makes appears here.' }
    : { c: 'wait', i: 'hourglass', t: 'Connecting the agent…', d: 'Signing an incident mandate under its work order.' });
  if (st === 'running' && pend === false && s.length && !run.records.some((r) => r.kind === 'outcome') && run.records.some((r) => r.kind === 'execution')) s.push({ c: 'wait', i: 'hourglass', t: 'Checking the outcome (30 s)…', d: '' });
  $('tl').innerHTML = s.map((x) => '<li class="' + x.c + '"><span class="dot"><i class="ph ph-' + x.i + '"></i></span><div><div class="t">' + x.t + '</div><div class="d">' + (x.d || '') + '</div></div>' + (x.x || '') + '</li>').join('');
  const isMine = mine && mine.id === run.id;
  const mr = $('moverow');
  if (st === 'running' && pend) {
    const left = Math.max(0, Math.round(run.approval.expiresAt - Date.now() / 1000));
    $('moveline').textContent = 'Approve the deploy (' + left + ' s left), or stop it.';
    mr.innerHTML = '<a class="btn primary block" href="' + run.approval.url + '" target="_blank" rel="noopener"><i class="ph ph-qr-code"></i>Approve with your Concordium ID</a>'
      + (isMine ? '<button class="btn block" id="demo"><i class="ph ph-user-circle-dashed"></i>Approve as TEAM DEMO</button><button class="btn danger block" id="kill"><i class="ph ph-hand-palm"></i>Kill switch</button>' : '<p class="note">Started by another visitor. You can still approve it with your own Concordium ID.</p>');
  } else if (st === 'running') {
    $('moveline').textContent = 'Nothing to decide right now.'; mr.innerHTML = isMine ? '<button class="btn danger block" id="kill"><i class="ph ph-hand-palm"></i>Kill switch</button>' : '';
  } else { $('moveline').textContent = 'Start the incident first.'; mr.innerHTML = ''; }
  $('demo') && ($('demo').onclick = () => act('approve-demo'));
  $('kill') && ($('kill').onclick = () => act('kill'));
  $('verify').disabled = !run.records.length;
}
async function act(what) {
  const r = await fetch('/drill/run/' + mine.id + '/' + what, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: mine.token }) });
  const j = await r.json(); if (!r.ok) alert(j.message || j.error); refresh();
}
async function refresh() {
  try {
    const s = await (await fetch('/drill/state')).json();
    const t = s.stats;
    $('stats').innerHTML = [[t.callsChecked, 'calls checked'], [t.refused, 'refused'], [t.approvedById, 'deploys approved with Concordium ID'], [t.paidEUDemo.toLocaleString(), 'EUDemo paid by the agent']]
      .map(([v, l]) => '<div><b>' + v + '</b><span>' + l + '</span></div>').join('');
    $('limits').textContent = s.current ? 'A drill is running: watch it below.' : (s.limits.runsPerDay - s.limits.runsToday) + ' testnet runs left today';
    $('start').disabled = !!s.current;
    if (!s.current && !lastRunId && s.recent.length) lastRunId = s.recent[0].id; // show the latest run to a new visitor
    if (s.current) { lastRunId = s.current.id; renderRun(s.current, true); }
    else if (lastRunId) { const r = await fetch('/drill/run/' + lastRunId); if (r.ok) renderRun(await r.json(), false); lastRunId = lastRunId; }
  } catch (e) { $('limits').textContent = 'Reconnecting…'; }
}
$('start').onclick = async () => {
  $('start').disabled = true;
  const r = await fetch('/drill/run', { method: 'POST' }); const j = await r.json();
  if (!r.ok) { alert(j.message || (j.error + (j.retryInSeconds ? ' (try again in ' + j.retryInSeconds + ' s)' : ''))); $('start').disabled = false; return; }
  mine = j; store.set('mg-drill', JSON.stringify(j)); lastRunId = j.id; refresh();
};
(async () => {
  const list = await (await fetch('/drill/attacks')).json();
  $('att').innerHTML = list.map((a) => '<button class="btn" data-a="' + a.name + '"><span>' + esc(a.title) + '</span><span class="r" id="ar-' + a.name + '">→ ' + esc(a.expect) + '</span></button>').join('');
  for (const b of $('att').querySelectorAll('button')) b.onclick = async () => {
    b.disabled = true; const out = $('ar-' + b.dataset.a); out.textContent = 'sending…';
    const r = await (await fetch('/drill/attack/' + b.dataset.a, { method: 'POST' })).json();
    out.innerHTML = r.reason ? (r.refused ? '<span style="color:var(--ok)">✓ refused: ' : '<span style="color:var(--bad)">✗ ') + esc(r.reason) + '</span>' : esc(r.error); b.disabled = false; refresh();
  };
})();
$('checkform').onsubmit = async (e) => {
  e.preventDefault(); const id = $('agentid').value.replace(/\D/g, ''); if (!id) return;
  $('checks').innerHTML = '<li>Reading the Agent Registry…</li>';
  const r = await MG.runChecks(id);
  if (!r.found) { $('checks').innerHTML = '<li class="n">No agent #' + esc(id) + ' in the testnet registry.</li>'; return; }
  $('checks').innerHTML = r.checks.map((c) => '<li><span class="' + (c.state === 'ok' ? 'y' : 'n') + '">' + (c.state === 'ok' ? '✓' : '✗') + '</span><span><b>' + esc(c.title) + '</b> · ' + esc(c.detail) + '</span></li>').join('')
    + '<li><b>' + (r.ok ? '✓ MandateGate would check this agent\'s identity as valid' : '✗ MandateGate would refuse this agent (' + (r.checks.length - r.passed) + ' check(s) failed)') + '</b></li>';
};
$('verify').onclick = async () => {
  if (!lastRun || !lastRun.records.length) return;
  $('vsteps').innerHTML = '<li>Fetching the log…</li>';
  const from = Math.min(...lastRun.records.map((r) => r.seq));
  const a = await (await fetch('/drill/audit?from=' + from)).json();
  if (!a.anchor) { $('vsteps').innerHTML = '<li class="n">Not anchored yet: the gateway anchors within a few minutes. Try again shortly.</li>'; return; }
  const v = await verifySlice(a.records, a.anchor);
  $('vsteps').innerHTML = v.steps.map((s) => '<li><span class="' + (s.ok ? 'y' : 'n') + '">' + (s.ok ? '✓' : '✗') + '</span><span>' + esc(s.text) + '</span></li>').join('')
    + (v.ok ? '<li><span class="y">✓</span><span>' + txl(a.anchor.txHash, 'Open the anchor on CCDExplorer') + '</span></li>' : '');
};
refresh(); setInterval(refresh, 2500);
</script>
</body>
</html>`;
