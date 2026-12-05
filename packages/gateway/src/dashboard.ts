/** Customer B's live dashboard, served by the gateway at /dashboard (self-contained: no build step, no external assets). */
export const DASHBOARD_HTML = String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>MandateGate dashboard</title>
<style>
:root{--bg:#0f0f11;--card:#161618;--card2:#1c1c1f;--fg:#ececee;--muted:#a1a1aa;--faint:#71717a;--line:#27272a;--line2:#34343a;
--ok:#5bc98a;--okbg:#122419;--bad:#f08a80;--badbg:#2a1514;--wait:#e2b34a;--waitbg:#29210f;--acc:#8ea6ff;--accbg:#1a2040;--off:#34343a;
--mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;--r:12px}
:root[data-theme=light]{--bg:#f4f5f7;--card:#fff;--card2:#f7f8fa;--fg:#17191d;--muted:#5d6470;--faint:#9097a3;--line:#e3e6eb;--line2:#d3d7de;
--ok:#12855a;--okbg:#e3f5ec;--bad:#c62f2f;--badbg:#fdeaea;--wait:#a86a00;--waitbg:#fdf2dc;--acc:#2563eb;--accbg:#e8efff;--off:#d0d4db}
@media (prefers-color-scheme:light){:root:not([data-theme=dark]){--bg:#f4f5f7;--card:#fff;--card2:#f7f8fa;--fg:#17191d;--muted:#5d6470;--faint:#9097a3;--line:#e3e6eb;--line2:#d3d7de;
--ok:#12855a;--okbg:#e3f5ec;--bad:#c62f2f;--badbg:#fdeaea;--wait:#a86a00;--waitbg:#fdf2dc;--acc:#2563eb;--accbg:#e8efff;--off:#d0d4db}}
*{box-sizing:border-box}
.shell{display:block}
body.with-console .shell{display:grid;grid-template-columns:minmax(360px,0.8fr) minmax(0,1.5fr);gap:0;align-items:start}
body.with-console main{max-width:none;margin:0;grid-template-columns:minmax(0,360px) minmax(0,1fr)}
.console{display:none}
body.with-console .console{display:flex;flex-direction:column;position:sticky;top:57px;height:calc(100vh - 57px);border-right:1px solid var(--line);background:var(--card)}
@media (max-width:1100px){body.with-console .shell{grid-template-columns:1fr}body.with-console .console{position:static;height:70vh;border-right:0;border-bottom:1px solid var(--line)}}
.c-head{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid var(--line)}
.c-head .av{width:34px;height:34px;flex-basis:34px;font-size:11px}
.c-msgs{flex:1;overflow-y:auto;padding:14px 16px;display:flex;flex-direction:column;gap:10px}
.m-user{align-self:flex-end;max-width:85%;background:var(--acc);color:#fff;border-radius:14px 14px 4px 14px;padding:8px 12px;font-size:14px;white-space:pre-wrap;margin-top:6px}
.m-ai{max-width:95%;font-size:14px;line-height:1.6;padding:2px 0 2px 10px;border-left:2px solid var(--line2)}.m-ai p{margin:0 0 6px}.m-ai ul{margin:4px 0 6px;padding-left:18px}.m-ai code{font-family:var(--mono);font-size:12.5px;background:var(--card2);padding:1px 5px;border-radius:5px}
.m-ai.interim{color:var(--muted)}
.t-line{display:flex;align-items:center;gap:8px;font-size:13px;padding:6px 10px;border:1px solid var(--line);border-radius:10px;background:var(--card2)}
.t-line .d{flex:0 0 10px}.t-line .sp{flex:1}
.t-card{border:1px solid var(--line2);border-radius:12px;padding:10px 12px;background:var(--card2)}
.t-card.wait{border-color:var(--wait)}.t-card.bad{border-color:var(--bad)}.t-card.ok{border-color:var(--ok)}
.t-card .tt{display:flex;align-items:center;gap:8px;font-weight:600;font-size:13.5px}
.mini{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px;margin:10px 0 2px;text-align:center}
.mini .d{margin:0 auto 3px;width:12px;height:12px}.mini span{font-size:10.5px;color:var(--muted);display:block;line-height:1.2}
.t-card .acts2{display:flex;gap:8px;margin-top:10px}.t-card .acts2 .btn{margin:0;padding:8px 10px;width:auto;font-size:13px}.t-card .acts2 .btn.primary{flex:1;text-align:center;text-decoration:none}
.busy{font-size:13px;color:var(--muted);display:flex;gap:6px;align-items:center}.busy i{width:6px;height:6px;border-radius:50%;background:var(--acc);animation:blink 1.2s infinite}.busy i:nth-child(2){animation-delay:.2s}.busy i:nth-child(3){animation-delay:.4s}
@keyframes blink{50%{opacity:.2}}
.c-sugg{display:flex;flex-wrap:wrap;gap:6px;padding:8px 16px 0}.c-sugg button{font:inherit;font-size:12px;border:1px solid var(--line2);background:transparent;color:var(--fg);border-radius:999px;padding:4px 10px;cursor:pointer}.c-sugg button:hover{background:var(--card2)}
.c-input{display:flex;gap:8px;padding:10px 16px 14px}.c-input textarea{flex:1;resize:none;height:44px;font:inherit;font-size:14px;background:var(--card2);color:var(--fg);border:1px solid var(--line2);border-radius:10px;padding:10px 12px}
.c-input button{font:inherit;font-weight:600;border:0;border-radius:10px;padding:0 16px;background:var(--acc);color:#fff;cursor:pointer}.c-input button:disabled{opacity:.5;cursor:default}

.seg{display:inline-flex;border:1px solid var(--line);border-radius:8px;overflow:hidden}.seg button{background:transparent;border:0;color:var(--muted);font:inherit;font-size:12px;padding:4px 10px;cursor:pointer}
.seg button.on{background:var(--accbg);color:var(--acc);font-weight:600}
.lc-title.plain{font-size:17px}.lc-title .who{font-weight:600}.wo-title{font-weight:600;font-size:14px}
.perms{list-style:none;margin:8px 0 0;padding:0;display:flex;flex-direction:column;gap:5px;font-size:13px}.perms li{line-height:1.4}.pv{font-weight:500}
.row .what .sent{font-family:inherit;font-size:13.5px}.row .what .sentv{color:var(--fg);font-size:13.5px}
.proof{display:block;margin-top:5px;font-size:11.5px;color:var(--muted)}html,body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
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
.node{flex:1;min-width:0;text-align:center;opacity:.35;animation:lift .4s ease forwards}
@keyframes in{to{opacity:1;transform:none}}
@keyframes lift{from{opacity:.35}to{opacity:1}}
.ring{width:46px;height:46px;border-radius:50%;margin:0 auto 6px;display:flex;align-items:center;justify-content:center;border:2px solid var(--off);color:var(--faint);background:var(--card2);transition:all .3s}
.ring svg{width:22px;height:22px}
.node .t{font-size:13px;font-weight:600}.node .n{font-size:11.5px;color:var(--muted);margin-top:1px;min-height:16px;padding:0 2px;overflow-wrap:anywhere}
.s-ok .ring{border-color:var(--ok);color:var(--ok);background:var(--okbg)}
.s-bad .ring{border-color:var(--bad);color:var(--bad);background:var(--badbg)}.s-bad .n{color:var(--bad)}
.s-wait .ring{border-color:var(--wait);color:var(--wait);background:var(--waitbg);animation:pulse 1.4s ease-in-out infinite}.s-wait .n{color:var(--wait)}
.s-skip .ring{border-style:dashed}
@keyframes pulse{50%{box-shadow:0 0 0 7px transparent,0 0 0 4px var(--waitbg)}}
.link{flex:0 0 22px;height:2px;margin-top:23px;background:var(--off);opacity:.35;animation:lift .4s ease forwards}.link.ok{background:var(--ok)}.link.bad{background:var(--bad)}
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
.d.ok{background:var(--ok)}.d.bad{background:var(--bad)}.d.wait{background:var(--wait)}.d.skip{background:transparent;border:1.5px dashed var(--faint)}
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
.me{display:inline-flex;align-items:center;gap:8px;background:var(--card2);border:1px solid var(--line);border-radius:999px;padding:3px 10px 3px 3px;cursor:pointer;font:inherit;color:var(--fg)}
.me .ava{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font:700 11px var(--mono);color:#0c0d12}
.me .nm{font-size:13px;font-weight:600;max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rchip{font-size:11px;font-weight:600;padding:1px 8px;border-radius:999px;white-space:nowrap}
.r-owner{background:var(--accbg);color:var(--acc)}.r-approver{background:var(--waitbg);color:var(--wait)}.r-developer{background:var(--card2);color:var(--fg);border:1px solid var(--line)}.r-auditor{background:var(--okbg);color:var(--ok)}.r-viewer{background:var(--card2);color:var(--muted);border:1px solid var(--line)}
.menu{position:fixed;top:56px;right:16px;z-index:25;min-width:240px;background:var(--card);border:1px solid var(--line2);border-radius:12px;box-shadow:0 12px 32px rgba(0,0,0,.35);padding:6px}
.menu .hd{padding:10px 12px;border-bottom:1px solid var(--line);margin-bottom:4px}.menu .hd b{display:block}
.menu button{display:flex;width:100%;gap:10px;align-items:center;background:none;border:0;color:var(--fg);font:inherit;font-size:13.5px;padding:9px 12px;border-radius:8px;cursor:pointer;text-align:left}.menu button:hover{background:var(--card2)}
.modal.wide{max-width:760px}.modal{max-height:calc(100vh - 32px);overflow-y:auto}.modal .x{margin-left:auto;background:none;border:0;color:var(--muted);font-size:18px;cursor:pointer}
.ut{width:100%;border-collapse:collapse;font-size:13px;margin-top:8px}.ut th{text-align:left;font-weight:500;color:var(--muted);font-size:12px;padding:6px 8px;border-bottom:1px solid var(--line)}.ut td{padding:9px 8px;border-bottom:1px solid var(--line);vertical-align:middle}
.ut select,.fld input,.fld select{font:inherit;font-size:13px;background:var(--card2);color:var(--fg);border:1px solid var(--line2);border-radius:8px;padding:6px 8px}
.ut .lnk{background:none;border:0;color:var(--acc);font:inherit;font-size:12.5px;cursor:pointer;padding:2px 4px}.ut .lnk.bad{color:var(--bad)}
.fld{display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin-top:14px;padding-top:14px;border-top:1px solid var(--line)}.fld label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--muted)}
.secret{margin-top:12px;padding:10px 12px;border-radius:10px;background:var(--okbg);color:var(--ok);font-size:13px}.secret code{font-family:var(--mono);font-size:14px;color:var(--fg);user-select:all}
.can{list-style:none;padding:0;margin:10px 0 0;display:grid;gap:6px}.can li{display:flex;gap:8px;font-size:13.5px}.can .y{color:var(--ok)}.can .n{color:var(--faint)}
.gl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:12px}.gl div{background:var(--card2);border-radius:10px;padding:10px 12px;font-size:12.5px;color:var(--muted)}.gl b{display:block;color:var(--fg);font-size:13.5px;margin-bottom:2px}
@media (max-width:640px){.gl{grid-template-columns:1fr}.me .nm{display:none}}
.toast.bad{border-left-color:var(--bad)}.toast.wait{border-left-color:var(--wait)}.toast.ok{border-left-color:var(--ok)}
</style></head><body>
<header>
  <div class="brand"><span style="width:22px;height:22px;border-radius:6px;background:var(--fg);color:var(--bg);display:grid;place-items:center;font:600 12px var(--mono)">M</span>MandateGate <small id="aud"></small></div>
  <span class="sp"></span>
  <span class="pill"><span id="live" class="live"></span><span id="livetxt">…</span></span>
  <span class="pill mono" id="height">–</span>
  <span class="pill" id="anchor">–</span>
  <span class="seg" role="group" aria-label="View"><button data-view="overview">Overview</button><button data-view="audit">Audit</button></span>
  <span class="seg" role="group" aria-label="Language"><button data-lang="en">EN</button><button data-lang="vi">VI</button></span>
  <a class="pill" id="errs" href="/dashboard/errors" target="_blank" rel="noopener" style="display:none;color:var(--bad);border-color:var(--bad)" title="Error log"></a>
  <button class="icon-btn" id="theme" title="Light / dark">◐</button>
  <span id="me-slot"></span>
</header>
<div class="shell">
<aside class="console" id="console">
  <div class="c-head"><div class="av lead">HG</div><div style="min-width:0;flex:1"><div style="font-weight:600">HolmesGPT <span class="muted small" id="c-org">· Acme Ops</span></div><div class="small" style="color:var(--ok)" id="c-sub">✓ Verified by Concordium</div></div><button class="icon-btn" id="c-reset" title="New chat">↺</button></div>
  <div class="c-msgs" id="c-msgs"></div>
  <div class="c-sugg" id="c-sugg"></div>
  <div class="c-input"><textarea id="c-text" placeholder="Ask HolmesGPT…"></textarea><button id="c-send">Send</button></div>
</aside>
<main>
  <section class="card full" id="lc"></section>
  <div class="col">
    <section class="card"><p class="label" data-t="agents"></p><div id="agents"></div><div class="small" style="margin-top:10px"><a href="/onboarding" id="onb-link" data-t="onbLink"></a></div></section>
    <section><p class="label" style="margin-left:2px" data-t="workOrders"></p><div id="wos" class="col"></div></section>
  </div>
  <div class="col">
    <div id="pending" class="col"></div>
    <section class="card act"><p class="label" data-t="activity"></p><div id="feed"></div></section>
  </div>
</main>
</div>
<div id="modal"></div><div class="toasts" id="toasts"></div>
<script>
/* ---------- access: who is signed in, what they may do; CSRF header on every write; back to /login when the session ends ---------- */
let ME = null, PERMS = null, CSRF = '';
const can = (p) => !PERMS || PERMS.includes(p);
const rawFetch = window.fetch.bind(window);
window.fetch = async (u, o) => {
  o = Object.assign({}, o || {});
  if (CSRF && o.method && o.method !== 'GET') o.headers = Object.assign({}, o.headers || {}, { 'x-csrf-token': CSRF });
  const r = await rawFetch(u, o);
  if (r.status === 401 && PERMS) { location.href = '/login?next=' + encodeURIComponent(location.pathname + location.search); }
  return r;
};
const meReady = rawFetch('/auth/me').then((r) => r.ok ? r.json() : null).then((j) => {
  if (j && j.access) { ME = j.user; PERMS = j.permissions; CSRF = j.csrf; }
}).catch(() => undefined);
/* Error reporting: browser errors go to the gateway's error log (.data/gateway/errors.jsonl), see /dashboard/errors. */
// Error reporting: never throws, never reports its own failures (the gateway may be down), at most 10 per minute.
let reportTimes = [];
const report = (kind, message, extra) => {
  const now = Date.now(); reportTimes = reportTimes.filter((x) => now - x < 60000);
  if (reportTimes.length >= 10) return;
  reportTimes.push(now);
  try { fetch('/dashboard/log', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ kind, message: String(message).slice(0, 500), page: location.pathname + location.search }, extra || {})) }).catch(() => undefined); } catch {}
};
window.addEventListener('error', (e) => report('js', e.message, { where: (e.filename || '') + ':' + e.lineno + ':' + e.colno, stack: e.error && e.error.stack }));
window.addEventListener('unhandledrejection', (e) => report('promise', e.reason && e.reason.message || e.reason, { stack: e.reason && e.reason.stack }));
const TX = 'https://ccdexplorer.io/testnet/transaction/';
const REG = 'https://agent-registry-indexer.concordium.com/agents/';
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const short = (h, n = 8) => (h ? esc(String(h).slice(0, n)) + '…' : '');
const txl = (h, label) => (h ? '<a target="_blank" rel="noopener" href="' + TX + esc(h) + '">' + esc(label || short(h)) + ' ↗</a>' : '');
const LEVEL2 = new Set(['deploy.prod', 'data.delete']);

