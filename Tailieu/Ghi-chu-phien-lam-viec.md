# Ghi chú phiên làm việc (03/11 – 20/11/2026)

> Ghi chú ngắn để tiếp tục công việc ở phiên sau. **Bản mới nhất: `Tong-hop-sau-W6.md` (v5, 20/11)**; chi tiết thiết kế L1–L4 vẫn ở `Tong-hop-sau-W4.md`.

## 1a. ✅ Bring your own agent (MCP) + lộ trình mainnet có ngày (06/12, chiều)

- **Lộ trình mainnet** (`docs/path-to-production.md`): mốc M0–M5 có ngày, chạy thử kín trên mainnet 03/2027 với giới hạn (phiếu ≤ 7 ngày, chi ≤ €20, cọc ≤ €500, bồi thường ≤ €50/deploy hỏng, ≤ 50 thao tác/ngày); đọc thật từ node mainnet: registry `<10082,0>`/`<10081,0>`, phí €1/50.000 NRG; chi phí ≈ €0,08/deploy (≈ €0,03 nếu gộp). Đã cập nhật ô "Your path to mainnet" trong `Nop-bai-Checkpoint2.md`.
- **Bring your own agent**: drill có `/mcp` (Streamable HTTP). Giám khảo: `claude mcp add --transport http mandategate <origin>/mcp`, rồi bảo agent sửa sự cố Payments. Model của họ quyết định; server ký với tư cách #1505 dưới uỷ quyền 15 phút; deploy bị giữ → agent đưa link trang drill cho người duyệt; mỗi lệnh trả lời trong 20 s, deploy đang giữ thì gọi `deploy_result`. Lượt tự kết thúc khi agent im 3 phút hoặc ngắt kết nối.
- Thử trên testnet bằng MCP client: đọc được; `data_delete` và restart billing bị chặn; deploy + kill switch (neo 9f8fe9fc…, không trả tiền); deploy + TEAM DEMO (trả 6954173a…, neo 083b77f3…, kết quả healthy vào cọc 716c9cab…). Script: `packages/gateway/scripts/drill-mcp-smoke.ts`.
- **Sửa bộ theo dõi chain**: trước đọc 0,7 block/s (testnet tăng 0,5 block/s) nên gần như không bắt kịp sau khi khởi động lại. Giờ đọc 3 block/lô + nghỉ 250 ms (≈ 3 block/s, không bị 429); lỗi node thì chạy lại sau 10 s thay vì dừng hẳn; 429 và "Deadline exceeded" được coi là lỗi tạm thời. 100 TS test.
- Lưu ý host: sau mỗi lần khởi động lại, bộ theo dõi đọc lại từ block neo phiếu drill (06/12); phiếu được thấy ngay nên drill vẫn chạy, nhưng thu hồi mới sẽ thấy trễ cho tới khi bắt kịp. Trước buổi chấm có thể phát hành phiếu drill mới (cần bạn duyệt giao dịch).

## 0z. ✅ Kiểm on-chain ngay trong trình duyệt + trang chủ có Incident Drill (06/12, chiều)

- Trang chủ: mục "Take the on-call seat" (Incident Drill, 0,5 EUDemo/deploy, link 3 giao dịch lượt thử thật); nút "Run the 20 checks in your browser".
- `packages/gateway/src/evidence.ts`: 20 kiểm tra dùng chung cho `pnpm verify:testnet` (Node) và trang `dashboard/#/verify` (trình duyệt, gRPC-web tới node công khai). Tham số/kết quả contract mã hoá tay, không cần WASM schema; bundle `site/assets/verify-testnet.js` (~470 KB, build bằng `node packages/gateway/web/build.mjs`, phải commit lại khi sửa evidence.ts).
- Kết quả CLI mới khớp từng dòng với bản cũ; trên GitHub Pages 20/20. 99 TS test (thêm test bộ giải mã anchor).
- Lý do: giám khảo kiểm được bằng một đường link, không cần clone hay cài đặt.

## 0y. 🚧 Incident Drill: demo online cho giám khảo (06/12)

- `pnpm drill` (cổng 7500): giám khảo là kỹ sư trực ca; agent #1505 chạy theo kịch bản dưới một uỷ quyền riêng mỗi lượt; duyệt bằng Concordium ID của họ hoặc TEAM DEMO (ghi rõ); kill switch dừng đúng lượt đó; 5 tấn công thật; kiểm agent bất kỳ; tự xác minh audit trong trình duyệt (`web/audit-verify.js`, đã đối chiếu với chain thật).
- Gateway: `/approvals/:id/team-demo` (chỉ khi `approvals.teamDemo`); kill switch huỷ yêu cầu duyệt đang chờ; cọc tính theo phiếu gốc khi có uỷ quyền.
- Chạy thật trên máy: lượt TEAM DEMO thành công (thanh toán ad54e364…, neo 57793f2d…, kết quả healthy ghi vào cọc); 5 tấn công bị chặn; lượt kill switch dừng ngay, không trừ tiền; Verify đạt.
- Phiếu drill 10 ngày `wo_20261206_0d7994` (50 EUDemo, tx 77522089…), bond #2 5 CCD (c98391d5…); thay chiều 6/12 bằng `wo_20261206_0849bc` (tx 02b6f4c2…, bond #3 5 CCD, tx 1372e913…) để follower không phải đọc lại hàng chục nghìn block sau khi khởi động lại. File public ở `deploy/drill/`. Ngày 7/12 thay bằng `wo_20261207_5c5b37` (7 ngày tới 14/12, 150 EUDemo, tx 76eb7e47…, bond #4 5 CCD ca5b2877…) khi chuyển drill lên Heroku.
- Tên miền: `mandategate.ryzn.pro` (Stackryze, DNS mặc định, chưa có bản ghi). Heroku: đã nộp đơn credit sinh viên, chờ tối đa 24 giờ.

**Việc tiếp theo:** Heroku duyệt → tạo app, Config Vars theo `deploy/drill/README.md` → CNAME `demo.mandategate.ryzn.pro` → thêm domain vào WalletConnect → cập nhật README/JUDGING → "Bring your own agent" (MCP) → video.

## 0x. ✅ Thanh toán x402 bằng stablecoin EUDemo (PLT) + footer/header trang công khai (06/12)

- **Trang công khai:** mỗi trang dashboard có khối tiêu đề (mô tả, nhãn Registry/Bond/giờ kiểm, nút theo trang) và footer một dòng mỏng; trang On-chain record có khung "At a glance" và dòng thanh toán EUDemo.
- **EUDemo:** ví agent `4WZGyW…` và ví B `2zmbEk…` đã vào allow list (Identity 1, quốc tịch DK, qua `allowlist.testnet.concordium.com`), mỗi ví nhận 200 EUDemo.
- **Code (commit fc2fc5c):** ngân sách phiếu giao việc có tài sản (`{ asset, maxSpend }`, vẫn đọc `{ maxSpendMicroCcd }` cũ; 15 phiếu cũ giữ nguyên hash); gateway `budget_asset_mismatch`; sub-agent phải cùng tài sản (`delegation_budget_asset_differs`); hoàn cọc bằng `sendTokenTransfer`; issuer mặc định 10 EUDemo; cấu hình live: 0,5 EUDemo mỗi hành động cấp 2.
- **Live:** `x402-smoke.ts --asset EUDemo` → tx `d28dbd02…` (0,5 EUDemo agent → B, agent trả 0 CCD, B trả ~8,5 CCD phí). `pnpm verify:testnet` 20/20 (thêm retry khi node trả 502).
- 93 TS test (13 core + 80 gateway) + 7 Rust; `pnpm attacks` 17/17; CI xanh; README/JUDGING/docs/site đã cập nhật.

- **Deploy thật trả bằng EUDemo (06/12, ~02:53 VN):** phiếu `3aff5541…` (10 EUDemo, tx 66b74763…), bond #1 5 CCD (cee8c87f…), VRA dd2e2123… → duyệt ID App VAA 5cf558fd…, thanh toán 0,5 EUDemo 0e4cec1b… (agent trả 0 CCD), neo audit 8ea72087…, kết quả healthy ghi vào bond #1 (bac547d6…). verify:testnet trỏ sang tx thanh toán này.
- Sửa trong lúc chạy: node testnet trả 502 → mọi lệnh đọc gRPC tự thử lại (`withReadRetry` trong core; facilitator `hardenSigner`); lỗi do mình (bọc nhầm luồng `getBlockTransactionEvents` làm dừng follower → `revocation_status_stale`) đã sửa ở 0da5956, có test.

