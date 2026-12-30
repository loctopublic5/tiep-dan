# tiep-dan

Plugin Claude cho cán bộ tiếp công dân xã Quốc Oai (tên khai báo `tiep-dan`), tách ra từ `noi_vu-tu_phap`.
Bản 0.5.0 (mang sẵn kho luật, chạy được trong Claude Chat, không cần Excel): đủ 9 skill dùng thử được. Cán bộ nói gì, dùng skill nào:

| Cán bộ nói | Skill |
|---|---|
| "Vào sổ đơn này", đưa file đơn | `tiep-nhan-don` |
| "Làm văn bản giao đơn", "chuyển đơn", "trả lời nơi chuyển đơn" | `giao-don` |
| "Đơn nào quá hạn", "đôn đốc tháng này", "sang tháng mới" | `don-doc` |
| "Lịch tiếp dân tháng 1", "ghi sổ tiếp dân", "thông báo kết luận buổi tiếp" | `tiep-cong-dan` |
| "Thụ lý khiếu nại", "quyết định thụ lý tố cáo", "tổ xác minh" | `kntc-thu-tuc` |
| "Báo cáo tiếp dân tháng 12" | `bao-cao-tcd` |
| "Báo cáo phòng chống tham nhũng" | `bao-cao-pctn` |
| "Kế hoạch tiếp dân 2027", "kế hoạch thực hiện kết luận" | `ke-hoach-nam` |
| "Điều nào quy định…", "còn hiệu lực không" | `tra-cuu-luat` |

Văn bản soạn từ 41 mẫu chữ ở `chung/assets/mau_van_ban/`; xã đổi cách viết thì sửa file .txt bằng Notepad.

- Hướng dẫn cài và sử dụng cho cán bộ: https://claude.ai/artifact/Wuk2N7jFguhquB7aTPYMZH
- Thiết kế: [THIET_KE.md](THIET_KE.md)
- Quy tắc chung cho mọi skill: [chung/QUY_TAC.md](chung/QUY_TAC.md)
- Lõi lấy từ noi_vu-tu_phap bản nào: [chung/PHIEN_BAN.md](chung/PHIEN_BAN.md)

```powershell
node --test "test/*.test.js"   # kiểm tra
node dong_goi.js           # ra dist/tiep-dan-<version>.zip
```

Giai đoạn 0 còn phải làm (cán bộ tiếp dân): trả lời câu hỏi cuối `THIET_KE.md`; điền
`chung/assets/cau_hinh_phong.json`; soát `chung/assets/linh_vuc_don_vi.json` và `chung/assets/can_cu.json`;
tải bản có chữ của văn bản luật để nạp kho; đổi mẫu .doc/.xls sang .docx/.xlsx bằng Word, Excel rồi làm mẫu
gốc (xoá tên người) vào `chung/assets/mau/` nếu muốn thay mẫu chữ; soát `chung/assets/khung/thoi_han.json`; chạy `node chung/scripts/so_don.js doc --bieu "<bản sao biểu>.xlsx"`
và xác nhận số đơn từng sheet đúng, rồi mới dùng `them` trên biểu thật.
Tài liệu xã đã ký còn cần để đối chiếu lời văn các mẫu: `CAN_GOM.md`.
