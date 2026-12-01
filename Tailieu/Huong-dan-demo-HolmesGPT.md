# Hướng dẫn: HolmesGPT làm agent #1505 (01/12/2026)

HolmesGPT (agent DevOps mã nguồn mở) đóng vai agent #1505 của công ty A. Mọi toolset sẵn có của nó (Kubernetes, bash,
docker, internet…) bị tắt; công cụ duy nhất là `mandate-gate` (qua `agent-proxy`, giữ khoá agent và ký mọi lệnh). Vì vậy
HolmesGPT chỉ chạm được cụm của khách hàng B qua gateway. Kiểm: `sh demo/holmes/holmes.sh --check`.

- Cài sẵn: HolmesGPT 0.49.0 trong `~/.local/share/holmesgpt`, lệnh `holmes` ở `~/.local/bin`.
- Key: `~/ccd-keys/openai.env` (quyền 600, không bao giờ vào repo).
- Model: mặc định `gpt-5.4-mini` (hạn mức miễn phí 2,5 triệu token/ngày). Khi quay video có thể dùng
  `HOLMES_MODEL=gpt-5.4 sh demo/holmes/holmes.sh` (nhóm 250 nghìn token/ngày; một lần demo khoảng 40–60 nghìn token).
- Mỗi lần điều tra chỉ đọc tốn khoảng 13 nghìn token.

## Chạy demo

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
