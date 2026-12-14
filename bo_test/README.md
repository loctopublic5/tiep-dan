# Bộ test

Mỗi skill một thư mục `bo_test/<skill>/<ca>/` gồm:

- `dau_vao/` — đơn, phiếu chuyển, biểu theo dõi đã che tên, số căn cước, số điện thoại, địa chỉ chi tiết.
- `dap_an/` — kết quả đúng lấy từ bản đã ký (văn bản giao, đôn đốc, báo cáo, biểu kèm).
- `ghi_chu.md` — ca này thử gì (vd "đơn tố cáo, phải giữ bí mật người tố cáo").

Chưa kịp che tên thì để trong `bo_test/<skill>/rieng/` — thư mục này bị `.gitignore` bỏ qua,
không lên repo, không vào gói cài. `dong_goi.js` không đóng gói `bo_test/`.