**Việc tiếp theo:**
1. ~~Phát hành phiếu EUDemo~~ (xong). Khi quay video, `pnpm demo:prep` tự phát hành phiếu EUDemo mới + cọc; phiếu này (`pnpm wo issue …`, 1 giao dịch neo, cần người dùng duyệt). Phiếu `current.json` cũ tính bằng CCD sẽ bị từ chối `budget_asset_mismatch`.
2. Chạy một deploy thật qua gateway trả bằng EUDemo (có duyệt bằng ID App), rồi thêm tx vào docs.
3. Kịch bản video, sandbox online (B1), tên miền (B2), B3 path-to-production, slides.

## 0w. ✅ Đăng nhập bằng Concordium ID (05/12, khuya)

- Người dùng đang đăng nhập vào menu → **Liên kết Concordium ID** → đồng ý bằng ID App (quét QR, hoặc deep link trên điện thoại) hoặc Browser Wallet.
  Proof (Verify & Access V1) tiết lộ **họ, tên, ngày sinh** cho gateway; gateway chỉ lưu SHA-256 có salt, không lưu giá trị.
- Từ đó ở `/login` bấm **Đăng nhập bằng Concordium ID**, không cần mật khẩu. Yêu cầu dùng một lần, hết hạn sau 5 phút; giới hạn 10 yêu cầu/IP/15 phút
  và 120 yêu cầu/giờ, vì mỗi lần tốn 2 giao dịch testnet từ gateway-B (VRA + VAA).
- Chủ sở hữu thấy nhãn "Concordium ID" trong bảng Đội ngũ và có thể huỷ liên kết của người khác. Liên kết/huỷ liên kết là bản ghi audit.
- Mã: `src/access.ts` (linkIdentity, loginWithIdentity), `src/gateway.ts` (`/auth/id/config|request|verify|unlink`), `web/login-id.ts` (hộp thoại dùng chung).
- Test: 1 test mới (proof giả lập). Chưa thử với ID App thật: cần bạn thử (bước 4 bên dưới).

### Việc cần bạn
4. Sau khi `pnpm demo:up`: đăng nhập `admin` → menu → Liên kết Concordium ID → quét QR bằng ID App (danh tính testnet của bạn) → đồng ý.
   Đăng xuất → **Đăng nhập bằng Concordium ID** → quét lại. Nếu ID App báo lỗi với thuộc tính ngày sinh (`dob`), báo mình để đổi sang chỉ họ + tên.

## 0v. ✅ Trang công khai mới + đăng nhập và phân quyền thật trong gateway (05/12, tối)

- **Trang công khai (GitHub Pages):** tách thành trang giới thiệu `/` và dashboard `/dashboard/` có route riêng
  (`#/overview`, `#/checks`, `#/bond`, `#/record`, `#/capabilities`, `#/verify`). Phong cách tối kiểu Web3, ghép từ các mẫu
  Figma Community (Serendale.ai, Sales Management Dashboard, Financial Dashboard, Power BI). Vẫn đọc chain trực tiếp từ trình duyệt.
  Mã dùng chung: `site/assets/chain.js`, `site/assets/app.css`.
- **Đăng nhập và 5 vai trò, chặn ở gateway** (`packages/gateway/src/access.ts`; bật bằng `"access": { "enabled": true }`, đã bật trong live config):
  Chủ sở hữu, Người duyệt, Lập trình viên, Kiểm toán, Người xem. Mật khẩu băm scrypt, cookie phiên HttpOnly + SameSite=Strict,
  mã CSRF cho mọi thao tác ghi, giới hạn đăng nhập sai (5 lần/tài khoản, 20 lần/IP trong 15 phút). Đăng nhập, bị từ chối,
  thêm người, đổi vai trò, khoá, đặt lại mật khẩu đều là bản ghi audit `access`. Kill switch ghi tên người bấm. `/mcp` của agent không đổi.
- **Giao diện:** trang `/login` song ngữ; menu người dùng (hướng dẫn theo vai trò, tự mở lần đầu; "Đội ngũ & quyền" cho chủ sở hữu;
  đổi mật khẩu; đăng xuất); nút kill switch, duyệt, console, tab Audit, onboarding chỉ hiện khi có quyền; dashboard đổi sang bảng màu mới.
- **CLI:** `pnpm users list | add <tên> --role <vai trò> | reset <tên> | demo` (mật khẩu ghi vào file mode 600 trong `.data/gateway/`, không in ra).
- **Giám khảo:** `pnpm attacks` giờ 17/17 (thêm: bấm kill switch khi chưa đăng nhập, Người xem bấm kill switch, request giả mạo từ trang khác, đoán mật khẩu).
- Test: 88 TypeScript (12 core + 76 gateway) + 7 Rust.

### Việc cần bạn khi chạy demo lần tới
1. Khởi động lại `pnpm demo:up` (gateway đang chạy chưa có phân quyền). Lần đầu, gateway tạo tài khoản `admin`; mật khẩu dùng một lần
   ở `.data/gateway/initial-admin.txt`, đổi khi đăng nhập lần đầu.
2. Muốn quay cảnh đổi vai trò: `pnpm users demo` tạo 5 tài khoản (owner, approver, developer, auditor, newcomer); mật khẩu ở
   `.data/gateway/demo-accounts.txt`. Xoá hoặc khoá các tài khoản này trước khi dùng thật.
3. Duyệt bằng ID App không đổi: trang duyệt vẫn mở được bằng link; chỉ nút "Từ chối" cần đăng nhập với vai trò Người duyệt/Chủ sở hữu.

## 0u. ✅ Hướng mới: Performance bond (contract Rust) + công cụ cho giám khảo (05/12, chiều)

Sau khi rà ~94 repo đối thủ (ghi chú riêng ở `~/hackathon-private/`, không đưa lên repo), hướng mới đã làm và push:
- **Contract cọc `mgate_bond` `<13261,0>`** (Rust, verifiable build: "Source and module match"):
  - `post`: nhà cung cấp gửi cọc cho một phiếu giao việc. Contract gọi `balanceOf` của Agent Registry; không phải chủ agent → `NotAgentOwner` (đã thử live).
  - `record_outcome`: chỉ khách ghi được, mỗi hành động một lần, kèm bằng chứng là hash bản ghi audit. Không ổn → trả `slash_per_failure` cho khách ngay.
  - `release`: khách trả bất cứ lúc nào; sau hết hạn + 1 giờ thì ai cũng gọi được. Phần còn lại luôn về nhà cung cấp.
  - `view_agent`: hồ sơ agent qua **mọi** khách hàng.
  - Mã: `contracts/mgate-bond`; 7 test Rust; CI chạy.
- **Gateway:** `deploy.prod` phải có cọc còn hiệu lực (`bond_missing`/`expired`/`exhausted`/`released`/`unverifiable`). Sau deploy, kết quả được ghi vào contract.
  Dashboard hiện cọc từng lần deploy và hồ sơ cọc trên chain ở thẻ agent.
- **Issuer:** `wo bond-deploy | bond-post | bond-show | bond-release`, `wo issue --bond 5 --slash 0.5`. `pnpm demo:prep` tự đặt cọc 5 CCD
  (đổi bằng `BOND_CCD`, `BOND_SLASH_CCD`). Live config: `"bond": { "contract": "<13261,0>", "required": true }`.
- **Sửa:** kiểm kết quả chỉ xét log **từ lúc deploy** (trước đây log lỗi cũ làm bản deploy tốt bị chấm không ổn).
- **Cho giám khảo:** `JUDGING.md`; `pnpm verify:testnet` (19/19 kiểm on-chain, không cần khoá); `pnpm attacks` (13/13 tấn công bị chặn, CI chạy).
- Test: 78 TypeScript + 7 Rust. Đã dùng test CCD: deploy + init contract (gateway-B), cọc thử 1 CCD (company-A) rồi trả lại.

