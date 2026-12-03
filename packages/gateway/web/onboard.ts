import { detectConcordiumProvider } from '@concordium/browser-wallet-api-helpers';
import { VerificationRequestV1 } from '@concordium/web-sdk';
import SignClient from '@walletconnect/sign-client';
import QRCode from 'qrcode';
import { idAppLink, isMobile } from './idapp-link.js';

// Provider onboarding page: shows who operates the agents (provider records signed by and anchored from the
// owner account, checked on chain by the gateway) and lets a person add a Verify & Access V1 proof bound to
// the record: a verified representative (age ≥ 18), or the business's legal name from a business identity.
const $ = (s: string, root: ParentNode = document) => root.querySelector(s) as HTMLElement;
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
let lang = new URLSearchParams(location.search).get('lang') ?? '';
try { lang = lang || localStorage.getItem('mg-lang') || 'en'; } catch { lang = lang || 'en'; }

const IDP: Record<string, string> = { '0': 'Concordium testnet IP', '1': 'Notabene', '3': 'Digital Trust Solutions', '4': 'Global FinReg', '5': 'Dataspike' };
const idpName = (did: string) => { const m = /idp:(\d+)/.exec(did); return m ? IDP[m[1]] ?? `IdP ${m[1]}` : did; };
const short = (a: string) => (a.length > 16 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a);
const tx = (h: string, label: string) => `<a href="https://ccdexplorer.io/testnet/transaction/${esc(h)}" target="_blank" rel="noopener">${esc(label)} ↗</a>`;