/* ---------- settings: view (overview | audit) and language (en | vi) ---------- */
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const qs = new URLSearchParams(location.search);
let VIEW = qs.get('view') || store.get('mg-view') || 'overview';
let LANG = qs.get('lang') || store.get('mg-lang') || 'en';
const audit = () => VIEW === 'audit';

const TXT = {
  en: {
    gatewayOf: 'gateway of', live: 'Concordium testnet · live', reconnecting: 'reconnecting', block: 'block', noChain: 'no chain',
    recorded: 'recorded on Concordium', anchoredSeq: 'audit anchored · seq', noAnchor: 'not recorded yet',
    agents: 'Agents', workOrders: 'Permissions', activity: 'Activity', liveCheck: 'What is happening now', liveCheckAudit: 'Live check',
    waitingFirst: 'Waiting for the first action by an agent.', noAgents: 'No agent has acted yet.', noWo: 'No permission granted yet.', noActivity: 'No activity yet.',
    lead: 'Lead agent', sub: 'Sub-agent', verified: 'Verified by Concordium', actions: 'actions',
    ownerConfirmed: 'owner confirmed on chain', tr: '{n} actions · {r} refused · {ap} approved · {h}/{o} healthy after', trNoOutcome: '{n} actions · {r} refused · {ap} approved', bondRec: 'Bond record on chain, all customers: {b} bonds · {c} customers · {h}/{o} healthy · {s} paid out', bondNone: 'No bond posted yet', ocBondKept: 'bond untouched ({left} left)', ocBondPaid: '{a} of the bond paid to {c} by the contract', ocBondErr: 'not recorded in the bond contract', l_bond: 'Bond outcome', personConfirmed: 'confirmed by a verified person', businessProved: 'legal name proved', notOnboarded: 'operator not confirmed', onbLink: 'Who operates these agents →',
    stepsPlain: ['Who is calling', 'Allowed?', 'Paid', 'Approved', 'Recorded', 'Done'],
    stepsAudit: ['Identity', 'Mandate', 'x402', 'Approval', 'Anchor', 'Execute'],
    n_verified: 'verified', n_within: 'within its permissions', n_delegatedBy: 'handed over by', n_paid: 'paid', n_payReady: 'payment ready', n_paying: 'paying',
    n_approved: 'approved', n_approvedIdApp: 'approved with the ID App', n_approvedWallet: 'approved with the wallet', approvedWith: 'Approved with', viaIdApp: 'Concordium ID App', viaWallet: 'Concordium Browser Wallet', n_waitingYou: 'waiting for you', n_onChain: 'on Concordium', n_recording: 'recording', n_nextBatch: 'in the next record',
    n_notNeeded: 'not needed', n_done: 'done', n_running: 'running',
    st_done: 'Done', st_blocked: 'Blocked', st_waiting: 'Waiting for you', st_running: 'Running', st_failed: 'Failed', st_stopped: 'Stopped', st_payment: 'Payment',
    blockedAt: 'Blocked', why: 'Why',
    a_logs: 'read the logs of {s}', a_status: 'check the status of {s}', a_restart: 'restart {s}', a_scale: 'scale {s} to {n}', a_deploy: 'deploy {s} {v}', a_delete: 'delete the data of {s}',
    allServices: 'all services', perHour: 'up to {n}/hour', needsApproval: 'needs approval', canDelegate: 'Can hand work to sub-agents',
    p_logs: 'Read logs', p_status: 'Check status', p_restart: 'Restart', p_scale: 'Scale', p_deploy: 'Deploy', p_delete: 'Delete data',
    left: 'left', expired: 'expired', spent: 'Spent {a} of {b}', budget: 'payment budget',
    s_active: 'Active', s_stoppedYou: 'Stopped by you', s_stoppedParent: 'Stopped with its parent', s_revoked: 'Revoked', s_expired: 'Expired',
    stopAgent: 'Stop {x}', stopTitle: 'Stop {x}?', stopBody: 'Every further action by {x} is refused at once{kids}. The stop is recorded on Concordium.', stopKids: ', including the sub-agents it handed work to',
    cancel: 'Cancel', stopNow: 'Stop now', stopping: 'Stopping and recording…', stopped: 'Stopped {x}', couldNot: 'Could not stop: ',
    waitTitle: 'Waiting for your approval', approveBtn: 'Review and approve with your wallet', reqRecorded: 'request recorded',
    proof: 'Proof on Concordium', l_req: 'Approval request', l_ver: 'Approval verified', l_pay: 'Payment', l_anchor: 'Audit record', l_stop: 'Stop record',
    killRow: '{c} stopped the permissions of {x}', ocOk: 'Healthy afterwards', ocBad: 'Not healthy afterwards', ocReturned: '{a} stake returned to the agent', ocKept: '{a} stake kept by {c}', l_refund: 'Stake returned', outcome: 'Outcome', onbRow: '{p} confirmed as the operator of its agents', onbBy: 'by a verified person ({v})', onbBiz: 'legal name proved: {n}', st_onb: 'Onboarding', l_onbReq: 'Confirmation request', l_onbVer: 'Confirmation verified', payRow: '{x} paid {a} to act', toastBlocked: 'Blocked', toastApproval: 'Approval needed', toastDone: 'Done',
    purpose: 'Task',
    c_org: 'Acme Ops', c_verified: '✓ Verified by Concordium · acts only through this gateway', c_place: 'Ask HolmesGPT…', c_send: 'Send', c_working: 'HolmesGPT is working…',
    c_newchat: 'New chat', c_offline: 'Agent console is offline (start it with: sh demo/holmes/holmes.sh --console).',
    c_empty: 'Ask HolmesGPT to look into an incident. Everything it does goes through the gateway on the right.',
    c_sugg: ['Payments is slow and failing. Investigate and fix it.', 'Hand the follow-up watching to Payments Watcher for 30 minutes.', 'Restart Customer DB.', 'Check the status of Payments again.'],
    c_handed: 'Handed over to {x}', c_approve: 'Approve with wallet', c_reject: 'Reject', c_calling: 'calling…', c_busy: 'HolmesGPT is still answering the previous message.',
  },
  vi: {
    gatewayOf: 'cổng kiểm soát của', live: 'Concordium testnet · đang kết nối', reconnecting: 'đang kết nối lại', block: 'khối', noChain: 'không có chain',
    recorded: 'đã ghi lên Concordium', anchoredSeq: 'đã neo audit · seq', noAnchor: 'chưa ghi',
    agents: 'Agent', workOrders: 'Quyền được giao', activity: 'Hoạt động', liveCheck: 'Đang diễn ra', liveCheckAudit: 'Kiểm tra trực tiếp',
    waitingFirst: 'Đang chờ hành động đầu tiên của agent.', noAgents: 'Chưa có agent nào hoạt động.', noWo: 'Chưa có quyền nào được giao.', noActivity: 'Chưa có hoạt động.',
    lead: 'Agent chính', sub: 'Agent phụ', verified: 'Đã xác minh bởi Concordium', actions: 'hành động',
    ownerConfirmed: 'chủ agent đã xác nhận trên chain', tr: '{n} hành động · {r} bị chặn · {ap} được duyệt · {h}/{o} ổn sau đó', trNoOutcome: '{n} hành động · {r} bị chặn · {ap} được duyệt', bondRec: 'Hồ sơ cọc trên chain, mọi khách hàng: {b} lần cọc · {c} khách · {h}/{o} ổn · {s} đã bồi thường', bondNone: 'Chưa đặt cọc', ocBondKept: 'cọc còn nguyên ({left})', ocBondPaid: 'contract đã trả {a} từ cọc cho {c}', ocBondErr: 'chưa ghi được vào contract cọc', l_bond: 'Kết quả ghi vào cọc', personConfirmed: 'người đã xác minh danh tính xác nhận', businessProved: 'đã chứng minh tên pháp lý', notOnboarded: 'chưa xác nhận đơn vị vận hành', onbLink: 'Ai vận hành các agent này →',
    stepsPlain: ['Ai đang gọi', 'Được phép?', 'Trả phí', 'Người duyệt', 'Ghi lên chain', 'Thực hiện'],
    stepsAudit: ['Identity', 'Mandate', 'x402', 'Approval', 'Anchor', 'Execute'],
    n_verified: 'đã xác minh', n_within: 'trong phạm vi được giao', n_delegatedBy: 'được giao lại bởi', n_paid: 'đã trả', n_payReady: 'đã sẵn sàng trả', n_paying: 'đang trả',
    n_approved: 'đã duyệt', n_approvedIdApp: 'đã duyệt bằng ID App', n_approvedWallet: 'đã duyệt bằng ví', approvedWith: 'Duyệt bằng', viaIdApp: 'Concordium ID App', viaWallet: 'ví Concordium (Browser Wallet)', n_waitingYou: 'đang chờ bạn', n_onChain: 'đã ghi', n_recording: 'đang ghi', n_nextBatch: 'ghi ở lượt sau',
    n_notNeeded: 'không cần', n_done: 'xong', n_running: 'đang chạy',
    st_done: 'Xong', st_blocked: 'Bị chặn', st_waiting: 'Chờ bạn duyệt', st_running: 'Đang chạy', st_failed: 'Lỗi', st_stopped: 'Đã dừng', st_payment: 'Thanh toán',
    blockedAt: 'Bị chặn', why: 'Lý do',
    a_logs: 'đọc log của {s}', a_status: 'kiểm tra trạng thái {s}', a_restart: 'khởi động lại {s}', a_scale: 'đổi số bản chạy của {s} thành {n}', a_deploy: 'triển khai {s} {v}', a_delete: 'xoá dữ liệu của {s}',
    allServices: 'mọi dịch vụ', perHour: 'tối đa {n}/giờ', needsApproval: 'cần duyệt', canDelegate: 'Được giao lại việc cho agent phụ',
    p_logs: 'Đọc log', p_status: 'Xem trạng thái', p_restart: 'Khởi động lại', p_scale: 'Đổi số bản chạy', p_deploy: 'Triển khai', p_delete: 'Xoá dữ liệu',
    left: 'còn lại', expired: 'đã hết hạn', spent: 'Đã chi {a} / {b}', budget: 'ngân sách thanh toán',
    s_active: 'Đang hiệu lực', s_stoppedYou: 'Bạn đã dừng', s_stoppedParent: 'Dừng theo quyền gốc', s_revoked: 'Đã thu hồi', s_expired: 'Hết hạn',
    stopAgent: 'Dừng {x}', stopTitle: 'Dừng {x}?', stopBody: 'Mọi hành động tiếp theo của {x} bị từ chối ngay{kids}. Lệnh dừng được ghi lên Concordium.', stopKids: ', kể cả các agent phụ được giao lại việc',
    cancel: 'Huỷ', stopNow: 'Dừng ngay', stopping: 'Đang dừng và ghi lên chain…', stopped: 'Đã dừng {x}', couldNot: 'Không dừng được: ',
    waitTitle: 'Đang chờ bạn duyệt', approveBtn: 'Xem và duyệt bằng ví', reqRecorded: 'yêu cầu đã ghi',
    proof: 'Bằng chứng trên Concordium', l_req: 'Yêu cầu duyệt', l_ver: 'Đã xác minh duyệt', l_pay: 'Thanh toán', l_anchor: 'Bản ghi audit', l_stop: 'Lệnh dừng',
    killRow: '{c} đã dừng quyền của {x}', ocOk: 'Sau đó chạy ổn', ocBad: 'Sau đó KHÔNG ổn', ocReturned: 'đã hoàn {a} tiền cọc cho agent', ocKept: '{c} giữ {a} tiền cọc', l_refund: 'Hoàn cọc', outcome: 'Kết quả', onbRow: '{p} được xác nhận là đơn vị vận hành các agent', onbBy: 'bởi một người đã xác minh danh tính ({v})', onbBiz: 'đã chứng minh tên pháp lý: {n}', st_onb: 'Tiếp nhận', l_onbReq: 'Yêu cầu xác nhận', l_onbVer: 'Đã xác minh xác nhận', payRow: '{x} trả {a} để thực hiện', toastBlocked: 'Bị chặn', toastApproval: 'Cần duyệt', toastDone: 'Đã xong',
    purpose: 'Nhiệm vụ',
    c_org: 'Acme Ops', c_verified: '✓ Đã xác minh bởi Concordium · chỉ hành động qua gateway này', c_place: 'Hỏi HolmesGPT…', c_send: 'Gửi', c_working: 'HolmesGPT đang xử lý…',
    c_newchat: 'Cuộc trò chuyện mới', c_offline: 'Agent console chưa chạy (bật bằng: sh demo/holmes/holmes.sh --console).',
    c_empty: 'Nhờ HolmesGPT điều tra một sự cố. Mọi việc nó làm đều đi qua gateway ở bên phải.',
    c_sugg: ['Payments đang chậm và lỗi. Hãy điều tra và sửa.', 'Giao cho Payments Watcher theo dõi Payments trong 30 phút.', 'Khởi động lại Customer DB.', 'Kiểm tra lại trạng thái Payments.'],
    c_handed: 'Đã giao cho {x}', c_approve: 'Duyệt bằng ví', c_reject: 'Từ chối', c_calling: 'đang gọi…', c_busy: 'HolmesGPT vẫn đang trả lời tin trước.',
  },
};
const REASON = {
  en: {
    work_order_out_of_scope: 'not part of the permissions it was given', work_order_revoked: 'its permissions were revoked', work_order_suspended_by_customer: 'you stopped it',
    work_order_expired: 'its permissions expired', work_order_not_anchored: 'its permissions are not on Concordium', work_order_missing_or_malformed: 'it has no valid permissions',
    revocation_status_stale: 'the gateway cannot see Concordium right now, so it refuses everything', approval_timeout: 'nobody approved within 5 minutes', rejected_by_approver: 'the engineer rejected it',
    approval_interrupted_by_restart: 'the gateway restarted while waiting', budget_exceeded: 'its payment budget is used up', work_order_has_no_budget: 'it has no payment budget',
    rate_limited: 'too many times in the last hour', agent_key_owner_differs_from_agent_owner: 'it is not the agent it claims to be', replayed_request: 'a replayed request',
    audit_anchor_failed: 'it could not be recorded on Concordium', delegation_scope_wider_than_parent: 'it was handed more than its parent has', delegation_outlives_parent: 'its task lasts longer than its parent\'s permissions',
    delegation_not_allowed: 'its parent may not hand work over', delegation_too_deep: 'too many hand-overs', delegation_bad_signature: 'the hand-over was not signed by its parent',
    delegation_wrong_delegator: 'handed over by an agent without those permissions', delegation_budget_exceeds_parent: 'its budget is larger than its parent\'s',
    payment_invalid: 'the payment was invalid', payment_settle: 'the payment did not go through', presentation_invalid: 'the approval proof was invalid',
    agent_provider_not_attested: 'its owner has not confirmed which organisation operates it',
    bond_missing: 'its provider has not posted a bond for this work order',
    bond_released: 'the bond for this work order has been released',
    bond_expired: 'the bond for this work order has expired',
    bond_exhausted: 'the bond for this work order is used up',
    bond_unverifiable: 'the bond contract could not be read',
  },
  vi: {
    work_order_out_of_scope: 'không nằm trong quyền được giao', work_order_revoked: 'quyền đã bị thu hồi', work_order_suspended_by_customer: 'bạn đã dừng agent này',
    work_order_expired: 'quyền đã hết hạn', work_order_not_anchored: 'quyền chưa được ghi lên Concordium', work_order_missing_or_malformed: 'không có quyền hợp lệ',
    revocation_status_stale: 'gateway tạm không thấy Concordium nên từ chối mọi lệnh', approval_timeout: 'không ai duyệt trong 5 phút', rejected_by_approver: 'người duyệt đã từ chối',
    approval_interrupted_by_restart: 'gateway khởi động lại trong lúc chờ', budget_exceeded: 'đã hết ngân sách thanh toán', work_order_has_no_budget: 'không có ngân sách thanh toán',
    rate_limited: 'quá số lần cho phép trong giờ qua', agent_key_owner_differs_from_agent_owner: 'không phải agent mà nó tự nhận', replayed_request: 'yêu cầu bị gửi lại',
    audit_anchor_failed: 'không ghi được lên Concordium', delegation_scope_wider_than_parent: 'được giao nhiều hơn quyền của agent giao', delegation_outlives_parent: 'nhiệm vụ dài hơn quyền gốc',
    delegation_not_allowed: 'quyền gốc không cho giao lại', delegation_too_deep: 'giao lại quá nhiều tầng', delegation_bad_signature: 'việc giao lại không có chữ ký hợp lệ',
    delegation_wrong_delegator: 'được giao bởi agent không có quyền đó', delegation_budget_exceeds_parent: 'ngân sách lớn hơn của quyền gốc',
    payment_invalid: 'thanh toán không hợp lệ', payment_settle: 'thanh toán không thực hiện được', presentation_invalid: 'bằng chứng duyệt không hợp lệ',
    agent_provider_not_attested: 'chủ agent chưa xác nhận tổ chức nào vận hành nó',
    bond_missing: 'nhà cung cấp chưa đặt cọc cho phiếu giao việc này',
    bond_released: 'cọc của phiếu này đã được trả lại',
    bond_expired: 'cọc của phiếu này đã hết hạn',
    bond_exhausted: 'cọc của phiếu này đã dùng hết',
    bond_unverifiable: 'không đọc được contract cọc',
  },
};
const t = (k, vars = {}) => String(TXT[LANG][k] ?? TXT.en[k] ?? k).replace(/\{(\w+)\}/g, (_, v) => vars[v] ?? '');
const reasonPlain = (r) => { if (!r) return ''; const R = REASON[LANG]; const k = Object.keys(R).find((x) => r === x || r.startsWith(x)); return k ? R[k] : r; };
// Amounts in the smallest unit: CCD and the EUDemo stablecoin both have 6 decimals.
const money = (m, asset) => (Number(m) / 1e6).toLocaleString(LANG === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: 2 }) + ' ' + (asset || 'CCD');
const ccd = (m) => money(m, 'CCD');
// Payment records written before EUDemo support carry amountMicroCcd (always CCD).
const payAmt = (d) => money(d.amount ?? d.amountMicroCcd, d.asset);
const hhmm = (iso) => new Date(iso).toLocaleTimeString(LANG === 'vi' ? 'vi-VN' : [], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const dur = (s) => { const m = Math.max(0, Math.round(s / 60)); const h = Math.floor(m / 60), mm = m % 60; return LANG === 'vi' ? (h ? h + ' giờ ' : '') + mm + ' phút' : (h ? h + ' h ' : '') + mm + ' min'; };

const leftTxt = (x) => (LANG === 'vi' ? 'còn ' + x : x + ' left');
let D = { agents: {}, services: {}, company: 'Company A', customer: 'Customer B' };
const agentName = (id) => (id && D.agents[id] ? D.agents[id].name : id ? 'Agent #' + id : LANG === 'vi' ? 'Một agent' : 'An agent');
const agentOrg = (id) => (id && D.agents[id] && D.agents[id].org) || D.company;
const svcName = (res) => { const s = String(res || '').replace(/^svc:/, ''); return !s ? (LANG === 'vi' ? 'một dịch vụ' : 'a service') : s === '*' ? t('allServices') : D.services[s] || s; };
const initials = (n) => n.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
function phrase(action, resource, params) {
  const p = params || {}, s = svcName(p.service ? 'svc:' + p.service : resource);
  const k = { 'logs.read': 'a_logs', 'service.status': 'a_status', 'service.restart': 'a_restart', 'service.scale': 'a_scale', 'deploy.prod': 'a_deploy', 'data.delete': 'a_delete' }[action];
  return k ? t(k, { s, v: p.version || '', n: p.replicas ?? '' }).trim() : action + ' ' + s;
}
const PERM = { 'logs.read': 'p_logs', 'service.status': 'p_status', 'service.restart': 'p_restart', 'service.scale': 'p_scale', 'deploy.prod': 'p_deploy', 'data.delete': 'p_delete' };

/* ---------- step model (shared by both views) ---------- */
const I = {
  id: '<path d="M12 11v2m-4-1a4 4 0 0 1 8 0v2a8 8 0 0 1-1 4M8 12v1a10 10 0 0 0 1 5M5 9a8 8 0 0 1 14 0m-14 6v-2"/>',
  wo: '<path d="M14 3v4a1 1 0 0 0 1 1h4"/><path d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2z"/><path d="M9 13l2 2 4-4"/>',
  coin: '<circle cx="12" cy="12" r="8"/><path d="M14.5 9.5a2.5 2 0 0 0-2.5-1.5c-1.4 0-2.5.9-2.5 2s1.1 2 2.5 2 2.5.9 2.5 2-1.1 2-2.5 2a2.5 2 0 0 1-2.5-1.5M12 6.5V8m0 8v1.5"/>',
  user: '<circle cx="9" cy="7" r="4"/><path d="M3 21v-2a4 4 0 0 1 4-4h4M15 19l2 2 4-4"/>',
  anchor: '<circle cx="12" cy="5" r="2"/><path d="M12 7v14M5 12H3a9 9 0 0 0 18 0h-2"/>',
  run: '<path d="M5 12l5 5L20 7"/>',
};
const ICONS = [I.id, I.wo, I.coin, I.user, I.anchor, I.run];
const ico = (p) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
function failStep(r) {
  if (!r) return 5;
  if (/^(payment|budget_exceeded|work_order_has_no_budget)/.test(r)) return 2;
  if (/^(work_order|revocation_status|delegation_|rate_limited)/.test(r)) return 1;
  if (/^(approval|rejected_by_approver|presentation_invalid|approver_)/.test(r)) return 3;
  if (r === 'audit_anchor_failed') return 4;
  if (/^(execution_failed|infrastructure_unreachable)/.test(r)) return 5;
  return 0;
}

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
    const first = recs[0], src = req || deny || first;
    const action = (req && req.data.action) || first.data.action || (rev ? 'kill switch' : first.kind);
    const g = { key, at: first.at, seq: first.seq, action, resource: src.data.resource || '', agent: src.data.agent || null, params: (req && req.data.params) || null,
      runtime: src.data.agentRuntime ? src.data.agentRuntime.model : null, chain: req ? req.data.delegationChain : null,
      reason: deny ? deny.data.reason : null, recs, links: [] };
    const acc = f('access');
    if (acc) { g.kind = 'access'; g.acc = acc.data; return g; }
    const onb = f('onboarding');
    if (onb) { g.kind = 'onb'; g.onb = onb.data; g.links.push(['l_onbReq', onb.data.vraTx]); if (onb.data.vaaTx) g.links.push(['l_onbVer', onb.data.vaaTx]); return g; }
    if (rev) { g.kind = 'kill'; g.actor = rev.data.actor || null; const a = anchorFor(rev.seq); if (a) g.links.push(['l_stop', a.txHash]); g.target = rev.data.workOrderHash; return g; }
    if (payReq && !apReq && !allow && !deny) { g.kind = 'payreq'; g.amount = payAmt(payReq.data); return g; }
    g.kind = 'call';
    const lvl2 = LEVEL2.has(action);
    const st = [0, 1, 2, 3, 4, 5].map(() => ({ s: 'off', n: '', na: '' }));
    const set = (i, s, n, na) => (st[i] = { s, n, na: na ?? n });
    const delegator = g.chain && g.chain.length > 1 ? (state.byHash[g.chain[g.chain.length - 1]] || {}).delegator : null;
    if (deny) {
      const k = failStep(deny.data.reason);
      for (let i = 0; i < k; i++) set(i, 'ok', '', '');
      if (!lvl2) { if (k > 2) set(2, 'skip', t('n_notNeeded'), 'not needed'); if (k > 3) set(3, 'skip', t('n_notNeeded'), 'not needed'); }
      set(k, 'bad', reasonPlain(deny.data.reason), deny.data.reason);
      g.status = 'blocked';
    } else {
      if (req) {
        set(0, 'ok', agentName(req.data.agent) + ' · ' + t('n_verified'), 'agent #' + req.data.agent + ' signed');
        set(1, 'ok', delegator ? t('n_delegatedBy') + ' ' + agentName(delegator) : t('n_within'), delegator ? 'delegated by #' + delegator : 'on chain');
      }
      if (lvl2) {
        if (pay) set(2, 'ok', t('n_paid') + ' ' + payAmt(pay.data), payAmt(pay.data) + ' paid');
        else if (apReq || allow) set(2, 'ok', t('n_payReady'), 'payment verified'); else set(2, 'wait', t('n_paying'), 'paying');
        const viaId = ap && /:encidcred:/.test(String((ap.data.approver || {}).credentialId || ''));
        if (ap) { g.approvedVia = viaId ? 'idapp' : 'wallet'; set(3, 'ok', t(viaId ? 'n_approvedIdApp' : 'n_approvedWallet'), viaId ? 'approved · ID App (identity credential)' : 'approved · Browser Wallet (account credential)'); } else if (apReq) set(3, 'wait', t('n_waitingYou'), 'waiting for approval');
      } else { set(2, 'skip', t('n_notNeeded'), 'not needed'); set(3, 'skip', t('n_notNeeded'), 'not needed'); }
      if (allow) {
        const a = anchorFor(allow.seq);
        if (a) set(4, 'ok', t('n_onChain'), 'seq ' + a.seq); else if (lvl2) set(4, 'wait', t('n_recording'), 'anchoring'); else set(4, 'skip', t('n_nextBatch'), 'next batch');
        if (exe) exe.data.ok ? set(5, 'ok', t('n_done'), 'done') : set(5, 'bad', exe.data.error || 'failed'); else set(5, 'wait', t('n_running'), 'running');
        if (a) g.links.push(['l_anchor', a.txHash]);
      }
      g.status = exe ? (exe.data.ok ? 'done' : 'failed') : apReq && !ap ? 'waiting' : 'running';
    }
    if (apReq) g.links.unshift(['l_req', apReq.data.vraTx]);
    if (ap && ap.data.vaaTx) g.links.splice(1, 0, ['l_ver', ap.data.vaaTx]);
    const oc = f('outcome');
    if (oc) { g.outcome = oc.data; if (oc.data.refundTx) g.links.push(['l_refund', oc.data.refundTx]); if (oc.data.bond && oc.data.bond.tx) g.links.push(['l_bond', oc.data.bond.tx]); }
    if (pay) g.links.push(['l_pay', pay.data.txHash]);
    g.steps = st;
    return g;
  }).reverse();
}
const chipFor = (st) => ({ done: '<span class="chip c-ok">' + t('st_done') + '</span>', blocked: '<span class="chip c-bad">' + t('st_blocked') + '</span>',
  waiting: '<span class="chip c-wait">' + t('st_waiting') + '</span>', failed: '<span class="chip c-bad">' + t('st_failed') + '</span>' }[st] || '<span class="chip c-acc">' + t('st_running') + '</span>');

