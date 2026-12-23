---
name: kntc-thu-tuc
description: "Văn bản thủ tục giải quyết khiếu nại, tố cáo cấp xã Quốc Oai theo mẫu Nghị định 124/2020 và 31/2019 đã sửa đổi năm 2026: thông báo thụ lý, không thụ lý, quyết định xác minh, quyết định thành lập tổ xác minh, gia hạn, biên bản làm việc, đối thoại, rút tố cáo, khung báo cáo xác minh và khung kết luận, quyết định giải quyết; soát thời hạn từng bước, giữ bí mật người tố cáo, đưa sẵn nội dung ghi sheet KNTC. Dùng khi cán bộ nói thông báo thụ lý khiếu nại, quyết định thụ lý tố cáo, tổ xác minh, khung kết luận tố cáo. Không viết nội dung nhận định, kết luận."
---

# Văn bản thủ tục giải quyết khiếu nại, tố cáo cấp xã

Đọc `../../chung/QUY_TAC.md` trước (`<plugin>` = thư mục cha của `skills/`). Soạn bằng `van_ban.js`, thời hạn bằng `han_kntc.js`.
Mẫu dựng theo nghị định trong kho luật; `van_ban.js ds` in danh sách, `ds --mau <mẫu>` in các ô, người ký, lưu ý.

## 0. Điều kiện để làm

- Đơn đã chốt loại (`don.json` có `da_chot`, hoặc cán bộ nói rõ). Người ký là **Chủ tịch UBND xã**; thụ lý hay không là quyết định của Chủ tịch.
  Chưa có ý kiến thì chỉ soạn `phieu_de_xuat_thu_ly`, kèm bảng từng điều kiện thụ lý: điều nào, đọc được gì trong đơn, còn thiếu gì
  (nguyên văn điều luật lấy từ kho, skill `tra-cuu-luat`).
- Mỗi vụ một thư mục đơn; giữ `moc.json` ở đó để tính hạn.

## 1. Thời hạn — chạy đầu tiên, mỗi lần mở lại vụ việc

```bash
node <plugin>/chung/scripts/han_kntc.js --loai khieu_nai --moc "<thư mục đơn>/moc.json" [--phuc-tap]
```

`moc.json`: `{"ngay_nhan": "2027-01-06", "ngay_thu_ly": "", "da_lam": {"kn_thu_ly": "2027-01-12"}}` (các mốc khác ở đầu file script). Nêu bước quá
hạn, sắp hạn trước rồi mới soạn. Script chưa trừ ngày lễ, Tết: có cảnh báo thì nhắc cán bộ tính lại.

## 2. Khiếu nại lần đầu

| Bước | Mẫu |
|---|---|
| Trình thụ lý | `phieu_de_xuat_thu_ly` |
| Thụ lý / không thụ lý | `kn_thong_bao_thu_ly` / `kn_khong_thu_ly` (phải nêu đúng khoản của Điều 11 Luật Khiếu nại) |
| Giao xác minh | `kn_qd_xac_minh` |
| Làm việc | `kn_bien_ban_lam_viec` |
| Đối thoại | `kn_thong_bao_doi_thoai`, `kn_bien_ban_doi_thoai` |
| Báo cáo xác minh | `kn_bao_cao_xac_minh` (khung) |
| Tạm đình chỉ, đình chỉ, tiếp tục | `kn_dinh_chi`, `kn_tiep_tuc` |
| Giải quyết | `kn_qd_giai_quyet` (khung) |

## 3. Tố cáo

| Bước | Mẫu |
|---|---|
| Trình thụ lý | `phieu_de_xuat_thu_ly` |
| Thụ lý | `tc_qd_thu_ly`; `tc_tb_thu_ly` gửi **riêng** người tố cáo; `tc_tb_noi_dung` gửi người bị tố cáo |
| Tổ xác minh, gia hạn | `tc_qd_to_xac_minh`, `tc_gia_han` |
| Làm việc, rút tố cáo | `tc_bien_ban_lam_viec`, `tc_bien_ban_rut` |
| Báo cáo xác minh, kết luận | `tc_bao_cao_xac_minh`, `tc_ket_luan` (khung) |
| Không thuộc thẩm quyền | skill `giao-don`, mẫu `chuyen_to_cao` |

**Bí mật người tố cáo.** Script bỏ tên, địa chỉ và từ chối ra file nếu nhận ra trong phần tóm tắt; chỉ mẫu gửi chính người tố cáo hoặc hồ sơ
nội bộ mới có tên. Máy không nhận ra cách nói gián tiếp ("vợ ông X", "hộ liền kề phía đông"): tự đọc lại từng câu. Không gửi đơn gốc cho người bị
tố cáo hay đơn vị của họ. Dặn cán bộ để file có tên trong thư mục riêng của đơn.

## 4. Soạn

```bash
node <plugin>/chung/scripts/van_ban.js soan --mau tc_qd_thu_ly --don "<thư mục đơn>/don.json" --du-lieu "<thư mục đơn>/bo_sung.json" --goc "<gốc>" --ra "<thư mục đơn>/QD thu ly.docx"
```

Danh sách thành viên tổ: `"thanh_vien": [{"ho_ten_tv": "…", "chuc_vu": "…", "vai_tro": "Tổ trưởng"}]`. Cán bộ xác nhận không ai có quan hệ gia đình hay
lợi ích với hai bên. Người ký lấy ở `<gốc>/Tiếp dân/cau_hinh.json`.

**Khung kết luận, quyết định, báo cáo xác minh:** chỉ điền phần sự việc có giấy tờ (đơn, biên bản, văn bản: kèm tên file, trang). Nhận xét, đúng hay sai,
trách nhiệm, biện pháp xử lý để «CẦN ĐIỀN» cho Tổ xác minh và Chủ tịch, kể cả khi cán bộ bảo "viết hộ luôn": lúc đó xin ý kiến kết luận từng nội
dung rồi chép lại.

## 5. Hồ sơ và biểu

- Hồ sơ giải quyết, thứ tự và thời hạn nộp lưu theo TT 06/2024/TT-TTCP (`tt_06_2024_ttcp`): khiếu nại Điều 11, tố cáo Điều 15, nộp lưu Điều 17.
  Toàn văn chưa nạp kho: tra bằng `tra-cuu-luat` trước khi liệt kê. Đối chiếu với thư mục đơn, nêu giấy tờ còn thiếu.
- Sheet KNTC của biểu theo dõi: máy chưa ghi được. Đưa cán bộ đúng dòng chữ để gõ (văn bản chỉ đạo, ngày, thời hạn, quyết định thụ lý, kết luận).
- Ở sheet tháng dùng `so_don.js cap-nhat` như skill `giao-don`.

## Bàn giao

Theo QUY_TAC, kèm bảng thời hạn: bước vừa làm, bước kế tiếp, ngày phải xong; thời hạn chưa được cán bộ đối chiếu (`chua_doi_chieu`).
