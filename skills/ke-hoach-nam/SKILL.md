---
name: ke-hoach-nam
description: "Kế hoạch năm của bộ phận tiếp công dân xã Quốc Oai: kế hoạch tiếp công dân, giải quyết khiếu nại, tố cáo, kiến nghị phản ánh; kế hoạch thực hiện kết luận thanh tra, quyết định giải quyết khiếu nại, kết luận tố cáo có hiệu lực pháp luật kèm biểu; báo cáo tiến độ thực hiện kết luận hằng tháng. Dùng khi cán bộ nói kế hoạch tiếp dân năm, kế hoạch thực hiện kết luận, báo cáo tiến độ thực hiện kết luận."
---

# Kế hoạch năm và tiến độ thực hiện kết luận

Đọc `../../chung/QUY_TAC.md` trước (`<plugin>` = thư mục cha của `skills/`). Soạn bằng `van_ban.js`; xem ô: `van_ban.js ds --mau <mẫu>`.

## 1. Soát căn cứ trước

Chạy `kho_luat.js soat --kho "<gốc>/Kho luật"` (skill `tra-cuu-luat`). **Không chép căn cứ từ kế hoạch năm trước**: kế hoạch 2026 còn dẫn
NĐ 64/2014, TT 04/2021, TT 01/2024 đã hết hiệu lực. Mẫu dùng cụm căn cứ ở `chung/assets/mau_van_ban/_cum_tu.json`; `soat` báo văn bản nào
hết hiệu lực hoặc có sửa đổi thì sửa ở đó rồi mới soạn.

## 2. Kế hoạch tiếp công dân, giải quyết khiếu nại, tố cáo (`ke_hoach_tcd`)

Đọc kế hoạch năm trước và báo cáo năm: chỉ tiêu, vụ tồn đọng, phân công. Hỏi cán bộ: ngày tiếp định kỳ (`tiep_dan.js lich` gợi ý và báo ngày
trùng lễ), địa điểm, chỉ tiêu, văn bản chỉ đạo mới của Đảng ủy, Thành phố (số, ngày; còn áp dụng không). Vụ tồn đọng lấy từ
`so_don.js loc`; không nêu tên người tố cáo.

## 3. Kế hoạch thực hiện kết luận, quyết định có hiệu lực (`ke_hoach_ket_luan`)

Từ biểu kết luận năm trước: chỉ lấy nội dung **chưa xong**, cộng kết luận, quyết định mới trong năm. `bang_ket_luan`:
`{"cot": [{"ten": "STT"}, {"ten": "Kết luận, quyết định", "rong": 2}, {"ten": "Nội dung còn phải thực hiện", "rong": 3}, {"ten": "Đơn vị tham mưu", "rong": 1.5}, {"ten": "Hoàn thành", "rong": 1}], "hang": [["1", …]]}`.
Mỗi dòng phải có số, ngày kết luận đọc từ giấy tờ. Thời gian hoàn thành do cán bộ chốt.

## 4. Báo cáo tiến độ hằng tháng (`bao_cao_ket_luan`)

Lấy bảng của kế hoạch, thêm cột kết quả đến nay. Đơn vị chưa báo cáo thì ghi "chưa có báo cáo", không suy ra đã làm hay chưa. Chưa có bản xã đã
ký cho loại báo cáo này: nói rõ để cán bộ chỉnh lời theo ý lãnh đạo.

## Bàn giao

Theo QUY_TAC, kèm danh sách căn cứ đã thay so với kế hoạch năm trước, căn cứ nào chưa xác minh.
