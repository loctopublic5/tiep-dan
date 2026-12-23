# Thiết kế plugin tiep-dan (bộ phận tiếp công dân xã Quốc Oai)

Bản nháp 14/12/2026 · khung GĐ0 dựng 14/12/2026 (xem README.md) · tách ra từ `noi_vu-tu_phap`

> **Cập nhật 23/12/2026 (bản 0.3.0):** đủ 9 skill. Khác thiết kế ban đầu: văn bản không điền vào mẫu .docx mà dựng từ mẫu chữ
> `chung/assets/mau_van_ban/*.txt` bằng `van_ban.js` (cán bộ sửa được, không có dữ liệu thật); thêm `sang_thang.js`, `tiep_dan.js`,
> `han_kntc.js`, `don_doc.js`, `bao_cao.js`. Phần dưới giữ nguyên để tra lý do. Chưa nghiệm thu theo bảng "Đặc tả ngắn" với văn bản đã ký.

## Tóm tắt

Plugin `tiep-dan` dành riêng cho cán bộ tiếp công dân của xã Quốc Oai. Việc của người này khác hẳn
cán bộ Nội vụ – Tư pháp: không thẩm định hồ sơ đất đai, mà tiếp dân, nhận đơn, giao đơn cho phòng ban,
đôn đốc hạn và làm báo cáo tháng cho Thanh tra Thành phố.

- **9 skill**, làm trong 3 giai đoạn từ 01 đến 06/2027. Giai đoạn 1 làm 4 việc hằng ngày, hằng tuần:
  nhận và vào sổ đơn, văn bản giao đơn, văn bản đôn đốc, tra cứu luật.
- **Trục của plugin là biểu theo dõi đơn** (file Excel cán bộ đang dùng, mỗi tháng một sheet). Mọi
  văn bản giao đơn, đôn đốc, báo cáo đều đọc số liệu từ biểu này, không nhập lại.
- **Máy đề xuất, cán bộ quyết.** Phân loại đơn (khiếu nại, tố cáo, kiến nghị phản ánh), thẩm quyền,
  đơn vị được giao, nội dung kết luận đều do cán bộ chốt. Giống nguyên tắc của `noi_vu-tu_phap`.
- **Lõi chép từ `noi_vu-tu_phap`**, không viết lại: đọc ghi Word, điền mẫu, kho luật, lọc trang PDF.
  Chỉ viết mới một script: `so_don.js` (đọc, đếm, thêm dòng vào biểu theo dõi đơn).
- **Ở `noi_vu-tu_phap`:** không skill nào chuyển hẳn sang. `don-thu` ở lại nhưng thu hẹp còn "đơn được
  giao cho phòng tham mưu giải quyết"; `hoa-giai` ở lại nguyên.

## Đã khảo sát những gì

