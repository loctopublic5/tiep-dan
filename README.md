# tiep-dan

Plugin Claude cho cán bộ tiếp công dân xã Quốc Oai (tên khai báo `tiep-dan`), tách ra từ `noi_vu-tu_phap`.
Bản 0.2.4: `tiep-nhan-don`, `tra-cuu-luat` dùng thử được. 7 skill còn lại là khung, `dong_goi.js` tự bỏ khỏi gói cài.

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
gốc (xoá tên người) vào `chung/assets/mau/`; chạy `node chung/scripts/so_don.js doc --bieu "<bản sao biểu>.xlsx"`
và xác nhận số đơn từng sheet đúng, rồi mới dùng `them` trên biểu thật.
Danh sách tài liệu, câu trả lời cần cán bộ gửi để làm 7 skill còn lại: `CAN_GOM.md`.