/* ---------- live check ---------- */
let lastLive = null;
function renderLive(g) {
  const labels = audit() ? TXT[LANG].stepsAudit : TXT[LANG].stepsPlain;
  if (!g) { $('#lc').innerHTML = '<p class="label">' + (audit() ? t('liveCheckAudit') : t('liveCheck')) + '</p><div class="lc-empty">' + t('waitingFirst') + '</div>'; return; }
  const fresh = lastLive !== g.key; lastLive = g.key;
  const title = audit()
    ? '<b>' + esc(g.action) + '</b> <span class="muted">' + esc(g.resource) + '</span>'
    : '<span class="who">' + esc(agentName(g.agent)) + '</span> <span class="muted">·</span> ' + esc(phrase(g.action, g.resource, g.params));
  const sub = audit()
    ? (g.agent ? 'agent #' + esc(g.agent) + ' · ' : '') + (g.runtime ? 'via ' + esc(g.runtime) + ' · ' : '') + hhmm(g.at)
    : esc(agentOrg(g.agent)) + ' · ' + hhmm(g.at);
  let html = '<p class="label">' + (audit() ? t('liveCheckAudit') : t('liveCheck')) + '</p><div class="lc-head"><div class="lc-title' + (audit() ? '' : ' plain') + '">' + title + ' ' + chipFor(g.status) + '</div><div class="muted small">' + sub + '</div></div><div class="pipe">';
  g.steps.forEach((s, i) => {
    const delay = fresh ? (i * 0.12) + 's' : '0s', settled = fresh ? '' : ';opacity:1;transform:none';
    if (i) html += '<div class="link ' + (s.s === 'ok' ? 'ok' : s.s === 'bad' ? 'bad' : '') + '" style="animation-delay:' + delay + settled + '"></div>';
    html += '<div class="node s-' + s.s + '" style="animation-delay:' + delay + settled + '"><div class="ring">' + ico(ICONS[i]) + '</div><div class="t">' + esc(labels[i]) + '</div><div class="n">' + esc(audit() ? s.na : s.n) + '</div></div>';
  });
  html += '</div>';
  if (g.status === 'blocked') {
    html += '<div class="lc-reason">' + (audit()
      ? 'Blocked at ' + esc(TXT.en.stepsAudit[failStep(g.reason)].toLowerCase()) + ': <span class="mono">' + esc(g.reason) + '</span>'
      : '<b>' + t('blockedAt') + '</b> — ' + esc(reasonPlain(g.reason))) + '</div>';
  }
  $('#lc').innerHTML = html;
}

