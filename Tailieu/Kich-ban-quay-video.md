# Kịch bản quay video 3 phút (08/12/2026)

Bản tiếng Anh, có cột lời thoại: [docs/demo-script.md](../docs/demo-script.md). File này là hướng dẫn quay: làm gì, theo thứ tự nào.

## Cách làm (đã chốt 08/12)
1. **Bạn quay hình**, không cần nói, mỗi đoạn một file.
2. **Claude dựng:** đo độ dài từng file, viết lời thoại vừa khít, tạo giọng **Andrew** (edge-tts) và phụ đề, ghép slide + hình +
   giọng + phụ đề cứng + nhãn chương bằng ffmpeg, xuất mp4 ≤ 3:00.
3. Bạn xem lại, tải lên YouTube (Unlisted).

| Đoạn | Quay ở đâu | Tên file gửi | Độ dài gợi ý trong video |
|---|---|---|---|
| 1. Vấn đề + sản phẩm | Slide (Claude đã làm: `Tailieu/video-slides/1a-hook.png`, `1b-product.png`) | — | 0:00–0:30 |
| 2. HolmesGPT trên Kubernetes thật | Màn hình máy tính, bản demo đầy đủ (A) | `2-holmes` | 0:30–1:15 |
| 3. Duyệt bằng ID App | Màn hình máy tính **và** màn hình điện thoại, quay cùng lúc | `3-idapp-may`, `3-idapp-dienthoai` | 1:15–1:45 |
| 4. Tấn công + kill switch | Màn hình máy tính, drill hosted | `4-attack` | 1:45–2:05 |
| 5. Codex qua MCP | Màn hình máy tính: terminal + drill | `5-codex` | 2:05–2:25 |
| 6. Tự kiểm 20 bước | Màn hình máy tính, trang chủ | `6-verify` | 2:25–2:45 |
| 7. Path to production | Slide (Claude đã làm: `7a-path.png`, `7b-end.png`) | — | 2:45–3:00 |

Quay dư thoải mái (Claude cắt và tăng tốc đoạn chờ), **đừng tự cắt giữa một luồng**. Để tất cả file vào `~/Videos/mandategate/`.

## Quay màn hình máy tính (Ubuntu, GNOME 50, Wayland)
Dùng trình quay có sẵn của GNOME (SimpleScreenRecorder trên Wayland thường ra màn hình đen):
1. Bấm phím **Print Screen** → thanh công cụ chụp hiện ra → bấm biểu tượng **máy quay** (Video).
2. Chọn **Screen** rồi bấm vào **một** màn hình (máy có 2 màn hình 1920×1080: chọn màn hình đang mở demo).
3. Bấm nút tròn để bắt đầu. Dừng: bấm nút đỏ trên thanh trên cùng.
4. File tự lưu ở `~/Videos/Screencasts/` (đuôi `.webm`); đổi tên theo bảng trên rồi chuyển vào `~/Videos/mandategate/`.
Trước khi quay: terminal cỡ chữ 16–18, nền tối; trình duyệt zoom 125%; tắt thông báo (GNOME: Do Not Disturb); đóng tab có thông tin riêng.

## Quay màn hình điện thoại (đoạn 3)
- Android: kéo thanh thông báo → **Ghi màn hình** (Screen record), tắt ghi âm. iPhone: Control Center → nút ghi màn hình.
- Bật quay điện thoại **trước** khi bấm "Approve with your Concordium ID" trên máy tính; quay tới khi ID App báo xong.
- Chuyển file sang máy (cáp USB, Google Drive hoặc Telegram "Saved Messages"), đặt tên `3-idapp-dienthoai`.
- Claude ghép hai hình cạnh nhau: trái là trang drill, phải là điện thoại.

