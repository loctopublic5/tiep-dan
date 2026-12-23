---
name: tiep-cong-dan
description: "Việc tiếp công dân định kỳ và thường xuyên của xã Quốc Oai: thông báo lịch tiếp công dân của Chủ tịch, giấy mời phòng ban dự tiếp, biên bản, biên nhận tại buổi tiếp, ghi và in sổ tiếp công dân, thông báo kết luận buổi tiếp. Dùng khi cán bộ nói lịch tiếp dân, giấy mời dự tiếp dân, ghi sổ tiếp dân, thông báo kết luận tiếp dân."
---

# Tiếp công dân: lịch, buổi tiếp, sổ, thông báo kết luận

Đọc `../../chung/QUY_TAC.md` trước (`<plugin>` = thư mục cha của `skills/`). Script: `tiep_dan.js` (lịch, sổ, đếm),
`van_ban.js` (văn bản), `han_kntc.js`. Sổ nằm ở `<gốc>/Tiếp dân/so_tiep_dan.json`, là nguồn của Biểu 01/TCD.

## 1. Lịch tiếp định kỳ của Chủ tịch

```bash
node <plugin>/chung/scripts/tiep_dan.js lich --tu-thang 2027-01 --den-thang 2027-03 --thu 5 --lan 1,3 --gio "<giờ>" --ra lich.json
node <plugin>/chung/scripts/van_ban.js soan --mau lich_tiep --du-lieu lich.json --goc "<gốc>" --ra "<file>.docx"
```

Mặc định thứ Năm tuần thứ nhất và thứ ba; hỏi cán bộ có đúng quy chế của xã không. Thêm vào `lich.json`: `ky_lich`
("quý I năm 2027"), `dia_diem`, `quy_che` (số, ngày quy chế tiếp công dân của xã). Script báo ngày trùng lễ, Tết và khi
ít hơn số ngày luật yêu cầu. `giay_moi`: mời phòng ban, công dân dự buổi tiếp.

## 2. Tại buổi tiếp

| Việc | Mẫu |
|---|---|
| Công dân trình bày miệng, không có đơn, hoặc nhiều người cử đại diện | `bien_ban_trinh_bay` |
| Công dân nộp đơn, tài liệu | `bien_nhan_tai_lieu` |
| Từ chối tiếp vụ việc đã giải quyết hết thẩm quyền | `tu_choi_tiep` (đọc kỹ điều kiện dùng ở `ds --mau tu_choi_tiep`) |

Từ chối tiếp là quyết định của người có thẩm quyền: nêu căn cứ và hỏi, không tự đề xuất thay.

## 3. Ghi sổ — ngay trong ngày

Cán bộ kể hoặc đưa ảnh sổ giấy, ghi thành `luot.json` (một hoặc nhiều lượt; các trường ở đầu file `tiep_dan.js`):

```json
[{ "ngay": "2027-01-07", "hinh_thuc": "thu_truong", "nguoi_tiep": "Chủ tịch UBND xã", "ho_ten": "Nguyễn Văn A", "dia_chi": "thôn X",
   "so_nguoi": 1, "noi_dung": "Kiến nghị ngõ đi chung", "vu_viec": "ngõ đi thôn X", "loai": "Kiến nghị, phản ánh", "huong_xu_ly": "thu_ly" }]
```

`node <plugin>/chung/scripts/tiep_dan.js them --goc "<gốc>" --file luot.json`

- `vu_viec` đặt **giống nhau** cho mọi lượt cùng một vụ, không thì báo cáo đếm thừa số vụ.
- Ngày Chủ tịch trực mà không có ai đến vẫn phải ghi: `{"ngay": "…", "hinh_thuc": "thu_truong", "khong_co_dan": true}`.
- Ảnh sổ đọc không chắc chữ nào thì hỏi, không đoán. In sổ theo mẫu: `tiep_dan.js in --goc … --tu … --den … --ra "<sổ>.xlsx"`.
- Nội dung có kèm đơn: chuyển sang `tiep-nhan-don` để vào biểu.

## 4. Sau buổi tiếp

- `thong_bao_ket_luan`: mỗi vụ một mục `ket_luan: [{ "cong_dan", "noi_dung", "chi_dao", "giao", "thoi_han" }]`. `chi_dao` chép đúng
  lời người chủ trì theo ghi chép cán bộ đưa; không tự viết ý kiến chỉ đạo. Có nội dung tố cáo thì `cong_dan` ghi "Công dân".
- Hạn trả lời công dân: `han_kntc.js --loai tiep_dan --moc '{"ngay_nhan":"<ngày tiếp>"}'`; văn bản: `thong_bao_xu_ly` (skill `giao-don`).

## Bàn giao

Theo QUY_TAC. Nêu số lượt đã ghi sổ, lượt nào thiếu `vu_viec`, mẫu nào chưa có bản xã đã ký để đối chiếu.