Thư mục `D:\Draft\Quốc Oai\Chị Sáu, Chị Phương Quốc Oai\` (chỉ đọc, không chép tài liệu thật vào repo):

| Nhóm | File (mô tả theo loại) | Đọc được | Ghi chú |
|---|---|---|---|
| Văn bản giao, đôn đốc | VB giao tham mưu giải quyết đơn (file `3. VB giao…`, .docx); VB đôn đốc một vụ (file `1. VB đôn đốc…`, .docx); VB đôn đốc tổng hợp tháng 12 (.docx) | Có | Ký hiệu `/UBND-VP`. Giao, đôn đốc một vụ: TL. Chủ tịch – Chánh (hoặc KT. Chánh, Phó Chánh) Văn phòng ký. Đôn đốc tổng hợp: TM. UBND – KT. Chủ tịch – Phó Chủ tịch ký |
| Biểu theo dõi | Biểu theo dõi tiếp nhận, xử lý đơn 2026 (.xlsx); biểu theo dõi kèm VB đôn đốc tháng 12 (.xlsx, và bản .pdf scan) | Có | Xem cột ở mục "Biểu theo dõi đơn" |
| Báo cáo tiếp dân | BC kết quả tiếp công dân, xử lý đơn, giải quyết KN, TC tháng 11 (.doc cũ); biểu kèm 01/TCD, 02/XLĐ, 03/GQKN, 04/GQTC, 05/KQTH, 06/QLKNTC (.xlsx, có sheet "Khai báo" và ô công thức bôi màu) | Có (.doc đọc bằng antiword) | Kỳ số liệu từ ngày 15 tháng trước đến 14 tháng này, theo CV 7895/TTTP-TH ngày 12/12/2025 của Thanh tra TP |
| Phòng, chống tham nhũng | BC PCTN 9 tháng 2026 (.doc); biểu 01/PCTN, 02/PCTN, 03/PCTN tháng 10 (.xlsx) | Có | Kỳ số liệu cũng 15 → 14. Chưa có lời văn báo cáo PCTN tháng |
| Kế hoạch năm | KH tiếp công dân, giải quyết KN, TC, KNPA năm 2026 (KH 221/KH-UBND, .docx); KH thực hiện kết luận, quyết định có hiệu lực pháp luật năm 2026 (KH 222/KH-UBND, .doc) và biểu kèm (.xls cũ) | Có (.xls mở bằng Excel) | Đơn vị báo cáo tiến độ thực hiện kết luận trước ngày 20 hằng tháng |
| Giải quyết KN, TC | Bộ mẫu NĐ 124/2020 (.doc, mẫu 01–16 trở lên); NĐ 31/2019 kèm mẫu 01–12 (.docx); một Kết luận nội dung tố cáo đã soạn (.docx) | Có | Kết luận chứa tên người, thửa đất: chỉ dùng làm cấu trúc, không làm mẫu |
| Văn bản pháp luật (thư mục "CĐ TIẾP CÔNG DÂN") | NĐ 124 (KN), NĐ 154/155/156/2026, NĐ 267/2026, TT 05/2021, TT 65/2026/TT-BTC, NQ 89/2026/NQ-HĐND, CV 2883/TTCP-C.I, Luật 132/2025, Luật 136/2025, QĐ đơn giản hóa TTHC Thanh tra | **Không** — toàn bộ là PDF scan, không có lớp chữ | Đọc trang đầu bằng ảnh để lấy số, ngày. Muốn nạp kho luật phải lấy bản có chữ |
| Quy trình | Quy trình nội bộ TTHC giải quyết KN, TC (Phụ lục II kèm QĐ 1508/QĐ-TTPVHCC ngày 29/10/2025, PDF scan 38 trang) | Trang đầu | File Phụ lục II QĐ 1077/QĐ-TTPVHCC là thủ tục **đất đai**, không thuộc tiếp dân, bỏ qua |
| Phân công | PL 01 (Văn phòng HĐND&UBND), PL 02 (Nội vụ – Tư pháp), PL 05 (Hạ tầng) kèm CV 5359/UBND-NC ngày 22/10/2026 của UBND TP; thư mục "CHỨC NĂNG, NHIỆM VỤ PHÒNG, BAN" | PL 01 đọc bằng ảnh | Căn cứ giao việc tiếp dân: **PL 01, mục III.1.g** |

Phát hiện quan trọng:

1. **Tiếp dân là việc của Văn phòng HĐND&UBND**, không phải Phòng Nội vụ – Tư pháp. PL 01 mục III.1.g
   giao Văn phòng "tham mưu… tiếp công dân, xử lý đơn, giải quyết khiếu nại, tố cáo và phòng, chống tham
   nhũng, tiêu cực… tổng hợp tình hình, kết quả… thực hiện chế độ thông tin, báo cáo". Mọi văn bản mẫu đều
   ghi "qua bộ phận tiếp công dân thuộc Văn phòng HĐND&UBND xã". Xã có Tổ tiếp công dân thường xuyên
   (QĐ 5204/QĐ-UBND ngày 04/11/2026), Nội quy và Quy chế tiếp công dân (QĐ 2635, 2636/QĐ-UBND ngày 01/7/2026).
2. **Phần lớn đơn giao cho Phòng Hạ tầng – NN&MT** (74/84 văn bản giao tại đợt đôn đốc tháng 12/2026),
   Phòng Nội vụ – Tư pháp chỉ 1. Nên danh sách "lĩnh vực → đơn vị được giao" là dữ liệu quan trọng nhất
   của `giao-don`.
3. **KH 2026 vẫn dẫn NĐ 64/2014 và TT 04/2021** (tiếp công dân) dù đã có Luật 136/2025 và NĐ 154/2026.
   Kế hoạch 2027 và mọi mẫu mới phải dẫn căn cứ đã soát hiệu lực (xem "Câu hỏi").
4. **Không có mẫu nào cho tiếp công dân trực tiếp** (sổ tiếp dân, thông báo lịch tiếp định kỳ, giấy mời,
   thông báo kết luận buổi tiếp). Skill `tiep-cong-dan` phải chờ cán bộ gom mẫu.
5. **Mẫu có số điện thoại dạng `09xx.xxx.xxx`** (có dấu chấm). Bộ lọc của `dong_goi.js` hiện chỉ bắt
   10 chữ số liền và chưa dò trong .xlsx, nên sẽ để lọt. Phải sửa trước khi đóng gói mẫu tiếp dân.

## Việc lặp lại của cán bộ tiếp dân

Tần suất ước từ báo cáo tháng 11/2026 (khoảng 75 lượt tiếp, 28 đơn nhận trong kỳ) và biểu theo dõi.

| # | Việc | Cán bộ nói | Đầu vào | Văn bản ra | Mẫu (file trong thư mục tiếp dân) | Căn cứ | Tần suất |
|---|---|---|---|---|---|---|---|
| 1 | Nhận, vào sổ, phân loại đơn | "Vào sổ đơn này", "đơn này loại gì, ai giải quyết" | Đơn scan, phiếu chuyển đơn của cấp trên, biểu theo dõi | Phiếu đề xuất xử lý đơn (loại, lĩnh vực, thẩm quyền, đơn vị, đơn trùng); dòng mới trong sheet tháng của biểu theo dõi | Biểu theo dõi tiếp nhận, XLĐ 2026 (.xlsx) | Luật TCD, KN, TC sửa bởi Luật 136/2025/QH15; TT 05/2021/TT-TTCP (xử lý đơn) | ~25–30 đơn/tháng |
| 2 | Giao đơn vị tham mưu giải quyết | "Làm văn bản giao đơn này cho phòng X" | Phiếu đề xuất đã chốt | Văn bản `/UBND-VP` giao chủ trì kiểm tra, tham mưu trả lời, báo cáo qua bộ phận tiếp dân | `3. VB giao tham mưu…` (.docx) | TT 05/2021; PL 01 III.1.g | ~20–25/tháng (đơn thuộc thẩm quyền) |
| 3 | Chuyển đơn, hướng dẫn công dân, phúc đáp nơi chuyển đơn | "Đơn này không thuộc thẩm quyền", "trả lời cơ quan đã chuyển đơn" | Phiếu đề xuất; kết quả giải quyết | Văn bản chuyển đơn; văn bản hướng dẫn; văn bản phúc đáp cơ quan chuyển đơn | **Chưa có mẫu của xã** — tạm dùng mẫu phụ lục TT 05/2021 | TT 05/2021 | ~2/tháng (tháng 11: 2 đơn chuyển) |
| 4 | Đôn đốc một vụ | "Đôn đốc phòng X đơn này" | Dòng trong biểu theo dõi (văn bản giao, hạn) | Văn bản đôn đốc tham mưu giải quyết một đơn | `1. VB đôn đốc…` (.docx) | TT 05/2021; văn bản giao | Khi quá hạn, vài lần/tháng |
| 5 | Đôn đốc tổng hợp | "Đôn đốc đơn tháng này" | Biểu theo dõi (hạn, đơn vị, kết quả) | Văn bản đôn đốc gửi các phòng (số đơn mỗi đơn vị, số quá hạn, hạn hoàn thành) + biểu kèm chia theo đơn vị, cột Trong hạn / Quá hạn, sheet KNTC | VB đôn đốc tháng 12 (.docx) + biểu kèm (.xlsx) | KH 221/KH-UBND | Hằng tháng |
| 6 | Theo dõi hạn | "Hôm nay có gì", "đơn nào sắp hạn" | Biểu theo dõi | Danh sách sắp hạn, quá hạn theo đơn vị; vụ KN, TC đang chờ xem xét thụ lý (chỉ xem, không soạn) | — | Thời hạn trong Luật KN, TC (lấy từ kho luật, không ghi từ trí nhớ) | Hằng ngày |
| 7 | Báo cáo tiếp dân tháng | "Báo cáo tiếp dân tháng 12" | Biểu theo dõi, sổ tiếp dân, báo cáo kỳ trước | Báo cáo `/BC-UBND` 5 phần + 6 biểu 01/TCD … 06/QLKNTC | BC TCD tháng 11 (.doc) + Biểu BC TCD T11 (.xlsx) | CV 7895/TTTP-TH; Luật 136/2025; NĐ 154/2026 | Hằng tháng; quý, 6 tháng, năm chưa thấy mẫu |
| 8 | Văn bản thủ tục giải quyết khiếu nại | "Thông báo thụ lý / không thụ lý khiếu nại", "quyết định xác minh" | Đơn KN đã vào sổ, ý kiến lãnh đạo | Thông báo thụ lý, không thụ lý; QĐ xác minh; biên bản làm việc, đối thoại; khung báo cáo kết quả xác minh, khung QĐ giải quyết | Biểu mẫu NĐ 124 GQKN (.doc, mẫu 01–16…) | NĐ 124/2020/NĐ-CP sửa bởi NĐ 155/2026/NĐ-CP (15/5/2026) | Theo vụ (tháng 11: 2 KN mới, 10 đang giải quyết) |
| 9 | Văn bản thủ tục giải quyết tố cáo | "Quyết định thụ lý tố cáo", "kết luận tố cáo" | Đơn TC đã vào sổ, báo cáo xác minh của tổ | QĐ thụ lý, thông báo thụ lý, QĐ thành lập tổ xác minh, gia hạn, biên bản rút tố cáo; khung kết luận (I kết quả xác minh từng nội dung, II nhận xét và kết luận, giao việc, nơi nhận gồm niêm yết công khai) | NĐ 31 kèm mẫu 01–12 (.docx); Kết luận tố cáo đã soạn (chỉ làm cấu trúc) | NĐ 31/2019/NĐ-CP sửa bởi NĐ 156/2026/NĐ-CP (15/5/2026); CV 2883/TTCP-C.I (19/11/2025) về thẩm quyền | Theo vụ (tháng 11: 11 vụ TC phải giải quyết) |
| 10 | Tiếp công dân định kỳ, thường xuyên | "Lịch tiếp dân tháng 1", "giấy mời phòng ban dự tiếp dân" | Quy chế tiếp dân xã, đơn của công dân sẽ tiếp | Thông báo lịch tiếp (Chủ tịch tiếp thứ Năm tuần 1 và tuần 3); giấy mời; ghi sổ tiếp; thông báo kết luận buổi tiếp | **Chưa có mẫu** | Luật TCD sửa bởi Luật 136/2025; NĐ 154/2026/NĐ-CP (15/5/2026); QĐ 2635, 2636/QĐ-UBND | 2 buổi định kỳ/tháng; tiếp thường xuyên hằng ngày |
| 11 | Báo cáo phòng, chống tham nhũng | "Báo cáo PCTN tháng 11", "báo cáo PCTN quý" | Văn bản yêu cầu của Thanh tra TP, báo cáo kỳ trước | Báo cáo + biểu 01, 02, 03/PCTN | BC PCTN 9 tháng (.doc) + Biểu PCTN tháng 10 (.xlsx) | Luật PCTN 2018 sửa bởi Luật 132/2025/QH15; NĐ 267/2026/NĐ-CP (01/7/2026, lãng phí) | Hằng tháng (biểu), quý, 9 tháng, năm |
| 12 | Kế hoạch năm và theo dõi kết luận có hiệu lực | "Kế hoạch tiếp dân 2027", "kế hoạch thực hiện kết luận 2027" | Kế hoạch năm trước, biểu kết luận chưa xong | KH tiếp dân năm; KH thực hiện kết luận thanh tra, QĐ giải quyết KN, kết luận TC có hiệu lực + biểu kèm | KH 221 (.docx); KH 222 (.doc) + biểu kèm (.xls) | Văn bản 21-CV/TU; KH 117/KH-UBND của UBND TP | Mỗi năm một lần (cuối tháng 12) |
| 13 | Chi bồi dưỡng người tiếp dân | — (chưa rõ cán bộ có làm không) | Sổ tiếp dân, danh sách người tham gia | Danh sách chi bồi dưỡng | **Chưa có mẫu** | TT 320/2016/TT-BTC sửa bởi TT 65/2026/TT-BTC (11/6/2026); NQ 89/2026/NQ-HĐND TP (15/7/2026) | Hằng tháng (nếu có) |

Ngày tháng của các văn bản trên đọc từ trang đầu bản scan; trước khi đưa vào `can_cu.json`, cán bộ soát lại
bằng `tra-cuu-luat` (còn hiệu lực, bản nào sửa đổi).

## Biểu theo dõi đơn (trục của plugin)

File cán bộ đang dùng có các sheet: `Nháp`, `Biểu chung` (cả năm), `01`…`4`, `Tháng 5`…`Tháng 12`, `KNTC`,
`Tổng hợp đơn trùng`. Dòng đầu mỗi sheet tháng có đơn kỳ trước chuyển sang.

Cột sheet tháng: STT · Tên công dân · Địa chỉ · Nội dung đơn · Loại đơn · Lĩnh vực · Nguồn đơn ·
Tình hình, kết quả chỉ đạo của Chủ tịch (Giao phòng ban, đơn vị · Văn bản giao · Ngày VB giao · Thời gian
hoàn thành) · Kết quả giải quyết · Ghi chú (ngày nhận đơn) · Đã giải quyết / Chưa giải quyết.
Biểu kèm đôn đốc đổi hai cột cuối thành Trong hạn / Quá hạn và nhóm dòng theo đơn vị (I. Ban QLDA… : 05 đơn).

Cột sheet KNTC: Số TT · Tên công dân · Địa chỉ · Nội dung · Lĩnh vực · Nguồn đơn · Ngày nhận · Tình hình
chỉ đạo (VB chỉ đạo, ngày, thời hạn, đơn vị) · Kết quả (Không thụ lý – lý do · QĐ thụ lý · Kết luận giải
quyết) · Xong / Chưa xong.

`so_don.js` (viết mới, script duy nhất phải viết) làm 4 việc trên file này:

- `doc`: đọc mọi sheet tháng và KNTC thành danh sách đơn (không sửa file).
- `them`: thêm một dòng vào sheet tháng hiện hành từ `don.json`. **Trước khi ghi chép một bản sao có ngày
  giờ cạnh file; từ chối nếu Excel đang mở file** (có file khoá `~$…`), để không mất dữ liệu cán bộ đang gõ.
- `loc`: lọc theo đơn vị, hạn (sắp hạn trong N ngày, quá hạn), loại đơn; ra bảng cho `don-doc` và biểu kèm.
- `dem`: đếm theo kỳ 15 → 14 cho báo cáo tháng (lượt tiếp, đơn nhận, đủ điều kiện, thuộc / không thuộc thẩm
  quyền, KN, TC, KNPA, đã chuyển, đã hướng dẫn…). Số nào biểu không có cột để đếm thì in «CẦN ĐIỀN».
- `trung`: dò đơn trùng (cùng tên + địa chỉ, nội dung gần giống) để ghi "Tổng hợp đơn trùng".

Biểu có nhiều cách ghi lệch nhau (ô gộp, tên sheet `01` và `Tháng 5`, ô `#REF!` ở sheet Nháp). Bước đầu của
GĐ0 là chạy `so_don.js doc` trên bản sao và để cán bộ xác nhận máy đọc đúng, rồi mới cho ghi.

