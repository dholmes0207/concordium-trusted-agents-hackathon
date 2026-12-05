import { detectConcordiumProvider } from '@concordium/browser-wallet-api-helpers';
import { VerificationRequestV1 } from '@concordium/web-sdk';
import SignClient from '@walletconnect/sign-client';
import QRCode from 'qrcode';
import { idAppLink, isMobile } from './idapp-link.js';
import { checkApprovalDigest } from './digest-check.js';

// Approval page client: shows the held action in plain words (English or Vietnamese), asks the
// engineer's Concordium Browser Wallet for a Verify & Access V1 presentation of the anchored request,
// and posts it back to the gateway. The wallet does not display the context, so this page does.
const id = location.pathname.split('/').filter(Boolean).pop()!;
let salt = new URLSearchParams(location.hash.slice(1)).get('salt') ?? undefined;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
let lang = new URLSearchParams(location.search).get('lang') ?? '';
try { lang = lang || localStorage.getItem('mg-lang') || 'en'; } catch { lang = lang || 'en'; }
const VI = lang === 'vi';
const T = VI ? {
  kicker: 'Cần bạn duyệt', kDone: 'Đã duyệt', kClosed: 'Đã đóng', wants: 'muốn', sub: 'Hành động rủi ro: gateway giữ lại cho tới khi một kỹ sư có danh tính Concordium đồng ý.',
  facts: ['Chỉ áp dụng cho đúng hành động này, một lần.', 'Ví hoặc ID App chỉ chứng minh bạn là người đã xác minh; không chia sẻ dữ liệu cá nhân.', 'Lần duyệt được ghi lên Concordium.'],
  approve: 'Duyệt bằng ví Concordium', reject: 'Từ chối', tech: 'Chi tiết kỹ thuật', note: 'Ví và ID App không hiển thị nội dung hành động, vì vậy hãy đọc kỹ ở trang này.',
  waiting: (t: string) => `Đang chờ bạn duyệt (hết hạn lúc ${t}).`, status: (s: string) => `Trạng thái: ${s}`, opening: 'Đang mở ví…', verifying: 'Đang xác minh trên Concordium…',
  approved: (via: string, idp: string) => `Đã duyệt bằng ${via} · danh tính do ${idp} cấp.`, viaIdApp: 'Concordium ID App', viaWallet: 'ví Concordium (Browser Wallet)', cred: 'Mã bằng chứng', notApproved: (r: string) => `Không được duyệt: ${r}`, noWallet: 'Không tìm thấy Concordium Browser Wallet. Hãy cài, chuyển sang Testnet rồi tải lại trang.',
  walletError: 'Lỗi ví: ', salt: 'Quyền này chỉ định một người duyệt cụ thể: nhập mã người duyệt mà Acme Ops đã gửi bạn (hoặc mở link có #salt=…).', saltLabel: 'Mã người duyệt', unknown: 'Không tìm thấy yêu cầu duyệt.',
  dOk: (d: string) => `✓ Trình duyệt của bạn đã tự kiểm: nội dung trên khớp với yêu cầu đã ghi lên Concordium (D ${d}…).`, dBad: '✗ Nội dung hiển thị KHÔNG khớp với yêu cầu đã ghi lên chain. Đừng duyệt.',
  namedNote: 'Chỉ kỹ sư được chỉ định trong phiếu giao việc mới duyệt được. ID App sẽ chia sẻ họ và tên của bạn với gateway của khách hàng để đối chiếu; tên không được ghi lên chain.',
  vra: 'Yêu cầu đã ghi lên chain', vaa: 'Lần duyệt đã ghi lên chain',
  openApp: 'Mở bằng Concordium ID App', phoneHint: 'Trên điện thoại này: bấm nút trên để mở ID App. Ở máy khác: quét mã QR.',
  idapp: 'Duyệt bằng Concordium ID App', wcStart: 'Đang tạo kết nối…', scan: 'Mở Concordium ID App (Testnet) và quét mã này. Ứng dụng sẽ hiện yêu cầu để bạn đồng ý.',
  phone: 'Đã kết nối. Hãy xem điện thoại và đồng ý trong ID App…', wcFail: 'Không kết nối được WalletConnect (kiểm tra walletConnect.projectId và mạng).', noWc: 'Gateway chưa cấu hình WalletConnect (walletConnect.projectId).', declined: 'Bạn đã từ chối trong ID App.',
  a: { 'logs.read': 'đọc log của {s}', 'service.status': 'kiểm tra trạng thái {s}', 'service.restart': 'khởi động lại {s}', 'service.scale': 'đổi số bản chạy của {s} thành {n}', 'deploy.prod': 'triển khai {s} {v}', 'data.delete': 'xoá dữ liệu của {s}' } as Record<string, string>,
} : {
  kicker: 'Approval needed', kDone: 'Approved', kClosed: 'Closed', wants: 'wants to', sub: 'A high-risk action: the gateway holds it until an engineer with a Concordium identity agrees.',
  facts: ['Applies to this exact action, once.', 'Your wallet or ID App only proves you are a verified person; no personal data is shared.', 'Your approval is recorded on Concordium.'],
  approve: 'Approve with Concordium wallet', reject: 'Reject', tech: 'Technical details', note: 'Your wallet and the ID App do not show the action itself, so read it here.',
  waiting: (t: string) => `Waiting for your approval (expires at ${t}).`, status: (s: string) => `Status: ${s}`, opening: 'Opening the wallet…', verifying: 'Verifying on Concordium…',
  approved: (via: string, idp: string) => `Approved with the ${via} · identity from ${idp}.`, viaIdApp: 'Concordium ID App', viaWallet: 'Concordium Browser Wallet', cred: 'Credential', notApproved: (r: string) => `Not approved: ${r}`, noWallet: 'Concordium Browser Wallet not found. Install it, switch it to Testnet, and reload this page.',
  walletError: 'Wallet error: ', salt: 'These permissions name a specific approver: enter the approver code your provider gave you (or open the link that includes #salt=…).', saltLabel: 'Approver code', unknown: 'Unknown approval.',
  dOk: (d: string) => `✓ Checked in your browser: what you see matches the request recorded on Concordium (D ${d}…).`, dBad: '✗ What is shown does NOT match the request recorded on chain. Do not approve.',
  namedNote: 'Only the engineer named in the work order can approve. The ID App shares your first and last name with the customer\'s gateway to check this; your name is not written on chain.',
  vra: 'Request recorded on chain', vaa: 'Approval recorded on chain',
  openApp: 'Open in Concordium ID App', phoneHint: 'On this phone: tap the button above to open the ID App. On another device: scan the QR code.',
  idapp: 'Approve with Concordium ID App', wcStart: 'Creating a connection…', scan: 'Open the Concordium ID App (Testnet) and scan this code. It will show the request for you to approve.',
  phone: 'Connected. Check your phone and approve in the ID App…', wcFail: 'Could not reach WalletConnect (check walletConnect.projectId and the network).', noWc: 'WalletConnect is not configured on the gateway (walletConnect.projectId).', declined: 'You declined in the ID App.',
  a: { 'logs.read': 'read the logs of {s}', 'service.status': 'check the status of {s}', 'service.restart': 'restart {s}', 'service.scale': 'scale {s} to {n}', 'deploy.prod': 'deploy {s} {v}', 'data.delete': 'delete the data of {s}' } as Record<string, string>,
};
document.documentElement.lang = lang;