const TT = {
  en: {
    brand: 'MandateGate · Onboarding', title: 'Who operates these agents',
    intro: 'Before an agent may work on your systems, the account that owns it states which organisation operates it. The gateway checks that statement on Concordium.',
    valid: 'Confirmed by the owner account', invalid: 'Not accepted', agents: 'Agents', owner: 'Owner account', signed: 'Signed by the owner', anchored: 'Recorded on chain by the owner',
    until: 'Valid until', legal: 'Legal name (claimed)', proofs: 'Proofs by people', none: 'No one has added a proof yet.',
    person: 'Verified person confirmed this', business: 'Business legal name proved', via: (t: string, i: string) => `${t === 'identity' ? 'Concordium ID App' : 'Browser Wallet'} · identity from ${i}`,
    btnPerson: 'Confirm as a verified person (ID App)', btnBusiness: 'Prove the business name (ID App)', btnWallet: 'Use Browser Wallet instead',
    businessNote: 'Proving the business name needs a business identity (on testnet: KYB with Global FinReg). The button works as soon as the ID App holds one.',
    openApp: 'Open in Concordium ID App', phoneHint: 'On this phone: tap the button above. On another device: scan the QR code.',
    creating: 'Recording the request on Concordium…', wcStart: 'Creating a connection…', scan: 'Open the Concordium ID App (Testnet) and scan this code.', phone: 'Connected. Check your phone and agree in the ID App…',
    verifying: 'Verifying on Concordium…', done: 'Proof accepted and recorded on chain.', fail: 'Not accepted: ', noWc: 'WalletConnect is not configured on the gateway.', noWallet: 'Concordium Browser Wallet not found.',
    whyTitle: 'What this proves', why: [
      'The owner account itself signed the statement and sent it to the chain, so no one else can claim these agents for an organisation.',
      'A verified person (Concordium identity, no personal data shared) can confirm it; the proof is bound to this exact statement.',
      'With a business identity, the organisation proves its legal name from its identity provider.',
      'The owner can withdraw the statement on chain at any time; the gateway then refuses its agents.',
    ], required: 'Required by this gateway: agents not covered here are refused.', optional: 'Shown for information: this gateway does not yet require it.',
    back: '← Dashboard', reasons: { provider_signature_invalid: 'owner signature does not verify', provider_anchor_not_found: 'anchor transaction not found', provider_anchor_not_from_owner: 'anchor not sent by the owner', provider_anchor_mismatch: 'anchor does not match', provider_attestation_expired: 'expired', provider_attestation_revoked: 'withdrawn by the owner', provider_hash_mismatch: 'record altered' } as Record<string, string>,
  },
  vi: {
    brand: 'MandateGate · Tiếp nhận nhà cung cấp', title: 'Ai vận hành các agent này',
    intro: 'Trước khi một agent được làm việc trên hệ thống của bạn, account sở hữu nó phải khai rõ tổ chức nào vận hành nó. Gateway kiểm tra lời khai đó trên Concordium.',
    valid: 'Account chủ agent đã xác nhận', invalid: 'Không được chấp nhận', agents: 'Agent', owner: 'Account chủ', signed: 'Chủ agent đã ký', anchored: 'Chủ agent đã ghi lên chain',
    until: 'Hiệu lực đến', legal: 'Tên pháp lý (tự khai)', proofs: 'Xác nhận của con người', none: 'Chưa có ai xác nhận.',
    person: 'Một người đã xác minh danh tính xác nhận', business: 'Đã chứng minh tên pháp lý doanh nghiệp', via: (t: string, i: string) => `${t === 'identity' ? 'Concordium ID App' : 'Browser Wallet'} · danh tính do ${i} cấp`,
    btnPerson: 'Xác nhận bằng danh tính đã xác minh (ID App)', btnBusiness: 'Chứng minh tên doanh nghiệp (ID App)', btnWallet: 'Dùng Browser Wallet',
    businessNote: 'Chứng minh tên doanh nghiệp cần danh tính doanh nghiệp (trên testnet: KYB với Global FinReg). Nút này dùng được ngay khi ID App có danh tính đó.',
    openApp: 'Mở bằng Concordium ID App', phoneHint: 'Trên điện thoại này: bấm nút trên. Ở máy khác: quét mã QR.',
    creating: 'Đang ghi yêu cầu lên Concordium…', wcStart: 'Đang tạo kết nối…', scan: 'Mở Concordium ID App (Testnet) và quét mã này.', phone: 'Đã kết nối. Hãy xem điện thoại và đồng ý trong ID App…',
    verifying: 'Đang xác minh trên Concordium…', done: 'Đã chấp nhận và ghi lên chain.', fail: 'Không được chấp nhận: ', noWc: 'Gateway chưa cấu hình WalletConnect.', noWallet: 'Không tìm thấy Concordium Browser Wallet.',
    whyTitle: 'Điều này chứng minh gì', why: [
      'Chính account chủ agent đã ký lời khai và tự gửi lên chain, nên không ai khác nhận vơ các agent này cho một tổ chức được.',
      'Một người đã xác minh danh tính Concordium (không lộ dữ liệu cá nhân) có thể xác nhận; bằng chứng gắn với đúng lời khai này.',
      'Khi có danh tính doanh nghiệp, tổ chức chứng minh tên pháp lý của mình từ nhà cấp danh tính.',
      'Chủ agent có thể rút lời khai trên chain bất cứ lúc nào; khi đó gateway từ chối các agent của họ.',
    ], required: 'Gateway này bắt buộc: agent không có ở đây sẽ bị từ chối.', optional: 'Chỉ để hiển thị: gateway này chưa bắt buộc.',
    back: '← Bảng điều khiển', reasons: { provider_signature_invalid: 'chữ ký của chủ không hợp lệ', provider_anchor_not_found: 'không tìm thấy giao dịch neo', provider_anchor_not_from_owner: 'giao dịch neo không do chủ gửi', provider_anchor_mismatch: 'neo không khớp', provider_attestation_expired: 'đã hết hạn', provider_attestation_revoked: 'chủ đã rút lại', provider_hash_mismatch: 'bản ghi bị sửa' } as Record<string, string>,
  },
};
type L = typeof TT.en;
let T: L = lang === 'vi' ? TT.vi : TT.en;
let data: any = null;