Đã viết 14/12/2026 (đúng 5 lệnh trên). Khác thiết kế ban đầu:
- Cột nhận theo chữ tiêu đề, không theo vị trí; ô gộp dọc (một người nhiều đơn) lấy giá trị ô đầu; bỏ dòng
  "chuyển sang", "ĐƠN PHÁT SINH", dòng nhóm I/II của KNTC; bỏ sheet "Nháp", "Biểu chung" chỉ đọc không gộp.
- `them` không chèn dòng: ghi vào dòng trống đã định dạng ngay sau đơn cuối; hết dòng thì dừng, bảo cán bộ
  chèn trong Excel. Cần `da_chot`; từ chối nếu trùng người + ngày nhận (trừ `--van-them`), sai tháng của
  sheet mới nhất. Ghi ra file tạm, đọc lại, rồi mới thay file thật; đặt Excel tính lại công thức khi mở.
- `dem` chưa đếm được: lượt tiếp, số người (ở sheet "Tổng hợp đơn"); đủ / không đủ điều kiện; thẩm quyền chỉ
  ước theo chữ. `trung` dò theo tên (không dấu) + địa chỉ, chưa so nội dung gần giống.
- Chạy thử trên bản sao biểu 2026: số đơn chưa giải quyết tháng 11, 12 khớp ô tổng Excel; Excel mở được file
  đã ghi.