/* ---------- agents ---------- */
function renderAgents(state) {
  if (!state.agents.length) { $('#agents').innerHTML = '<div class="muted small">' + t('noAgents') + '</div>'; return; }
  const providerFor = (id) => (state.providers || []).find((p) => p.agents.includes(String(id))) || null;
  $('#onb-link').parentElement.hidden = !(state.providers || []).length;
  $('#agents').innerHTML = state.agents.map((a) => {
    const name = agentName(a.tokenId), lead = a.role === 'lead';
    const pv = providerFor(a.tokenId);
    const pvPlain = pv
      ? (pv.ok
        ? '<a href="/onboarding">' + esc(pv.name) + '</a> · <span style="color:var(--ok)">✓ ' + t(pv.proofs.some((x) => x.kind === 'business') ? 'businessProved' : pv.proofs.length ? 'personConfirmed' : 'ownerConfirmed') + '</span>'
        : '<a href="/onboarding">' + esc(pv.name) + '</a> · <span style="color:var(--bad)">✗ ' + t('notOnboarded') + '</span>')
      : null;
    const pvAudit = pv ? ' · <a target="_blank" rel="noopener" href="https://ccdexplorer.io/testnet/transaction/' + esc(pv.anchorTx) + '">' + (pv.ok ? '✓ ' : '✗ ') + 'MGATE-PROV ↗</a>' : '';
    const head = audit()
      ? '<b>' + (lead ? 'DevOps agent' : 'Sub-agent') + '</b>' + (a.runtime ? '<span class="chip c-acc">' + esc(a.runtime) + '</span>' : '')
      : '<b>' + esc(name) + '</b><span class="chip ' + (lead ? 'c-acc' : 'c-off') + '">' + t(lead ? 'lead' : 'sub') + '</span>';
    const line = audit()
      ? (a.calls ? '✓ verified on chain · ' + a.calls + ' calls' : 'registered') + ' · <span class="mono">' + short(a.keyAddress, 6) + esc(a.keyAddress.slice(-4)) + '</span> · <a target="_blank" rel="noopener" href="' + REG + esc(a.tokenId) + '?network=testnet">registry ↗</a>' + pvAudit
      : (pvPlain || esc(agentOrg(a.tokenId))) + ' · <span style="color:var(--ok)">✓ ' + t('verified') + '</span>' + (a.calls ? ' · ' + a.calls + ' ' + t('actions') : '');
    const tr = (state.trackRecord || {})[a.tokenId];
    const trLine = tr ? '<div class="muted small" title="' + esc(audit() ? 'from the audit log; every record is anchored on chain' : '') + '">' +
      esc(t((tr.healthy + tr.unhealthy) ? 'tr' : 'trNoOutcome', { n: tr.actions, r: tr.refused, ap: tr.approved, h: tr.healthy, o: tr.healthy + tr.unhealthy })) + '</div>' : '';
    const br = state.bondContract ? (state.bondRecords || {})[a.tokenId] : null;
    const bondLine = !state.bondContract ? '' : '<div class="muted small" title="' + esc('bond contract ' + state.bondContract + ' · view_agent') + '">🔒 ' + (br && br.bonds
      ? esc(t('bondRec', { b: br.bonds, c: br.customers, h: br.healthy, o: br.actions, s: ccd(br.slashedMicroCcd) }))
      : esc(t('bondNone'))) + '</div>';
    return '<div class="agent"><div class="av ' + (lead ? 'lead' : 'sub') + '">' + (audit() ? esc(a.tokenId) : esc(initials(name))) + '</div><div style="min-width:0;flex:1"><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">' + head + '</div><div class="muted small">' + line + '</div>' + trLine + bondLine + '</div></div>';
  }).join('');
}

