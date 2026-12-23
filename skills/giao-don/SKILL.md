---
name: giao-don
description: "Soạn văn bản về một đơn đã phân loại cho bộ phận tiếp công dân xã Quốc Oai: văn bản giao phòng ban tham mưu giải quyết, văn bản chuyển đơn không thuộc thẩm quyền, văn bản hướng dẫn công dân, văn bản phúc đáp cơ quan đã chuyển đơn; cập nhật văn bản giao, ngày, hạn vào biểu theo dõi. Dùng khi cán bộ nói làm văn bản giao đơn, giao phòng X giải quyết, chuyển đơn, hướng dẫn công dân, phúc đáp nơi chuyển đơn. Đơn chưa được cán bộ chốt phân loại thì không soạn."
---

# Giao đơn, chuyển đơn, hướng dẫn, phúc đáp

Đọc `../../chung/QUY_TAC.md` trước (`<plugin>` = thư mục cha của `skills/`). Script: `<plugin>/chung/scripts/van_ban.js`
(soạn), `so_don.js cap-nhat` (ghi biểu), `han_kntc.js` (thời hạn).

## 1. Lấy dữ liệu đơn

- **Có `don.json`** (làm từ `tiep-nhan-don`): dùng `--don`. Chưa có `da_chot` thì script từ chối: quay lại bước chốt.
- **Đơn cán bộ đã tự vào biểu, không có `don.json`**: đơn trong biểu là đơn đã phân loại. Tìm dòng bằng
  `so_don.js trung --bieu "<biểu>" --ten "<họ tên>"`, đọc lại cho cán bộ nghe tên, nội dung, đơn vị, rồi ghi `du_lieu.json`:
  `ho_ten, dia_chi, ngay_nhan (YYYY-MM-DD), nguon, tom_tat, loai_don, don_vi, han`. `loai_don` viết đúng một trong
  "khiếu nại", "tố cáo", "kiến nghị, phản ánh": script dựa vào chữ "tố cáo" để giấu người tố cáo.

## 2. Chọn mẫu

| Tình huống | Mẫu | Lưu ý |
|---|---|---|
| Thuộc thẩm quyền xã, giao phòng ban tham mưu | `giao_don` | Hạn do cán bộ quyết |
| Khiếu nại không thuộc thẩm quyền | `huong_dan_khieu_nai` | Hướng dẫn, không chuyển đơn |
| Tố cáo không thuộc thẩm quyền | `chuyen_to_cao`, và `thong_bao_xu_ly` gửi riêng người tố cáo | Hạn chuyển: `han_kntc.js --loai to_cao` |
| Kiến nghị, phản ánh không thuộc thẩm quyền | `chuyen_knpa` | |
| Một đơn nhiều nội dung, nhiều cơ quan | `huong_dan_nhieu_noi_dung` | |
| Báo công dân biết kết quả xử lý đơn | `thong_bao_xu_ly` | Hạn: `han_kntc.js --loai tiep_dan` |
| Trả lời cơ quan đã chuyển đơn về xã | `phuc_dap` | Phải có số văn bản đã giao, đã trả lời |

Xem các ô của mẫu: `node <plugin>/chung/scripts/van_ban.js ds --mau <mẫu>`. Khiếu nại, tố cáo đủ điều kiện thụ lý
thì không dùng skill này mà dùng `kntc-thu-tuc`.

## 3. Hạn

Hạn báo cáo của phòng là quyết định của cán bộ, không phải thời hạn luật. Cán bộ chưa nói thì đề xuất một ngày kèm lý do
và hỏi; không tự điền. Với khiếu nại, tố cáo chạy `han_kntc.js` để hạn giao phòng không muộn hơn thời hạn luật.

## 4. Soạn

```bash
node <plugin>/chung/scripts/van_ban.js soan --mau giao_don --don "<thư mục đơn>/don.json" --du-lieu "<thư mục đơn>/bo_sung.json" \
  --goc "<gốc>" --ra "<thư mục đơn>/VB giao <đơn vị>.docx"
```

`bo_sung.json` chỉ chứa ô thêm hoặc sửa (ví dụ `{"han": "2027-01-20"}`). Người ký khác mặc định thì thêm `--ky`
(`TL_PCVP`, `TM_PCT`…). Đọc kết quả in ra: `can_dien` (ô còn thiếu), `canh_bao`, `trang` (chữ ký có cùng trang không).
Đơn tố cáo: văn bản ghi "gửi kèm nội dung đã lược bỏ thông tin người tố cáo", nên nhắc cán bộ tự che tên, địa chỉ, chữ ký trên bản gửi kèm.
Script bỏ tên, địa chỉ và từ chối nếu phần tóm tắt làm lộ; vẫn đọc lại câu tóm tắt, vì quan hệ, chức vụ,
số nhà cũng có thể làm lộ người tố cáo.

## 5. Sau khi văn bản được ký, có số

Hỏi cán bộ số, ngày văn bản, rồi ghi vào biểu (đọc tên ở dòng đó và hỏi lại trước khi ghi):

```bash
node <plugin>/chung/scripts/so_don.js cap-nhat --bieu "<biểu>" --dong <dòng> --ten "<họ tên>" --vb-giao "<số>/UBND-VP" --ngay-vb dd/mm/yyyy --han dd/mm/yyyy
```

Có `don.json` thì ghi thêm `giao: { so_van_ban, ngay, han }`. Có kết quả giải quyết, cán bộ nói rõ đã xong:
`cap-nhat … --ket-qua "<số, ngày văn bản trả lời>" --xong`.

## Bàn giao, không làm

Bàn giao theo QUY_TAC. Không quyết thay đơn thuộc thẩm quyền ai; không soạn nội dung trả lời thay phòng được giao; không
ghi số văn bản khi chưa phát hành.
