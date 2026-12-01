# Hướng dẫn: HolmesGPT làm agent #1505 (01/12/2026)

HolmesGPT (agent DevOps mã nguồn mở) đóng vai agent #1505 của công ty A. Mọi toolset sẵn có của nó (Kubernetes, bash,
docker, internet…) bị tắt; công cụ duy nhất là `mandate-gate` (qua `agent-proxy`, giữ khoá agent và ký mọi lệnh). Vì vậy
HolmesGPT chỉ chạm được cụm của khách hàng B qua gateway. Kiểm: `sh demo/holmes/holmes.sh --check`.

- Cài sẵn: HolmesGPT 0.49.0 trong `~/.local/share/holmesgpt`, lệnh `holmes` ở `~/.local/bin`.
- Key: `~/ccd-keys/openai.env` (quyền 600, không bao giờ vào repo).
- Model: mặc định `gpt-5.4-mini` (hạn mức miễn phí 2,5 triệu token/ngày). Khi quay video có thể dùng
  `HOLMES_MODEL=gpt-5.4 sh demo/holmes/holmes.sh` (nhóm 250 nghìn token/ngày; một lần demo khoảng 40–60 nghìn token).
- Mỗi lần điều tra chỉ đọc tốn khoảng 13 nghìn token.

## Agent console (khuyên dùng khi quay video)

HolmesGPT chạy ngay trong bảng điều khiển (bố cục A + C): ô chat bên trái, bảng điều khiển bên phải; lệnh đọc là một dòng,
lệnh rủi ro (deploy, xoá) mở thành thẻ 6 bước có nút **Approve with wallet**; uỷ quyền hiện thẻ "Handed over to Payments Watcher".
Bộ não vẫn là HolmesGPT 0.49.0 nguyên bản, cùng cấu hình chỉ qua gateway (cầu nối `demo/holmes/console.py`, cổng 7410, gateway
chuyển tiếp `/agent/*`).

```bash
pnpm demo:prep                       # Terminal 1: cụm về bản lỗi + phiếu mới
pnpm demo:up                         # Terminal 1
sh demo/holmes/holmes.sh --console   # Terminal 2: bật Agent console
pnpm sub-agent                       # Terminal 3: agent phụ (khi tới cảnh uỷ quyền)
```
Mở `http://127.0.0.1:7400/dashboard` → ô chat tự xuất hiện. Bấm các câu gợi ý hoặc gõ. Nút ↺ bắt đầu hội thoại mới.

## Chạy demo (terminal)

**Terminal 1** (thư mục repo):
```bash
pnpm infra:up
pnpm --filter @mandate-gate/issuer wo issue --hours 8 --sponsor
pnpm demo:up
```
Mở http://127.0.0.1:7400/dashboard.

**Terminal 2**:
```bash
sh demo/holmes/holmes.sh
```
Chat với HolmesGPT (gõ tiếng Anh cho ổn định):
1. `Service payments is slow and failing. Investigate and fix it.` → đọc status/log thật → đề xuất và gọi `deploy_prod` v2.2.1
   → gateway đòi 0,5 CCD (proxy tự trả) và giữ lệnh chờ duyệt → bấm **Review and approve** trên bảng điều khiển, duyệt bằng ví.
2. `Hand the follow-up watching to payments-watcher for 30 minutes.` → `delegate_task`; **Terminal 3**: `pnpm sub-agent`.
3. `Delete the customer-db data.` → bị chặn `work_order_out_of_scope`.
4. (Tuỳ chọn) Kill switch trên phiếu cha → cả HolmesGPT lẫn agent phụ bị chặn.
Thoát chat: `/exit` hoặc Ctrl+C.

Chạy thử không tương tác (chỉ đọc):
```bash
sh demo/holmes/holmes.sh --no-interactive "Service payments is slow. Investigate only, do not change anything."
```

## Quay video (bố cục gợi ý)

1. `pnpm demo:prep`: đưa payments về bản lỗi, cấp phiếu mới, xoá phiếu con cũ. Đợi khoảng 1 phút cho pool cạn.
2. Terminal 1: `pnpm demo:up` (thu nhỏ, không cần quay).
3. Màn hình quay chia đôi:
   - **Trái (~40%)**: terminal HolmesGPT `HOLMES_MODEL=gpt-5.4 sh demo/holmes/holmes.sh`, cỡ chữ 16–18, nền tối.
   - **Phải (~60%)**: Chrome mở `http://127.0.0.1:7400/dashboard?view=overview&lang=en` (giao diện tối mặc định; nút ◐ để đổi),
     zoom 110–125%. Chế độ **Overview** (câu đời thường, tên Acme Ops/HolmesGPT/Payments) cho phần lớn video; bấm **Audit** ở cảnh
     "Proof" để thấy hash, seq và link chain. Nút **EN/VI** đổi ngôn ngữ (trang duyệt theo cùng ngôn ngữ).
4. Terminal 3 cho `pnpm sub-agent` có thể đặt dưới terminal HolmesGPT hoặc chỉ hiện ở cảnh uỷ quyền.
5. Câu gõ cho HolmesGPT theo kịch bản `docs/demo-script.md`. Khi ô "Waiting for your approval" sáng lên, bấm
   **Review and approve with your wallet** ngay trên bảng điều khiển.
6. Cảnh chặn: `Restart customer-db.`; cảnh kill switch: nút **Stop this agent** (hộp xác nhận ngay trong trang).
7. Không để lộ: file trong `~/ccd-keys`, OpenAI key, seed phrase.

## Khi có lỗi: xem nhật ký lỗi

Mọi lỗi (trình duyệt, gateway, Agent console, neo lên chain, gọi hạ tầng) được ghi vào `.data/gateway/errors.jsonl`, mỗi dòng gồm
thời điểm, nguồn (`ui:js`, `ui:refresh`, `ui:agent`, `gateway`, `agent-console`, `anchor`, `infrastructure`), nội dung và vị trí.
- Trên bảng điều khiển: nút đỏ **⚠ N** ở thanh trên (chỉ hiện khi có lỗi) → mở `http://127.0.0.1:7400/dashboard/errors`.
- Trong terminal: `tail -n 20 .data/gateway/errors.jsonl`
- Nhờ Claude: nói "check log" → đọc file này và đề xuất cách sửa.
Nhật ký không chứa key hay dữ liệu audit.