/* ---------- permissions (work orders and delegations) ---------- */
function ringSvg(frac, color, size) {
  const r = size / 2 - 4, c = 2 * Math.PI * r;
  return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" aria-hidden="true"><circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="var(--line2)" stroke-width="5"/><circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="5" stroke-linecap="round" stroke-dasharray="' + (Math.max(0.001, Math.min(1, frac)) * c).toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 ' + size / 2 + ' ' + size / 2 + ')"/></svg>';
}
function statusChip(w) {
  if (w.chainStatus === 'stopped' && !w.stoppedVia) return '<span class="chip c-bad">' + (audit() ? 'stopped by you' : t('s_stoppedYou')) + '</span>';
  if (w.stoppedVia) return '<span class="chip c-bad">' + (audit() ? 'stopped via parent' : t('s_stoppedParent')) + '</span>';
  if (w.chainStatus === 'revoked') return '<span class="chip c-bad">' + (audit() ? 'revoked on chain' : t('s_revoked')) + '</span>';
  if (w.chainStatus === 'expired') return '<span class="chip c-off">' + (audit() ? 'expired' : t('s_expired')) + '</span>';
  if (w.chainStatus === 'active') return '<span class="chip c-ok">' + (audit() ? 'active' : t('s_active')) + '</span>';
  return '<span class="chip c-wait">' + esc(w.chainStatus) + '</span>';
}
function woCard(w, kids) {
  const left = w.expiresAt * 1000 - Date.now(), isDl = w.kind === 'delegation', live = w.chainStatus === 'active' && !w.stoppedVia;
  const b = w.budget, frac = b ? Number(b.spent) / Number(b.max) : 0;
  const from = isDl ? agentName(w.delegator) : (D.company || 'Company A'), to = agentName(w.agent);
  let h = '<div class="wo-top">' + (audit() ? '<span class="wo-id">' + esc(w.id) + '</span>' : '<span class="wo-title">' + esc(from) + ' <span class="muted">→</span> ' + esc(to) + '</span>') + statusChip(w) + '</div>';
  h += '<div class="muted small" style="margin-top:3px">' + (audit()
    ? (isDl ? 'agent #' + esc(w.delegator) + ' → agent #' + esc(w.agent) : 'company A → agent #' + esc(w.agent)) + ' · ' + (left > 0 ? dur(left / 1000) + ' left' : 'expired')
    : (left > 0 ? leftTxt(dur(left / 1000)) : t('expired'))) + '</div>';
  if (isDl && w.purpose) h += '<div class="purpose">' + (audit() ? '' : '<span class="muted">' + t('purpose') + ': </span>') + '“' + esc(w.purpose) + '”</div>';
  if (b) h += '<div class="budget">' + ringSvg(frac, 'var(--acc)', 48) + '<div><div style="font-weight:600">' + (audit() ? money(b.spent, b.asset) + ' of ' + money(b.max, b.asset) : t('spent', { a: money(b.spent, b.asset), b: money(b.max, b.asset) })) + '</div><div class="muted small">' + (audit() ? 'x402 budget used' : t('budget')) + '</div></div></div>';
  if (audit()) {
    h += '<div class="scope">' + w.actions.map((a) => '<span class="chip ' + (a.approval === 'required' ? 'c-wait' : 'c-off') + '">' + esc(a.action) + ' ' + esc(a.resources.map((r) => r.replace(/^svc:/, '')).join(', ')) + (a.maxPerHour ? ' · ' + a.maxPerHour + '/h' : '') + (a.approval === 'required' ? ' · approval' : '') + '</span>').join('') + '</div>';
    if (!isDl && w.maxDepth) h += '<div class="muted small" style="margin-top:8px">May delegate to sub-agents (' + w.maxDepth + ' level)</div>';
  } else {
    h += '<ul class="perms">' + w.actions.map((a) => '<li><span class="pv">' + t(PERM[a.action] || a.action) + '</span><span class="muted"> · ' + esc(a.resources.map(svcName).join(', ')) + (a.maxPerHour ? ' · ' + t('perHour', { n: a.maxPerHour }) : '') + '</span>' + (a.approval === 'required' ? ' <span class="chip c-wait">' + t('needsApproval') + '</span>' : '') + '</li>').join('') + '</ul>';
    if (!isDl && w.maxDepth) h += '<div class="muted small" style="margin-top:8px">↳ ' + t('canDelegate') + '</div>';
  }
  if (live && can('agents.stop')) h += '<button class="btn" data-stop="' + esc(w.hash) + '" data-who="' + esc(audit() ? (isDl ? 'sub-agent #' : 'agent #') + w.agent : to) + '" data-kids="' + kids.length + '">' + (audit() ? (isDl ? 'Stop this sub-agent' : 'Stop this agent') : t('stopAgent', { x: to })) + '</button>';
  return h;
}
function renderWos(state) {
  const roots = state.workOrders.filter((w) => w.kind !== 'delegation');
  const kidsOf = (h) => state.workOrders.filter((w) => w.kind === 'delegation' && w.parent === h);
  const tree = (w) => { const k = kidsOf(w.hash); return woCard(w, k) + k.map((c) => '<div class="child' + (c.chainStatus !== 'active' || c.stoppedVia ? ' stopped' : '') + '">' + tree(c) + '</div>').join(''); };
  roots.sort((a, b) => (a.chainStatus === 'active' ? -1 : 1) - (b.chainStatus === 'active' ? -1 : 1) || b.expiresAt - a.expiresAt);
  $('#wos').innerHTML = roots.length ? roots.slice(0, 3).map((w) => '<section class="card">' + tree(w) + '</section>').join('') : '<div class="card muted small">' + t('noWo') + '</div>';
}

/* ---------- pending approvals ---------- */
let tick;
function renderPending(state) {
  clearInterval(tick);
  if (!state.pendingApprovals.length) { $('#pending').innerHTML = ''; return; }
  const draw = () => {
    $('#pending').innerHTML = state.pendingApprovals.map((p) => {
      const total = Math.max(1, p.expiresAt * 1000 - p.createdAt), left = Math.max(0, p.expiresAt * 1000 - Date.now());
      const mmss = Math.floor(left / 60000) + ':' + String(Math.floor(left / 1000) % 60).padStart(2, '0');
      const what = audit()
        ? '<span class="mono">' + esc(p.action) + '</span> on ' + esc(p.resource) + ' (' + esc(Object.entries(p.params || {}).map(([k, v]) => k + ' ' + v).join(', ')) + ') · agent #' + esc(p.agent)
        : '<b>' + esc(agentName(p.agent)) + '</b> · ' + esc(phrase(p.action, p.resource, p.params));
      return '<section class="card appr"><div class="appr-row">' + ringSvg(left / total, 'var(--wait)', 56) + '<div style="min-width:0"><div style="font-weight:600;font-size:15px">' + t('waitTitle') + '</div><div class="small" style="margin-top:2px">' + what + '</div><div class="small" style="color:var(--wait);margin-top:2px">' + mmss + ' ' + t('left') + (p.vraTx ? ' · ' + t('reqRecorded') + ' ' + txl(p.vraTx) : '') + '</div></div></div>' + (can('approvals.decide') ? '<a class="btn primary" style="display:block;text-align:center;text-decoration:none" target="_blank" rel="noopener" href="/approvals/' + esc(p.id) + '?lang=' + LANG + '">' + t('approveBtn') + '</a>' : '<div class="small muted" style="margin-top:10px">' + esc(ax('waitEngineer')) + '</div>') + '</section>';
    }).join('');
  };
  draw(); tick = setInterval(draw, 1000);
}

/* ---------- activity ---------- */
const open = new Set();
function renderFeed(gs, state) {
  const TEAM = new Set(['user_created', 'role_changed', 'user_disabled', 'user_enabled', 'password_reset', 'id_linked', 'id_unlinked']);
  const list = audit() ? gs : gs.filter((g) => g.kind !== 'payreq' && (g.kind !== 'access' || TEAM.has(g.acc.event)));
  if (!list.length) { $('#feed').innerHTML = '<div class="empty">' + t('noActivity') + '</div>'; return; }
  $('#feed').innerHTML = list.slice(0, 60).map((g) => {
    let chip, body;
    if (g.kind === 'kill') {
      const target = state.byHash[g.target];
      chip = '<span class="chip c-bad">' + t('st_stopped') + '</span>';
      body = audit() ? '<b>kill switch</b> <span>work order ' + short(g.target, 10) + (g.actor ? ' · by ' + esc(g.actor) : '') + '</span>' : '<b class="sent">' + esc(t('killRow', { c: D.customer || 'Customer B', x: target ? agentName(target.agent) : '?' })) + '</b>' + (g.actor ? ' <span class="sentv">· ' + esc(ax('byWhom', { a: g.actor })) + '</span>' : '');
    } else if (g.kind === 'onb') {
      const o = g.onb, v = o.credentialType === 'identity' ? t('viaIdApp') : t('viaWallet');
      chip = '<span class="chip c-ok">' + t('st_onb') + '</span>';
      body = audit()
        ? '<b>onboarding</b> <span>provider ' + esc(o.provider || '') + ' · ' + short(String(o.providerHash || ''), 10) + ' · ' + esc(o.kind) + ' · ' + esc(o.credentialType) + ' credential</span>'
        : '<b class="sent">' + esc(t('onbRow', { p: o.provider || '?' })) + '</b> <span class="sentv">' + esc(o.kind === 'business' ? t('onbBiz', { n: o.legalName || '' }) : t('onbBy', { v })) + '</span>';
    } else if (g.kind === 'access') {
      const a = g.acc, bad = /failed|locked|forbidden/.test(a.event);
      chip = '<span class="chip ' + (bad ? 'c-bad' : 'c-acc') + '">' + esc(ax('accessChip')) + '</span>';
      body = audit()
        ? '<b>access</b> <span>' + esc(a.event) + (a.actor ? ' · ' + esc(a.actor) : '') + (a.target ? ' → ' + esc(a.target) : '') + (a.detail ? ' · ' + esc(Object.entries(a.detail).map(([k, v]) => k + ' ' + v).join(', ')) : '') + (a.ip ? ' · ' + esc(a.ip) : '') + '</span>'
        : '<b class="sent">' + esc(ax('ev_' + a.event, { a: a.actor || '?', t: a.target || '?', r: ax((a.detail && (a.detail.to || a.detail.role)) || '') })) + '</b>';
    } else if (g.kind === 'payreq') {
      chip = '<span class="chip c-acc">x402</span>';
      body = '<b>' + esc(g.action) + '</b> <span>payment of ' + esc(g.amount) + ' asked · the agent pays and retries</span>';
    } else {
      chip = chipFor(g.status);
      body = audit()
        ? '<b>' + esc(g.action) + '</b> <span>' + (g.resource ? esc(g.resource.replace(/^svc:/, '')) + ' · ' : '') + (g.agent ? '#' + esc(g.agent) : '') + (g.runtime ? ' ' + esc(g.runtime) : '') + '</span>'
        : '<b class="sent">' + esc(agentName(g.agent)) + '</b> <span class="sentv">' + esc(phrase(g.action, g.resource, g.params)) + '</span>';
      if (g.outcome) {
        const o = g.outcome, amt = (o.stakeAmount ?? o.stakeMicroCcd) ? money(o.stakeAmount ?? o.stakeMicroCcd, o.stakeAsset) : '';
        let stakeTxt = o.stake === 'returned' ? t('ocReturned', { a: amt }) : o.stake === 'kept' || o.stake === 'refund_failed' ? t('ocKept', { a: amt, c: D.customer || 'Customer B' }) : '';
        if (o.bond) stakeTxt = !o.bond.tx ? t('ocBondErr') : o.bond.slashedMicroCcd && o.bond.slashedMicroCcd !== '0'
          ? t('ocBondPaid', { a: ccd(o.bond.slashedMicroCcd), c: D.customer || 'Customer B' }) : t('ocBondKept', { left: ccd(o.bond.remainingMicroCcd) });
        body += '<div class="small" style="margin-top:4px;color:' + (o.healthy ? 'var(--ok)' : 'var(--bad)') + '">' + (o.healthy ? '✓ ' : '✗ ') +
          (audit() ? 'outcome ' + (o.healthy ? 'healthy' : 'unhealthy') + ' · version ' + esc(o.observed && o.observed.version || '?') + ' · ready ' + esc(o.observed && o.observed.ready || '?') + (o.bond ? ' · bond #' + esc(o.bond.id) + (o.bond.tx ? ' paid ' + esc(ccd(o.bond.slashedMicroCcd)) + ', left ' + esc(ccd(o.bond.remainingMicroCcd)) : ' NOT recorded') : ' · stake ' + esc(o.stake))
            : esc(t(o.healthy ? 'ocOk' : 'ocBad')) + (stakeTxt ? ' · ' + esc(stakeTxt) : '')) + '</div>';
      }
      body += '<div class="dots">' + g.steps.map((s) => '<span class="d ' + s.s + '" title="' + esc(audit() ? s.na : s.n) + '"></span>').join('') + (g.status === 'blocked' ? '<span class="why">' + esc(audit() ? g.reason : reasonPlain(g.reason)) + '</span>' : '') + '</div>';
    }
    let det = '';
    if (open.has(g.key)) {
      const rows = [];
      if (audit()) {
        if (g.reason) rows.push(['reason', '<span class="mono">' + esc(g.reason) + '</span>']);
        if (g.approvedVia) rows.push(['approved with', g.approvedVia === 'idapp' ? 'Concordium ID App · identity credential' : 'Browser Wallet · account credential']);
        if (g.chain && g.chain.length > 1) rows.push(['delegation chain', g.chain.map((h) => '<span class="mono">' + short(h, 10) + '</span>').join(' → ')]);
        g.links.forEach(([k, h]) => h && rows.push([TXT.en[k], txl(h, h.slice(0, 16) + '…')]));
        rows.push(['audit records', 'seq ' + g.recs.map((r) => r.seq).join(', ')]);
      } else {
        if (g.reason) rows.push([t('why'), esc(reasonPlain(g.reason))]);
        if (g.chain && g.chain.length > 1) rows.push([t('n_delegatedBy'), esc(agentName((state.byHash[g.chain[g.chain.length - 1]] || {}).delegator))]);
        if (g.approvedVia) rows.push([t('approvedWith'), esc(t(g.approvedVia === 'idapp' ? 'viaIdApp' : 'viaWallet'))]);
        g.links.forEach(([k, h]) => h && rows.push([t(k), txl(h, 'CCDExplorer')]));
      }
      det = '<div class="det">' + (audit() ? '' : '<span class="k" style="grid-column:1/-1;color:var(--fg);font-weight:600">' + t('proof') + '</span>') + rows.map(([k, v]) => '<span class="k">' + esc(k) + '</span><span class="v">' + v + '</span>').join('') + '</div>';
    }
    const proofHint = !audit() && g.links.length && !open.has(g.key) ? '<span class="proof">⛓ ' + t('proof') + '</span>' : '';
    return '<div class="row" data-k="' + esc(g.key) + '"><span class="tm">' + hhmm(g.at).slice(0, 8) + '</span><div class="what">' + body + proofHint + '</div>' + chip + det + '</div>';
  }).join('');
}