## Danh mục 9 skill

Tên không dấu, nối gạch ngang. Không có skill `dieu-phoi`: khi cán bộ đưa một đơn mà không nói gì,
`tiep-nhan-don` là cửa vào; mô tả skill đủ để Claude chọn đúng.

| Skill | Cán bộ nói | Trả về | Mẫu dùng | Giai đoạn |
|---|---|---|---|---|
| `tiep-nhan-don` | "Vào sổ đơn này", "đơn này loại gì", đưa file đơn scan | Phiếu đề xuất (loại đơn, lĩnh vực, đủ điều kiện xử lý, thẩm quyền, đơn vị đề xuất giao, đơn trùng, căn cứ) → cán bộ chốt → `don.json` + dòng trong biểu theo dõi | Biểu theo dõi | GĐ1 |
| `giao-don` | "Văn bản giao đơn", "chuyển đơn", "hướng dẫn công dân", "phúc đáp nơi chuyển đơn" | Văn bản giao tham mưu / chuyển đơn / hướng dẫn / phúc đáp, .docx, chỗ thiếu «CẦN ĐIỀN»; cập nhật cột văn bản giao, ngày, hạn | `giao_don-goc.docx`; mẫu chuyển, hướng dẫn, phúc đáp (gom ở GĐ0) | GĐ1 |
| `don-doc` | "Hôm nay có gì", "đơn nào quá hạn", "đôn đốc phòng X", "đôn đốc tháng này" | Chỉ xem: bảng sắp hạn, quá hạn. Soạn: VB đôn đốc một vụ, hoặc VB đôn đốc tổng hợp + biểu kèm chia theo đơn vị | `don_doc_mot_vu-goc.docx`, `don_doc_thang-goc.docx`, `bieu_don_doc-goc.xlsx` | GĐ1 |
| `tra-cuu-luat` | "Điều nào quy định thời hạn thụ lý tố cáo", "TT 05 còn hiệu lực không" | Như skill cùng tên của `noi_vu-tu_phap`, khác bộ văn bản trong `can_cu.json` | — | GĐ1 |
| `bao-cao-tcd` | "Báo cáo tiếp dân tháng 12" | Báo cáo tháng + 6 biểu 01/TCD … 06/QLKNTC; số lấy từ `so_don.js dem` và báo cáo kỳ trước; chỉ điền ô nhập, không đè ô công thức | `bc_tcd_thang-goc.docx`, `bieu_tcd-goc.xlsx` | GĐ2 |
| `kntc-thu-tuc` | "Thông báo thụ lý khiếu nại", "quyết định thành lập tổ xác minh", "khung kết luận tố cáo" | Văn bản thủ tục theo mẫu NĐ 124 (sửa 155) và NĐ 31 (sửa 156); soát thời hạn từng bước; cập nhật sheet KNTC. **Phần nhận định, kết luận để trống «CẦN ĐIỀN»** | Mẫu NĐ 124, NĐ 31 (đã đối chiếu bản sửa đổi 2026) | GĐ2 |
| `tiep-cong-dan` | "Lịch tiếp dân tháng 1", "giấy mời dự tiếp dân", "thông báo kết luận buổi tiếp" | Thông báo lịch, giấy mời, dòng sổ tiếp dân, thông báo kết luận buổi tiếp | Chờ cán bộ gom mẫu | GĐ2 |
| `bao-cao-pctn` | "Báo cáo PCTN tháng 11 / quý IV / năm" | Báo cáo + biểu 01, 02, 03/PCTN; số không có nguồn ghi «CẦN ĐIỀN» | `bc_pctn-goc.docx`, `bieu_pctn-goc.xlsx` | GĐ3 (bỏ nếu cán bộ không làm PCTN) |
| `ke-hoach-nam` | "Kế hoạch tiếp dân 2028", "kế hoạch thực hiện kết luận 2028", "báo cáo tiến độ thực hiện kết luận" | KH năm từ KH năm trước, đổi căn cứ đã soát hiệu lực; KH thực hiện kết luận + biểu; báo cáo tiến độ trước ngày 20 | `kh_tiep_dan-goc.docx`, `kh_ket_luan-goc.docx`, `bieu_ket_luan-goc.xlsx` | GĐ3 |