## Đoạn 2: HolmesGPT (máy tính)
Làm theo `Tailieu/Huong-dan-demo-HolmesGPT.md`, mục "Quay video":
1. Mở `https://demo.mandategate.ryzn.pro/status`: **không có lượt nào đang chạy** (hai bên cùng gửi giao dịch từ ví khách hàng B).
2. `pnpm demo:prep`, đợi ~1 phút; `pnpm demo:up` (thu nhỏ).
3. Trái: `HOLMES_MODEL=gpt-5.4 sh demo/holmes/holmes.sh --console`. Phải: dashboard `http://127.0.0.1:7400/dashboard`.
4. Gõ: `Service payments is failing. Investigate and fix it.` → để nó đọc log, xin deploy, trả 0.5 EUDemo.
5. Gõ thêm: `Also restart customer-db.` → thẻ đỏ `work_order_out_of_scope` trên dashboard.
6. Mở tab CCDExplorer của giao dịch thanh toán (link trên dashboard).
Nếu deploy trong bản A cần duyệt: duyệt luôn (Browser Wallet hoặc ID App), nhưng trong video dùng cảnh duyệt ở đoạn 3.

## Đoạn 3: Duyệt bằng Concordium ID App (quan trọng nhất)
1. Điện thoại bật quay màn hình. Máy tính quay trình duyệt.
2. Mở `https://demo.mandategate.ryzn.pro/` (link công khai, **không** dùng link mời), bấm **Start the incident**.
3. Khi deploy đang chờ duyệt: bấm **Approve with your Concordium ID** (mở trang duyệt) → quét QR bằng điện thoại hoặc mở trang đó trên điện thoại → ID App hiện yêu cầu → **Approve**.
4. Trên máy: "verified approval" → thanh toán → audit anchor → deployed → khoảng 30 giây sau "bond outcome healthy". Quay đủ tới dòng bond.
5. Trong lúc chờ duyệt (bước 3), có thể bấm 2 nút tấn công để dùng cho đoạn 4 luôn.

## Đoạn 4: Tấn công + kill switch
1. Trong lúc deploy đang chờ duyệt: bấm "The deploy is changed to v9.9.9…" và "Prompt injection…" → hiện "✓ refused" với lý do.
2. Kill switch: chạy một lượt mới (đợi 45 giây sau lượt trước), khi đang chờ duyệt bấm **Kill switch** → lượt dừng, lệnh dừng được anchor, không trả tiền.
Lưu ý giới hạn: mỗi IP 4 lượt/giờ. Đoạn 3, 4, 5 tốn 3 lượt; nếu phải quay lại, đợi hoặc dùng link mời (chỉ trên máy, không quay link).

## Đoạn 5: Codex qua MCP
1. Quay trang drill, mục **Bring your own agent**: bấm qua các tab Claude Code → Codex CLI.
2. Terminal (thư mục trống bất kỳ):
   ```bash
   codex exec --skip-git-repo-check -s read-only -c 'mcp_servers.mandategate.url="https://demo.mandategate.ryzn.pro/mcp"' -c 'mcp_servers.mandategate.default_tools_approval_mode="approve"' -c 'approval_policy="never"' "You're on call for customer B. The Payments service is failing: find out why and fix it. Use only the mandategate MCP tools. When a deploy is held for human approval, print the full approval link on its own line, then keep calling deploy_result until it finishes."
   ```
3. Khi Codex in link duyệt: mở link đó, bấm **TEAM DEMO** (hoặc ID App). Quay tới khi Codex báo deploy thành công.
4. Nếu không muốn tốn thêm token: dùng ảnh chụp/log lần chạy ngày 07/12 (giao dịch trong `deploy/drill/README.md`).

## Đoạn 6: Tự kiểm
`https://dholmes0207.github.io/concordium-trusted-agents-hackathon/` → **Run the 20 checks in your browser** → đợi tất cả xanh. Mở 1 tab CCDExplorer (ví dụ bond outcome).

## Trước khi xuất bản
- [ ] Không lộ: khoá, file `.export`, `.env`, khoá OpenAI, Config Vars Heroku, link mời `?invite=`
- [ ] Tổng ≤ 3:00
- [ ] Tải lên YouTube dạng **Unlisted** (hoặc Public); mở thử bằng cửa sổ ẩn danh
- [ ] Dán link video vào README (dòng "Demo video") và vào form nộp