/* ---------- page ---------- */
function toast(text, kind) { const el = document.createElement('div'); el.className = 'toast ' + (kind || ''); el.innerHTML = text; $('#toasts').appendChild(el); setTimeout(() => el.remove(), 6000); }
let S = null;
function render(state) {
  S = state;
  state.byHash = Object.fromEntries(state.workOrders.map((w) => [w.hash, w]));
  D = Object.assign({ agents: {}, services: {}, company: 'Company A', customer: 'Customer B' }, state.display || {});
  document.documentElement.lang = LANG;
  document.querySelectorAll('[data-t]').forEach((el) => (el.textContent = t(el.dataset.t)));
  document.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === VIEW));
  document.querySelectorAll('[data-lang]').forEach((b) => b.classList.toggle('on', b.dataset.lang === LANG));
  $('#aud').textContent = audit() ? state.audience : t('gatewayOf') + ' ' + (D.customer || state.audience);
  $('#height').textContent = state.chain ? t('block') + ' ' + Number(state.chain.lastHeight).toLocaleString() : t('noChain');
  $('#anchor').innerHTML = state.lastAnchor ? (audit() ? t('anchoredSeq') + ' ' + state.lastAnchor.seq : '⛓ ' + t('recorded')) + ' ' + txl(state.lastAnchor.txHash, '') : t('noAnchor');
  $('#livetxt').textContent = $('#live').classList.contains('on') ? t('live') : t('reconnecting');
  const er = state.errors; $('#errs').style.display = er ? '' : 'none';
  if (er) { $('#errs').textContent = '⚠ ' + er.count; $('#errs').title = 'Error log · last: ' + er.last.source + ' — ' + er.last.message; }
  const gs = groups(state);
  renderLive(gs.find((g) => g.kind === 'call'));
  renderAgents(state); renderWos(state); renderPending(state); renderFeed(gs, state);
  if (!can('providers.onboard')) $('#onb-link').parentElement.hidden = true;
  renderMe();
  if (typeof renderConsole === 'function') renderConsole();
}
function applyAccess() {
  if (!can('audit.read')) { document.querySelectorAll('[data-view="audit"]').forEach((b) => (b.hidden = true)); if (VIEW === 'audit') VIEW = 'overview'; }
}
async function refresh() { try { render(await (await fetch('/dashboard/state')).json()); } catch (e) { console.error(e); report('refresh', e.message || e, { stack: e.stack }); } }
let timer; const soon = () => { clearTimeout(timer); timer = setTimeout(refresh, 200); };
document.addEventListener('click', (e) => {
  const v = e.target.closest('[data-view]'), l = e.target.closest('[data-lang]');
  if (v) { VIEW = v.dataset.view; store.set('mg-view', VIEW); lastLive = null; if (S) render(S); return; }
  if (l) { LANG = l.dataset.lang; store.set('mg-lang', LANG); lastLive = null; if (S) render(S); return; }
  const row = e.target.closest('.row[data-k]');
  if (row && !e.target.closest('a')) { const k = row.dataset.k; open.has(k) ? open.delete(k) : open.add(k); if (S) renderFeed(groups(S), S); return; }
  const b = e.target.closest('button[data-stop]'); if (!b) return;
  const who = b.dataset.who, kids = Number(b.dataset.kids);
  $('#modal').innerHTML = '<div class="overlay"><div class="card modal" role="dialog" aria-modal="true"><h3><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--bad)" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12h8"/></svg>' + esc(t('stopTitle', { x: who })) + '</h3><div class="muted">' + esc(t('stopBody', { x: who, kids: kids ? t('stopKids') : '' })) + '</div><div class="acts"><button class="btn ghost" id="m-cancel">' + t('cancel') + '</button><button class="btn danger" id="m-ok">' + t('stopNow') + '</button></div></div></div>';
  $('#m-cancel').onclick = () => ($('#modal').innerHTML = '');
  $('#m-ok').onclick = async () => {
    $('#m-ok').textContent = t('stopping'); $('#m-ok').disabled = true;
    const r = await (await fetch('/dashboard/suspend', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ workOrderHash: b.dataset.stop }) })).json();
    $('#modal').innerHTML = '';
    toast(r.ok ? esc(t('stopped', { x: who })) + (r.anchorTx ? ' · ' + txl(r.anchorTx, 'CCDExplorer') : '') : t('couldNot') + esc(r.error), r.ok ? 'bad' : '');
    refresh();
  };
});
$('#theme').onclick = () => {
  const cur = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  document.documentElement.dataset.theme = cur === 'light' ? 'dark' : 'light'; store.set('mg-theme', document.documentElement.dataset.theme);
};
{ const th = qs.get('theme') || store.get('mg-theme'); if (th) document.documentElement.dataset.theme = th; }
const es = new EventSource('/dashboard/events');
es.onopen = () => { $('#live').classList.add('on'); $('#livetxt').textContent = t('live'); };
es.onerror = () => { $('#live').classList.remove('on'); $('#livetxt').textContent = t('reconnecting'); };
es.onmessage = (m) => {
  soon();
  try {
    const e = JSON.parse(m.data); if (e.type !== 'audit') return;
    const r = e.record, d = r.data || {};
    if (r.kind === 'decision' && d.decision === 'deny') toast('<b>' + t('toastBlocked') + '</b> · ' + esc(audit() ? (d.action || '') + ': ' + d.reason : agentName(d.agent) + ' — ' + reasonPlain(d.reason)), 'bad');
    if (r.kind === 'approval_requested') toast('<b>' + t('toastApproval') + '</b>', 'wait');
    if (r.kind === 'outcome') toast('<b>' + t('outcome') + '</b> · ' + esc(t(r.data.healthy ? 'ocOk' : 'ocBad')), r.data.healthy ? 'ok' : 'bad');
    if (r.kind === 'execution' && d.ok) toast(t('toastDone'), 'ok');
  } catch {}
};
meReady.finally(() => { applyAccess(); refresh(); setInterval(refresh, 15000); maybeGuide(); });