Không làm thành skill: chi bồi dưỡng tiếp dân (chưa rõ ai làm, xem câu hỏi); viết nội dung kết luận tố cáo
hoặc quyết định giải quyết khiếu nại (việc của người giải quyết và tổ xác minh); nhận xét người bị tố cáo.

### Đặc tả ngắn

| Skill | Không dùng khi | Nghiệm thu |
|---|---|---|
| `tiep-nhan-don` | Đơn đã có trong biểu (thì báo trùng, không thêm) | 20 đơn đã xử lý 2026 (che tên): loại đơn và đơn vị giao khớp ít nhất 18; **không lần nào ghi hỏng biểu** (so bản sao trước/sau) |
| `giao-don` | Đơn chưa được cán bộ chốt phân loại | 10 văn bản giao đã ký: khác bản ký chỉ ở chỗ «CẦN ĐIỀN»; `kiem_tra_mau.js` không báo lỗi |
| `don-doc` | — | Đôn đốc tháng 12/2026: số đơn mỗi đơn vị và số quá hạn khớp văn bản đã ký |
| `tra-cuu-luat` | Câu hỏi về đất đai (thuộc `noi_vu-tu_phap`) | 10 câu hỏi về thời hạn, thẩm quyền KN, TC: đúng điều, đúng văn bản còn hiệu lực, có nguồn bậc A/B |
| `bao-cao-tcd` | Báo cáo chuyên đề theo yêu cầu riêng | Báo cáo tháng 10, 11/2026: mọi số trong 6 biểu khớp bản đã nộp; không có số bịa |
| `kntc-thu-tuc` | Chưa có ý kiến lãnh đạo về thụ lý | 3 vụ KN, 3 vụ TC đã xong: thủ tục, thời hạn khớp hồ sơ; máy không tự viết câu kết luận nào |
| `tiep-cong-dan` | — | 2 tháng lịch tiếp và giấy mời khớp bản đã ký |
| `bao-cao-pctn` | — | Báo cáo 9 tháng 2026 và biểu tháng 10 khớp bản đã nộp |
| `ke-hoach-nam` | — | KH 2027 do cán bộ tự làm (12/2026) dùng làm đáp án cho bản máy làm lại |