function render() {
  document.documentElement.lang = lang;
  for (const b of document.querySelectorAll<HTMLButtonElement>('.lang button')) b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
  $('#brand').textContent = T.brand; $('#title').textContent = T.title; $('#back').textContent = T.back;
  $('#intro').textContent = `${T.intro} ${data ? (data.required ? T.required : T.optional) : ''}`;
  $('#whyTitle').textContent = T.whyTitle; $('#why').innerHTML = T.why.map((w) => `<li>${esc(w)}</li>`).join('');
  if (!data) return;
  const names = data.display?.agents ?? {};
  $('#list').innerHTML = data.providers.length ? data.providers.map((p: any) => {
    const ag = p.agents.map((t: string) => `${esc(names[t]?.name ?? 'Agent')} <span class="muted">#${esc(t)}</span>`).join(', ');
    const bad = p.reasons.map((r: string) => T.reasons[r] ?? r).join(', ');
    const proofs = p.proofs.length ? p.proofs.map((x: any) => `<div class="proof"><span class="chk">✓</span><div><b>${esc(x.kind === 'business' ? `${T.business}: ${x.legalName}` : T.person)}</b><br>
      <span class="muted">${esc(T.via(x.credentialType, idpName(x.issuer)))} · ${esc(new Date(x.at).toLocaleString())}</span><br>
      <span class="muted">${tx(x.vraTx, 'VRA')}${x.vaaTx ? ' · ' + tx(x.vaaTx, 'VAA') : ''}</span></div></div>`).join('') : `<p class="muted">${esc(T.none)}</p>`;
    return `<section class="card ${p.ok ? 'ok' : 'bad'}" data-hash="${esc(p.hash)}">
      <div class="head"><div class="name">${esc(p.name)}</div><span class="pill ${p.ok ? 'ok' : 'bad'}">${p.ok ? '✓ ' + esc(T.valid) : '✗ ' + esc(T.invalid) + (bad ? ': ' + esc(bad) : '')}</span></div>
      <dl><dt>${esc(T.agents)}</dt><dd>${ag}</dd>
      <dt>${esc(T.owner)}</dt><dd><a href="https://ccdexplorer.io/testnet/account/${esc(p.owner)}" target="_blank" rel="noopener" title="${esc(p.owner)}">${esc(short(p.owner))} ↗</a></dd>
      <dt>${esc(T.signed)}</dt><dd>${p.reasons.some((r: string) => r.startsWith('provider_signature')) ? '<span class="x">✗</span>' : '<span class="chk">✓</span>'} <span class="muted">MGATE/v1/provider · ${esc(p.hash.slice(0, 12))}…</span></dd>
      <dt>${esc(T.anchored)}</dt><dd>${p.reasons.some((r: string) => r.startsWith('provider_anchor')) ? '<span class="x">✗</span>' : '<span class="chk">✓</span>'} ${tx(p.anchorTx, 'MGATE-PROV')}</dd>
      ${p.legalName ? `<dt>${esc(T.legal)}</dt><dd>${esc(p.legalName)}</dd>` : ''}
      <dt>${esc(T.until)}</dt><dd>${esc(new Date(p.expiresAt * 1000).toLocaleDateString())}</dd></dl>
      <h2>${esc(T.proofs)}</h2>${proofs}
      ${data.canProve && p.ok ? `<div class="btns"><button class="act primary" data-mode="person" data-via="idapp">${esc(T.btnPerson)}</button><button class="act" data-mode="business" data-via="idapp">${esc(T.btnBusiness)}</button></div>
      <div class="btns" style="margin-top:8px"><button class="act" style="flex:0 1 auto;min-width:0;border-color:var(--line);color:var(--muted)" data-mode="person" data-via="wallet">${esc(T.btnWallet)}</button></div>
      <p class="muted">${esc(T.businessNote)}</p>
      <div class="qrbox" hidden><a class="openapp" hidden></a><img alt="QR code for the Concordium ID App" width="260" height="260"><p class="muted">${esc(T.scan)}</p></div><p class="status"></p>` : ''}
    </section>`;
  }).join('') : `<p class="muted">-</p>`;
  for (const b of document.querySelectorAll<HTMLButtonElement>('button[data-mode]')) {
    b.addEventListener('click', () => prove(b.closest('section')!, b.dataset.mode as 'person' | 'business', b.dataset.via as 'idapp' | 'wallet'));
  }
}

async function load(refresh = false) {
  const r = await fetch(`/onboarding/data${refresh ? '?refresh=1' : ''}`);
  data = r.ok ? await r.json() : { providers: [] };
  render();
}