const IDP: Record<string, string> = { '0': 'Concordium testnet IP', '1': 'Notabene', '3': 'Digital Trust Solutions', '4': 'Global FinReg', '5': 'Dataspike' };
const shortId = (v: string) => (v.length > 34 ? `${v.slice(0, 26)}…${v.slice(-6)}` : v);
/** "Approved with the ID App / Browser Wallet · identity from <IdP>", plus the shortened credential id (full id on hover). */
function showApproved(ap: { credentialId?: string; issuer?: string } | null) {
  const id = String(ap?.credentialId ?? '');
  const via = /:encidcred:/.test(id) ? T.viaIdApp : T.viaWallet;
  const m = /idp:(\d+)/.exec(String(ap?.issuer ?? ''));
  const st = $('#status');
  st.textContent = T.approved(via, m ? IDP[m[1]] ?? `IdP ${m[1]}` : '?');
  if (id) {
    const small = document.createElement('div');
    small.className = 'cred'; small.title = id; small.textContent = `${T.cred}: ${shortId(id)}`;
    st.appendChild(small);
  }
}

function headline(d: any): string {
  const disp = d.display ?? {}, agentId = d.subject.agentTokenId, ag = disp.agents?.[agentId];
  const who = ag ? `${ag.name}${ag.org ? ` (${ag.org})` : ''}` : `Agent #${agentId}`;
  const svcKey = String(d.params?.service ?? d.subject.resource.replace(/^svc:/, ''));
  const svc = disp.services?.[svcKey] ?? svcKey;
  const tpl = T.a[d.subject.action] ?? `${d.subject.action} {s}`;
  return `${who} ${T.wants} ${tpl.replace('{s}', svc).replace('{v}', String(d.params?.version ?? '')).replace('{n}', String(d.params?.replicas ?? ''))}`.trim().replace(/\s+/g, ' ') + '?';
}