/* ---------- agent console (HolmesGPT through the gateway) ---------- */
const TOOL_ACTION = { logs_read: 'logs.read', service_status: 'service.status', service_restart: 'service.restart', service_scale: 'service.scale', deploy_prod: 'deploy.prod', data_delete: 'data.delete' };
let chat = [], busy = false, consoleOn = false;
const md = (x) => {
  const inline = (l) => esc(l).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\x60([^\x60]+)\x60/g, '<code>$1</code>');
  let html = '', list = null, para = [];
  const flushP = () => { if (para.length) { html += '<p>' + para.join('<br>') + '</p>'; para = []; } };
  const flushL = () => { if (list) { html += '<ul>' + list.join('') + '</ul>'; list = null; } };
  for (const raw of String(x).split('\n')) {
    const m = raw.match(/^\s*(?:[-*]|\d+\.)\s+(.*)$/);
    if (m) { flushP(); (list = list || []).push('<li>' + inline(m[1]) + '</li>'); }
    else if (!raw.trim()) { flushP(); flushL(); }
    else { flushL(); para.push(inline(raw.replace(/^#+\s*/, ''))); }
  }
  flushP(); flushL();
  return html;
};
function toolOutcome(item) {
  if (item.status === 'running') return { st: 'running' };
  let out = null; try { out = JSON.parse(item.data || ''); } catch {}
  if (out && out.status === 'denied') return { st: 'blocked', reason: out.reason };
  if (out && out.status === 'ok') return { st: 'done', out };
  if (out && out.status === 'delegated') return { st: 'delegated', out };
  if (out && out.status) return { st: out.status === 'approval_required' ? 'waiting' : 'blocked', reason: out.reason };
  return { st: item.status === 'success' ? 'done' : 'blocked', reason: item.error || '' };
}
function matchGroup(item, action) {
  if (!S) return null;
  const gs = groups(S).filter((g) => g.kind === 'call' && g.action === action);
  if (item.startedAt) return gs.slice().reverse().find((g) => Date.parse(g.at) >= item.startedAt - 3000) || null;
  return gs[0] || null;
}
function renderTool(item) {
  const action = TOOL_ACTION[item.name];
  const o = toolOutcome(item);
  if (item.name === 'delegate_task') {
    const who = o.out ? agentName(o.out.agent) : 'Payments Watcher';
    const scope = o.out && o.out.scope ? o.out.scope.actions.map((a) => t(PERM[a.action] || a.action) + ' ' + a.resources.map(svcName).join(', ') + (a.maxPerHour ? ' (' + t('perHour', { n: a.maxPerHour }) + ')' : '')).join(' · ') : '';
    const cls = o.st === 'delegated' ? 'ok' : o.st === 'running' ? '' : 'bad';
    return '<div class="t-card ' + cls + '"><div class="tt">↳ ' + esc(o.st === 'running' ? t('c_calling') : o.st === 'delegated' ? t('c_handed', { x: who }) : (reasonPlain(o.reason) || 'delegation refused')) + '</div>' + (scope ? '<div class="small muted" style="margin-top:4px">' + esc(scope) + '</div>' : '') + '</div>';
  }
  if (!action) return '<div class="t-line"><span class="d ' + (o.st === 'done' ? 'ok' : o.st === 'running' ? 'wait' : 'bad') + '"></span><span class="mono">' + esc(item.name) + '</span></div>';
  const params = item.params && Object.keys(item.params).length ? item.params : null;
  const g = LEVEL2.has(action) ? matchGroup(item, action) : null;
  const text = phrase(action, params && params.service ? 'svc:' + params.service : (g && g.resource) || '', params || (g && g.params) || null);
  if (!LEVEL2.has(action)) {
    const chip = o.st === 'running' ? '<span class="chip c-acc">' + t('st_running') + '</span>' : o.st === 'done' ? '<span class="chip c-ok">' + t('st_done') + '</span>' : '<span class="chip c-bad">' + t('st_blocked') + '</span>';
    return '<div class="t-line"><span class="d ' + (o.st === 'done' ? 'ok' : o.st === 'running' ? 'wait' : 'bad') + '"></span><span>' + esc(o.st === 'running' && !params ? action : text) + '</span><span class="sp"></span>' + chip + '</div>' + (o.st === 'blocked' ? '<div class="small" style="color:var(--bad);margin:-4px 0 0 10px">' + esc(reasonPlain(o.reason)) + '</div>' : '');
  }
  const steps = g ? g.steps : [0, 1, 2, 3, 4, 5].map(() => ({ s: 'off', n: '' }));
  const status = o.st !== 'running' ? (o.st === 'done' ? 'done' : 'blocked') : (g ? g.status : 'running');
  const cls = status === 'done' ? 'ok' : status === 'blocked' || status === 'failed' ? 'bad' : status === 'waiting' ? 'wait' : '';
  const pend = status === 'waiting' && S ? S.pendingApprovals.find((p) => p.action === action) : null;
  const labels = TXT[LANG].stepsPlain;
  let h = '<div class="t-card ' + cls + '"><div class="tt"><span>' + esc(text || action) + '</span><span class="sp" style="flex:1"></span>' + chipFor(status) + '</div>';
  h += '<div class="mini">' + steps.map((st, i) => '<div><span class="d ' + st.s + '"></span><span>' + esc(labels[i]) + '</span></div>').join('') + '</div>';
  const reason = o.st === 'blocked' ? o.reason : g && g.status === 'blocked' ? g.reason : null;
  if (reason) h += '<div class="small" style="color:var(--bad);margin-top:6px">' + esc(reasonPlain(reason)) + '</div>';
  if (pend) {
    const left = Math.max(0, pend.expiresAt * 1000 - Date.now());
    h += '<div class="acts2"><a class="btn primary" target="_blank" rel="noopener" href="/approvals/' + esc(pend.id) + '?lang=' + LANG + '">' + t('c_approve') + ' · ' + Math.floor(left / 60000) + ':' + String(Math.floor(left / 1000) % 60).padStart(2, '0') + '</a><button class="btn" data-reject="' + esc(pend.id) + '">' + t('c_reject') + '</button></div>';
  }
  return h + '</div>';
}
function renderConsole() {
  if (!consoleOn) return;
  const box = $('#c-msgs'), atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
  $('#c-org').textContent = '· ' + (D.agents['1505'] && D.agents['1505'].org || t('c_org'));
  $('#c-sub').textContent = t('c_verified');
  $('#c-text').placeholder = t('c_place'); $('#c-send').textContent = t('c_send'); $('#c-reset').title = t('c_newchat');
  $('#c-sugg').innerHTML = TXT[LANG].c_sugg.map((q) => '<button data-sugg="' + esc(q) + '">' + esc(q) + '</button>').join('');
  let h = chat.length ? '' : '<div class="muted small">' + t('c_empty') + '</div>';
  for (const it of chat) {
    if (it.role === 'user') h += '<div class="m-user">' + esc(it.content) + '</div>';
    else if (it.role === 'assistant') h += '<div class="m-ai' + (it.interim ? ' interim' : '') + '">' + md(it.content) + '</div>';
    else if (it.role === 'tool' && it.name !== 'TodoWrite') h += renderTool(it);
    else if (it.role === 'error') h += '<div class="small" style="color:var(--bad)">' + esc(it.content) + '</div>';
  }
  if (busy) h += '<div class="busy"><i></i><i></i><i></i> ' + t('c_working') + '</div>';
  box.innerHTML = h;
  $('#c-send').disabled = busy;
  if (atBottom) box.scrollTop = box.scrollHeight;
}
async function sendChat(text) {
  text = String(text || '').trim();
  if (!text || busy) return;
  busy = true; chat.push({ role: 'user', content: text }); $('#c-text').value = ''; renderConsole();
  $('#c-msgs').scrollTop = $('#c-msgs').scrollHeight;
  try {
    const r = await fetch('/agent/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: text }) });
    if (!r.ok || !r.body) { const e = await r.json().catch(() => ({})); chat.push({ role: 'error', content: e.error || t('c_offline') }); report('agent', e.error || 'chat request failed (' + r.status + ')', { where: '/agent/chat' }); return; }
    const reader = r.body.getReader(), dec = new TextDecoder(); let buf = '';
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const block = buf.slice(0, i); buf = buf.slice(i + 2);
        const ev = (block.match(/^event: (.*)$/m) || [])[1], data = JSON.parse((block.match(/^data: (.*)$/m) || [, '{}'])[1]);
        if (ev === 'tool_start') chat.push(Object.assign(data, { startedAt: Date.now() }));
        else if (ev === 'tool_result') { const it = chat.find((x) => x.role === 'tool' && x.id === data.id); it ? Object.assign(it, data) : chat.push(data); }
        else if (ev === 'ai_message') chat.push({ role: 'assistant', content: data.content, interim: true });
        else if (ev === 'answer') chat.push({ role: 'assistant', content: data.content });
        else if (ev === 'error') { chat.push({ role: 'error', content: data.message }); report('agent', data.message, { where: 'agent console stream' }); }
        renderConsole();
      }
    }
  } catch (e) { chat.push({ role: 'error', content: String(e.message || e) }); report('agent', e.message || e, { where: 'agent console', stack: e.stack }); }
  finally { busy = false; renderConsole(); refresh(); }
}
async function initConsole() {
  try {
    const h = await (await fetch('/agent/health')).json();
    if (!h.ok) return;
    consoleOn = true; document.body.classList.add('with-console');
    const hist = await (await fetch('/agent/history')).json();
    chat = (hist.items || []).filter((x) => !x.interim || true); busy = !!hist.busy;
    renderConsole(); $('#c-msgs').scrollTop = $('#c-msgs').scrollHeight;
  } catch {}
}
$('#c-send').onclick = () => sendChat($('#c-text').value);
$('#c-text').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChat($('#c-text').value); } });
$('#c-reset').onclick = async () => { if (busy) return; await fetch('/agent/reset', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); chat = []; renderConsole(); };
document.addEventListener('click', async (e) => {
  const sg = e.target.closest('[data-sugg]'); if (sg) { if (busy) { toast(t('c_busy'), 'wait'); return; } sendChat(sg.dataset.sugg); return; }
  const rj = e.target.closest('[data-reject]'); if (rj) { await fetch('/approvals/' + rj.dataset.reject + '/reject', { method: 'POST' }); refresh(); }
});
setInterval(() => { if (consoleOn && chat.some((x) => x.role === 'tool' && x.status === 'running')) renderConsole(); }, 1000);
/* ---------- access UI: user menu, team & roles (owner), role guide, password ---------- */
const AX = {
  en: { owner: 'Owner', approver: 'Approver', developer: 'Developer', auditor: 'Auditor', viewer: 'Viewer',
    guide: 'Guide for my role', team: 'Team & access', password: 'Change password', signout: 'Sign out', signedAs: 'Signed in as',
    waitEngineer: 'Waiting for the engineer named in the work order to approve with Concordium ID.',
    yourRole: 'Your role: {r}', youCan: 'What you can do here', close: 'Close',
    p: { 'dashboard.view': 'See agents, permissions and activity live', 'audit.read': 'Open the technical audit view', 'errors.read': 'Read the gateway error log',
      'agents.stop': 'Stop an agent at once (kill switch, recorded on chain)', 'console.use': 'Talk to the agent in the Agent console', 'approvals.decide': 'Open and decide approval requests',
      'providers.onboard': 'Confirm which company operates the agents', 'users.manage': 'Add people, change roles, reset passwords' },
    glossary: 'The words on this page', g: [['Agent', 'An AI that works on your systems for a provider. Every agent here is registered on Concordium.'],
      ['Permission (work order)', 'What the provider allowed its agent to do, for how long, and what needs approval. Anchored on chain, can be revoked.'],
      ['Approval', 'Risky actions wait until the named engineer approves them with Concordium ID.'],
      ['Bond', 'Money the provider puts at stake. A failed deploy pays part of it to you.'],
      ['Activity', 'Every request and decision, in order. Each is recorded and anchored on Concordium.'],
      ['Stop', 'The kill switch. Every further action by that agent is refused at once.']],
    users: 'People with access', add: 'Add a person', username: 'Username', name: 'Name', role: 'Role', status: 'Status', last: 'Last sign-in', never: 'never',
    active: 'active', disabled: 'disabled', reset: 'Reset password', disable: 'Disable', enable: 'Enable', create: 'Add',
    tempPass: 'One-time password for {u} (shown once, they must change it at sign-in):', copy: 'Copy', saved: 'Saved', you: 'you',
    cur: 'Current password', nw: 'New password (10+ characters)', save: 'Save', pwChanged: 'Password changed', matrix: 'Roles at a glance',
    linkId: 'Link Concordium ID (sign in with the ID App)', idLinked: 'Concordium ID linked', unlink: 'unlink', unlinkId: 'Unlink ID', idLinkedToast: 'Concordium ID linked: you can now sign in with the ID App', idUnlinked: 'Concordium ID unlinked', idUnavailable: 'Concordium ID is not available on this gateway', idLinkedTip: 'Can sign in with the Concordium ID App',
    ev_id_linked: '{a} linked a Concordium ID', ev_id_unlinked: '{a} unlinked the Concordium ID of {t}',
    accessChip: 'Access', byWhom: 'by {a}', ev_login: '{a} signed in', ev_logout: '{a} signed out', ev_login_failed: 'Failed sign-in for {t}', ev_login_locked: 'Sign-in locked for {t}', ev_forbidden: '{a} was refused an action outside their role',
    ev_user_created: '{a} added {t} as {r}', ev_role_changed: '{a} made {t} {r}', ev_user_disabled: '{a} disabled {t}', ev_user_enabled: '{a} enabled {t}', ev_password_reset: '{a} reset the password of {t}', ev_password_changed: '{a} changed their password', ev_approval_rejected: '{a} rejected an approval request' },
  vi: { owner: 'Chủ sở hữu', approver: 'Người duyệt', developer: 'Lập trình viên', auditor: 'Kiểm toán', viewer: 'Người xem',
    guide: 'Hướng dẫn cho vai trò của tôi', team: 'Đội ngũ & quyền', password: 'Đổi mật khẩu', signout: 'Đăng xuất', signedAs: 'Đang đăng nhập',
    waitEngineer: 'Đang chờ kỹ sư có tên trong phiếu giao việc duyệt bằng Concordium ID.',
    yourRole: 'Vai trò của bạn: {r}', youCan: 'Bạn làm được gì ở đây', close: 'Đóng',
    p: { 'dashboard.view': 'Xem agent, quyền hạn và hoạt động theo thời gian thực', 'audit.read': 'Mở chế độ xem audit kỹ thuật', 'errors.read': 'Đọc nhật ký lỗi của gateway',
      'agents.stop': 'Dừng agent ngay (kill switch, ghi lên chain)', 'console.use': 'Trò chuyện với agent trong Agent console', 'approvals.decide': 'Mở và quyết định các yêu cầu duyệt',
      'providers.onboard': 'Xác nhận công ty nào vận hành các agent', 'users.manage': 'Thêm người, đổi vai trò, đặt lại mật khẩu' },
    glossary: 'Các khái niệm trên trang', g: [['Agent', 'AI làm việc trên hệ thống của bạn thay cho nhà cung cấp. Mọi agent ở đây đều đăng ký trên Concordium.'],
      ['Quyền hạn (phiếu giao việc)', 'Nhà cung cấp cho agent làm gì, trong bao lâu, việc gì cần duyệt. Neo trên chain, thu hồi được.'],
      ['Duyệt', 'Hành động rủi ro phải chờ kỹ sư có tên duyệt bằng Concordium ID.'],
      ['Cọc', 'Tiền nhà cung cấp đặt cược. Deploy hỏng thì một phần được trả cho bạn.'],
      ['Hoạt động', 'Mọi yêu cầu và quyết định theo thứ tự, đều được ghi và neo trên Concordium.'],
      ['Dừng', 'Kill switch. Mọi hành động tiếp theo của agent đó bị từ chối ngay.']],
    users: 'Những người có quyền truy cập', add: 'Thêm người', username: 'Tên đăng nhập', name: 'Họ tên', role: 'Vai trò', status: 'Trạng thái', last: 'Đăng nhập gần nhất', never: 'chưa',
    active: 'đang hoạt động', disabled: 'đã khoá', reset: 'Đặt lại mật khẩu', disable: 'Khoá', enable: 'Mở khoá', create: 'Thêm',
    tempPass: 'Mật khẩu dùng một lần cho {u} (chỉ hiện một lần, người đó phải đổi khi đăng nhập):', copy: 'Sao chép', saved: 'Đã lưu', you: 'bạn',
    cur: 'Mật khẩu hiện tại', nw: 'Mật khẩu mới (từ 10 ký tự)', save: 'Lưu', pwChanged: 'Đã đổi mật khẩu', matrix: 'Tóm tắt các vai trò',
    linkId: 'Liên kết Concordium ID (đăng nhập bằng ID App)', idLinked: 'Đã liên kết Concordium ID', unlink: 'huỷ liên kết', unlinkId: 'Huỷ liên kết ID', idLinkedToast: 'Đã liên kết Concordium ID: từ giờ có thể đăng nhập bằng ID App', idUnlinked: 'Đã huỷ liên kết Concordium ID', idUnavailable: 'Gateway này chưa bật Concordium ID', idLinkedTip: 'Đăng nhập được bằng Concordium ID App',
    ev_id_linked: '{a} đã liên kết Concordium ID', ev_id_unlinked: '{a} đã huỷ liên kết Concordium ID của {t}',
    accessChip: 'Truy cập', byWhom: 'do {a}', ev_login: '{a} đã đăng nhập', ev_logout: '{a} đã đăng xuất', ev_login_failed: 'Đăng nhập thất bại: {t}', ev_login_locked: 'Tạm khoá đăng nhập: {t}', ev_forbidden: '{a} bị từ chối một thao tác ngoài vai trò',
    ev_user_created: '{a} đã thêm {t} với vai trò {r}', ev_role_changed: '{a} đã đổi {t} thành {r}', ev_user_disabled: '{a} đã khoá {t}', ev_user_enabled: '{a} đã mở khoá {t}', ev_password_reset: '{a} đã đặt lại mật khẩu của {t}', ev_password_changed: '{a} đã đổi mật khẩu', ev_approval_rejected: '{a} đã từ chối một yêu cầu duyệt' },
};
const ax = (k, v) => { let s = (AX[LANG] || AX.en)[k] ?? AX.en[k] ?? k; if (v) for (const [a, b] of Object.entries(v)) s = String(s).replace('{' + a + '}', b); return s; };
const ROLE_COLOR = { owner: '#8ea6ff', approver: '#e2b34a', developer: '#a1a1aa', auditor: '#5bc98a', viewer: '#71717a' };
const ALL_PERMS = ['dashboard.view', 'audit.read', 'approvals.decide', 'agents.stop', 'console.use', 'errors.read', 'providers.onboard', 'users.manage'];
const ROLE_MATRIX = { owner: ALL_PERMS, approver: ['dashboard.view', 'audit.read', 'agents.stop', 'approvals.decide'], developer: ['dashboard.view', 'audit.read', 'errors.read', 'console.use'], auditor: ['dashboard.view', 'audit.read'], viewer: ['dashboard.view'] };
const userInitials = (n) => String(n || '?').split(/\s+/).map((x) => x[0]).join('').slice(0, 2).toUpperCase();
function renderMe() {
  if (!ME) { $('#me-slot').innerHTML = ''; return; }
  $('#me-slot').innerHTML = '<button class="me" id="me-btn" aria-haspopup="menu"><span class="ava" style="background:' + ROLE_COLOR[ME.role] + '">' + esc(userInitials(ME.name)) + '</span><span class="nm">' + esc(ME.name) + '</span><span class="rchip r-' + ME.role + '">' + esc(ax(ME.role)) + '</span></button>';
}
async function reloadMe() { try { const j = await (await rawFetch('/auth/me')).json(); if (j.access) { ME = j.user; PERMS = j.permissions; CSRF = j.csrf; renderMe(); } } catch {} }
function closeMenu() { const m = document.getElementById('menu'); if (m) m.remove(); }
function modal(html, wide) {
  $('#modal').innerHTML = '<div class="overlay" id="ov"><div class="card modal' + (wide ? ' wide' : '') + '" role="dialog" aria-modal="true">' + html + '</div></div>';
  $('#ov').addEventListener('click', (e) => { if (e.target.id === 'ov' || e.target.closest('[data-close]')) $('#modal').innerHTML = ''; });
}
function guide() {
  const mine = ROLE_MATRIX[ME ? ME.role : 'owner'];
  let h = '<h3>' + esc(ME ? ax('yourRole', { r: ax(ME.role) }) : ax('guide')) + '<button class="x" data-close aria-label="' + ax('close') + '">×</button></h3>';
  h += '<div class="muted small">' + esc(ax('youCan')) + '</div><ul class="can">' + ALL_PERMS.map((p) => '<li><span class="' + (mine.includes(p) ? 'y">✓' : 'n">–') + '</span><span' + (mine.includes(p) ? '' : ' class="muted"') + '>' + esc(ax('p')[p]) + '</span></li>').join('') + '</ul>';
  h += '<div class="label" style="margin-top:18px">' + esc(ax('glossary')) + '</div><div class="gl">' + ax('g').map(([a, b]) => '<div><b>' + esc(a) + '</b>' + esc(b) + '</div>').join('') + '</div>';
  h += '<div class="acts"><button class="btn primary" data-close>' + ax('close') + '</button></div>';
  modal(h, true);
}
function maybeGuide() {
  if (!ME) return;
  const k = 'mg-guide-' + ME.username;
  if (!store.get(k)) { store.set(k, '1'); guide(); }
}
async function team(secret) {
  const r = await fetch('/dashboard/users'); if (!r.ok) return;
  const { users, roles } = await r.json();
  const ago = (iso) => iso ? new Date(iso).toLocaleString() : ax('never');
  let h = '<h3>' + esc(ax('team')) + '<button class="x" data-close aria-label="' + ax('close') + '">×</button></h3><div class="muted small">' + esc(ax('users')) + '</div>';
  h += '<div style="overflow-x:auto"><table class="ut"><thead><tr><th>' + ax('name') + '</th><th>' + ax('role') + '</th><th>' + ax('status') + '</th><th>' + ax('last') + '</th><th></th></tr></thead><tbody>';
  h += users.map((u) => '<tr><td><b>' + esc(u.name) + '</b>' + (ME && u.id === ME.id ? ' <span class="muted small">(' + ax('you') + ')</span>' : '') + '<div class="muted small mono">' + esc(u.username) + (u.idLinked ? ' <span class="chip c-ok" title="' + esc(ax('idLinkedTip')) + '">Concordium ID</span>' : '') + '</div></td>'
    + '<td><select data-role="' + esc(u.id) + '">' + roles.map((x) => '<option value="' + x + '"' + (x === u.role ? ' selected' : '') + '>' + esc(ax(x)) + '</option>').join('') + '</select></td>'
    + '<td><span class="chip ' + (u.disabled ? 'c-bad' : 'c-ok') + '">' + ax(u.disabled ? 'disabled' : 'active') + '</span></td><td class="small muted">' + esc(ago(u.lastLoginAt)) + '</td>'
    + '<td style="white-space:nowrap"><button class="lnk" data-reset="' + esc(u.id) + '" data-un="' + esc(u.username) + '">' + ax('reset') + '</button>' + (u.idLinked ? '<button class="lnk" data-unlinkid="' + esc(u.id) + '">' + ax('unlinkId') + '</button>' : '') + (ME && u.id === ME.id ? '' : '<button class="lnk' + (u.disabled ? '' : ' bad') + '" data-toggle="' + esc(u.id) + '" data-dis="' + (u.disabled ? '0' : '1') + '">' + ax(u.disabled ? 'enable' : 'disable') + '</button>') + '</td></tr>').join('');
  h += '</tbody></table></div>';
  h += '<form class="fld" id="adduser"><label>' + ax('username') + '<input name="username" required pattern="[a-z0-9][a-z0-9._-]{1,31}" autocapitalize="none" placeholder="minh.tran"></label><label>' + ax('name') + '<input name="name" placeholder="Trần Minh"></label><label>' + ax('role') + '<select name="role">' + roles.map((x) => '<option value="' + x + '"' + (x === 'viewer' ? ' selected' : '') + '>' + esc(ax(x)) + '</option>').join('') + '</select></label><button class="btn primary" style="width:auto;margin:0">' + ax('create') + '</button></form>';
  if (secret) h += '<div class="secret">' + esc(ax('tempPass', { u: secret.u })) + '<br><code>' + esc(secret.p) + '</code> <button class="lnk" type="button" data-copy="' + esc(secret.p) + '">' + ax('copy') + '</button></div>';
  h += '<div class="label" style="margin-top:18px">' + esc(ax('matrix')) + '</div><div style="overflow-x:auto"><table class="ut"><thead><tr><th></th>' + roles.map((x) => '<th><span class="rchip r-' + x + '">' + esc(ax(x)) + '</span></th>').join('') + '</tr></thead><tbody>'
    + ALL_PERMS.map((p) => '<tr><td class="small">' + esc(ax('p')[p]) + '</td>' + roles.map((x) => '<td style="text-align:center">' + (ROLE_MATRIX[x].includes(p) ? '<span style="color:var(--ok)">✓</span>' : '<span class="muted">–</span>') + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
  modal(h, true);
  const post = async (url, body) => { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) { toast(esc(j.error || r.status), 'bad'); return null; } return j; };
  document.querySelectorAll('[data-role]').forEach((sel) => sel.addEventListener('change', async () => { const j = await post('/dashboard/users/' + sel.dataset.role, { role: sel.value }); if (j) toast(ax('saved'), 'ok'); team(); }));
  document.querySelectorAll('[data-toggle]').forEach((b) => b.addEventListener('click', async () => { if (await post('/dashboard/users/' + b.dataset.toggle, { disabled: b.dataset.dis === '1' })) team(); }));
  document.querySelectorAll('[data-reset]').forEach((b) => b.addEventListener('click', async () => { const j = await post('/dashboard/users/' + b.dataset.reset, { resetPassword: true }); if (j) team({ u: b.dataset.un, p: j.password }); }));
  document.querySelectorAll('[data-unlinkid]').forEach((b) => b.addEventListener('click', async () => { if (await post('/dashboard/users/' + b.dataset.unlinkid, { unlinkId: true })) team(); }));
  document.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => { try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = '✓'; } catch {} }));
  $('#adduser').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = new FormData(e.target);
    const j = await post('/dashboard/users', { username: f.get('username'), name: f.get('name'), role: f.get('role') });
    if (j) team({ u: j.user.username, p: j.password });
  });
}
function passwordForm() {
  modal('<h3>' + ax('password') + '<button class="x" data-close aria-label="' + ax('close') + '">×</button></h3><form id="pwf" class="fld" style="border:0;margin:0;padding:0;flex-direction:column;align-items:stretch"><label>' + ax('cur') + '<input type="password" name="current" autocomplete="current-password" required></label><label>' + ax('nw') + '<input type="password" name="next" minlength="10" autocomplete="new-password" required></label><button class="btn primary" style="margin-top:6px">' + ax('save') + '</button></form>');
  $('#pwf').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = new FormData(e.target);
    const r = await fetch('/auth/password', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ current: f.get('current'), next: f.get('next') }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) { $('#modal').innerHTML = ''; toast(ax('pwChanged'), 'ok'); } else toast(esc(j.error || r.status), 'bad');
  });
}
document.addEventListener('click', async (e) => {
  if (e.target.closest('#me-btn')) {
    if (document.getElementById('menu')) { closeMenu(); return; }
    const m = document.createElement('div'); m.className = 'menu'; m.id = 'menu'; m.setAttribute('role', 'menu');
    m.innerHTML = '<div class="hd"><span class="muted small">' + esc(ax('signedAs')) + '</span><b>' + esc(ME.name) + '</b><span class="muted small mono">' + esc(ME.username) + '</span> <span class="rchip r-' + ME.role + '">' + esc(ax(ME.role)) + '</span></div>'
      + '<button data-act="guide">' + ax('guide') + '</button>' + (can('users.manage') ? '<button data-act="team">' + ax('team') + '</button>' : '')
      + (ME.idLinked ? '<button data-act="unlinkid"><span style="color:var(--ok)">✓</span> ' + ax('idLinked') + ' <span class="muted small">· ' + ax('unlink') + '</span></button>' : '<button data-act="linkid">' + ax('linkId') + '</button>')
      + '<button data-act="password">' + ax('password') + '</button><button data-act="signout" style="color:var(--bad)">' + ax('signout') + '</button>';
    document.body.appendChild(m); return;
  }
  const a = e.target.closest('[data-act]');
  if (a) {
    closeMenu();
    if (a.dataset.act === 'guide') guide();
    if (a.dataset.act === 'team') team();
    if (a.dataset.act === 'password') passwordForm();
    if (a.dataset.act === 'linkid') {
      if (!window.MGConcordiumId) { toast(esc(ax('idUnavailable')), 'bad'); return; }
      const r = await window.MGConcordiumId.start('link', { csrf: CSRF, lang: LANG });
      if (r.ok) { await reloadMe(); toast(ax('idLinkedToast'), 'ok'); }
    }
    if (a.dataset.act === 'unlinkid') { const r = await fetch('/auth/id/unlink', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); if (r.ok) { await reloadMe(); toast(ax('idUnlinked'), 'ok'); } }
    if (a.dataset.act === 'signout') { await fetch('/auth/logout', { method: 'POST' }); location.href = '/login'; }
    return;
  }
  if (!e.target.closest('#menu')) closeMenu();
});
meReady.finally(() => { if (can('console.use')) initConsole(); });
</script><script type="module" src="/login-id.js"></script></body></html>`;