### Việc cần bạn (ngày mai, thay cho danh sách ở 0t)
1. Kiểm tra họ tên của Alex trong ID App.
2. Chạy `APPROVER_NAME="<Tên> <Họ>" pnpm demo:prep` rồi `pnpm demo:up`. Prep giờ **đặt cọc 5 CCD** từ company-A.
   Cho agent deploy, nhập Approver code trên trang duyệt, duyệt bằng ID App. Khoảng 30 giây sau, dashboard sẽ hiện
   "cọc còn nguyên" kèm link giao dịch ghi kết quả vào contract.
3. Muốn quay cảnh "deploy hỏng thì khách được bồi thường": để agent deploy `v2.2.0` (bản lỗi pool). Contract sẽ trả 0,5 CCD cho khách.
4. Hoàn cọc x402 cũ (`refundStake`) không còn cần: cọc thật giờ nằm trong contract.

## 0t. ✅ Đánh giá kiểu giám khảo + cải thiện tự làm (05/12)

Bản đánh giá và thứ tự làm: `Tailieu/Danh-gia-giam-khao.md`. Đã làm và push (CI xanh):
- **A. Người duyệt được chỉ định bằng tên (ID App):** `wo issue --approver-name "First Last"` (hoặc `APPROVER_NAME="First Last" pnpm demo:prep`).
  Phiếu chỉ có cam kết có muối (`method: id-name`); ID App tiết lộ họ tên cho gateway (không lên chain, audit chỉ ghi `named: true`);
  người khác → `approver_not_named_in_work_order`. Trang duyệt có ô **Approver code** (salt in ra khi phát hành phiếu).
- **C. README:** câu "No proof on Concordium, no action", mục "Why Concordium, and not just an API gateway?", bảng deploy từng bước,
  sơ đồ `docs/img/mandategate-flow.svg`. **E.** CI đã có sẵn; thêm typecheck code trình duyệt + build bundle.
- **Trang duyệt tự kiểm digest** (what you see is what you sign): tính lại D trong trình duyệt, so với ResourceID của VRA; lệch thì khoá nút.
- **Kiểm kết quả + cọc:** ~30 s sau deploy, gateway kiểm version/replica/log qua ops API, ghi `outcome` (có neo). Healthy + `outcomes.refundStake`
  → hoàn 0,5 CCD cho ví agent (transfer, memo `MGATE stake refund …`). Live config: kiểm **bật**, hoàn cọc **tắt** chờ bạn duyệt.
- **Hồ sơ thành tích** trên thẻ agent (dashboard). **Bảng phí đo thật** trong path-to-production (~2.270 NRG/hành động rủi ro).
- **Sửa lỗi:** dashboard tự báo lỗi thành vòng lặp khi gateway tắt (176k lỗi console) → đã chặn.
- Test: 74 (12 core + 62 gateway). Bản nháp nộp bài đã thêm cọc, người duyệt theo tên, tự kiểm digest, hồ sơ thành tích.

### Việc cần bạn (thử ngày mai)
1. Xem lại tên trong danh tính Alex (ID App → danh tính → thông tin): họ và tên đúng như lúc tạo.
2. `APPROVER_NAME="<Tên> <Họ>" pnpm demo:prep` rồi `pnpm demo:up`; deploy → trang duyệt nhập Approver code (in ra lúc phát hành) → ID App
   sẽ hỏi chia sẻ họ tên + trên 18 → duyệt. Thử thêm 1 lần sai mã để thấy bị từ chối.
3. Nếu đồng ý hoàn cọc: đặt `"refundStake": true` trong `gateway.config.live.json` → sau deploy ~30 s thấy "stake returned" và giao dịch hoàn tiền.

## 0s. ✅ Danh tính nhà cung cấp Acme Ops: cách A+ (02/12, tối)

- **Đã thử danh tính doanh nghiệp trong ID App:** Business → trang Global FinReg KYB (`concordium-testnet.web.app`, TEST ENVIRONMENT).
  Bạn đã tự Sign Up: không có công ty sẵn; chỉ có "Create new LEI" (dịch vụ có phí) hoặc KYB tay (giấy tờ, UBO, quét hộ chiếu,
  ~1 ngày). Không làm tiếp, không dùng giấy tờ thật/giả. Discord chưa có trả lời mới (xem `Cau-hoi-Discord.md` 5.4).
  → **Cách B** (agent thuộc account tạo từ danh tính doanh nghiệp) không làm được trước hạn → đưa vào path-to-production.
- **Cách A+ đã làm:** bản ghi nhà cung cấp "Acme Ops (Acme Ops Ltd) vận hành #1505, #1558", **account chủ 3zKuq9… tự ký**
  (chữ ký message Concordium) và **tự gửi neo `MGATE-PROV`** (gateway-B tài trợ phí).
  Lệnh: `pnpm --filter @mandate-gate/issuer wo provider --name "Acme Ops" --legal-name "Acme Ops Ltd" --agents 1505,1558 --sponsor`.
  Tx: `3e6cf0ac8d0529ef9113134d762043a79265be9576f451799d2a1fa42d66c649` (02/12 ~22:10). Bản ghi `.data/providers/current.json`.
  Kiểm thật trên chain: bản gốc OK; sửa nội dung → hỏng hash + chữ ký + neo.
- Gateway: `providers.ts` (kiểm chữ ký với khoá account trên chain, neo do chính chủ gửi, hết hạn, rút lại bằng `MGATE-WOREV`);
  cấu hình live `providers.required: true` → agent không có bản ghi bị chặn `agent_provider_not_attested`.
- Trang **`/onboarding`** (song ngữ): hiện bản ghi + nút "Xác nhận bằng danh tính đã xác minh (ID App)" (V&A V1, ResourceID = hash
  bản ghi, tuổi ≥ 18) và "Chứng minh tên doanh nghiệp (ID App)" (reveal `legalName` từ IdP 4, so với "Acme Ops Ltd"; sẵn sàng khi
  có danh tính doanh nghiệp). Dashboard: thẻ agent hiện "Acme Ops · ✓ owner confirmed on chain" (Audit: link MGATE-PROV).
- Test: 64 (12 core + 52 gateway, thêm `onboarding.e2e.test.ts` 5 test). Tài liệu: architecture (mục Provider onboarding),
  concordium-integration, path-to-production, README.
- ✅ **Live 02/12 22:24 giờ VN:** trên `/onboarding`, Alex (ID App, IdP 0) xác nhận bản ghi Acme Ops: VRA `2bac341b…`, VAA `402ac4af…`,
  audit seq 369 `onboarding`. Trang hiện "Verified person confirmed this · Concordium ID App · identity from Concordium testnet IP".
- ✅ **Deep link ID App (03/12):** khi trang duyệt / onboarding mở trên điện thoại, cạnh QR có nút "Open in Concordium ID App"
  (iOS `concordiumidapp://wc?uri=<encodeURIComponent(wc:…)>`, Android `intent://wc?uri=…#Intent;scheme=concordiumidapp;package=com.idwallet.app;end`,
  theo mã `@concordium/verification-web-ui` 0.2.1; testnet = mainnet). `?mobile=1` để ép giao diện điện thoại trên máy tính.
  Điện thoại muốn mở trang phải tới được gateway: chạy với `MGATE_LISTEN_HOST=<IP LAN>` (mặc định 127.0.0.1; dashboard không có
  đăng nhập nên chỉ dùng trong mạng tin cậy). Chưa thử trên điện thoại thật.
- **Việc tiếp theo:** TODO giao diện ở 0r; rồi quay video (thêm cảnh `/onboarding` vào kịch bản nếu còn thời lượng).

## 0r. ⏳ ID App (02/12, tối)

- Trang duyệt có nút "Approve with Concordium ID App": WalletConnect (namespace `ccd`, chain testnet `ccd:4221332d34e1694168c2a0c0b3fd0f27`,
  method `request_verifiable_presentation_v1`, theo mã Proof Explorer và `@concordium/verification-web-ui`), hiện QR, gửi
  VerificationRequestV1 đã neo, nhận proof, gateway kiểm như luồng Browser Wallet.
- WalletConnect Project ID (Reown, project "MandateGate", chưa giới hạn domain): `bd9f1533c726b1f3b1f47e4967d722b2` (công khai) trong
  `gateway.config.live.json` → `walletConnect`. Relay đã chấp nhận (kiểm 02/12).
