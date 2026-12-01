import { detectConcordiumProvider } from '@concordium/browser-wallet-api-helpers';
import { VerificationRequestV1 } from '@concordium/web-sdk';

// Approval page client: shows the held action in plain words (English or Vietnamese), asks the
// engineer's Concordium Browser Wallet for a Verify & Access V1 presentation of the anchored request,
// and posts it back to the gateway. The wallet does not display the context, so this page does.
const id = location.pathname.split('/').filter(Boolean).pop()!;
const salt = new URLSearchParams(location.hash.slice(1)).get('salt') ?? undefined;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
let lang = new URLSearchParams(location.search).get('lang') ?? '';
try { lang = lang || localStorage.getItem('mg-lang') || 'en'; } catch { lang = lang || 'en'; }
const VI = lang === 'vi';
const T = VI ? {
  kicker: 'Cần bạn duyệt', wants: 'muốn', sub: 'Hành động rủi ro: gateway giữ lại cho tới khi một kỹ sư có danh tính Concordium đồng ý.',
  facts: ['Chỉ áp dụng cho đúng hành động này, một lần.', 'Ví chỉ chứng minh bạn là người đã xác minh; không chia sẻ dữ liệu cá nhân.', 'Lần duyệt được ghi lên Concordium.'],
  approve: 'Duyệt bằng ví Concordium', reject: 'Từ chối', tech: 'Chi tiết kỹ thuật', note: 'Ví không hiển thị nội dung hành động, vì vậy hãy đọc kỹ ở trang này.',
  waiting: (t: string) => `Đang chờ bạn duyệt (hết hạn lúc ${t}).`, status: (s: string) => `Trạng thái: ${s}`, opening: 'Đang mở ví…', verifying: 'Đang xác minh trên Concordium…',
  approved: (c: string) => `Đã duyệt. Người duyệt: ${c}`, notApproved: (r: string) => `Không được duyệt: ${r}`, noWallet: 'Không tìm thấy Concordium Browser Wallet. Hãy cài, chuyển sang Testnet rồi tải lại trang.',
  walletError: 'Lỗi ví: ', salt: 'Quyền này chỉ định một người duyệt cụ thể: hãy mở đúng đường link có #salt=…', unknown: 'Không tìm thấy yêu cầu duyệt.',
  vra: 'Yêu cầu đã ghi lên chain', vaa: 'Lần duyệt đã ghi lên chain',
  a: { 'logs.read': 'đọc log của {s}', 'service.status': 'kiểm tra trạng thái {s}', 'service.restart': 'khởi động lại {s}', 'service.scale': 'đổi số bản chạy của {s} thành {n}', 'deploy.prod': 'triển khai {s} {v}', 'data.delete': 'xoá dữ liệu của {s}' } as Record<string, string>,
} : {
  kicker: 'Approval needed', wants: 'wants to', sub: 'A high-risk action: the gateway holds it until an engineer with a Concordium identity agrees.',
  facts: ['Applies to this exact action, once.', 'Your wallet only proves you are a verified person; no personal data is shared.', 'Your approval is recorded on Concordium.'],
  approve: 'Approve with Concordium wallet', reject: 'Reject', tech: 'Technical details', note: 'Your wallet does not show what you are approving, so read it here.',
  waiting: (t: string) => `Waiting for your approval (expires at ${t}).`, status: (s: string) => `Status: ${s}`, opening: 'Opening the wallet…', verifying: 'Verifying on Concordium…',
  approved: (c: string) => `Approved by ${c}`, notApproved: (r: string) => `Not approved: ${r}`, noWallet: 'Concordium Browser Wallet not found. Install it, switch it to Testnet, and reload this page.',
  walletError: 'Wallet error: ', salt: 'These permissions name a specific approver: open the link that includes #salt=…', unknown: 'Unknown approval.',
  vra: 'Request recorded on chain', vaa: 'Approval recorded on chain',
  a: { 'logs.read': 'read the logs of {s}', 'service.status': 'check the status of {s}', 'service.restart': 'restart {s}', 'service.scale': 'scale {s} to {n}', 'deploy.prod': 'deploy {s} {v}', 'data.delete': 'delete the data of {s}' } as Record<string, string>,
};
document.documentElement.lang = lang;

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
  $('#approve').textContent = T.approve; $('#reject').textContent = T.reject; $('#techsum').textContent = T.tech; $('#note').textContent = T.note;
  $('#vra').textContent = T.vra; $('#vaa').textContent = T.vaa;
  $('#consent').textContent = d.consent;
  $('#fields').textContent = JSON.stringify({ subject: d.subject, params: d.params, digest: d.digest, vraTx: d.vraTx }, null, 2);
  $('#status').textContent = d.status === 'pending' ? T.waiting(new Date(d.subject.expiresAt * 1000).toLocaleTimeString()) : T.status(`${d.status}${d.reason ? ` (${d.reason})` : ''}`);
  if (d.vraTx) ($('#vra') as HTMLAnchorElement).href = `https://ccdexplorer.io/testnet/transaction/${d.vraTx}`;
  ($('#approve') as HTMLButtonElement).disabled = d.status !== 'pending';
  ($('#reject') as HTMLButtonElement).disabled = d.status !== 'pending';
  if (salt === undefined && d.needsSalt) $('#warn').textContent = T.salt;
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
    const json = typeof (pres as any).toJSON === 'function' ? (pres as any).toJSON() : pres;
    $('#status').textContent = T.verifying;
    const resp = await fetch(`/approvals/${id}/presentation`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ presentation: json, salt }),
    });
    const out = await resp.json();
    await load();
    $('#status').textContent = out.status === 'approved' ? T.approved(out.approver?.credentialId) : T.notApproved(out.reason ?? out.status);
    if (out.vaaTx) { const a = $('#vaa') as HTMLAnchorElement; a.href = `https://ccdexplorer.io/testnet/transaction/${out.vaaTx}`; a.hidden = false; }
  } catch (e) {
    $('#status').textContent = T.walletError + (e instanceof Error ? e.message : String(e ?? 'request declined'));
  }
}

async function reject() {
  const resp = await fetch(`/approvals/${id}/reject`, { method: 'POST' });
  await resp.json();
  await load();
}

$('#approve').addEventListener('click', approve);
$('#reject').addEventListener('click', reject);
load();
