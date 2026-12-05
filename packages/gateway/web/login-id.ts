import { detectConcordiumProvider } from '@concordium/browser-wallet-api-helpers';
import { VerificationRequestV1 } from '@concordium/web-sdk';
import SignClient from '@walletconnect/sign-client';
import QRCode from 'qrcode';
import { idAppLink, isMobile } from './idapp-link.js';

/**
 * Sign-in with Concordium ID (and linking an identity to an account), shared by /login and /dashboard.
 * window.MGConcordiumId.start('login' | 'link', { csrf, lang }) opens a dialog, gets a Verify & Access V1 proof from the
 * Concordium ID App (WalletConnect QR, or deep link on a phone) or the Browser Wallet, and posts it to the gateway.
 */
type Purpose = 'login' | 'link';
const TT = {
  en: {
    titleLogin: 'Sign in with Concordium ID', titleLink: 'Link your Concordium ID',
    introLogin: 'Prove who you are with the Concordium ID App. Your first name, last name and date of birth go to this gateway only; it keeps a salted hash, never the values.',
    introLink: 'After this, you can sign in with the ID App instead of your password. Your first name, last name and date of birth go to this gateway only; it keeps a salted hash.',
    idapp: 'Use the Concordium ID App', wallet: 'Use the Browser Wallet', cancel: 'Cancel',
    creating: 'Recording the request on Concordium…', wcStart: 'Creating a connection…', scan: 'Open the Concordium ID App (Testnet) and scan this code.',
    openApp: 'Open in Concordium ID App', phone: 'Connected. Check your phone and agree in the ID App…', verifying: 'Checking the proof on Concordium…',
    done: 'Signed in.', linked: 'Linked. Next time, choose “Sign in with Concordium ID”.', noWallet: 'Concordium Browser Wallet not found.',
    noWc: 'WalletConnect is not configured on this gateway.', unavailable: 'Concordium ID sign-in is not available on this gateway.',
    errors: { not_linked: 'This Concordium identity is not linked to any account. Sign in with your password once and link it from your menu.', disabled: 'This account is disabled.', too_many_requests: 'Too many attempts. Try again in a few minutes.', proof_not_accepted: 'The proof was not accepted: ' } as Record<string, string>,
  },
  vi: {
    titleLogin: 'Đăng nhập bằng Concordium ID', titleLink: 'Liên kết Concordium ID',
    introLogin: 'Chứng minh bạn là ai bằng Concordium ID App. Họ, tên và ngày sinh chỉ gửi cho gateway này; gateway chỉ giữ mã băm có salt, không giữ giá trị.',
    introLink: 'Sau bước này, bạn có thể đăng nhập bằng ID App thay cho mật khẩu. Họ, tên và ngày sinh chỉ gửi cho gateway này; gateway chỉ giữ mã băm có salt.',
    idapp: 'Dùng Concordium ID App', wallet: 'Dùng Browser Wallet', cancel: 'Huỷ',
    creating: 'Đang ghi yêu cầu lên Concordium…', wcStart: 'Đang tạo kết nối…', scan: 'Mở Concordium ID App (Testnet) và quét mã này.',
    openApp: 'Mở bằng Concordium ID App', phone: 'Đã kết nối. Hãy xem điện thoại và đồng ý trong ID App…', verifying: 'Đang kiểm tra bằng chứng trên Concordium…',
    done: 'Đã đăng nhập.', linked: 'Đã liên kết. Lần sau hãy chọn “Đăng nhập bằng Concordium ID”.', noWallet: 'Không tìm thấy Concordium Browser Wallet.',
    noWc: 'Gateway chưa cấu hình WalletConnect.', unavailable: 'Gateway này chưa bật đăng nhập bằng Concordium ID.',
    errors: { not_linked: 'Danh tính Concordium này chưa liên kết với tài khoản nào. Hãy đăng nhập bằng mật khẩu một lần rồi liên kết trong menu của bạn.', disabled: 'Tài khoản này đã bị khoá.', too_many_requests: 'Thử quá nhiều lần. Hãy thử lại sau vài phút.', proof_not_accepted: 'Bằng chứng không được chấp nhận: ' } as Record<string, string>,
  },
};

const CSS = `.mgid-ov{position:fixed;inset:0;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;z-index:50;padding:16px}
.mgid{width:100%;max-width:420px;max-height:calc(100vh - 32px);overflow-y:auto;background:#16181e;color:#eceef3;border:1px solid #2a2e37;border-radius:18px;padding:22px;font:14px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.5)}
.mgid h3{margin:0 0 6px;font-size:18px}.mgid p{margin:0 0 14px;color:#8d93a3;font-size:13px}
.mgid button{display:block;width:100%;height:44px;margin-top:10px;border-radius:999px;font:600 14px system-ui,sans-serif;cursor:pointer;border:1px solid #343944;background:#1f222a;color:#eceef3}
.mgid button.main{border:0;background:linear-gradient(90deg,#f064c3,#a46bff 50%,#5ab0ff);color:#fff}.mgid button:disabled{opacity:.5;cursor:default}
.mgid .qr{text-align:center;margin-top:14px}.mgid .qr img{background:#fff;padding:10px;border-radius:12px;max-width:100%}
.mgid a.open{display:block;text-align:center;margin-top:10px;padding:12px;border-radius:999px;background:#9a83ff;color:#fff;font-weight:600;text-decoration:none}
.mgid .st{min-height:20px;margin-top:12px;font-size:13px}.mgid .st.bad{color:#ff6f7d}.mgid .st.ok{color:#5fd4a8}[hidden]{display:none!important}`;

const within = <X,>(p: Promise<X>, ms: number, err: string) => Promise.race([p, new Promise<X>((_, rej) => setTimeout(() => rej(new Error(err)), ms))]);

