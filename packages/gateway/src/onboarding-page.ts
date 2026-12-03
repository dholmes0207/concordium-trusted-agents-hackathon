/** Provider onboarding page (client: web/onboard.ts → dist-web/onboard.js). Same look as the approval page. */
export const ONBOARDING_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>MandateGate onboarding</title><style>
:root{--bg:#0f1115;--card:#171a21;--card2:#1d212a;--fg:#e8e9ec;--muted:#9097a3;--line:#262b35;--acc:#6ea8ff;--bad:#ff6b6b;--ok:#3ecf8e;--okbg:#0f2a1f;--wait:#f5b942;--waitbg:#3a2c0c}
@media (prefers-color-scheme:light){:root{--bg:#f4f5f7;--card:#fff;--card2:#f7f8fa;--fg:#17191d;--muted:#5d6470;--line:#e3e6eb;--acc:#2563eb;--bad:#c62f2f;--ok:#12855a;--okbg:#e6f6ee;--wait:#a86a00;--waitbg:#fdf2dc}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:680px;margin:0 auto;padding:28px 16px 48px}
.top{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:18px}
.brand{display:flex;align-items:center;gap:8px;font-weight:600;color:var(--muted);font-size:14px}
.lang button{font:inherit;font-size:13px;padding:4px 10px;border-radius:8px;border:1px solid var(--line);background:transparent;color:var(--muted);cursor:pointer}
.lang button[aria-pressed=true]{color:var(--fg);border-color:var(--acc)}
h1{font-size:24px;line-height:1.3;margin:0 0 6px}.muted{color:var(--muted);font-size:14px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:20px;margin:16px 0}
.card.ok{border-color:var(--ok)}.card.bad{border-color:var(--bad)}
.head{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap}
.name{font-size:20px;font-weight:700}.pill{font-size:12px;font-weight:600;padding:3px 10px;border-radius:999px;white-space:nowrap}
.pill.ok{background:var(--okbg);color:var(--ok)}.pill.bad{color:var(--bad);border:1px solid var(--bad)}.pill.wait{background:var(--waitbg);color:var(--wait)}
dl{display:grid;grid-template-columns:minmax(110px,32%) 1fr;gap:8px 14px;margin:16px 0 0;font-size:14px}
dt{color:var(--muted)}dd{margin:0;overflow-wrap:anywhere}
.chk{color:var(--ok);font-weight:700}.x{color:var(--bad);font-weight:700}
h2{font-size:15px;margin:22px 0 8px}
.proof{display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border-radius:10px;background:var(--card2);margin:8px 0;font-size:14px}
.btns{display:flex;gap:10px;flex-wrap:wrap;margin-top:16px}
button.act{font:inherit;font-weight:600;padding:11px 16px;border-radius:10px;border:1px solid var(--acc);cursor:pointer;background:transparent;color:var(--acc);flex:1;min-width:200px}
button.act.primary{background:var(--acc);color:#fff}button:disabled{opacity:.45;cursor:default}
.qrbox{margin-top:16px;text-align:center}.openapp[hidden]{display:none}.openapp{display:block;margin:0 0 14px;padding:13px 18px;border-radius:10px;background:var(--acc);color:#fff;font-weight:600;text-decoration:none}.qrbox img{background:#fff;padding:10px;border-radius:12px;max-width:100%}
.status{min-height:22px;margin-top:10px;font-size:14px}.status.bad{color:var(--bad)}.status.ok{color:var(--ok)}
ul{margin:8px 0 0;padding-left:18px;color:var(--muted);font-size:14px}
a{color:var(--acc)}code{font-size:12px}
</style></head><body><main>
<div class="top"><div class="brand"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg><span id="brand">MandateGate · Onboarding</span></div>
<div class="lang"><button data-lang="en">EN</button> <button data-lang="vi">VI</button></div></div>
<h1 id="title">Who operates these agents</h1>
<p class="muted" id="intro"></p>
<div id="list"><p class="muted">Loading…</p></div>
<section class="card"><h2 id="whyTitle" style="margin-top:0"></h2><ul id="why"></ul></section>
<p class="muted"><a href="/dashboard" id="back">← Dashboard</a></p>
</main><script type="module" src="/onboarding.js"></script></body></html>`;
