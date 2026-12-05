/** Sign-in page for the customer's dashboard (self-contained, no external assets). English and Vietnamese. */
export const LOGIN_HTML = String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sign in · MandateGate</title>
<style>
:root{--bg:#fafafa;--panel:#ffffff;--panel2:#f4f4f5;--line:#e4e4e7;--text:#18181b;--muted:#5b5b63;--faint:#8a8a93;--mint:#157a3c;--red:#b42318;--amber:#93600a;--acc:#2346c9;--accink:#fff;color-scheme:light dark}
@media (prefers-color-scheme:dark){:root{--bg:#0f0f11;--panel:#161618;--panel2:#1c1c1f;--line:#27272a;--text:#ececee;--muted:#a1a1aa;--faint:#71717a;--mint:#5bc98a;--red:#f08a80;--amber:#e2b34a;--acc:#8ea6ff;--accink:#0f0f11}}
*{box-sizing:border-box}html,body{margin:0;min-height:100%;background:var(--bg);color:var(--text);font:14px/1.55 Geist,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
body{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(380px,.9fr);min-height:100vh}
.art{position:relative;padding:48px;display:flex;flex-direction:column;justify-content:space-between;border-right:1px solid var(--line);background:var(--panel)}
.art>*{position:relative}
.brand{display:flex;align-items:center;gap:10px;font-weight:600;font-size:15px}
.logo{width:24px;height:24px;border-radius:6px;background:var(--text);color:var(--bg);display:grid;place-items:center;font:600 12px ui-monospace,Menlo,monospace}
h1{font-size:clamp(28px,3.2vw,40px);line-height:1.1;letter-spacing:-.03em;font-weight:600;margin:0 0 14px}
.art p{color:var(--muted);max-width:46ch;margin:0}
.roles{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:28px;max-width:560px}
.role{border-top:1px solid var(--line);padding:12px 0 0}
.role b{display:block;font-size:13.5px}.role span{display:block;color:var(--muted);font-size:12.5px;margin-top:2px}
.dot{display:none}
.foot{color:var(--faint);font-size:12px}
.side{display:flex;align-items:center;justify-content:center;padding:32px}
form{width:100%;max-width:360px}
.top{display:flex;justify-content:space-between;align-items:center;margin-bottom:28px}
.seg{display:inline-flex;border:1px solid var(--line);border-radius:7px;overflow:hidden}.seg button{background:none;border:0;color:var(--muted);font:inherit;font-size:12px;padding:5px 10px;cursor:pointer}.seg button.on{background:var(--panel2);color:var(--text);font-weight:600}
h2{font-size:24px;margin:0 0 6px;letter-spacing:-.01em}.sub{color:var(--muted);margin:0 0 24px}
label{display:block;font-size:12.5px;color:var(--muted);margin:14px 0 6px}
input{width:100%;height:42px;border-radius:8px;border:1px solid var(--line);background:var(--panel);color:var(--text);font:inherit;padding:0 14px;outline:none}
input:focus{border-color:var(--acc);box-shadow:0 0 0 3px color-mix(in srgb,var(--acc) 20%,transparent)}
button.main{width:100%;height:44px;margin-top:22px;border:0;border-radius:8px;background:var(--acc);color:var(--accink);font:600 14.5px system-ui,sans-serif;cursor:pointer}
button.main:disabled{opacity:.6;cursor:default}
button.alt{width:100%;height:44px;margin-top:12px;border-radius:8px;border:1px solid var(--line);background:var(--panel);color:var(--text);font:600 14px system-ui,sans-serif;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:10px}button.alt:hover{border-color:var(--text)}
.or{display:flex;align-items:center;gap:10px;color:var(--faint);font-size:12px;margin:20px 0 0}.or::before,.or::after{content:"";flex:1;height:1px;background:var(--line)}
.msg{min-height:20px;margin-top:14px;font-size:13px}.msg.bad{color:var(--red)}.msg.ok{color:var(--mint)}
.hint{margin-top:22px;padding:12px 14px;border:1px solid var(--line);border-radius:8px;background:var(--panel2);color:var(--muted);font-size:12.5px}
.hint code{font-family:ui-monospace,Menlo,monospace;color:var(--text);font-size:12px}
[hidden]{display:none!important}
@media (max-width:860px){body{grid-template-columns:1fr}.art{padding:28px 20px;border-right:0;border-bottom:1px solid var(--line)}.roles{grid-template-columns:1fr}.side{padding:28px 16px 40px}}
</style></head><body>
<section class="art">
  <div class="brand"><span class="logo">M</span>MandateGate</div>
  <div>
    <h1 data-t="hero"></h1>
    <p data-t="heroSub"></p>
    <div class="roles" id="roles"></div>
  </div>
  <div class="foot" data-t="foot"></div>
</section>
<section class="side">
  <form id="login" autocomplete="on">
    <div class="top"><span class="foot" data-t="secure"></span><span class="seg"><button type="button" data-lang="en">EN</button><button type="button" data-lang="vi">VI</button></span></div>
    <h2 data-t="title"></h2><p class="sub" data-t="sub"></p>
    <label for="u" data-t="user"></label><input id="u" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required>
    <label for="p" data-t="pass"></label><input id="p" name="password" type="password" autocomplete="current-password" required>
    <button class="main" id="go" type="submit" data-t="signin"></button>
    <div id="idbox" hidden><div class="or" data-t="or"></div>
    <button class="alt" id="idlogin" type="button"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg><span data-t="withId"></span></button></div>
    <div class="msg" id="msg" role="alert"></div>
    <div class="hint" data-t="hint"></div>
  </form>
  <form id="change" hidden>
    <h2 data-t="chTitle"></h2><p class="sub" data-t="chSub"></p>
    <label for="c1" data-t="newPass"></label><input id="c1" type="password" autocomplete="new-password" minlength="10" required>
    <label for="c2" data-t="again"></label><input id="c2" type="password" autocomplete="new-password" minlength="10" required>
    <button class="main" type="submit" data-t="save"></button>
    <div class="msg" id="cmsg" role="alert"></div>
  </form>
</section>
<script>
const T = {
  en: { hero: 'Your agents, your rules.', heroSub: 'Sign in to the customer gateway. What you see and what you can do depends on your role.',
    secure: 'Secure sign-in · session cookie only', title: 'Sign in', or: 'or', withId: 'Sign in with Concordium ID', sub: 'Use the account your administrator gave you.', user: 'Username', pass: 'Password', signin: 'Sign in',
    hint: 'First start? The owner account <code>admin</code> and its one-time password are in <code>.data/gateway/initial-admin.txt</code> on the gateway machine.',
    invalid: 'Wrong username or password.', locked: 'Too many attempts. Try again in {m} min.', failed: 'Could not reach the gateway.',
    chTitle: 'Choose a new password', chSub: 'Your password was set by an administrator. Choose your own before you continue.', newPass: 'New password (at least 10 characters)', again: 'Repeat it', save: 'Save and continue',
    mismatch: 'The two passwords differ.', foot: 'Concordium Trusted Agents · customer gateway',
    roles: [['owner', '#f064c3', 'Owner', 'Team, roles, providers, kill switch, everything.'], ['approver', '#f5b945', 'Approver', 'Approves risky actions with Concordium ID; can stop agents.'],
      ['developer', '#5ab0ff', 'Developer', 'Agent console, audit trail, error log.'], ['auditor', '#7fd6c2', 'Auditor', 'Read-only audit trail and on-chain proofs.'], ['viewer', '#8d93a3', 'Viewer', 'A plain overview for newcomers.']] },
  vi: { hero: 'Agent của bạn, luật của bạn.', heroSub: 'Đăng nhập vào gateway của khách hàng. Bạn thấy gì và làm được gì tuỳ theo vai trò.',
    secure: 'Đăng nhập an toàn · chỉ dùng cookie phiên', title: 'Đăng nhập', or: 'hoặc', withId: 'Đăng nhập bằng Concordium ID', sub: 'Dùng tài khoản do quản trị viên cấp.', user: 'Tên đăng nhập', pass: 'Mật khẩu', signin: 'Đăng nhập',
    hint: 'Lần chạy đầu? Tài khoản chủ <code>admin</code> và mật khẩu dùng một lần nằm ở <code>.data/gateway/initial-admin.txt</code> trên máy chạy gateway.',
    invalid: 'Sai tên đăng nhập hoặc mật khẩu.', locked: 'Thử sai quá nhiều lần. Thử lại sau {m} phút.', failed: 'Không kết nối được gateway.',
    chTitle: 'Đặt mật khẩu mới', chSub: 'Mật khẩu hiện tại do quản trị viên đặt. Hãy đặt mật khẩu của riêng bạn trước khi tiếp tục.', newPass: 'Mật khẩu mới (ít nhất 10 ký tự)', again: 'Nhập lại', save: 'Lưu và tiếp tục',
    mismatch: 'Hai mật khẩu không khớp.', foot: 'Concordium Trusted Agents · gateway của khách hàng',
    roles: [['owner', '#f064c3', 'Chủ sở hữu', 'Đội ngũ, vai trò, nhà cung cấp, kill switch, mọi thứ.'], ['approver', '#f5b945', 'Người duyệt', 'Duyệt hành động rủi ro bằng Concordium ID; có thể dừng agent.'],
      ['developer', '#5ab0ff', 'Lập trình viên', 'Console agent, nhật ký audit, nhật ký lỗi.'], ['auditor', '#7fd6c2', 'Kiểm toán', 'Chỉ đọc nhật ký audit và bằng chứng on-chain.'], ['viewer', '#8d93a3', 'Người xem', 'Tổng quan dễ hiểu cho người mới.']] },
};
let LANG = (() => { const q = new URLSearchParams(location.search).get('lang'); if (q === 'en' || q === 'vi') return q; try { return localStorage.getItem('mg-lang') || 'en'; } catch { return 'en'; } })();
const $ = (s) => document.querySelector(s);
let csrf = '';
const next = (() => { const n = new URLSearchParams(location.search).get('next') || '/dashboard'; return n.startsWith('/') && !n.startsWith('//') ? n : '/dashboard'; })();
function paint() {
  const t = T[LANG]; document.documentElement.lang = LANG;
  document.querySelectorAll('[data-t]').forEach((el) => { el.innerHTML = t[el.dataset.t]; });
  document.querySelectorAll('[data-lang]').forEach((b) => b.classList.toggle('on', b.dataset.lang === LANG));
  $('#roles').innerHTML = t.roles.map(([, c, n, d]) => '<div class="role"><b>' + n + '</b><span>' + d + '</span></div>').join('');
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-lang]'); if (b) { LANG = b.dataset.lang; try { localStorage.setItem('mg-lang', LANG); } catch {} paint(); } });
$('#login').addEventListener('submit', async (e) => {
  e.preventDefault(); const m = $('#msg'); m.className = 'msg'; m.textContent = ''; $('#go').disabled = true;
  try {
    const r = await fetch('/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: $('#u').value, password: $('#p').value }) });
    const j = await r.json().catch(() => ({}));
    if (r.status === 429) { m.className = 'msg bad'; m.textContent = T[LANG].locked.replace('{m}', Math.ceil((j.retryAfterSeconds || 900) / 60)); return; }
    if (!r.ok) { m.className = 'msg bad'; m.textContent = T[LANG].invalid; $('#p').value = ''; $('#p').focus(); return; }
    if (j.mustChangePassword) { csrf = j.csrf; $('#login').hidden = true; $('#change').hidden = false; $('#c1').focus(); return; }
    location.replace(next);
  } catch { m.className = 'msg bad'; m.textContent = T[LANG].failed; } finally { $('#go').disabled = false; }
});
$('#change').addEventListener('submit', async (e) => {
  e.preventDefault(); const m = $('#cmsg'); m.className = 'msg'; m.textContent = '';
  if ($('#c1').value !== $('#c2').value) { m.className = 'msg bad'; m.textContent = T[LANG].mismatch; return; }
  const r = await fetch('/auth/password', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': csrf }, body: JSON.stringify({ current: $('#p').value, next: $('#c1').value }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { m.className = 'msg bad'; m.textContent = j.error || T[LANG].failed; return; }
  $('#p').value = ''; location.replace(next);
});
paint(); $('#u').focus();
fetch('/auth/id/config').then((r) => r.json()).then((c) => { if (c.available) $('#idbox').hidden = false; }).catch(() => undefined);
$('#idlogin').addEventListener('click', async () => {
  if (!window.MGConcordiumId) return;
  const r = await window.MGConcordiumId.start('login', { lang: LANG });
  if (r.ok) location.replace(next);
});
</script>
<script type="module" src="/login-id.js"></script>
</body></html>`;