async function load() {
  const r = await fetch(`/approvals/${id}/data`);
  if (!r.ok) { $('#status').textContent = T.unknown; return null; }
  const d = await r.json();
  $('#kicker').textContent = T.kicker; $('#headline').textContent = headline(d); $('#sub').textContent = T.sub;
  $('#facts').innerHTML = T.facts.map((f) => `<li>${f}</li>`).join('');
  $('#approve').textContent = T.approve; $('#approve-idapp').textContent = T.idapp; $('#reject').textContent = T.reject; $('#techsum').textContent = T.tech; $('#note').textContent = T.note;
  $('#vra').textContent = T.vra; $('#vaa').textContent = T.vaa;
  $('#consent').textContent = d.consent;
  $('#fields').textContent = JSON.stringify({ subject: d.subject, params: d.params, digest: d.digest, vraTx: d.vraTx }, null, 2);
  $('#status').textContent = d.status === 'pending' ? T.waiting(new Date(d.subject.expiresAt * 1000).toLocaleTimeString()) : T.status(`${d.status}${d.reason ? ` (${d.reason})` : ''}`);
  if (d.status === 'approved' && d.approver) showApproved(d.approver);
  // Once decided, the card says so and the buttons go away.
  const closed = d.status !== 'pending' && d.status !== 'creating';
  ($('.btns') as HTMLElement).style.display = closed ? 'none' : '';
  $('#kicker').textContent = !closed ? T.kicker : d.status === 'approved' ? T.kDone : T.kClosed;
  $('#kicker').style.color = !closed ? '' : d.status === 'approved' ? 'var(--ok)' : 'var(--bad)';
  ($('.ask') as HTMLElement).style.borderColor = !closed ? '' : d.status === 'approved' ? 'var(--ok)' : 'var(--line)';
  if (d.vaaTx) { const a = $('#vaa') as HTMLAnchorElement; a.href = `https://ccdexplorer.io/testnet/transaction/${d.vaaTx}`; a.hidden = false; }
  if (d.vraTx) ($('#vra') as HTMLAnchorElement).href = `https://ccdexplorer.io/testnet/transaction/${d.vraTx}`;
  // What you see is what you sign: recompute D from the shown fields and compare with the anchored request.
  const chk = d.request ? checkApprovalDigest(d.subject, d.params, d.request) : null;
  if (chk) {
    $('#dcheck').textContent = chk.ok ? T.dOk(chk.digest.slice(0, 12)) : T.dBad;
    $('#dcheck').className = chk.ok ? 'dok' : 'dbad';
    if (!chk.ok) report(`approval digest check failed: ${chk.why}`);
  }
  const blocked = !!chk && !chk.ok;
  ($('#approve') as HTMLButtonElement).disabled = d.status !== 'pending' || blocked;
  ($('#reject') as HTMLButtonElement).disabled = d.status !== 'pending';
  ($('#approve-idapp') as HTMLButtonElement).disabled = d.status !== 'pending' || blocked;
  if (!d.walletConnect) ($('#approve-idapp') as HTMLElement).hidden = true;
  if (salt === undefined && d.needsSalt && d.status === 'pending') {
    $('#warn').textContent = T.salt;
    ($('#saltbox') as HTMLElement).hidden = false; $('#saltlabel').textContent = T.saltLabel;
  }
  if (d.approverMethod === 'id-name' && d.status === 'pending') $('#note').textContent = `${T.note} ${T.namedNote}`;
  return d;
}

async function approve() {
  const d = await load();
  if (!d || d.status !== 'pending') return;
  $('#status').textContent = T.opening;
  try {
    const provider = await detectConcordiumProvider().catch(() => { throw new Error(T.noWallet); });
    await provider.connect?.();
    const request = VerificationRequestV1.fromJSON(d.request);
    const pres = await provider.requestVerifiablePresentationV1(request);
    await submit(typeof (pres as any).toJSON === 'function' ? (pres as any).toJSON() : pres);
  } catch (e) {
    $('#status').textContent = T.walletError + (e instanceof Error ? e.message : String(e ?? 'request declined'));
  }
}