async function start(purpose: Purpose, opts: { csrf?: string; lang?: string } = {}): Promise<{ ok: boolean; result?: any }> {
  const T = opts.lang === 'vi' ? TT.vi : TT.en;
  if (!document.getElementById('mgid-css')) { const st = document.createElement('style'); st.id = 'mgid-css'; st.textContent = CSS; document.head.appendChild(st); }
  const ov = document.createElement('div'); ov.className = 'mgid-ov';
  ov.innerHTML = `<div class="mgid" role="dialog" aria-modal="true"><h3></h3><p class="intro"></p>
    <button class="main" data-via="idapp"></button><button data-via="wallet"></button>
    <div class="qr" hidden><a class="open" hidden></a><img alt="QR code for the Concordium ID App" width="240" height="240"><p class="hint"></p></div>
    <div class="st" role="status"></div><button data-cancel></button></div>`;
  document.body.appendChild(ov);
  const $ = (s: string) => ov.querySelector(s) as HTMLElement;
  $('h3').textContent = purpose === 'link' ? T.titleLink : T.titleLogin;
  $('.intro').textContent = purpose === 'link' ? T.introLink : T.introLogin;
  $('[data-via=idapp]').textContent = T.idapp; $('[data-via=wallet]').textContent = T.wallet; $('[data-cancel]').textContent = T.cancel;
  const say = (t: string, cls = '') => { $('.st').textContent = t; $('.st').className = 'st ' + cls; };
  const headers: Record<string, string> = { 'content-type': 'application/json', ...(opts.csrf ? { 'x-csrf-token': opts.csrf } : {}) };

  const cfg = await fetch('/auth/id/config').then((r) => r.json()).catch(() => ({ available: false }));
  if (!cfg.available) { say(T.unavailable, 'bad'); ($('[data-via=idapp]') as HTMLButtonElement).disabled = true; ($('[data-via=wallet]') as HTMLButtonElement).disabled = true; }

  return new Promise((resolve) => {
    let client: any, topic: string | undefined, finished = false;
    const close = (out: { ok: boolean; result?: any }) => {
      if (finished) return; finished = true;
      if (client && topic) client.disconnect({ topic, reason: { code: 6000, message: 'done' } }).catch(() => undefined);
      ov.remove(); resolve(out);
    };
    $('[data-cancel]').addEventListener('click', () => close({ ok: false }));
    for (const b of ov.querySelectorAll<HTMLButtonElement>('[data-via]')) b.addEventListener('click', async () => {
      const via = b.dataset.via as 'idapp' | 'wallet';
      ov.querySelectorAll<HTMLButtonElement>('[data-via]').forEach((x) => (x.disabled = true));
      try {
        if (via === 'idapp' && !cfg.walletConnect) throw new Error(T.noWc);
        say(T.creating);
        const rq = await fetch('/auth/id/request', { method: 'POST', headers, body: JSON.stringify({ purpose }) });
        const req = await rq.json();
        if (!rq.ok) throw new Error(T.errors[req.error] ?? req.message ?? req.error ?? String(rq.status));
        const request = VerificationRequestV1.fromJSON(req.request);
        let presentation: unknown;
        if (via === 'wallet') {
          const provider = await detectConcordiumProvider().catch(() => { throw new Error(T.noWallet); });
          await provider.connect?.();
          const pres = await provider.requestVerifiablePresentationV1(request);
          presentation = typeof (pres as any).toJSON === 'function' ? (pres as any).toJSON() : pres;
        } else {
          const { projectId, chainId } = cfg.walletConnect;
          say(T.wcStart);
          client = await within(SignClient.init({ projectId, metadata: { name: 'MandateGate', description: 'Dashboard sign-in', url: location.origin, icons: [] } }), 15_000, 'WalletConnect timeout');
          const { uri, approval } = await within<any>(client.connect({ requiredNamespaces: { ccd: {
            methods: ['sign_and_send_transaction', 'sign_message', 'request_verifiable_presentation_v1', 'request_verifiable_presentation'],
            chains: [chainId], events: ['session_ping', 'chain_changed', 'accounts_changed', 'account_disconnected', 'session_event'] } } }), 15_000, 'WalletConnect timeout');
          ($('.qr img') as HTMLImageElement).src = await QRCode.toDataURL(uri, { width: 240, margin: 1 });
          $('.qr').hidden = false; $('.hint').textContent = T.scan; say('');
          if (isMobile()) { const a = $('a.open') as HTMLAnchorElement; a.href = idAppLink(uri); a.textContent = T.openApp; a.hidden = false; }
          const session = await approval();
          topic = session.topic; $('.qr').hidden = true; say(T.phone);
          const result = await client.request({ topic, chainId, request: { method: 'request_verifiable_presentation_v1', params: request } });
          const vp = result?.verifiablePresentationJson ?? result;
          presentation = typeof vp === 'string' ? JSON.parse(vp) : vp;
        }
        say(T.verifying);
        const rs = await fetch('/auth/id/verify', { method: 'POST', headers, body: JSON.stringify({ id: req.id, presentation }) });
        const out = await rs.json();
        if (!rs.ok) throw new Error((T.errors[out.error] ?? '') + (out.error === 'proof_not_accepted' ? out.message : '') || out.error || String(rs.status));
        say(purpose === 'link' ? T.linked : T.done, 'ok');
        setTimeout(() => close({ ok: true, result: out }), purpose === 'link' ? 1500 : 300);
      } catch (e) {
        $('.qr').hidden = true;
        say(e instanceof Error ? e.message : String((e as any)?.message ?? e), 'bad');
        ov.querySelectorAll<HTMLButtonElement>('[data-via]').forEach((x) => (x.disabled = false));
      }
    });
  });
}

(window as any).MGConcordiumId = { start };