## Luồng một lá đơn

```
Đơn đến (trực tiếp, bưu điện, cấp trên chuyển) → tiep-nhan-don: đọc, đề xuất → cán bộ chốt → dòng mới trong biểu
  thuộc thẩm quyền, KNPA      → giao-don: VB giao phòng X tham mưu → don-doc theo hạn → phòng X báo cáo → ghi kết quả
  khiếu nại, tố cáo           → kntc-thu-tuc: thụ lý / không thụ lý → tổ xác minh → khung kết luận → gửi, niêm yết
  không thuộc thẩm quyền      → giao-don: chuyển đơn hoặc hướng dẫn
  cấp trên chuyển về          → khi có kết quả: giao-don phúc đáp cơ quan chuyển đơn
Cuối kỳ (ngày 14): bao-cao-tcd đếm từ biểu → báo cáo tháng. Plugin không tự sửa ô "Kết quả giải quyết"; cán bộ ghi.
```

## Tách khỏi `noi_vu-tu_phap`: quyết định từng skill

Không sửa `noi_vu-tu_phap` trong phiên này; các thay đổi ghi ở đây để làm sau, ở repo đó.

| Skill hiện có | Quyết định | Lý do |
|---|---|---|
| `don-thu` | **Ở lại, thu hẹp.** Sửa mô tả thành "đơn UBND đã giao Phòng Nội vụ – Tư pháp tham mưu giải quyết: báo cáo kết quả kiểm tra, xác minh, dự thảo trả lời công dân". Bỏ "phân loại đơn", "sổ theo dõi hạn" khỏi mô tả | Phân loại, vào sổ, giao, đôn đốc là việc của bộ phận tiếp dân (PL 01 III.1.g) → sang `tiep-nhan-don`, `giao-don`, `don-doc`. Phòng vẫn nhận đơn được giao (đợt đôn đốc tháng 12 có 1 đơn của phòng), và cán bộ Nội vụ – Tư pháp không cài plugin tiếp dân |
| `hoa-giai` | **Ở lại nguyên** | Hòa giải ở cơ sở là việc Tư pháp (PL 02 III.2.e), không có trong tài liệu tiếp dân |
| `tra-cuu-luat` | **Ở lại; chép sang** `tiep-dan` với `can_cu.json` riêng | Hai cán bộ đều cần; lõi `kho_luat.js` dùng chung, chỉ khác danh mục văn bản |
| `tong-hop-viec` | Ở lại | Việc của phòng. Phần "đơn sắp hạn" của tiếp dân nằm trong `don-doc` |
| `bao-cao-dinh-ky` | Ở lại | Báo cáo của phòng. Báo cáo tiếp dân, PCTN gửi Thanh tra TP có mẫu riêng → `bao-cao-tcd`, `bao-cao-pctn` |
| `pho-bien-phap-luat` | Ở lại | Phần tuyên truyền trong KH tiếp dân năm nằm trong `ke-hoach-nam` |
| `van-ban-den` | Ở lại | Phòng đọc văn bản giao, đôn đốc của UBND như mọi văn bản đến |
| `dieu-phoi` | Ở lại; thêm một dòng: "việc tiếp dân, vào sổ đơn của xã → bộ phận tiếp dân (plugin tiep-dan)" | Để không soạn nhầm việc của người khác |
| `soan-van-ban`, `td-*`, `thong-ke-xlvphc`, `thi-dua-khen-thuong` | Ở lại | Không liên quan tiếp dân |

Sửa thêm ở `noi_vu-tu_phap/THIET_KE.md`: bảng "Phạm vi" dòng "Đơn thư" và mục "Cần quyết" trỏ sang plugin này.

## Cấu trúc plugin

```
tiep-dan/
  .claude-plugin/plugin.json      name "tiep-dan"
  chung/
    QUY_TAC.md                    chép QUY_TAC của noi_vu-tu_phap, bỏ phần thẩm định, thêm mục "Bí mật người tố cáo"
    PHIEN_BAN.md                  lõi lấy từ noi_vu-tu_phap commit nào (xem dưới)
    scripts/
      (chép nguyên) docx_lib.js dien_mau.js can_trang.js ghep.js dien_bang.js
                    tao_mau.js kiem_tra_mau.js xem_mau.js loc_trang.js kho_luat.js phieu.js
      (viết mới)    so_don.js
    assets/
      can_cu.json                 Luật TCD, KN, TC và Luật 136/2025; NĐ 154, 155, 156/2026; NĐ 124/2020, 31/2019;
                                  TT 05/2021; Luật PCTN và Luật 132/2025; NĐ 267/2026; TT 320/2016 và 65/2026;
                                  NQ 89/2026; CV 2883/TTCP-C.I; NĐ 30/2020 (thể thức)
      cau_hinh_phong.json         (giữ tên vì ghep.js, kiem_tra_mau.js đọc đúng tên này) tên đơn vị, ký hiệu (UBND-VP), chức danh người ký theo loại văn bản; tên người để trống
      linh_vuc_don_vi.json        lĩnh vực đơn → đơn vị thường được giao (theo PL 01–05 và CV 5359), cán bộ duyệt
      khung/thoi_han.json         thời hạn từng bước KN, TC — mỗi dòng trỏ điều khoản trong can_cu.json, cán bộ soát
      mau/                        *-goc.docx, *-goc.xlsx + bang_thay_*.json (đã xoá dữ liệu thật)
  skills/  tiep-nhan-don/ giao-don/ don-doc/ tra-cuu-luat/ bao-cao-tcd/ kntc-thu-tuc/
           tiep-cong-dan/ bao-cao-pctn/ ke-hoach-nam/
  test/    chép test đi kèm script + so_don.test.js (biểu giả, có ô gộp, sheet "01" và "Tháng 5")
  bo_test/ đơn và văn bản đã ký, đã che tên (không vào git)
  dong_goi.js
```