const report = (message: string) => { fetch('/dashboard/log', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'idapp', message, where: 'onboarding page', page: location.pathname }) }).catch(() => undefined); };
const within = <X,>(p: Promise<X>, ms: number, err: string) => Promise.race([p, new Promise<X>((_, rej) => setTimeout(() => rej(new Error(err)), ms))]);

async function prove(card: HTMLElement, mode: 'person' | 'business', via: 'idapp' | 'wallet') {
  const status = $('.status', card); const qrbox = $('.qrbox', card);
  const say = (t: string, cls = '') => { status.textContent = t; status.className = `status ${cls}`; };
  const buttons = [...card.querySelectorAll<HTMLButtonElement>('button[data-mode]')];
  buttons.forEach((b) => (b.disabled = true));
  let client: any; let topic: string | undefined;
  try {
    if (via === 'idapp' && !data.walletConnect) throw new Error(T.noWc);
    say(T.creating);
    const rq = await fetch('/onboarding/request', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ hash: card.dataset.hash, mode }) });
    const req = await rq.json();
    if (!rq.ok) throw new Error(req.message ?? req.error ?? String(rq.status));
    const request = VerificationRequestV1.fromJSON(req.request);
    let presentation: unknown;
    if (via === 'wallet') {
      const provider = await detectConcordiumProvider().catch(() => { throw new Error(T.noWallet); });
      await provider.connect?.();
      const pres = await provider.requestVerifiablePresentationV1(request);
      presentation = typeof (pres as any).toJSON === 'function' ? (pres as any).toJSON() : pres;
    } else {
      const { projectId, chainId } = data.walletConnect;
      say(T.wcStart);
      client = await within(SignClient.init({ projectId, metadata: { name: 'MandateGate', description: 'Provider onboarding', url: location.origin, icons: [] } }), 15_000, 'WalletConnect timeout');
      const { uri, approval } = await within<any>(client.connect({ requiredNamespaces: { ccd: {
        methods: ['sign_and_send_transaction', 'sign_message', 'request_verifiable_presentation_v1', 'request_verifiable_presentation'],
        chains: [chainId], events: ['session_ping', 'chain_changed', 'accounts_changed', 'account_disconnected', 'session_event'] } } }), 15_000, 'WalletConnect timeout');
      ($('img', qrbox) as HTMLImageElement).src = await QRCode.toDataURL(uri, { width: 260, margin: 1 });
      qrbox.hidden = false; say(T.scan);
      if (isMobile()) {
        const a = $('.openapp', qrbox) as HTMLAnchorElement;
        a.href = idAppLink(uri); a.textContent = T.openApp; a.hidden = false;
        ($('p', qrbox) as HTMLElement).textContent = T.phoneHint; say(T.phoneHint);
      }
      const session = await approval();
      topic = session.topic; qrbox.hidden = true; say(T.phone);
      const result = await client.request({ topic, chainId, request: { method: 'request_verifiable_presentation_v1', params: request } });
      const vp = result?.verifiablePresentationJson ?? result;
      presentation = typeof vp === 'string' ? JSON.parse(vp) : vp;
    }
    say(T.verifying);
    const rs = await fetch('/onboarding/presentation', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: req.id, presentation }) });
    const out = await rs.json();
    if (!rs.ok) throw new Error(out.message ?? out.error ?? String(rs.status));
    await load();
    const again = document.querySelector<HTMLElement>(`section[data-hash="${card.dataset.hash}"] .status`);
    if (again) { again.textContent = T.done; again.className = 'status ok'; }
  } catch (e) {
    qrbox.hidden = true;
    const msg = e instanceof Error ? e.message : String((e as any)?.message ?? e ?? '');
    say(T.fail + msg, 'bad'); report(msg);
    buttons.forEach((b) => (b.disabled = false));
  } finally {
    if (client && topic) client.disconnect({ topic, reason: { code: 6000, message: 'done' } }).catch(() => undefined);
  }
}

for (const b of document.querySelectorAll<HTMLButtonElement>('.lang button')) {
  b.addEventListener('click', () => { lang = b.dataset.lang!; T = lang === 'vi' ? TT.vi : TT.en; try { localStorage.setItem('mg-lang', lang); } catch { /* private mode */ } render(); });
}
render();
load(true);