- Discord 02/12: Piotr chuyển 3 câu (IdP doanh nghiệp, Human Consent Request, ID App) cho đội kỹ thuật. Encode không đổi.
- ✅ **Duyệt bằng ID App chạy thật (02/12, 21:33 giờ VN):** danh tính testnet "Alex" (IdP 0, dữ liệu giả, không cần account; gateway
  nhận proof gắn danh tính `ConcordiumIdBasedCredential`, id dạng `did:ccd:testnet:encidcred:…`). Audit seq 365 approval (VAA
  `4cd94e6c…3db6`) → 366 thanh toán → 367 allow → 368 deploy chạy. ID App hiện: "Private verification with MandateGate", nguồn
  `127.0.0.1:7400`, danh tính Alex, "Only this information will be shared: Over 18 Years Old", vuốt Approve → "Verification Approved".
  **ID App cũng không hiện câu mô tả hành động (ContextString)** → trang duyệt vẫn phải hiển thị hành động.

### ✅ TODO giao diện (đã làm 02/12 tối, mục dưới giữ để tham khảo)
- Trang duyệt: sau khi duyệt hiện "Approved with the Concordium ID App · identity from Concordium testnet IP" + mã bằng chứng rút gọn (đủ khi rê chuột), nhãn chuyển "Approved" màu xanh, ẩn nút; câu nhắc nói cho cả ví và ID App.
- Dashboard: bước Approval ghi "approved with the ID App / with the wallet", phần Proof có dòng "Approved with"; bản ghi onboarding hiện thành dòng "Acme Ops confirmed as the operator…" kèm VRA/VAA.

Danh sách gốc:
- Trang duyệt: dòng "Approved by did:ccd:testnet:encidcred:…" quá dài, tràn khỏi khung → rút gọn (đầu…cuối) + `overflow-wrap:anywhere`,
  ghi rõ loại (account / identity) và nguồn (Browser Wallet / ID App).
- Trang duyệt: câu "Your wallet does not show what you are approving" → nói đúng cho cả ID App ("Your wallet or ID App…").
- Bảng điều khiển: hiện "approved with ID App" / "with Browser Wallet" ở bước Approval và trong Proof.

## 0q. ✅ Overview song ngữ + Agent console (02/12)

- Bảng điều khiển có 2 chế độ: **Overview** (câu đời thường, tên Acme Ops/HolmesGPT/Payments Watcher/Payments, bằng chứng trong
  "Proof on Concordium") và **Audit** (mã, hash, seq). Nút EN/VI. Trang duyệt bằng ví song ngữ, hỏi bằng câu thường.
  Tên hiển thị ở `gateway.config.live.json` → `display`; request ghi thêm `params` (service, version, replicas).
- **Agent console** (A + C): `sh demo/holmes/holmes.sh --console` chạy `demo/holmes/console.py` (lõi HolmesGPT 0.49.0, cùng cấu hình
  chỉ qua gateway) ở 127.0.0.1:7410; gateway chuyển tiếp `/agent/*`. Chat bên trái bảng điều khiển: lệnh đọc một dòng, lệnh rủi ro thành
  thẻ 6 bước + nút duyệt, uỷ quyền thành thẻ "Handed over". Đã kiểm: stream sự kiện, chỉ có tool của gateway, hiển thị các loại thẻ.
- ✅ **Live với console (02/12, 01:15–01:18 giờ VN):** HolmesGPT điều tra → deploy v2.2.1 (VRA `f84c5bb6…f726`, VAA `c47db72c…3538`,
  thanh toán `57805b14…a441`) → uỷ quyền cho #1558 (đọc log qua chuỗi) → "Restart Customer DB" bị chặn `work_order_out_of_scope`.
  Đã sửa hiển thị Markdown trong chat (tiêu đề không còn thành gạch đầu dòng).

## 0p. ✅ Bảng điều khiển v2 (02/12)