Thư mục làm việc trên máy cán bộ (ngoài plugin): `<gốc>/Tiếp dân/` gồm biểu theo dõi đang dùng (đường dẫn ghi
trong cấu hình lúc chạy lần đầu), `Đơn/<năm>/<ngày nhận> <số thứ tự>/` (đơn scan, `don.json`, văn bản đã soạn),
`Báo cáo/<năm>/`, `Kho luật/`. Ví dụ `don.json` (dữ liệu giả):

```json
{
  "ngay_nhan": "2027-01-06",
  "nguon": "cơ quan cấp trên chuyển, phiếu chuyển số 01/PC-…",
  "nguoi_gui": { "ho_ten": "Nguyễn Văn A", "dia_chi": "thôn X, xã Quốc Oai" },
  "tom_tat": "Kiến nghị về việc Z tại thôn X",
  "de_xuat": { "loai": "kien_nghi_phan_anh", "linh_vuc": "dat_dai", "thuoc_tham_quyen": true,
               "don_vi": "Phòng Hạ tầng – NN&MT", "can_cu": ["tt05_2021:dieu_x"], "trung_voi": [] },
  "da_chot": null,
  "giao": { "so_van_ban": null, "ngay": null, "han": null }
}
```

`da_chot` chỉ cán bộ ghi (tên, ngày). `giao-don` từ chối soạn khi `da_chot` còn trống.

**Bí mật người tố cáo.** Với đơn tố cáo: không ghi tên, địa chỉ, số điện thoại người tố cáo vào văn bản gửi
người bị tố cáo hay đơn vị của người bị tố cáo; nơi nhận "Người tố cáo" gửi riêng. Máy soát và báo trước khi
xuất file. Đơn và biểu theo dõi có tên, địa chỉ, số điện thoại thật: chỉ nằm trên máy cán bộ, không vào repo,
không vào `bo_test` chưa che.

### Chép lõi từ `noi_vu-tu_phap` (ghi vào `chung/PHIEN_BAN.md`)

Theo cách của `noi_vu-tu_phap/chung/PHIEN_BAN.md`: bảng file chép nguyên văn, file viết mới, file không chép,
và cách cập nhật.

| Mục | Ghi |
|---|---|
| Repo nguồn | `D:\CODE\noi_vu-tu_phap` |
| Commit | Hash lúc chép. **Hiện `kho_luat.js`, `phieu.js` chưa commit** (chỉ có commit `f1b89cc` ngày 10/12/2026) — chờ cán bộ commit rồi mới chép |
| Nguồn gốc xa hơn | Phần lớn script đến từ phong-kte `47a71ca` (0.7.1), ghi lại nguyên dòng này |

Chép nguyên, không sửa:

| File | Vì sao cần |
|---|---|
| `docx_lib.js` | Đọc, ghi .docx/.xlsx |
| `dien_mau.js` + `can_trang.js` + `ghep.js` | `dien_mau.js` gọi hai file kia; phần ghép ô đất đai trong `ghep.js` để nguyên, không dùng |
| `dien_bang.js` | Điền biểu kèm báo cáo, biểu đôn đốc (mẫu mới, nhân dòng) |
| `tao_mau.js`, `kiem_tra_mau.js`, `xem_mau.js` | Làm mẫu từ văn bản đã ký, soát mẫu không còn dữ liệu thật |
| `loc_trang.js` | Rút chữ, ảnh từ đơn scan; `kho_luat.js` cũng cần |
| `kho_luat.js` + `phieu.js` | `kho_luat.js` gọi `phieu.js` (chỉ hàm đọc chữ .docx); chép cả file thay vì sửa |
| `dong_goi.js` | Đóng gói, chặn dữ liệu thật. Đã sửa ở noi_vu-tu_phap (14/12/2026) để dùng chung, chép nguyên văn |

Không chép: `dau_trang.js`, `giay_to_tham_dinh.json`, mọi `khung/tieu_chi_*.json`,
`tham_dinh.json` (riêng thẩm định đất đai).

Đã làm 14/12/2026: skill `tiep-nhan-don` (SKILL.md; `tu_khoa_moc.json` đổi sang từ khoá đơn thư; `so_don.js them`
kiểm mã loại đơn; test ghi `don.json` mẫu của skill vào biểu giả). Chưa nghiệm thu trên 20 đơn thật.

Đã làm 14/12/2026: `dong_goi.js` bắt số điện thoại có dấu chấm, cách, gạch, số máy bàn 11 chữ số, dò chữ trong .xlsx
(cả ô số mất số 0) và đầu, chân trang .docx; tên zip lấy từ `plugin.json`.

## Kế hoạch