/** Sends a presentation (from the Browser Wallet or the ID App) to the gateway, which verifies it on chain. */
async function submit(json: unknown) {
  $('#status').textContent = T.verifying;
  const resp = await fetch(`/approvals/${id}/presentation`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ presentation: json, salt: salt ?? (($('#saltin') as HTMLInputElement).value.trim() || undefined) }),
  });
  const out = await resp.json();
  await load();
  if (out.status === 'approved') showApproved(out.approver); else $('#status').textContent = T.notApproved(out.reason ?? out.status);
  if (out.vaaTx) { const a = $('#vaa') as HTMLAnchorElement; a.href = `https://ccdexplorer.io/testnet/transaction/${out.vaaTx}`; a.hidden = false; }
}

// The Concordium ID App speaks WalletConnect: same namespace and methods as Concordium's own verification UI.
const report = (message: string) => { fetch('/dashboard/log', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'idapp', message, where: 'approval page', page: location.pathname }) }).catch(() => undefined); };
const within = <X,>(p: Promise<X>, ms: number, err: string) => Promise.race([p, new Promise<X>((_, rej) => setTimeout(() => rej(new Error(err)), ms))]);

async function approveWithIdApp() {
  const d = await load();
  if (!d || d.status !== 'pending') return;
  if (!d.walletConnect) { $('#status').textContent = T.noWc; return; }
  const { projectId, chainId } = d.walletConnect;
  $('#status').textContent = T.wcStart;
  let client: any; let topic: string | undefined;
  try {
    client = await within(SignClient.init({ projectId, metadata: { name: 'MandateGate', description: 'Approve an action held by MandateGate', url: location.origin, icons: [] } }), 15_000, T.wcFail);
    const { uri, approval } = await within<any>(client.connect({
      requiredNamespaces: { ccd: {
        methods: ['sign_and_send_transaction', 'sign_message', 'request_verifiable_presentation_v1', 'request_verifiable_presentation'],
        chains: [chainId], events: ['session_ping', 'chain_changed', 'accounts_changed', 'account_disconnected', 'session_event'] } },
    }), 15_000, T.wcFail);
    if (!uri) throw new Error('no WalletConnect URI');
    ($('#qr') as HTMLImageElement).src = await QRCode.toDataURL(uri, { width: 240, margin: 1 });
    $('#qrhint').textContent = T.scan; ($('#qrbox') as HTMLElement).hidden = false;
    $('#status').textContent = T.scan;
    // Same phone: a deep link opens the ID App directly with this WalletConnect pairing.
    if (isMobile()) {
      const a = $('#openapp') as HTMLAnchorElement;
      a.href = idAppLink(uri); a.textContent = T.openApp; a.hidden = false;
      $('#qrhint').textContent = T.phoneHint; $('#status').textContent = T.phoneHint;
    }
    const session = await approval();
    topic = session.topic;
    ($('#qrbox') as HTMLElement).hidden = true;
    $('#status').textContent = T.phone;
    const request = VerificationRequestV1.fromJSON(d.request);
    const result = await client.request({ topic, chainId, request: { method: 'request_verifiable_presentation_v1', params: request } });
    const vp = result?.verifiablePresentationJson ?? result;
    await submit(typeof vp === 'string' ? JSON.parse(vp) : vp);
  } catch (e) {
    ($('#qrbox') as HTMLElement).hidden = true;
    const msg = e instanceof Error ? e.message : String((e as any)?.message ?? e ?? '');
    $('#status').textContent = /reject|declin|denied|cancel/i.test(msg) ? T.declined : msg === T.wcFail ? T.wcFail : T.walletError + msg;
    report(msg);
  } finally {
    if (client && topic) client.disconnect({ topic, reason: { code: 6000, message: 'done' } }).catch(() => undefined);
  }
}

async function reject() {
  // With sign-in on, rejecting needs an approver's session and its CSRF token.
  const me = await fetch('/auth/me').then((r) => (r.ok ? r.json() : null)).catch(() => null) as { csrf?: string } | null;
  const resp = await fetch(`/approvals/${id}/reject`, { method: 'POST', headers: me?.csrf ? { 'x-csrf-token': me.csrf } : {} });
  if (resp.status === 401 || resp.status === 403) {
    $('#status').textContent = document.documentElement.lang === 'vi'
      ? 'Cần đăng nhập với vai trò Người duyệt hoặc Chủ sở hữu để từ chối.'
      : 'Sign in as an approver or owner to reject.';
    return;
  }
  await resp.json();
  await load();
}

$('#approve').addEventListener('click', approve);
$('#approve-idapp').addEventListener('click', approveWithIdApp);
$('#reject').addEventListener('click', reject);
load();