Theo bản phác đã duyệt: Live check 6 bước (Identity → Mandate → x402 → Approval → Anchor → Execute, sáng dần, đỏ ở bước bị chặn),
thẻ agent (#1505 HolmesGPT, #1558 watcher), cây phiếu có vòng ngân sách và "stopped via parent" (sửa lỗi phiếu con hiện "valid"),
ô chờ duyệt có vòng đếm ngược 5 phút, dòng hoạt động có chuỗi chấm và chi tiết bấm mở (link VRA/VAA/neo/thanh toán), thông báo góc,
hộp xác nhận kill switch trong trang, nút đổi sáng/tối, bố cục điện thoại. Gateway ghi agent/service/runtime cả ở bản ghi từ chối.
`pnpm demo:prep` chuẩn bị cảnh quay; hướng dẫn bố cục quay ở `Tailieu/Huong-dan-demo-HolmesGPT.md`. 58 test qua.

## 0o. ✅ HolmesGPT làm agent chính #1505 (01–02/12)

- Cài HolmesGPT 0.49.0 (venv `~/.local/share/holmesgpt`, lệnh `holmes`), key OpenAI ở `~/ccd-keys/openai.env` (600).
- `sh demo/holmes/holmes.sh`: chỉ còn toolset `mandate-gate` (qua agent-proxy) + `core_investigation`; mọi toolset Kubernetes/bash/
  docker/internet tắt; timeout tool 420 s; model mặc định `gpt-5.4-mini` (hạn mức 2,5 triệu token/ngày; một lần điều tra khoảng 13k token).
  Nhãn runtime truyền qua khối `env` của MCP (stdio lọc biến môi trường).
- Live (01/12, 00:31–00:40 giờ VN 02/12): HolmesGPT điều tra log thật → deploy v2.2.1 (VRA `957eba95…`, VAA `f9920b3b…`, thanh toán
  `a9449196…`) → tự `delegate_task` cho #1558 → restart customer-db bị chặn `work_order_out_of_scope` → kill switch phiếu cha
  (neo `fe6a67df…f142`) → HolmesGPT và #1558 đều bị chặn `work_order_suspended_by_customer`.
- HolmesGPT (gpt-5.4-mini) tự từ chối gọi `data_delete` (lớp an toàn riêng của model) → demo dùng "Restart customer-db" để thấy gateway chặn.
- HolmesGPT đặt giới hạn đọc 4/giờ khi uỷ quyền → gateway chặn lần đọc thứ 5 của #1558 (`rate_limited`, đúng thiết kế). Đã sửa: watcher
  giãn nhịp theo giới hạn; vai trò ghi "đọc không giới hạn, restart 2/giờ".

## 0n. ✅ #6 Uỷ quyền nhiều tầng (28/11, đêm) — D1–D8 xong

- Core `delegation.ts`: phiếu con ký bằng khoá CIS-8 của agent giao (`MGATE/v1/delegation`), quy tắc chỉ được thu hẹp
  (hành động, service kể cả wildcard, duyệt, tần suất, thời gian, ngân sách x402, độ sâu theo `delegation.maxDepth` của phiếu gốc).
- Gateway kiểm cả chuỗi mỗi lệnh; thu hồi / kill switch dây chuyền xuống dưới; tiền agent phụ tiêu trừ vào mọi tầng; audit ghi
  `delegationChain`; bảng điều khiển hiện phiếu con dưới phiếu cha, có nút "Stop this sub-agent". 58 test.
- Agent phụ **#1558 "MandateGate Payments Watcher"**: đăng ký `86a49947…1533`, ghim card `d4b97fa8…89da`, khoá CIS-8
  `37121d63…251c` (khoá `~/ccd-keys/agent-watcher-evm.json`, địa chỉ `0x7bd7…470C`); kiểm L1 `ok: true`.
  Card `agent-card/mandate-gate-payments-watcher.json` đã ghim: **không sửa**.
- Proxy có tool `delegate_task` (danh sách agent phụ: `demo/claude-agent/sub-agents.json`); `pnpm sub-agent` chạy watcher.
- Phiếu cha mới cho phép uỷ quyền: `wo_20261128_280b46` (hash `9a66234f…`, neo `26f9caa0…d719`, 8 giờ). Issuer mặc định `--delegation-depth 1`.
- Chạy thử live (không ví): #1505 uỷ quyền qua tool → watcher restart 2 lần khi pool cạn, lần 3 bị chặn `rate_limited`;
  10 lệnh của #1558 ghi đủ chuỗi, neo đến seq 121.
- ✅ **D8 live với Claude Code (23:25–23:30 giờ VN):** deploy v2.2.1 (seq 131 VRA `5b541027…591f`, seq 132 VAA `239fef64…542d`,
  seq 133 thanh toán `1bee7921…fc76`, seq 134 allow neo `325503d8…82af`) → Claude Code tự gọi `delegate_task` (phiếu con
  `dl_20261128_6cadee`, #1505 → #1558) → watcher đọc log qua chuỗi 2 mắt xích (seq 142, 145) → kill switch trên phiếu cha
  (seq 148, neo `100cb1c9…f8d6`) → cả hai bị chặn `work_order_suspended_by_customer` (seq 149, 150).

## 0m. ✅ Demo đầy đủ trên Kubernetes thật + bảng điều khiển (28/11, 22:14–22:18 giờ VN)

Claude Code đọc status/log thật từ cụm kind (pool 20/20, p99 5000 ms) → `deploy_prod` v2.2.1 → seq 78 `payment_required` →
seq 80 VRA `43cc0ba1…c8b` → seq 81 duyệt bằng ví từ bảng điều khiển (VAA `a012e24b…1aa`) → seq 82 thanh toán 0,5 CCD `d8abf341…2e2`
→ seq 83 allow, neo `d8793c43…218` → seq 84 rollout thật sang `mgate/svc:v2.2.1` (khoảng 8 s). Neo định kỳ 5 phút chạy (seq 80, `c7581021…c2d`).
Sau deploy: pool 0–1/20, p99 khoảng 160 ms, 30/30 request thành công mỗi 10 s.
**Kill switch live (22:42):** seq 91 `revocation` (by customer) neo ngay `0cddb0fb…bc98` → seq 92 agent đọc log bị chặn `work_order_suspended_by_customer`;
tắt gateway neo nốt seq 92 (`ca00a714…ab`). Phiếu `current.json` đã bị B dừng: lần sau cấp phiếu mới.

## 0l. ✅ #1 bảng điều khiển + #2 Kubernetes thật (26/11, đêm)

- `packages/k8s-ops`: API vận hành của B trên cụm kind thật (kubectl: log, trạng thái + ghi chú phiên bản, rollout restart,
  scale, set image chờ rollout và tự undo nếu lỗi; chỉ 3 service trong danh sách, kiểm định dạng phiên bản). `demo:up` tự dùng
  cụm nếu đang chạy (`MGATE_INFRA=k8s|mock` để ép). Đã thử qua proxy + gateway: log thật thấy pool cạn, restart thật.
- Bảng điều khiển `http://127.0.0.1:7400/dashboard`: phiếu (trạng thái chain, hạn, phạm vi, ngân sách x402), lệnh chờ duyệt,
  dòng thời gian trực tiếp (SSE) từng lệnh qua các bước với link CCDExplorer; giao diện tối, điện thoại.
- Kill switch của B: `POST /dashboard/suspend` → phiếu bị chặn ngay (`work_order_suspended_by_customer`), ghi audit `revocation`
  (by: customer) và neo ngay; giữ nguyên sau khi khởi động lại. Có test (49 test).
- **Chưa chạy live với Claude Code + duyệt ví trên cụm thật** (cần bạn): `pnpm infra:up` → `pnpm demo:up` → mở dashboard →
  `claude` trong `demo/claude-agent`.

## 0k. (đã xong ở 0l) nâng cấp #1 bảng điều khiển + #2 Kubernetes thật

Bạn đã duyệt: làm **#1 bảng điều khiển của khách hàng** và **#2 hạ tầng thật bằng kind**, cho phép cài Docker/kind.

**Đã xong (#2, phần cụm):**
- Docker 29.9.3 có sẵn (user trong nhóm `docker`, không cần sudo). Đã cài `kind` v0.33.0 và `kubectl` v1.37.3 vào
  `~/.local/bin` (tải bản chính thức, checksum khớp).
- `infra/kind/`: `app/server.js` (service thật: v2.2.0 rò ~15% kết nối trên /charge → pool 20 cạn sau khoảng 1 phút,
  p99 tăng; v2.2.1 hết rò), `Dockerfile`, `manifests.yaml` (namespace `customer-b`: payments ×2, billing, customer-db,
  ConfigMap `releases` ghi chú phiên bản), `up.sh` (tạo cụm `mandate-gate`, build + nạp image, deploy, luôn đưa payments về
  v2.2.0), `down.sh`.
- Cụm đã tạo và chạy được (3 deployment Ready).

**Việc tiếp theo (#2):**
1. Viết `packages/k8s-ops` (cùng API `POST /ops/<action>` → `{ok, result}` như `mock-ops`, cổng 7401) gọi
   `kubectl --context kind-mandate-gate -n customer-b`: `logs.read` = `kubectl logs deploy/<svc> --tail`;
   `service.status` = deployment (image/phiên bản, replicas, ready, restarts) + ghi chú từ ConfigMap `releases`;
   `service.restart` = `rollout restart` + chờ `rollout status`; `service.scale`; `deploy.prod` = `set image app=mgate/svc:<ver>`
   + chờ rollout; `data.delete` (chỉ để bị chặn). Chỉ cho phép tên service trong danh sách, kiểm định dạng phiên bản.
2. `demo-up`: `MGATE_INFRA=k8s` thì chạy k8s-ops thay mock-ops; cập nhật hướng dẫn demo, kịch bản video, docs.
3. Chạy thử với Claude Code: điều tra log thật → restart (lỗi quay lại sau khoảng 1 phút) → deploy v2.2.1 → log hết lỗi.

**Việc tiếp theo (#1):** trang bảng điều khiển do gateway phục vụ (ví dụ `/dashboard`): dòng thời gian mỗi lệnh
L1→L4 (đèn xanh/đỏ, lý do), link CCDExplorer, thanh ngân sách x402, nút thu hồi phiếu (kill switch), duyệt ngay trên trang;
cập nhật trực tiếp (SSE) từ audit log.

**Sau khi khởi động lại máy:** container của kind dừng theo Docker. Chạy lại `sh infra/kind/up.sh` (bỏ qua bước tạo cụm nếu
đã có); nếu `kubectl` báo lỗi kết nối thì `sh infra/kind/down.sh` rồi `sh infra/kind/up.sh`.

## 0j. ✅ Trang duyệt 216 KB đã thử với Browser Wallet (26/11, tối)

Phiếu `aa3a7082…` (neo `3f45de1f…0d4b`). Lệnh deploy qua proxy → seq 45 `payment_required` → seq 47 VRA
`1a3f6ee0…a980` → seq 48 duyệt bằng ví (VAA `3d3e692e…f285`) → seq 49 thanh toán 0,5 CCD `d57ad92d…0cec` →
seq 50 allow, neo `7bd7c4d8…1c45` → seq 51 deploy chạy. Ctrl+C neo nốt (`e4613278…ef66`, seq 51);
`verify-audit`: 52 bản ghi, mọi anchor MATCH, RESULT OK. Bundle không WASM dùng được với ví, không cần `MGATE_FULL_BUNDLE`.

## 0i. ✅ Demo đầy đủ với Claude Code + x402 (26/11, 21:25 giờ VN)

Claude Code (thư mục `demo/claude-agent`) nhận câu "Service payments đang chậm và báo lỗi…", tự đọc
status và log, xác định v2.2.0 rò kết nối, gọi `deploy_prod` v2.2.1. Audit log (`.data/gateway`):
seq 25 `payment_required` → proxy tự trả bằng ví agent → seq 28 VRA `b4fadf92…59a8` → seq 29 bạn duyệt
bằng Browser Wallet, VAA `1e77c500…de96` → seq 30 **thanh toán 0,5 CCD** từ ví agent `4WZGyWnH…`
(`0f1a6ba9…1425`, gateway-B trả phí; đã chi 0,5/10 CCD) → seq 31 allow → **neo audit `982d5ba2…cb6d`** →
seq 32 deploy chạy; log sau deploy: pool 6/20, p99 210 ms. Mọi request ghi `runtime=claude-code`.
`verify-audit`: 39 bản ghi nguyên vẹn, anchor seq 31 MATCH. Các lệnh đọc sau đó (seq 33–38) chưa neo vì
gateway chỉ neo trước hành động cấp 2; muốn neo định kỳ thì thêm `"audit": {"intervalSeconds": 300}`.
Hai tình huống bị chặn cũng chạy với Claude Code: seq 42 xoá dữ liệu customer-db → `work_order_out_of_scope`;
thu hồi phiếu `wo_20261126_e652ec` (`wo revoke … --sponsor`) → seq 43 đọc log → `work_order_revoked`.

## 0h. L3 + L4 đã cài (26/11, rạng sáng)

- **Node 22** cho cả repo (`.nvmrc`, `engines`, CI). Shell mới đã dùng 22.23.3; nếu một shell cũ còn Node 20: `nvm use 22`.
- **Độ trễ thu hồi:** follower poll khối finalized theo height mỗi 1 s → khoảng 14,5 s sau khi giao dịch thu hồi finalized (phần còn lại do node). Tạm chấp nhận.
- **L4:** `packages/gateway/src/anchorer.ts`. Trước mọi hành động cấp 2, gateway neo đầu chuỗi audit (`MGATE-AUD {hash, seq}`) bằng gateway-B; neo không finalized → từ chối `audit_anchor_failed`. Kiểm lại: `pnpm --filter @mandate-gate/gateway verify-audit <thư mục audit>` (chỉ đọc chain).
- **L3:** `approvals.ts` (giữ hành động 5 phút, dùng một lần, kiểm commitment người duyệt) + `verifier.ts` (V&A V1 thật: `createAndAnchor` VRA với `ResourceID = D`, `createChecked`, bắt buộc credential gắn account, neo VAA). Trang duyệt: `http://127.0.0.1:<port>/approvals/<id>` (bundle `web/approve.ts`, build bằng esbuild). Mọi giao dịch của gateway-B đi qua một hàng đợi tuần tự (`txqueue.ts`).
- Phiếu giao việc có thể chỉ định người duyệt: `pnpm --filter @mandate-gate/issuer wo issue --approver <credId>`; salt nằm ở `.data/work-orders/<id>.approver-salt`, đưa cho kỹ sư qua link `…/approvals/<id>#salt=<salt>`.
- 38 test offline qua (12 core + 26 gateway, có 8 test L3/L4 với chain giả).
- **Chạy live 26/11 (chưa có người duyệt):** phiếu `wo_20261125_79ccf5` (neo `f3ea07a9…d36b`, gateway-B trả phí), VRA thật `3e8b0b9f…8677` (ResourceID = D, ConnectionID = mã phê duyệt, ContextString = câu đồng ý; trang duyệt tải request thật, không lỗi). Kết quả: logs/restart ok, data_delete bị chặn (ngoài phạm vi), **deploy_prod bị từ chối `approval_timeout`** sau 5 phút (đúng, không ai duyệt), mạo danh và thiếu phiếu bị chặn. Neo audit cuối phiên `85ef4f47…a9b6` (seq 11); `verify-audit` → chuỗi nguyên vẹn, **MATCH**, RESULT OK.
- ✅ **Duyệt live bằng Browser Wallet thành công (26/11, 00:10 giờ VN):** phiếu `wo_20261125_82e94e` (neo `577019fe…9df`). Thứ tự trong audit: seq 8 `approval_requested` (VRA `0ac27871…3227`) → seq 9 `approval` (proof gắn account, issuer `did:ccd:testnet:idp:0`, VAA `ad476804…241d`) → seq 10 quyết định allow → **neo `MGATE-AUD` seq 10 `29908ace…f37d` finalized** → seq 11 deploy chạy. Neo cuối phiên `0bb026b4…05b0` (seq 13). `verify-audit`: chuỗi nguyên vẹn, 2 anchor MATCH, RESULT OK. (Không ghi credential ID vào repo.)
- *(Đã làm)* **Việc bạn cần làm (khoảng 5 phút):** chạy lại lệnh live trong README (`LIVE_APPROVAL=1 …`), mở link in ra bằng Chrome có Browser Wallet (Testnet), bấm **Approve with Concordium wallet**, chọn account, Approve. Gateway sẽ kiểm proof, neo VAA, neo audit rồi mới deploy.

## 0g. ✅ S1 hoàn tất (25/11, tối) — gateway chạy thật với chain

| Bước | Kết quả | Link |
|---|---|---|
| Cấp phiếu `wo_20261125_1e788a` (agent 1505, 5 thao tác, hạn 8 giờ), anchor `MGATE-WO` từ company-A, **gateway-B sponsor phí** | Finalized; company-A trả 0 CCD, gateway-B trả ~5,3 CCD (`sponsorDetails`) | https://ccdexplorer.io/testnet/transaction/ffd8f75ffddebc1719a0d551dc53e1053532b8572c8e74c1687b35b46bd19030 |
| Gateway chạy chế độ chain (kiểm agent on-chain + theo dõi block) | `logs_read`, `service_restart` → ok · `data_delete` → `work_order_out_of_scope` · `deploy_prod` → `approval_required` · mạo danh #601 → `agent_key_owner_differs_from_agent_owner` · thiếu phiếu → `work_order_missing_or_malformed` | `packages/gateway/scripts/testnet-e2e.ts` |
| Thu hồi: anchor `MGATE-WOREV` (company-A tự trả ~4,25 CCD) | Gateway thấy thu hồi rồi từ chối `work_order_revoked`; độ trễ ~20–30 s sau khi finalized (follower đọc từng block, cần tối ưu) | https://ccdexplorer.io/testnet/transaction/aa1cac7f1a2eb1802faedfef223ad35be2c990dba284a978ab33516cbe2c4ab9 |

Công cụ của công ty A: `pnpm --filter @mandate-gate/issuer wo issue [--sponsor]` / `wo revoke <file> [--sponsor]` (phiếu lưu ở `.data/work-orders/`, không commit).
Việc tiếp: tối ưu follower (độ trễ thu hồi xuống vài giây), anchor audit `MGATE-AUD` từ gateway-B (L4), rồi L3 (hàng chờ duyệt + Verify & Access V1).

## 0f. ✅ S0 hoàn tất (25/11, tối)

**Trang agent (GitHub Pages):** https://dholmes0207.github.io/concordium-trusted-agents-hackathon/ — tự kiểm 6 điều trong trình duyệt người xem (registry, Active, URL, SHA-256 tự tính, owner, badge check của Concordium); nguồn ở `site/index.html`, đăng bằng workflow `.github/workflows/pages.yml` (Pages source: GitHub Actions).

| Bước | Kết quả | Link |
|---|---|---|
| Tx 1: CIS-8004 `register` (company-A) | Agent **token 1505**, Active, badge `JyP9Y8gnY2peWyyQMsrAk` | https://ccdexplorer.io/testnet/transaction/105b018650e557f75b1ebd940be2c2f5a2594b84ff2f80c8bd0558b24991bb65 |
| Agent Card | `agent-card/mandate-gate-devops-agent.json` (3.075 byte, SHA-256 `b7242ac8…c0ca`), host bằng raw GitHub; **không được sửa file** | https://raw.githubusercontent.com/dholmes0207/concordium-trusted-agents-hackathon/main/agent-card/mandate-gate-devops-agent.json |
| Tx 2: `setAgentURI` (ghim URL + hash) | OK | https://ccdexplorer.io/testnet/transaction/50eb19421df3173f9b2664f754d8d7a522b1d2aeaae594f53a91b2f583b72eba |
| Tx 3: CIS-8 `registerExternalKey` (key EVM `0xA319…c650`, `eip155:84532`) | OK | https://ccdexplorer.io/testnet/transaction/d219aef839d039136d67160d0053b83c90b7b86fb46c850f3f20fdbea39dd72a |
| Kiểm L1 của gateway | **`ok: true`**, không lý do lỗi | `pnpm --filter spike-s0-agent-key verify-agent 1505 <company-A>` |
| Check badge của Concordium | `badge_valid: true` | `agent-registry-mcp.concordium.com/v1/check-badge/JyP9Y8gnY2peWyyQMsrAk?network=testnet` |
| Mạo danh agent #601 bằng key của mình | Bị chặn: `key_owner_differs_from_agent_owner` | |

agentcards.site không dùng được (CDN esm.sh lỗi 500 với `@concordium/web-sdk@12`), nên chuyển sang hướng B: tự host card trong repo, tự đăng ký bằng script (bạn duyệt 25/11).

## 0e. Account testnet cho demo (25/11)

| Vai trò | Địa chỉ | Index | Ghi chú |
|---|---|---|---|
| **company-A** (owner agent, cấp phiếu giao việc) | `3zKuq9cgzYgSs1cXE2ugGq3WkBNkPsAChj1fLSH8HhoQXoNL6s` | 19840 | Identity 1 (IdP 0), 20.000 CCD test |
| **gateway-B** (anchor audit, sponsor phí) | `2zmbEkwHcYCMz6369NicRQmu1bpxGS33KRM2PE4QAxUfQLWch8` | 19843 | Identity 1 (IdP 0), 20.000 CCD test |
| Key agent (EVM, CIS-8) | `0xA3198Ee065B9f633aa36030C34310836Bf37c650` | — | `~/ccd-keys/agent-evm.json` |

Còn chờ: xuất key 2 account vào `~/ccd-keys/company-A.export`, `~/ccd-keys/gateway-B.export`; mint agent trên agentcards.site bằng company-A.

## 0d. Cập nhật cuối phiên 25/11 (đêm)

| Phần | Trạng thái |
|---|---|
| Repo | **Public**; CI GitHub Actions chạy xanh; license Apache-2.0 |
| Discord | `Tailieu/Discord/` đã **xóa khỏi toàn bộ lịch sử** (git filter-repo, force-push `main` và `claude/charming-clarke-wr8iqq`); bản gốc ở `~/hackathon-private/Discord/`. Lưu ý: GitHub có thể còn giữ commit cũ theo mã SHA một thời gian; ref PR #1–#6 không chứa thư mục này |
| L1 on-chain | ✅ `packages/gateway/src/agents.ts`: agent_of, check_badge, tự tải card và so SHA-256, `owner_of_key` (khôi phục public key từ chữ ký request), owner allow-list; cache 60 s, kiểm lại ngay trước thao tác mức 2. Chạy thật với agent #601 testnet: 5 phép kiểm qua, `key_not_bound` + `owner_not_onboarded` đúng như mong đợi (`pnpm --filter spike-s0-agent-key verify-agent 601`) |
| L2 | ✅ Phiếu giao việc (schema, hash JCS, scope, hạn, rate limit); `MandateIndex` theo dõi block finalized, nhận `MGATE-WO`/`MGATE-WOREV` chỉ từ issuer tin cậy, fail-closed khi quá 30 s không thấy block; proxy mang phiếu theo mỗi request |
| L3 (nền) | ✅ Digest `D`, câu consent theo mẫu cố định, commitment người duyệt. Chưa: hàng chờ duyệt + yêu cầu V&A V1 + VRA (cần key gateway-B) |
| Test | ✅ 30 test offline (12 core + 18 gateway, gồm 10 test L2 với chain giả) |
| Chạy gateway thật | `packages/gateway/gateway.config.example.json` (chế độ chain: `onboardedOwners`, `mandates.trustedIssuers`) |

**Việc kế tiếp khi có account (company-A, gateway-B) và agent đã mint:**
1. `pnpm --filter spike-s0-agent-key cis8 <company-A>` → gửi CIS-8 bằng key company-A (cần thêm bước submit dùng `spikes/s1-anchor/signer.ts`).
2. `verify-agent <tokenId> <company-A>` phải trả `ok: true`.
3. `pnpm --filter spike-s1-anchor anchor --submit company-A.export`; thêm sponsor bởi gateway-B.
4. Công cụ cấp/thu hồi phiếu cho A (CLI: tạo work order JSON + anchor `MGATE-WO`/`MGATE-WOREV`).
5. L3: hàng chờ duyệt (giữ request ≤ 5 phút), trang phê duyệt, yêu cầu V&A V1 (`ResourceID` = D), kiểm presentation.

## 0c. Trạng thái code (cuối ngày 25/11)

| Phần | Trạng thái |
|---|---|
| Monorepo pnpm | `packages/core`, `packages/gateway`, `packages/agent-proxy`, `packages/mock-ops`; `spikes/s0-agent-key`, `spikes/s1-anchor`, `spikes/s3a` |
| L1 (phần không cần chain) | ✅ Envelope ký EIP-191 (`MGATE/v1/request`), kiểm audience/hạn/params/chữ ký; idempotency sống qua restart; giới hạn kích thước body (413) |
| Gateway MCP | ✅ 6 tool (mức 0/1/2); mức 2 tạm trả `approval_required`; agent được ghim trong config cho tới khi có kiểm on-chain (S0) |
| L4 (bản đầu) | ✅ Audit log chuỗi hash + nonce; công cụ kiểm toàn vẹn |
| Test | ✅ 15 test offline (7 core + 8 end-to-end) |
| CI | ⚠️ Workflow `.github/workflows/ci.yml` đã có (chặn file key, typecheck, test; Node 22, pnpm 12.6), chạy local đều qua. **Trên GitHub chưa chạy:** lượt 25/11 bị GitHub từ chối vì *"recent account payments have failed or your spending limit needs to be increased"* (Billing & plans của tài khoản). Cách xử lý: bạn kiểm Billing trong GitHub Settings, hoặc CI sẽ tự chạy miễn phí khi repo chuyển public (07/12) |
| S0 | Key agent đã tạo (`~/ccd-keys/agent-evm.json`, địa chỉ `0xA3198Ee065B9f633aa36030C34310836Bf37c650`); payload CIS-8 dựng thử OK. **Chờ:** account company-A, mint agent trên agentcards.site |
| S1 | Script `anchor.ts` (chạy khô OK, `--submit <file key>` để gửi) và `watch.ts` (theo dõi block, fail-closed). **Chờ:** file key của company-A / gateway-B |
| Đã dọn | Xóa thư mục mẫu `app/`, `contracts/`; README gốc viết lại theo dự án |

**Việc tiếp theo của mình (khi có account và agent):** chạy S0 đầy đủ (gửi CIS-8 bằng key company-A, 5 phép kiểm on-chain, thay agent ghim bằng kiểm chain), chạy S1 (`--submit`, thêm sponsor bởi gateway-B), rồi L2 (phiếu giao việc + thu hồi).

**Đã chốt 25/11 (bạn trả lời "oke cả"):** xóa `app/`/`contracts/` (đã làm theo đề xuất) · license Apache-2.0 · phân loại thao tác mức 0/1/2 · giữ request chờ duyệt 5 phút · x402 0,5 CCD/thao tác mức 2, hạn mức 10 CCD/phiếu · nâng Node 22 · Billing: **repo đã chuyển public 25/11** để CI chạy miễn phí. License Apache-2.0 đã thêm (`LICENSE`).

## 0b. Quyết định (25/11)

- ✅ **D1:** HolmesGPT là agent chính trong demo; Claude Code chạy song song làm dự phòng (Piotr 24/11: gateway + agent MCP có sẵn là đúng tinh thần "your existing agent").
- ✅ **D2:** key EVM (secp256k1) gắn qua CIS-8, namespace `eip155:84532` (Base Sepolia); key nằm trong `agent-proxy`, không trong agent (Piotr 24/11: namespace mainnet hay testnet đều được).
- ✅ **D3:** duyệt bằng Browser Wallet (proof gắn account, đã chạy ở S3a) trước; sau đó thêm **ID App** (consent hiện đúng hành động, kỹ sư reveal họ tên để gắn đúng người) và dùng ID App trong video. Gateway giữ request chờ duyệt tối đa ~5 phút. Bạn **chưa có ID App** → cài và tạo danh tính testnet trước ~02/12.
- ✅ **D4:** x402 bằng CCD test; `agent-proxy` tự trả trong hạn mức ghi trên phiếu giao việc; facilitator tự chạy bằng `@x402/concordium`. Chỉ làm sau khi lõi L1–L4 + Browser Wallet + ID App chạy; tối đa 1,5 ngày.
- Công ty A: tạm dùng account cá nhân (Global FinReg dừng ở bước Veriff).
- Thứ tự ưu tiên khi thiếu thời gian: L1–L4 → duyệt Browser Wallet → ID App → x402.

## 0a. Cập nhật 24/11

- Đợt hỏi 2 đã đăng (23:12). Piotr: office hours **bất đồng bộ trên Discord**; tiêu chí chấm chi tiết đã gửi Encode, sắp lên trang programme. Câu 2, 3, 5 và câu Veriff đang chờ (bảng ở `Cau-hoi-Discord.md` mục 5.3).
- Global FinReg testnet: đi được bước 1–3 (công ty giả "Mandate Gate Demo Co., Ltd", file PDF test), **dừng ở bước 4 Veriff (ID + selfie)**. Đề xuất: account cá nhân đóng vai công ty A cho tới khi Piotr trả lời.

- ✅ **Spike S3a đạt** (xem `spikes/s3a/README.md`): Browser Wallet trả lời V&A V1 bằng proof gắn account; `ResourceID` nằm trong anchor VRA; proof mang `credId` cố định; ví không hiện context → **D3 = MVP-C**.

- Project **Mandate Gate** đã tạo, 2 thành viên, challenge "Make your Agents Accountable with Concordium". ✅ **Checkpoint 1 đã nộp 24/11** (thông báo "Your submission has been saved"; nút đổi thành "View / Edit Submission"). Ô "Your idea, in a paragraph" dùng đoạn ở `~/hackathon-private/Discord/Tong-hop-Discord-20-24-11.md` (chỉ lưu ở máy) mục 6, có thêm câu mở đầu "Brief: Make your Agents Accountable with Concordium."
- Piotr `@here` 24/11: hỏi ai cần facilitator x402 testnet, EurQ, câu hỏi bị sót. Gợi ý trả lời: `~/hackathon-private/Discord/Tong-hop-Discord-20-24-11.md` (chỉ lưu ở máy) mục 4.
- x402 có scheme chính thức `@x402/concordium` (client, server, facilitator) để tự chạy trên testnet.

## 0. Cập nhật 20/11

| | |
|---|---|
| **Workshop** | Đủ 6 buổi; báo cáo W1–W6, slide và transcript trong `Workshop01/` – `Workshop06/` |
| **Trang chủ** | Giải: top 3 mỗi đội 1M CCD + xét grant 75M CCD; tiêu chí: depth of integration, path to production, it works, usefulness |
| **Dashboard** | Chưa tạo project (Checkpoint 1 hạn 06:59 sáng T2 23/11); Discord đã kết nối; PM là Yashar Ajdari |
| **Discord** | Q1 đã có trả lời: Verify & Access V1 **chỉ nhận identity claim**. Q6 (Global FinReg) đóng nhờ W5: testnet tự duyệt |
| **Thiết kế chốt (v5)** | Gateway là MCP server; `agent-proxy` local của A giữ key EVM (CIS-8) và ký request; L3b qua V&A V1 với `ResourceID` = `D`; L3a và x402 là mở rộng |
| **Spike** | Không có kết quả spike S0–S3 trong repo → gộp vào 21–22/11 |
| **Chờ bạn** | Tạo project + Checkpoint 1 · xin danh tính công ty qua Global FinReg Testnet · Node ≥ 22 · chốt D1–D4 (mục 5 của v5) |

## 1. Trạng thái hiện tại

| | |
|---|---|
| **Hướng đã chốt** | **C-lite kết hợp**: agent DevOps của công ty A thao tác trên hạ tầng (mô phỏng) của khách hàng B, qua gateway của B |
| **Kiến trúc** | L1 danh tính agent (CIS-8004, CIS-8, request có chữ ký) · L2 phiếu giao việc (work order + commitment, neo bằng Register Data, thu hồi fail-closed) · L3 phê duyệt (L3a credential nhân viên Web3 ID/CIS-4 + ZKP; L3b người duyệt + consent) · L4 audit (log off-chain, neo hash bằng Register Data) |
| **Scope** | Core MVP (mức sàn) · **Target C-lite Combined** (mục tiêu, có L3a) · C-full (dài hạn) |
| **Bản tổng hợp mới nhất** | `Tong-hop-sau-W4.md` (v4, 12/11) |
| **Workshop đã có báo cáo** | W1, W2, W3, W4 (slide và transcript trong `Workshop01/` – `Workshop04/`) |
| **Repo** | Mọi thay đổi đã merge vào `main` (PR #1 – #5) |

## 2. Testnet (chỉ thông tin công khai)

| Vai trò | Account | Ghi chú |
|---|---|---|
| Identity 1 (trên 18 tuổi, DK) | `3Rgk3fkCJVsyqdpetE7Xq6w8KFhY7RQhQh8na1Qc36b4A26gaw` | Index 19406, 20.000 test CCD |
| Identity 2 (dưới 18 tuổi) | `3Exu4kLu375FiXzUE8rxCjnRcYhxsJZwCoyUqDudHS78hVbkss` | Index 19408, dùng cho case bị từ chối |
| Công ty A (Global FinReg) | Chưa có | ⏸️ Đòi Sign In / KYB; chờ W5 |

- Ví #1 (`38KJ...hW6s`) **đã bỏ** vì lộ seed phrase. Không bao giờ chụp hoặc gửi seed phrase, private key, file `.export`.
- Contract testnet: CIS-8004 `<12802,0>`, CIS-8 `<12801,0>`.
- Browser Wallet có menu "Web3 ID" (bằng chứng một phần cho G1).

## 3. Câu hỏi còn mở

| Mã | Câu hỏi | Cách chốt |
|---|---|---|
| G1.1, G1.2 | Phát hành và chứng minh được credential nhân viên Web3 ID trên testnet không? | Spike S2 |
| G1.3 (AB2) | Account credential và credential nhân viên có chứng minh được là cùng một người không? | Spike S3b; dự phòng: commitment chứa cả hai định danh |
| G1.4 | Phê duyệt gắn đúng hành động; người duyệt có thấy đúng nội dung không? | Spike S3a |
| G2 | Proof lộ định danh nào? | Spike S2, S3a |
| GF | Global FinReg trên testnet | Thu hẹp nhờ Discord (Piotr 11/11): Concordium IdP không có thuộc tính công ty; muốn ZK thông tin công ty phải KYB thật qua Global FinReg testnet. Chờ W5 (16/11) xem có đường nhanh hơn không |
| DA | Agent nền nào? (ứng viên: HolmesGPT, agent nói MCP + MCP server cho Kubernetes) | **Bạn quyết trước 15/11** |
| A2A | Gateway là MCP server hay HTTP proxy | W6 (18/11) |

Đã đóng ở W4: neo audit bằng Register Data (anchor CBOR theo mẫu VRA/VAA); Locks chỉ có trên devnet, không dùng trong demo.

## 4. Việc tiếp theo

| Khi nào | Việc |
|---|---|
| Ngay | Đăng 7 câu hỏi Discord (mục 5 của `Tong-hop-sau-W4.md`); xác nhận đã tạo project trên Encode |
| 12–15/11 | Spike theo thứ tự **S3a → S0 → S1 → S2 → S3b** (mục 7.1) |
| **15/11** | Chốt agent nền, tuyến phê duyệt (MVP-C / MVP-T), cách đạt AB2 |
| **T2 16/11, 22:00** | W5: Ship to production (Global FinReg, LEI) |
| T4 18/11, 22:00 | W6: MCP, A2A |
| **Trước 06:59 T2 23/11** | Checkpoint 1 trên Encode |
| 19/11 → 09/12 | Build L1 → L2 → L4 → L3b → L3a; mốc cắt 30/11 |
| **Trước 06:59 T5 10/12** | Nộp bài (repo phải public) |

Discord: đã đăng Q1 (12/11 22:33), chưa có trả lời; Q6 không cần đăng (xem mục 3–4 của `Cau-hoi-Discord.md`).
Chưa xác nhận đã làm: tạo project trên Encode, chạy demo `ccd-ui-sdk`, cài Node.js.

## 5. Quy trình đã dùng

- **Video workshop:** bạn đưa link Google Drive → tải về → cắt slide bằng ffmpeg → chép lời bằng Whisper → viết báo cáo.
- **Repo:** làm trên branch dựng lại từ `main`, sau đó tạo PR và merge khi bạn yêu cầu.
- **Báo cáo:** bản mới không sửa bản cũ; mỗi bản có mục "thay đổi so với bản trước".
