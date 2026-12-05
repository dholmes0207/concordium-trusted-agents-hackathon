# Đánh giá kiểu giám khảo khó tính (05/12/2026)

> Vai: một kỹ sư bảo mật của Concordium và một người chấm của Encode, đọc README, xem video 3 phút, mở vài link CCDExplorer.
> Chấm theo 4 tiêu chí của trang Encode. Mục đích: tìm chỗ dễ mất điểm và hướng mới đáng làm, không khen xã giao.

## 1. Chấm nhanh (thang 10, trước các cải thiện mới)

| Tiêu chí | Điểm | Nhận xét của giám khảo |
|---|---|---|
| Depth of integration | 9 | Dùng gần như đủ bộ: Registry, badge, CIS-8, V&A V1 (ví + ID App), x402 tài trợ, anchor, MCP, uỷ quyền. Hiếm đội nào sâu bằng. |
| Credible path to production | 7 | Tài liệu tốt, nhưng **phí tài trợ khoảng 5 CCD cho một khoản thanh toán 0,5 CCD**: mô hình tiền hiện tại không sống được trên mainnet. Danh tính doanh nghiệp mới ở mức A+. |
| It works | 8 | Chạy thật trên Kubernetes, nhiều giao dịch kiểm được. Rủi ro nằm ở video: nhiều thứ, dễ rối. |
| Usefulness | 6,5 | Vấn đề có thật, nhưng **"agent của nhà cung cấp trả tiền cho khách hàng mỗi lần deploy" nghe ngược**. Chưa có lý do kinh tế để nhà cung cấp chịu dùng. |

## 2. Những câu giám khảo sẽ hỏi (và hiện ta trả lời chưa tốt)

1. **"Ai trả tiền cho ai, và vì sao?"** Agent trả 0,5 CCD cho gateway của khách. Đó là phí, là cọc hay là phạt? Chưa rõ. Đề bài nói *pay and get paid*; ta mới có *pay*.
2. **"Nếu chính gateway bị chiếm, trang duyệt hiện sai hành động thì sao?"** Ví và ID App không hiện câu mô tả hành động, nên người duyệt tin vào trang. Trang chưa tự kiểm rằng thứ nó hiển thị đúng là thứ được ký (ResourceID).
3. **"Deploy xong, ai kiểm nó có làm hỏng gì không?"** Chuỗi bằng chứng dừng ở chỗ "đã chạy". Không có bằng chứng về **kết quả**.
4. **"Khách hàng thứ hai làm sao biết agent này đáng tin trước khi onboarding?"** Mỗi gateway tự giữ lịch sử. Bằng chứng của khách A không giúp được khách C.
5. **"Phí trên mainnet?"** Mỗi hành động rủi ro tốn 3–4 giao dịch (VRA, VAA, thanh toán tài trợ, neo audit). Với thanh toán 0,5 CCD thì phí lớn hơn giá.

## 3. Hướng mới, độc lạ mà vẫn phát triển tiếp được

### Hướng chính: "Agent có cọc" (skin in the game), trả theo kết quả kiểm được
Mỗi hành động rủi ro, agent **đặt cọc** từ ví của nó (chính khoản x402 hiện có). Sau khi chạy, gateway **tự kiểm kết quả** trên hệ
thống của khách (ví dụ: Payments hết lỗi pool, pod sẵn sàng) và ghi kết quả vào audit, có neo:
- Kết quả tốt → **hoàn cọc** cho ví agent (chiều *get paid*). Lịch sử ghi "deploy v2.2.1: healthy".
- Kết quả xấu (lỗi, phải rollback) → **giữ cọc** làm bồi thường. Lịch sử ghi "deploy: unhealthy, cọc bị giữ".

Vì sao hay:
- Trả lời câu 1 và câu 3: tiền giờ có nghĩa (cọc trách nhiệm) và chuỗi bằng chứng kéo tới **kết quả**, không dừng ở "đã chạy".
- Đúng tinh thần đề bài: agent có trách nhiệm cả về danh tính lẫn tiền bạc. Khớp Workshop 4 (Protocol-Level Locks
  cho agent-to-agent settlement): khi PLL ra mắt, cọc chuyển sang khoá on-chain thật. Đây là bước path-to-production rõ ràng.
- Mở đường cho hướng 2 bên dưới.

### Hướng 2: hồ sơ thành tích kiểm được (track record), dùng chung giữa các khách hàng
Kết quả từng hành động đã được neo. Ta gom thành **hồ sơ của agent**: số hành động được duyệt, số lần healthy, số lần mất cọc.
Mỗi dòng đều trỏ về giao dịch on-chain. Khách hàng mới xem hồ sơ trước khi onboarding (trả lời câu 4). Có thể hiện ngay trên
trang agent công khai.

### Hướng 3: "What you see is what you sign" trên trang duyệt
Trang duyệt **tự tính lại digest D** từ các trường đang hiển thị (dịch vụ, phiên bản, agent, phiếu) và so với ResourceID trong
yêu cầu đã neo trên chain. Lệch thì chặn nút duyệt. Trả lời câu 2, rẻ, và đúng chất kỹ sư bảo mật.

### Hướng 4 (tài liệu): kinh tế phí trên mainnet
Gom thanh toán (một lần settle cho nhiều hành động trong cùng phiếu), dùng stablecoin PLT, chỉ neo audit theo lô cho hành
động mức thấp. Ghi bảng số cụ thể vào path-to-production (trả lời câu 5).

## 4. Thứ tự làm (tự quyết trong phiên này)

