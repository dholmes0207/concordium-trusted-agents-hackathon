/** Customer B's live dashboard, served by the gateway at /dashboard (self-contained: no build step, no external assets). */
export const DASHBOARD_HTML = String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>MandateGate dashboard</title>
<style>
:root{--bg:#0f1115;--card:#171a21;--card2:#1d212a;--fg:#e8e9ec;--muted:#9097a3;--faint:#5d6470;--line:#262b35;--line2:#343a46;
--ok:#3ecf8e;--okbg:#123326;--bad:#ff6b6b;--badbg:#3a1618;--wait:#f5b942;--waitbg:#3a2c0c;--acc:#6ea8ff;--accbg:#16243d;--off:#3a404c;
--mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;--r:12px}
:root[data-theme=light]{--bg:#f4f5f7;--card:#fff;--card2:#f7f8fa;--fg:#17191d;--muted:#5d6470;--faint:#9097a3;--line:#e3e6eb;--line2:#d3d7de;
--ok:#12855a;--okbg:#e3f5ec;--bad:#c62f2f;--badbg:#fdeaea;--wait:#a86a00;--waitbg:#fdf2dc;--acc:#2563eb;--accbg:#e8efff;--off:#d0d4db}
@media (prefers-color-scheme:light){:root:not([data-theme=dark]){--bg:#f4f5f7;--card:#fff;--card2:#f7f8fa;--fg:#17191d;--muted:#5d6470;--faint:#9097a3;--line:#e3e6eb;--line2:#d3d7de;
--ok:#12855a;--okbg:#e3f5ec;--bad:#c62f2f;--badbg:#fdeaea;--wait:#a86a00;--waitbg:#fdf2dc;--acc:#2563eb;--accbg:#e8efff;--off:#d0d4db}}
*{box-sizing:border-box}html,body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
a{color:var(--acc);text-decoration:none}a:hover{text-decoration:underline}
.mono{font-family:var(--mono);font-size:12px}.muted{color:var(--muted)}.small{font-size:12px}
header{position:sticky;top:0;z-index:5;background:var(--card);border-bottom:1px solid var(--line);padding:12px 20px;display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px}
.brand{display:flex;align-items:center;gap:9px;font-weight:600;font-size:16px}.brand small{font-weight:400;color:var(--muted);font-size:13px}
.sp{flex:1}.pill{display:inline-flex;align-items:center;gap:6px;font-size:12px;padding:3px 10px;border-radius:999px;background:var(--card2);border:1px solid var(--line);color:var(--muted);white-space:nowrap}
.live{width:8px;height:8px;border-radius:50%;background:var(--faint)}.live.on{background:var(--ok);box-shadow:0 0 0 3px var(--okbg)}
.icon-btn{background:transparent;border:1px solid var(--line);color:var(--muted);border-radius:8px;padding:4px 8px;cursor:pointer;font:inherit}
main{max-width:1320px;margin:0 auto;padding:16px 20px 60px;display:grid;grid-template-columns:minmax(0,400px) minmax(0,1fr);gap:16px}
@media (max-width:980px){main{grid-template-columns:1fr}}
@media (max-width:640px){header{padding:10px 14px}main{padding:12px 12px 48px}.pipe{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px 6px}.link{display:none}.lc-head{flex-direction:column}}
.agent .muted,.wo-top,.lc-title{overflow-wrap:anywhere}.agent>div{min-width:0}
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:14px 16px}
.label{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:0 0 8px}
.full{grid-column:1/-1}.col{display:flex;flex-direction:column;gap:14px;min-width:0}
/* live check */
.lc-head{display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px 12px;align-items:baseline;margin-bottom:14px}
.lc-title{font-size:15px}.lc-title b{font-family:var(--mono);font-weight:600}
.pipe{display:flex;align-items:flex-start}
.node{flex:1;min-width:0;text-align:center;opacity:0;transform:translateY(4px);animation:in .35s ease forwards}
@keyframes in{to{opacity:1;transform:none}}
.ring{width:46px;height:46px;border-radius:50%;margin:0 auto 6px;display:flex;align-items:center;justify-content:center;border:2px solid var(--off);color:var(--faint);background:var(--card2);transition:all .3s}
.ring svg{width:22px;height:22px}
.node .t{font-size:13px;font-weight:600}.node .n{font-size:11.5px;color:var(--muted);margin-top:1px;min-height:16px;padding:0 2px;overflow-wrap:anywhere}
.s-ok .ring{border-color:var(--ok);color:var(--ok);background:var(--okbg)}
.s-bad .ring{border-color:var(--bad);color:var(--bad);background:var(--badbg)}.s-bad .n{color:var(--bad)}
.s-wait .ring{border-color:var(--wait);color:var(--wait);background:var(--waitbg);animation:pulse 1.4s ease-in-out infinite}.s-wait .n{color:var(--wait)}
.s-skip .ring{border-style:dashed}
@keyframes pulse{50%{box-shadow:0 0 0 7px transparent,0 0 0 4px var(--waitbg)}}
.link{flex:0 0 22px;height:2px;margin-top:23px;background:var(--off);opacity:0;animation:in .35s ease forwards}.link.ok{background:var(--ok)}.link.bad{background:var(--bad)}
.lc-reason{margin-top:12px;padding:8px 12px;border-radius:8px;background:var(--badbg);color:var(--bad);font-size:13px}
.lc-empty{color:var(--muted);text-align:center;padding:18px 0}
/* agents */
.agent{display:flex;gap:12px;align-items:center;padding:8px 0}.agent+.agent{border-top:1px solid var(--line)}
.av{width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;font:600 12px var(--mono);flex:0 0 40px}
.av.lead{background:var(--accbg);color:var(--acc)}.av.sub{background:var(--card2);color:var(--muted);border:1px solid var(--line2)}
.chip{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;padding:1px 8px;border-radius:999px;white-space:nowrap;font-weight:500}
.c-ok{background:var(--okbg);color:var(--ok)}.c-bad{background:var(--badbg);color:var(--bad)}.c-wait{background:var(--waitbg);color:var(--wait)}.c-acc{background:var(--accbg);color:var(--acc)}.c-off{background:var(--card2);color:var(--muted);border:1px solid var(--line)}
/* work orders */
.wo-top{display:flex;justify-content:space-between;align-items:center;gap:8px}
.wo-id{font:600 13px var(--mono)}
.budget{display:flex;align-items:center;gap:12px;margin:12px 0}
.scope{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px}.scope .chip{font-family:var(--mono);font-weight:400;font-size:11px}
.child{margin:14px 0 0 14px;padding-left:14px;border-left:2px solid var(--acc)}
.child.stopped{border-left-color:var(--bad)}
.purpose{font-size:13px;margin:6px 0 2px}
.btn{width:100%;margin-top:12px;font:inherit;font-weight:600;padding:9px 12px;border-radius:9px;cursor:pointer;border:1px solid var(--bad);background:transparent;color:var(--bad)}
.btn:hover{background:var(--badbg)}.btn.primary{border-color:var(--acc);background:var(--acc);color:#fff}.btn.primary:hover{filter:brightness(1.08)}
/* approval */
.appr{border:1.5px solid var(--wait)}
.appr-row{display:flex;gap:14px;align-items:center}
/* activity */
.act{padding:0}.act .label{padding:14px 16px 6px;margin:0}
.row{display:grid;grid-template-columns:62px minmax(0,1fr) auto;gap:3px 12px;padding:10px 16px;border-top:1px solid var(--line);cursor:pointer}
.row:hover{background:var(--card2)}
.row .tm{font:12px var(--mono);color:var(--muted);padding-top:2px}
.row .what b{font-family:var(--mono);font-size:13px}.row .what span{color:var(--muted);font-size:12.5px}
.dots{display:flex;gap:5px;align-items:center;margin-top:5px}.d{width:10px;height:10px;border-radius:50%;background:var(--off)}
.d.ok{background:var(--ok)}.d.bad{background:var(--bad)}.d.wait{background:var(--wait)}.d.skip{background:transparent;border:1.5px dashed var(--off)}
.why{font-size:12.5px;color:var(--bad);margin-left:6px}
.det{grid-column:2/4;margin-top:8px;padding:10px 12px;border-radius:8px;background:var(--card2);font-size:12.5px;display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 14px}
.det .k{color:var(--muted)}.det .v{overflow-wrap:anywhere}
.empty{padding:22px 16px;color:var(--muted);text-align:center}
/* modal + toasts */
.overlay{position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;z-index:20;padding:16px}
.modal{max-width:440px;width:100%}.modal h3{margin:0 0 6px;font-size:16px;display:flex;gap:8px;align-items:center}
.modal .acts{display:flex;gap:10px;justify-content:flex-end;margin-top:16px}.modal .acts .btn{width:auto;margin:0}
.btn.ghost{border-color:var(--line2);color:var(--fg)}.btn.ghost:hover{background:var(--card2)}.btn.danger{background:var(--bad);color:#fff;border-color:var(--bad)}
.toasts{position:fixed;right:16px;bottom:16px;display:flex;flex-direction:column;gap:8px;z-index:30;max-width:360px}
.toast{background:var(--card);border:1px solid var(--line2);border-left:4px solid var(--acc);border-radius:10px;padding:10px 14px;font-size:13px;box-shadow:0 8px 24px rgba(0,0,0,.25);animation:in .25s ease forwards;opacity:0}
.toast.bad{border-left-color:var(--bad)}.toast.wait{border-left-color:var(--wait)}.toast.ok{border-left-color:var(--ok)}
</style></head><body>
<header>
  <div class="brand"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--acc)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>MandateGate <small id="aud">customer gateway</small></div>
  <span class="sp"></span>
  <span class="pill"><span id="live" class="live"></span><span id="livetxt">connecting</span></span>
  <span class="pill mono" id="height">block –</span>
  <span class="pill" id="anchor">audit anchor –</span>
  <button class="icon-btn" id="theme" title="Switch light or dark">◐</button>
</header>
<main>
  <section class="card full" id="lc"><p class="label">Live check</p><div class="lc-empty">Waiting for the agent's first call.</div></section>
  <div class="col">
    <section class="card"><p class="label">Agents</p><div id="agents"><div class="muted small">No agent has called yet.</div></div></section>
    <section><p class="label" style="margin-left:2px">Work orders</p><div id="wos" class="col"><div class="card muted small">No work order yet.</div></div></section>
  </div>
  <div class="col">
    <div id="pending" class="col"></div>
    <section class="card act"><p class="label">Activity</p><div id="feed"><div class="empty">No activity yet.</div></div></section>
  </div>
</main>
<div id="modal"></div><div class="toasts" id="toasts"></div>
<script>
const TX = 'https://ccdexplorer.io/testnet/transaction/';
const REG = 'https://agent-registry-indexer.concordium.com/agents/';
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const short = (h, n = 8) => (h ? esc(String(h).slice(0, n)) + '…' : '');
const txl = (h, label) => (h ? '<a target="_blank" rel="noopener" href="' + TX + esc(h) + '">' + esc(label || short(h)) + ' ↗</a>' : '');
const ccd = (m) => (Number(m) / 1e6).toLocaleString(undefined, { maximumFractionDigits: 2 }) + ' CCD';
const hhmm = (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const mins = (s) => { const m = Math.round(s / 60); return m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : m + ' min'; };
const I = {
  id: '<path d="M12 11v2m-4-1a4 4 0 0 1 8 0v2a8 8 0 0 1-1 4M8 12v1a10 10 0 0 0 1 5M5 9a8 8 0 0 1 14 0m-14 6v-2"/>',
  wo: '<path d="M14 3v4a1 1 0 0 0 1 1h4"/><path d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2z"/><path d="M9 13l2 2 4-4"/>',
  coin: '<circle cx="12" cy="12" r="8"/><path d="M14.5 9.5a2.5 2 0 0 0-2.5-1.5c-1.4 0-2.5.9-2.5 2s1.1 2 2.5 2 2.5.9 2.5 2-1.1 2-2.5 2a2.5 2 0 0 1-2.5-1.5M12 6.5V8m0 8v1.5"/>',
  user: '<circle cx="9" cy="7" r="4"/><path d="M3 21v-2a4 4 0 0 1 4-4h4M15 19l2 2 4-4"/>',
  anchor: '<circle cx="12" cy="5" r="2"/><path d="M12 7v14M5 12H3a9 9 0 0 0 18 0h-2"/>',
  run: '<path d="M5 12l5 5L20 7"/>',
};
const ico = (p) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
const STEPS = [['Identity', I.id], ['Mandate', I.wo], ['x402', I.coin], ['Approval', I.user], ['Anchor', I.anchor], ['Execute', I.run]];
const REASONS = {
  work_order_out_of_scope: 'Not in the work order', work_order_revoked: 'Work order revoked on chain', work_order_suspended_by_customer: 'Stopped by you (kill switch)',
  work_order_expired: 'Work order expired', work_order_not_anchored: 'Work order not anchored on chain', work_order_missing_or_malformed: 'No valid work order',
  revocation_status_stale: 'Chain view stale: failing closed', approval_timeout: 'Nobody approved within 5 minutes', rejected_by_approver: 'Rejected by the engineer',
  approval_interrupted_by_restart: 'Gateway restarted while waiting', budget_exceeded: 'x402 budget used up', work_order_has_no_budget: 'No x402 budget in the work order',
  rate_limited: 'Rate limit of the work order reached', agent_key_owner_differs_from_agent_owner: 'Key does not belong to the agent\'s owner', replayed_request: 'Replayed request',
  audit_anchor_failed: 'Audit anchor not finalized', delegation_scope_wider_than_parent: 'Delegation wider than its parent', delegation_outlives_parent: 'Delegation outlives its parent',
  delegation_not_allowed: 'Work order does not allow delegation', delegation_too_deep: 'Too many delegation levels', delegation_bad_signature: 'Delegation signature invalid',
  delegation_wrong_delegator: 'Delegated by an agent without that mandate', delegation_budget_exceeds_parent: 'Delegation budget above what is left',
};
const reasonText = (r) => REASONS[r] || (r && r.startsWith('payment_invalid') ? 'Payment invalid' : r && r.startsWith('payment_settle') ? 'Payment not settled' : r && r.startsWith('presentation_invalid') ? 'Approval proof invalid' : r);
function failStep(r) {
  if (!r) return 5;
  if (/^(payment|budget_exceeded|work_order_has_no_budget)/.test(r)) return 2;
  if (/^(work_order|revocation_status|delegation_|rate_limited)/.test(r)) return 1;
  if (/^(approval|rejected_by_approver|presentation_invalid|approver_)/.test(r)) return 3;
  if (r === 'audit_anchor_failed') return 4;
  if (/^(execution_failed|infrastructure_unreachable)/.test(r)) return 5;
  return 0;
}
const LEVEL2 = new Set(['deploy.prod', 'data.delete']);

function groups(state) {
  const anchors = (state.anchors || []).slice().sort((a, b) => a.seq - b.seq);
  const anchorFor = (seq) => anchors.find((a) => a.seq >= seq);
  const by = new Map(); const order = [];
  for (const r of state.records) {
    const d = r.data || {};
    const key = d.requestId || (d.approvalId ? 'ap:' + d.approvalId : 'seq:' + r.seq);
    if (!by.has(key)) { by.set(key, []); order.push(key); }
    by.get(key).push(r);
  }
  return order.map((key) => {
    const recs = by.get(key);
    const f = (k, p) => recs.find((x) => x.kind === k && (!p || p(x.data)));
    const req = f('request'), deny = f('decision', (d) => d.decision === 'deny'), allow = f('decision', (d) => d.decision === 'allow');
    const payReq = f('decision', (d) => d.decision === 'payment_required'), apReq = f('approval_requested'), ap = f('approval');
    const pay = f('payment'), exe = f('execution'), rev = f('revocation');
    const first = recs[0];
    const action = (req && req.data.action) || first.data.action || (rev ? 'kill switch' : first.kind);
    const src = req || deny || first;
    const g = { key, at: first.at, seq: first.seq, action, resource: src.data.resource || '', agent: src.data.agent || null,
      runtime: src.data.agentRuntime ? src.data.agentRuntime.model : null, chain: req ? req.data.delegationChain : null,
      reason: deny ? deny.data.reason : null, rev, payReq: !!payReq && !apReq && !allow && !deny, recs, links: [] };
    if (rev) { g.kind = 'kill'; const a = anchorFor(rev.seq); if (a) g.links.push(['stop anchored', a.txHash]); g.target = rev.data.workOrderHash; return g; }
    if (g.payReq) { g.kind = 'payreq'; g.amount = payReq.data.amountMicroCcd; return g; }
    g.kind = 'call';
    const lvl2 = LEVEL2.has(action);
    const st = STEPS.map(() => ({ s: 'off', n: '' }));
    if (deny) {
      const k = failStep(deny.data.reason);
      for (let i = 0; i < k; i++) st[i] = { s: 'ok', n: '' };
      if (!lvl2) { if (k > 2) st[2] = { s: 'skip', n: 'not needed' }; if (k > 3) st[3] = { s: 'skip', n: 'not needed' }; }
      st[k] = { s: 'bad', n: reasonText(deny.data.reason) };
      g.status = 'blocked';
    } else {
      st[0] = req ? { s: 'ok', n: 'agent #' + req.data.agent + ' signed' } : st[0];
      st[1] = req ? { s: 'ok', n: g.chain && g.chain.length > 1 ? 'delegated by #' + (state.byHash[g.chain[g.chain.length - 1]] || {}).delegator : 'on chain' } : st[1];
      if (lvl2) {
        st[2] = pay ? { s: 'ok', n: ccd(pay.data.amountMicroCcd) + ' paid' } : apReq || allow ? { s: 'ok', n: 'payment verified' } : { s: 'wait', n: 'paying' };
        st[3] = ap ? { s: 'ok', n: 'approved in wallet' } : apReq ? { s: 'wait', n: 'waiting for you' } : { s: 'off', n: '' };
      } else { st[2] = { s: 'skip', n: 'not needed' }; st[3] = { s: 'skip', n: 'not needed' }; }
      if (allow) {
        const a = anchorFor(allow.seq);
        st[4] = a ? { s: 'ok', n: 'seq ' + a.seq } : lvl2 ? { s: 'wait', n: 'anchoring' } : { s: 'skip', n: 'next batch' };
        st[5] = exe ? (exe.data.ok ? { s: 'ok', n: 'done' } : { s: 'bad', n: exe.data.error || 'failed' }) : { s: 'wait', n: 'running' };
        if (a) g.links.push(['audit anchor', a.txHash]);
      }
      g.status = exe ? (exe.data.ok ? 'done' : 'failed') : apReq && !ap ? 'waiting' : 'running';
    }
    if (apReq) g.links.unshift(['approval request', apReq.data.vraTx]);
    if (ap && ap.data.vaaTx) g.links.splice(1, 0, ['approval verified', ap.data.vaaTx]);
    if (pay) g.links.push(['x402 payment', pay.data.txHash]);
    g.steps = st;
    return g;
  }).reverse();
}

let lastLive = null, theme = null;
function renderLive(g, state) {
  if (!g) return;
  const chip = g.status === 'blocked' ? '<span class="chip c-bad">blocked</span>' : g.status === 'done' ? '<span class="chip c-ok">done</span>' : g.status === 'waiting' ? '<span class="chip c-wait">waiting for approval</span>' : '<span class="chip c-acc">' + esc(g.status) + '</span>';
  const fresh = lastLive !== g.key; lastLive = g.key;
  let html = '<p class="label">Live check</p><div class="lc-head"><div class="lc-title"><b>' + esc(g.action) + '</b> <span class="muted">' + esc(g.resource) + '</span> ' + chip + '</div><div class="muted small">' + (g.agent ? 'agent #' + esc(g.agent) + ' · ' : '') + (g.runtime ? 'via ' + esc(g.runtime) + ' · ' : '') + hhmm(g.at) + '</div></div><div class="pipe">';
  g.steps.forEach((s, i) => {
    const delay = fresh ? (i * 0.12) + 's' : '0s';
    if (i) html += '<div class="link ' + (s.s === 'ok' ? 'ok' : s.s === 'bad' ? 'bad' : '') + '" style="animation-delay:' + delay + (fresh ? '' : ';opacity:1') + '"></div>';
    html += '<div class="node s-' + s.s + '" style="animation-delay:' + delay + (fresh ? '' : ';opacity:1;transform:none') + '"><div class="ring">' + ico(STEPS[i][1]) + '</div><div class="t">' + STEPS[i][0] + '</div><div class="n">' + esc(s.n) + '</div></div>';
  });
  html += '</div>';
  if (g.status === 'blocked') html += '<div class="lc-reason">Blocked at ' + STEPS[failStep(g.reason)][0].toLowerCase() + ': ' + esc(reasonText(g.reason)) + ' <span class="mono">(' + esc(g.reason) + ')</span></div>';
  $('#lc').innerHTML = html;
}

function ringSvg(frac, color, size) {
  const r = size / 2 - 4, c = 2 * Math.PI * r;
  return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" aria-hidden="true"><circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="var(--line2)" stroke-width="5"/><circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="5" stroke-linecap="round" stroke-dasharray="' + (Math.max(0.001, frac) * c).toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 ' + size / 2 + ' ' + size / 2 + ')"/></svg>';
}
function statusChip(w) {
  if (w.chainStatus === 'stopped' && !w.stoppedVia) return '<span class="chip c-bad">stopped by you</span>';
  if (w.stoppedVia) return '<span class="chip c-bad">' + (w.chainStatus === 'revoked' ? 'revoked via parent' : w.chainStatus === 'expired' ? 'expired via parent' : 'stopped via parent') + '</span>';
  if (w.chainStatus === 'revoked') return '<span class="chip c-bad">revoked on chain</span>';
  if (w.chainStatus === 'expired') return '<span class="chip c-off">expired</span>';
  if (w.chainStatus === 'active') return '<span class="chip c-ok">active</span>';
  return '<span class="chip c-wait">' + esc(w.chainStatus) + '</span>';
}
function woCard(w, kids) {
  const left = w.expiresAt * 1000 - Date.now();
  const live = w.chainStatus === 'active' && !w.stoppedVia;
  const isDl = w.kind === 'delegation';
  const b = w.budget, frac = b ? Number(b.spentMicroCcd) / Number(b.maxMicroCcd) : 0;
  let h = '<div class="wo-top"><span class="wo-id">' + esc(w.id) + '</span>' + statusChip(w) + '</div>';
  h += '<div class="muted small" style="margin-top:3px">' + (isDl ? 'agent #' + esc(w.delegator) + ' → agent #' + esc(w.agent) : 'company A → agent #' + esc(w.agent)) + ' · ' + (left > 0 ? mins(left / 1000) + ' left' : 'expired') + '</div>';
  if (isDl && w.purpose) h += '<div class="purpose">“' + esc(w.purpose) + '”</div>';
  if (b) h += '<div class="budget">' + ringSvg(frac, 'var(--acc)', 48) + '<div><div style="font-weight:600">' + ccd(b.spentMicroCcd) + ' of ' + ccd(b.maxMicroCcd) + '</div><div class="muted small">x402 budget used</div></div></div>';
  h += '<div class="scope">' + w.actions.map((a) => '<span class="chip ' + (a.approval === 'required' ? 'c-wait' : 'c-off') + '">' + esc(a.action) + ' ' + esc(a.resources.map((r) => r.replace(/^svc:/, '')).join(', ')) + (a.maxPerHour ? ' · ' + a.maxPerHour + '/h' : '') + (a.approval === 'required' ? ' · approval' : '') + '</span>').join('') + '</div>';
  if (!isDl && w.maxDepth) h += '<div class="muted small" style="margin-top:8px">May delegate to sub-agents (' + w.maxDepth + ' level)</div>';
  if (live) h += '<button class="btn" data-stop="' + esc(w.hash) + '" data-what="' + (isDl ? 'sub-agent #' + esc(w.agent) : 'agent #' + esc(w.agent)) + '" data-kids="' + kids.length + '">' + (isDl ? 'Stop this sub-agent' : 'Stop this agent') + '</button>';
  return h;
}
function renderWos(state) {
  const roots = state.workOrders.filter((w) => w.kind !== 'delegation');
  const kidsOf = (h) => state.workOrders.filter((w) => w.kind === 'delegation' && w.parent === h);
  const tree = (w) => { const k = kidsOf(w.hash); return woCard(w, k) + k.map((c) => '<div class="child' + (c.chainStatus !== 'active' || c.stoppedVia ? ' stopped' : '') + '">' + tree(c) + '</div>').join(''); };
  roots.sort((a, b) => (a.chainStatus === 'active' ? -1 : 1) - (b.chainStatus === 'active' ? -1 : 1) || b.expiresAt - a.expiresAt);
  $('#wos').innerHTML = roots.length ? roots.slice(0, 3).map((w) => '<section class="card">' + tree(w) + '</section>').join('') : '<div class="card muted small">No work order yet.</div>';
}
function renderAgents(state) {
  if (!state.agents.length) return;
  $('#agents').innerHTML = state.agents.map((a) => '<div class="agent"><div class="av ' + (a.role === 'lead' ? 'lead' : 'sub') + '">' + esc(a.tokenId) + '</div><div style="min-width:0;flex:1"><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><b>' + (a.role === 'lead' ? 'DevOps agent' : 'Sub-agent') + '</b>' + (a.runtime ? '<span class="chip c-acc">' + esc(a.runtime) + '</span>' : '') + '</div><div class="muted small">' + (a.calls ? '✓ verified on chain · ' + a.calls + ' calls' : 'registered') + ' · <span class="mono">' + short(a.keyAddress, 6) + esc(a.keyAddress.slice(-4)) + '</span> · <a target="_blank" rel="noopener" href="' + REG + esc(a.tokenId) + '?network=testnet">registry ↗</a></div></div></div>').join('');
}
let tick;
function renderPending(state) {
  clearInterval(tick);
  if (!state.pendingApprovals.length) { $('#pending').innerHTML = ''; return; }
  const draw = () => {
    $('#pending').innerHTML = state.pendingApprovals.map((p) => {
      const total = Math.max(1, p.expiresAt * 1000 - p.createdAt), left = Math.max(0, p.expiresAt * 1000 - Date.now());
      const mmss = Math.floor(left / 60000) + ':' + String(Math.floor(left / 1000) % 60).padStart(2, '0');
      const detail = Object.entries(p.params || {}).map(([k, v]) => k + ' ' + v).join(', ');
      return '<section class="card appr"><div class="appr-row">' + ringSvg(left / total, 'var(--wait)', 56) + '<div style="min-width:0"><div style="font-weight:600;font-size:15px">Waiting for your approval</div><div class="muted small"><span class="mono">' + esc(p.action) + '</span> on ' + esc(p.resource) + (detail ? ' (' + esc(detail) + ')' : '') + ' · agent #' + esc(p.agent) + '</div><div class="small" style="color:var(--wait);margin-top:2px">' + mmss + ' left' + (p.vraTx ? ' · request anchored ' + txl(p.vraTx) : '') + '</div></div></div><a class="btn primary" style="display:block;text-align:center;text-decoration:none" target="_blank" rel="noopener" href="/approvals/' + esc(p.id) + '">Review and approve with your wallet</a></section>';
    }).join('');
  };
  draw(); tick = setInterval(draw, 1000);
}
const open = new Set();
function renderFeed(gs) {
  if (!gs.length) return;
  $('#feed').innerHTML = gs.slice(0, 60).map((g) => {
    let chip, body;
    if (g.kind === 'kill') { chip = '<span class="chip c-bad">stopped</span>'; body = '<b>kill switch</b> <span>work order ' + short(g.target, 10) + '</span><div class="small muted" style="margin-top:4px">Every call under it is refused from now on.</div>'; }
    else if (g.kind === 'payreq') { chip = '<span class="chip c-acc">x402</span>'; body = '<b>' + esc(g.action) + '</b> <span>payment of ' + ccd(g.amount) + ' asked · the agent pays and retries</span>'; }
    else {
      chip = g.status === 'blocked' ? '<span class="chip c-bad">blocked</span>' : g.status === 'done' ? '<span class="chip c-ok">done</span>' : g.status === 'waiting' ? '<span class="chip c-wait">waiting</span>' : g.status === 'failed' ? '<span class="chip c-bad">failed</span>' : '<span class="chip c-acc">' + esc(g.status) + '</span>';
      const who = (g.resource ? esc(g.resource.replace(/^svc:/, '')) + ' · ' : '') + (g.agent ? '#' + esc(g.agent) : '') + (g.runtime ? ' ' + esc(g.runtime) : '');
      body = '<b>' + esc(g.action) + '</b> <span>' + who + '</span><div class="dots">' + g.steps.map((s) => '<span class="d ' + s.s + '" title="' + esc(s.n) + '"></span>').join('') + (g.status === 'blocked' ? '<span class="why">' + esc(reasonText(g.reason)) + '</span>' : '') + '</div>';
    }
    let det = '';
    if (open.has(g.key)) {
      const rows = [];
      if (g.reason) rows.push(['reason', '<span class="mono">' + esc(g.reason) + '</span>']);
      if (g.chain && g.chain.length > 1) rows.push(['delegation chain', g.chain.map((h) => '<span class="mono">' + short(h, 10) + '</span>').join(' → ')]);
      g.links.forEach(([k, h]) => h && rows.push([k, txl(h, h.slice(0, 16) + '…')]));
      rows.push(['audit records', 'seq ' + g.recs.map((r) => r.seq).join(', ')]);
      det = '<div class="det">' + rows.map(([k, v]) => '<span class="k">' + esc(k) + '</span><span class="v">' + v + '</span>').join('') + '</div>';
    }
    return '<div class="row" data-k="' + esc(g.key) + '"><span class="tm">' + hhmm(g.at).slice(0, 8) + '</span><div class="what">' + body + '</div>' + chip + det + '</div>';
  }).join('');
}
function toast(text, kind) {
  const t = document.createElement('div'); t.className = 'toast ' + (kind || ''); t.innerHTML = text; $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), 6000);
}
let state0 = null;
function render(state) {
  state.byHash = Object.fromEntries(state.workOrders.map((w) => [w.hash, w]));
  $('#aud').textContent = state.audience;
  $('#height').textContent = state.chain ? 'block ' + Number(state.chain.lastHeight).toLocaleString() : 'no chain';
  $('#anchor').innerHTML = state.lastAnchor ? 'audit anchored · seq ' + state.lastAnchor.seq + ' ' + txl(state.lastAnchor.txHash, '') : 'audit anchor –';
  const gs = groups(state);
  renderLive(gs.find((g) => g.kind === 'call'), state);
  renderAgents(state); renderWos(state); renderPending(state); renderFeed(gs);
  state0 = state;
}
async function refresh() { try { render(await (await fetch('/dashboard/state')).json()); } catch (e) { console.error(e); } }
let timer;
const soon = () => { clearTimeout(timer); timer = setTimeout(refresh, 200); };
document.addEventListener('click', (e) => {
  const row = e.target.closest('.row[data-k]');
  if (row && !e.target.closest('a')) { const k = row.dataset.k; open.has(k) ? open.delete(k) : open.add(k); if (state0) renderFeed(groups(state0)); return; }
  const b = e.target.closest('button[data-stop]'); if (!b) return;
  const kids = Number(b.dataset.kids);
  $('#modal').innerHTML = '<div class="overlay"><div class="card modal" role="dialog" aria-modal="true"><h3><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--bad)" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12h8"/></svg>Stop ' + esc(b.dataset.what) + '?</h3><div class="muted">Every further call under this ' + (b.dataset.what.startsWith('sub') ? 'delegation' : 'work order') + ' is refused at once' + (kids ? ', including the sub-agents it delegated to' : '') + '. The stop is recorded and anchored on Concordium.</div><div class="acts"><button class="btn ghost" id="m-cancel">Cancel</button><button class="btn danger" id="m-ok">Stop now</button></div></div></div>';
  $('#m-cancel').onclick = () => ($('#modal').innerHTML = '');
  $('#m-ok').onclick = async () => {
    $('#m-ok').textContent = 'Stopping and anchoring…'; $('#m-ok').disabled = true;
    const r = await (await fetch('/dashboard/suspend', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ workOrderHash: b.dataset.stop }) })).json();
    $('#modal').innerHTML = '';
    toast(r.ok ? 'Stopped ' + esc(b.dataset.what) + (r.anchorTx ? ' · ' + txl(r.anchorTx, 'anchored') : '') : 'Could not stop: ' + esc(r.error), r.ok ? 'bad' : '');
    refresh();
  };
});
$('#theme').onclick = () => {
  const cur = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  document.documentElement.dataset.theme = cur === 'light' ? 'dark' : 'light';
  try { localStorage.setItem('mg-theme', document.documentElement.dataset.theme); } catch {}
};
try { const t = localStorage.getItem('mg-theme') || new URLSearchParams(location.search).get('theme'); if (t) document.documentElement.dataset.theme = t; } catch {}
const es = new EventSource('/dashboard/events');
es.onopen = () => { $('#live').classList.add('on'); $('#livetxt').textContent = 'Concordium testnet · live'; };
es.onerror = () => { $('#live').classList.remove('on'); $('#livetxt').textContent = 'reconnecting'; };
es.onmessage = (m) => {
  soon();
  try {
    const e = JSON.parse(m.data);
    if (e.type !== 'audit') return;
    const r = e.record, d = r.data || {};
    if (r.kind === 'decision' && d.decision === 'deny') toast('<b>Blocked</b> ' + esc(d.action || '') + ': ' + esc(reasonText(d.reason)), 'bad');
    if (r.kind === 'approval_requested') toast('<b>Approval needed</b> for ' + esc(d.requestId ? 'a held action' : 'an action'), 'wait');
    if (r.kind === 'execution' && d.ok) toast('Executed', 'ok');
  } catch {}
};
refresh(); setInterval(refresh, 15000);
</script></body></html>`;
