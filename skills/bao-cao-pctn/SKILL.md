---
name: bao-cao-pctn
description: "Báo cáo công tác phòng, chống tham nhũng, lãng phí, tiêu cực của UBND xã Quốc Oai theo kỳ (tháng, quý, 9 tháng, năm) kèm biểu 01/PCTN, 02/PCTN, 03/PCTN; số không có nguồn ghi «CẦN ĐIỀN». Dùng khi cán bộ nói báo cáo PCTN, báo cáo phòng chống tham nhũng, biểu PCTN. Không dùng cho báo cáo tiếp công dân (bao-cao-tcd)."
---

# Báo cáo phòng, chống tham nhũng, lãng phí, tiêu cực

Đọc `../../chung/QUY_TAC.md` trước (`<plugin>` = thư mục cha của `skills/`). Căn cứ: TT 06/2025/TT-TTCP, Mẫu số 03 và biểu 01, 02, 03/PCTN
(kỳ, hạn gửi: Điều 7, xem trong kho luật). Hầu hết số liệu ở các phòng khác, không có trong biểu theo dõi đơn.

## 1. Xin số liệu trước hạn

`van_ban.js soan --mau de_nghi_so_lieu`: gửi các phòng, ban từ đầu tháng cuối kỳ. `noi_dung` là danh sách, mỗi đơn vị một dòng, ghi đúng số cần:

- Phòng Kinh tế: công khai ngân sách, đầu tư công, mua sắm; định mức, tiêu chuẩn; thu hồi tiền, tài sản.
- Phòng Hạ tầng - NN và MT: công khai đất đai, xây dựng.
- Phòng Văn hóa - Xã hội: tuyển dụng, chuyển đổi vị trí công tác, kê khai tài sản, quy tắc ứng xử, tuyên truyền.
- Trung tâm Phục vụ hành chính công: hồ sơ trực tuyến, đúng hạn. Công an xã: vụ, bị can về tham nhũng.
- Phòng Nội vụ - Tư pháp: rà soát văn bản, phổ biến pháp luật.

Phân công thật của xã có thể khác: cán bộ soát danh sách trước khi gửi.

## 2. Điền biểu

Ghi `so_lieu.json` theo **mã số** ở cột đầu biểu, chỉ mã số có số liệu:

```json
{ "ky": { "tu": "2026-12-15", "den": "2027-03-14" }, "so_lieu": { "01 PCTN": { "1": 2, "4": 1, "7": null } } }
```

```bash
node <plugin>/chung/scripts/bao_cao.js dien --bieu-mau "<biểu PCTN kỳ trước>.xlsx" --so-lieu so_lieu.json --ra "<biểu kỳ này>.xlsx"
```

Biểu kỳ trước còn số cũ ở mã chưa điền: `con_trong` liệt kê, hỏi cán bộ từng mã (giữ, 0, hay số mới). Biểu 02, 03/PCTN là danh sách vụ
việc, người bị xử lý: cán bộ tự nhập, máy không ghi tên người.

## 3. Lời văn

`van_ban.js ds --mau bao_cao_pctn` để xem các ô, ghi `du_lieu.json`, rồi `soan --mau bao_cao_pctn`. Mỗi mục phải có số văn bản, con số,
hoặc câu "không phát sinh" do đơn vị xác nhận. Đơn vị chưa trả lời thì để «CẦN ĐIỀN» và liệt kê đơn vị còn nợ. Đơn tố cáo tham nhũng
phải khớp Biểu 02/XLD của báo cáo tiếp công dân cùng kỳ. Báo cáo quý bỏ mục II theo ghi chú của mẫu.

## Không làm

Không viết "không có tham nhũng" thay người có thẩm quyền; không nêu tên người bị tố cáo khi chưa có kết luận.