| # | Việc | Rủi ro cho demo hiện tại | Trạng thái |
|---|---|---|---|
| 1 | Hướng 3: trang duyệt tự kiểm digest | Thấp (chỉ phía trang) | ✅ 05/12: khớp 6/6 lần duyệt thật; sai lệch thì khoá nút duyệt; 3 test |
| 2 | Hướng chính: kiểm kết quả sau deploy + hoàn/giữ cọc (bật bằng cấu hình, mặc định tắt) | Trung bình → để tắt, bạn bật khi test | ✅ 05/12 code + 5 test (chain giả). Live: kiểm kết quả **bật** (`outcomes.checkAfterSeconds: 30`), hoàn cọc **tắt** (`refundStake: false`) chờ bạn duyệt vì nó chuyển test CCD từ gateway-B sang ví agent |
| 3 | Hướng 2: hồ sơ thành tích trên dashboard / trang agent | Thấp | ✅ 05/12 trên dashboard (thẻ agent: hành động, bị chặn, được duyệt, ổn sau đó), tính từ toàn bộ audit log. Chia sẻ giữa các khách hàng: để path-to-production |
| 4 | Hướng 4: bảng kinh tế phí trong path-to-production | Không | ✅ 05/12: phí đo thật từ 23 giao dịch bằng chứng (NRG, test CCD), ~2.270 NRG/hành động rủi ro, cách giảm còn ~1.100–1.650 |

Các bước cần ví, ID App hoặc chuyển CCD thật sẽ để bạn chạy thử ngày mai; mình chỉ test bằng chain giả.

## 4b. Chấm lại sau cải thiện (05/12, cùng vai giám khảo khó tính)

| Tiêu chí | Trước | Bây giờ | Nếu test live + video gọn | Vì sao |
|---|---|---|---|---|
| Depth of integration | 9 | 9 | 9,5 | Thêm: ID App chia sẻ họ tên (named-person proof), transfer có memo để hoàn cọc, hồ sơ nhà cung cấp có neo. Vốn đã sâu nên tăng ít. Lên 9,5 khi video có cảnh ID App duyệt theo tên thật. |
| Credible path to production | 7 | 8 | 8 | Có bảng phí đo thật và cách giảm, có lộ trình cọc → Protocol-Level Locks. Còn trừ điểm: phí vẫn lớn hơn khoản cọc (mới ghi tài liệu, chưa giải), danh tính doanh nghiệp vẫn A+, cọc hoàn từ tài khoản gateway chứ chưa khoá on-chain. |
| It works | 8 | 8 | 8,5–9 | Tính năng mới mới chạy với chain giả (74 test). Giám khảo chỉ tính cái thấy chạy thật. Rủi ro: thêm tính năng làm video rối hơn. |
| Usefulness | 6,5 | 7,5 | 8 | Câu "ai trả ai, vì sao" đã có lời đáp: tiền là cọc trách nhiệm, kết quả xấu thì khách giữ. Có hồ sơ thành tích. Còn yếu: hồ sơ chỉ nằm trong từng gateway (chưa dùng chung giữa khách hàng); hoàn cọc đang tắt nên demo chưa có chiều *get paid*. |
| **Tổng /40** | **30,5** | **32,5** | **34–34,5** | |

Câu hỏi ở mục 2, trạng thái hiện tại:
1. Ai trả ai: **trả lời được** trên giấy; trên demo chỉ trọn vẹn khi bật `refundStake`.
2. Gateway bị chiếm, trang hiện sai: **đã trả lời** (trang tự kiểm digest, khớp 6/6 lần thật).
3. Ai kiểm kết quả: **đã trả lời** (kiểm sau 30 giây, ghi audit có neo).
4. Khách thứ hai biết agent đáng tin: **một nửa** (có hồ sơ, chưa dùng chung).
5. Phí mainnet: **giải thích được**, chưa giải quyết.

## 4c. Sau khi so với đối thủ và làm hướng "Performance bond" (05/12, chiều)

So với ~94 đội, các đội mạnh nhất có ba thứ mà ta thiếu: smart contract tự quyết, công cụ để giám khảo tự kiểm không cần ví,
và màn "thử phá nó". Cả ba đã làm:

| Tiêu chí | 4b | Bây giờ | Vì sao |
|---|---|---|---|
| Depth of integration | 9 | 9,5 | Thêm contract Rust riêng: gọi chéo Agent Registry, giữ CCD, verifiable build |
| Credible path to production | 8 | 8,5 | Cọc nằm trong contract, không còn nằm ở tài khoản gateway; lộ trình sang Protocol-Level Locks; đã đo phí |
| It works | 8 | 8,5 | `verify:testnet` 19/19, `attacks` 13/13 (CI chạy); còn phải quay video |
| Usefulness | 7,5 | 8 | Lời đáp cho "ai trả ai": cọc thực hiện như nhà thầu; hồ sơ dùng chung giữa các khách hàng (câu 4 đã trả lời) |
| **Tổng /40** | 32,5 | **34,5** | Lên khoảng 35–36 nếu video gọn và có cảnh hỏng deploy → bồi thường |

Câu hỏi khó còn lại: "khách có thể ghi kết quả gian lận để lấy cọc không?". Trả lời: mỗi lần chỉ lấy tối đa `slash_per_failure`
do nhà cung cấp đặt; mỗi kết quả có hash bằng chứng trỏ về audit đã neo; hồ sơ khách công khai. Hướng production: thêm trọng tài.

## 5. Lỗi phát hiện khi tự kiểm (05/12)
- **Dashboard tự báo lỗi thành vòng lặp khi gateway tắt** (hơn 176.000 lỗi trong console, tốn CPU): `report()` dùng `fetch` không bắt
  lỗi bất đồng bộ → `unhandledrejection` → lại `report()`. Đã sửa (bắt lỗi, không tự báo lỗi của chính nó, tối đa 10 lần/phút);
  kiểm lại: 18 giây gateway tắt → 0 lỗi chưa xử lý.