| Giai đoạn | Thời gian | Việc | Cổng |
|---|---|---|---|
| 0 | 12/2026 | Repo riêng `D:\CODE\tiep-dan`; chép lõi; sửa `dong_goi.js`; đổi .doc/.xls sang .docx/.xlsx bằng Word, Excel (Save As); làm mẫu gốc đã xoá tên; `can_cu.json` từ bản có chữ của văn bản luật; `linh_vuc_don_vi.json`; chạy `so_don.js doc` trên bản sao biểu theo dõi | Cán bộ xác nhận máy đọc đúng biểu theo dõi; có văn bản cho dùng AI với đơn thư |
| 1 | 01–02/2027 | `tiep-nhan-don`, `giao-don`, `don-doc`, `tra-cuu-luat` | `tiep-nhan-don` qua nghiệm thu, dùng thử 2 tuần, không hỏng biểu |
| 2 | 03–04/2027 | `bao-cao-tcd`, `kntc-thu-tuc`, `tiep-cong-dan` | Báo cáo tháng 3/2027 nộp bằng plugin, số khớp tay |
| 3 | 05–06/2027 | `bao-cao-pctn`, `ke-hoach-nam` | Phát hành 1.0 cuối 6/2027 |

Kế hoạch năm 2027 (hạn cuối 12/2026) cán bộ tự làm; bản đó thành đáp án nghiệm thu `ke-hoach-nam`.
Cùng người bảo trì đang làm `noi_vu-tu_phap` theo đúng lịch này, nên hai plugin chạy song song sẽ chậm
(xem câu hỏi 10).

## Câu hỏi cho cán bộ, cần trả lời trước GĐ0

1. Cán bộ tiếp dân thuộc **Văn phòng HĐND&UBND** (bộ phận tiếp công dân, theo PL 01) hay Phòng Nội vụ –
   Tư pháp? Quyết định khối ký, tên trong mô tả skill, và câu "Không làm" của `don-thu`.
2. Tên plugin `tiep-dan` được chưa?
3. Cán bộ này có làm **báo cáo PCTN** không (thư mục có mẫu, PL 01 gộp PCTN vào Văn phòng)? Không làm thì bỏ `bao-cao-pctn`.
4. Ghi thẳng vào **biểu theo dõi đang dùng** (có bản sao trước mỗi lần ghi) hay plugin giữ sổ riêng rồi cán bộ dán sang? Đề xuất: ghi thẳng.
5. Gom mẫu còn thiếu (bản đã ký, mỗi loại 2–3 bản): văn bản chuyển đơn, hướng dẫn, phúc đáp nơi chuyển đơn;
   thông báo lịch tiếp định kỳ, giấy mời, sổ tiếp công dân, thông báo kết luận buổi tiếp; lời văn báo cáo PCTN
   tháng; báo cáo tiếp dân quý, 6 tháng, năm; báo cáo tiến độ thực hiện kết luận (trước ngày 20).
6. Sau Luật 136/2025 và NĐ 154/2026, **TT 05/2021 (xử lý đơn), TT 04/2021 (tiếp dân), NĐ 64/2014 còn hiệu lực
   không**, đã có thông tư thay chưa? NĐ 155, 156/2026 sửa mẫu nào của NĐ 124, NĐ 31? Phải rõ trước khi làm mẫu.
   *Đã tra 16/12/2026:* NĐ 64/2014 hết hiệu lực từ 01/7/2026 (Điều 44 NĐ 154/2026). TT 04/2021 bị bãi bỏ từ
   01/10/2026 (khoản 16 Điều 1 TT 03/2026/TT-TTCP; đối chiếu vbpl.vn, Cổng TTĐT Chính phủ, Lawgical), không có
   thông tư thay: quy trình tiếp công dân nay ở NĐ 154/2026 Chương IV, VI. Cùng đợt bãi bỏ TT 06/2013 (quy trình
   giải quyết tố cáo), TT 07/2013 và TT 02/2016 (quy trình giải quyết khiếu nại) — cần cho skill kntc-thu-tuc.
   TT 05/2021 còn hiệu lực. Còn mở: chỗ TT 05 khác NĐ 154, và mẫu NĐ 155/156 sửa.
7. **Văn bản luật trong thư mục đều là bản scan.** Cán bộ hoặc người bảo trì tải bản có chữ (vbpl.vn hoặc
   Lawgical) để nạp kho luật.
8. `kntc-thu-tuc` làm đến đâu: chỉ văn bản thủ tục và gửi, niêm yết; hay cả khung báo cáo xác minh cho tổ xác minh?
   Ai soạn kết luận, quyết định giải quyết ở xã?
9. **Chi bồi dưỡng tiếp dân** (TT 65/2026, NQ 89/2026): cán bộ có lập danh sách chi hằng tháng không? Có thì thêm skill ở GĐ3.
10. Người bảo trì làm hai plugin song song, hay lùi `tiep-dan` sau `noi_vu-tu_phap` GĐ1?
11. Văn bản cho phép dùng AI có bao gồm đọc **đơn thư có thông tin cá nhân và đơn tố cáo** không? Đơn tố cáo có
    phải che danh tính trước khi đưa máy đọc không (khi đó `tiep-nhan-don` không tự điền tên được)?
12. Báo cáo tháng nộp Thanh tra TP **hạn ngày nào** (chốt số ngày 14)? Để `don-doc` nhắc trước.
13. Hai cán bộ dùng chung một máy không? Chung máy thì hai plugin dùng chung thư mục `Kho luật/` (`khoi-tao`
    chỉ thêm văn bản, không đè); khác máy thì mỗi người một kho.
