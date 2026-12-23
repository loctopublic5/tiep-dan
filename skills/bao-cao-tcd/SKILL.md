---
name: bao-cao-tcd
description: "Báo cáo kết quả tiếp công dân, xử lý đơn, giải quyết khiếu nại, tố cáo hằng tháng của UBND xã Quốc Oai gửi Thanh tra Thành phố, kỳ số liệu từ ngày 15 tháng trước đến ngày 14: lời văn báo cáo và 6 biểu 01/TCD, 02/XLĐ, 03/GQKN, 04/GQTC, 05/KQTH, 06/QLKNTC, số đếm từ biểu theo dõi đơn và sổ tiếp dân; số không có nguồn ghi «CẦN ĐIỀN». Dùng khi cán bộ nói báo cáo tiếp dân tháng, báo cáo tiếp công dân, biểu 01/TCD. Không dùng cho báo cáo phòng, chống tham nhũng (bao-cao-pctn)."
---

# Báo cáo tiếp công dân, xử lý đơn, giải quyết khiếu nại, tố cáo

Đọc `../../chung/QUY_TAC.md` trước (`<plugin>` = thư mục cha của `skills/`). Script: `<plugin>/chung/scripts/bao_cao.js`. Cần Excel.
Căn cứ: TT 06/2025/TT-TTCP (Mẫu số 02, 6 biểu); kỳ số liệu, hạn gửi xem `kho_luat.js xem --kho "<gốc>/Kho luật" --ma tt_06_2025_ttcp --dieu 7`.

Thư mục làm: `<gốc>/Tiếp dân/Báo cáo/<năm>/<kỳ>/`. Cần: biểu theo dõi đơn, **biểu báo cáo kỳ trước** (file 6 biểu cán bộ đang dùng).

## 1. Chốt kỳ

Tháng n: từ ngày 15 tháng trước đến ngày 14 tháng n. Quý, 6 tháng, 9 tháng, năm: theo Điều 7. Thành phố có công văn yêu cầu kỳ khác
thì theo công văn. Báo cho cán bộ ngày phải gửi. Quý II, III, IV theo Thông tư chỉ gửi biểu, không cần lời văn.

## 2. Đếm số, cán bộ bổ sung

```bash
node <plugin>/chung/scripts/bao_cao.js so-lieu --bieu "<biểu theo dõi>" --tu 2026-12-15 --den 2027-01-14 --goc "<gốc>" --ra so_lieu.json
```

- Đưa cán bộ `_nguon` (số lấy ở đâu) và `_can_bo_dien` (việc phải điền). Ô `null` là máy **không đếm được**: hỏi theo từng biểu,
  gọi tên cột bằng lời ("số đơn kỳ trước chuyển sang"), không hỏi theo chữ cái cột.
- Không phát sinh thì cán bộ phải nói rõ, lúc đó mới ghi `0`. Không tự đổi `null` thành `0`.
- Số đếm theo ngày nhận lệch với mục "ĐƠN PHÁT SINH" của sheet: nêu cả hai số để cán bộ chốt. Sheet tháng ghi theo tháng dương lịch
  (01–30), kỳ báo cáo là 15–14. Có dòng "Dễ tính hai lần" thì phải hỏi báo cáo trước đếm cách nào trước khi điền; không tự chọn.

## 3. Điền biểu và kiểm chéo

```bash
node <plugin>/chung/scripts/bao_cao.js dien --bieu-mau "<biểu kỳ trước>.xlsx" --ky "Tháng 1" --so-lieu so_lieu.json --ra "<biểu kỳ này>.xlsx"
node <plugin>/chung/scripts/bao_cao.js kiem --bieu-mau "<biểu kỳ này>.xlsx" --ky "Tháng 1"
```

Ghi trên bản sao, không đè ô công thức. `kiem` trả `cho_nhap` (chưa khớp vì còn ô trống: hỏi
số, chưa phải sai) và `loi` (sai thật). Có `loi` thì đọc nguyên câu cho cán bộ và sửa số rồi điền lại **từ biểu kỳ trước ra
file mới**, chưa hết lệch thì chưa soạn lời văn. Kỳ quý, năm: chạy `kiem` cả với kỳ đó ("Quý I", "NĂM") vì công thức tổng trong
biểu có thể sót tháng; công thức sai thì chỉ chỗ để cán bộ sửa trong Excel.

## 4. Lời văn

```bash
node <plugin>/chung/scripts/bao_cao.js loi-van --bieu-mau "<biểu kỳ này>.xlsx" --ky "Tháng 1" --tu … --den … [--bieu-truoc "<biểu năm trước>.xlsx"] --ra du_lieu.json
node <plugin>/chung/scripts/van_ban.js soan --mau bao_cao_tcd --du-lieu du_lieu.json --goc "<gốc>" --ra "BC tiếp công dân tháng 1.docx"
```

Mọi con số đến từ biểu, không gõ tay vào lời văn. Tháng 1 so với kỳ trước cần `--bieu-truoc`. Bổ sung vào `du_lieu.json` các phần
nhận định (`van_ban.js ds --mau bao_cao_tcd`): nội dung khiếu nại, tố cáo, nguyên nhân, văn bản chỉ đạo, ưu điểm, tồn tại, dự báo,
nhiệm vụ. Được soạn nháp các phần này từ số liệu và báo cáo kỳ trước, đánh dấu cho cán bộ biết là nháp; số, ngày văn bản chỉ đạo thì
phải có nguồn. Tồn tại: lấy số đơn quá hạn từ `so_don.js loc`, không viết chung chung.

## Bàn giao

Biểu, báo cáo, bảng "số nào lấy ở đâu", ô còn «CẦN ĐIỀN», kết quả kiểm chéo, kết quả đo trang, hạn gửi. Không nêu tên người tố cáo.
