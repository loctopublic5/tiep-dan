---
name: don-doc
description: "Theo dõi hạn và đôn đốc giải quyết đơn cho bộ phận tiếp công dân xã Quốc Oai: xem đơn sắp hạn, quá hạn theo từng phòng ban (chỉ đọc biểu theo dõi), soạn văn bản đôn đốc một vụ, hoặc văn bản đôn đốc tổng hợp hằng tháng kèm biểu theo dõi chia theo đơn vị, trong hạn, quá hạn; mở sheet tháng mới cho biểu theo dõi. Dùng khi cán bộ nói hôm nay có gì, đơn nào sắp hạn, quá hạn, đôn đốc phòng X, đôn đốc đơn tháng này, sang tháng mới."
---

# Theo dõi hạn, đôn đốc

Đọc `../../chung/QUY_TAC.md` trước (`<plugin>` = thư mục cha của `skills/`). Biểu theo dõi: `so_don.js cau-hinh --goc "<gốc>"`.

## 1. "Hôm nay có gì", "đơn nào quá hạn" — chỉ xem

```bash
node <plugin>/chung/scripts/so_don.js loc --bieu "<biểu>" [--don-vi "<đơn vị>"] [--sap 7]
node <plugin>/chung/scripts/so_don.js soat --bieu "<biểu>"
```

Trả lời theo thứ tự: số đơn quá hạn, sắp hạn từng đơn vị; đơn nào gấp nhất; đơn chưa giao đơn vị nào; lỗi ghi biểu
mà `soat` nêu (ngày gõ sai, thiếu văn bản giao). Biểu trống ô "Thời gian hoàn thành" thì `loc` lấy ngày nhận + 30 ngày
và đánh dấu `uoc`: nói rõ đó là **tạm tính nội bộ, không phải thời hạn luật**. Vụ khiếu nại, tố cáo thì tính thời hạn
luật bằng `han_kntc.js` (skill `kntc-thu-tuc`).

## 2. Đôn đốc tổng hợp hằng tháng

Hỏi một câu: các đơn quá hạn yêu cầu xong trước ngày nào. Rồi:

```bash
node <plugin>/chung/scripts/don_doc.js thang --bieu "<biểu>" --goc "<gốc>" --han-qua YYYY-MM-DD --ra "<gốc>/Tiếp dân/Báo cáo/<năm>/Đôn đốc tháng <n>"
```

Ra công văn Word và biểu Excel kèm theo, chia theo đơn vị. Đưa cán bộ bảng số đơn, số quá hạn từng đơn vị để đối chiếu
với biểu trước khi trình. Thêm `--don-vi "<tên>"` để đôn đốc riêng một phòng.

## 3. Đôn đốc một vụ

```bash
node <plugin>/chung/scripts/don_doc.js vu --bieu "<biểu>" --dong <dòng ở loc> --han-moi YYYY-MM-DD --goc "<gốc>" --ra "<file>.docx"
```

Dòng chưa có văn bản giao thì công văn còn «CẦN ĐIỀN»: đơn đó cần giao trước (skill `giao-don`), không phải đôn đốc.
Sau khi ký, ghi hạn mới bằng `so_don.js cap-nhat … --han dd/mm/yyyy` (chữ cũ vẫn giữ).

## 4. Đầu tháng: mở sheet tháng mới

```bash
node <plugin>/chung/scripts/sang_thang.js --bieu "<biểu>" --thang <n> --nam <yyyy> --ra "<biểu mới>.xlsx"
```

Ra **file mới**, biểu cũ giữ nguyên. Cán bộ mở soát, ưng thì ghi nhớ đường dẫn mới: `so_don.js cau-hinh --bieu … --xac-nhan`.

## Không làm

Không ghi "đã giải quyết" khi cán bộ chưa nói; không nêu tên người tố cáo trong công văn, biểu gửi các đơn vị (script đã
bỏ, đừng thêm lại); không nhận xét lỗi của phòng ngoài số liệu.
