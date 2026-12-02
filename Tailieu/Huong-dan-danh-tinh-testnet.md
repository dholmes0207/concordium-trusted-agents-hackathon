# Hướng dẫn tạo danh tính testnet trong ID App (02/12/2026)

ID App (Testnet) → **Verify your Identity** có 2 loại: **Individual** (cá nhân) và **Business** (doanh nghiệp), do
"Concordium testnet IP" cấp. Bấm Continue sẽ mở form của Concordium Test Identity Provider. Form ghi *"Use only fictional
information"*: **không dùng dữ liệu thật**.

## Danh tính cá nhân (người duyệt)

Bấm **Fill random test values** rồi kiểm ngày sinh, hoặc điền tay:

| Ô | Giá trị gợi ý | Ghi chú |
|---|---|---|
| First name / Last name | Alex / Tester | tên giả |
| Sex | tuỳ chọn | |
| **Date of birth** | 1990-05-15 | **phải đủ 18 tuổi**: yêu cầu duyệt của MandateGate kiểm "age ≥ 18" |
| Country of residence / Nationality | Viet Nam / Viet Nam | |
| Identity document type / number / issuer | Passport / TEST00012345 / Viet Nam | số giả |
| Document issue / expiry date | 2020-01-15 / 2030-01-15 | ngày hết hạn ở tương lai |
| National ID number | 000000000001 | số giả |
| Tax ID number | TESTTAX0001 | số giả |
| Identity expiry | 2036 / December | giữ mặc định |
| Simulate failed identity issuance | **không tick** | |

Sau đó: **Create test identity** → quay lại ID App (danh tính hiện trong "My Identity"). **Không cần tạo account**: ID App chỉ quản lý
danh tính; yêu cầu duyệt của MandateGate chấp nhận proof gắn với account (Browser Wallet) hoặc gắn trực tiếp với danh tính (ID App).
Lưu ý: nếu phiếu giao việc chỉ định người duyệt (`--approver`), chỉ proof gắn với account mới khớp được.

## Danh tính doanh nghiệp (dự kiến)

Dùng tuỳ chọn **Business** để công ty A thành doanh nghiệp đã xác minh "Acme Ops" (chứng minh `legalName`). Sẽ hướng dẫn chi tiết
sau khi luồng duyệt bằng ID App chạy được.
