# Lõi chung lấy từ noi_vu-tu_phap

| Mục | Giá trị |
|---|---|
| Repo nguồn | `D:\CODE\noi_vu-tu_phap` |
| Commit | **Chưa có** — chép từ bản chưa commit (commit gần nhất `f1b89cc`, 10/12/2026). Khi noi_vu-tu_phap commit, ghi hash vào đây và so lại SHA-256 bên dưới |
| Ngày chép | 14/12/2026 |
| Nguồn xa hơn | Phần lớn script đến từ phong-kte `47a71ca` (0.7.1), xem `noi_vu-tu_phap/chung/PHIEN_BAN.md` |

## Đã chép nguyên văn (không sửa)

| File | SHA-256 lúc chép (8 ký tự đầu) | Dùng làm gì |
|---|---|---|
| `dong_goi.js` (gốc repo) | `26cf16a7` | Đóng `dist/<name>-<version>.zip`, bỏ skill còn ghi "Trạng thái: CHƯA LÀM" (chép lại 22/12/2026 từ commit `09c38d4`); dừng nếu có PDF/ảnh, file Office ngoài `chung/assets/mau/`, số căn cước, số điện thoại (cả dạng có dấu chấm, máy bàn 11 số, trong .docx, .xlsx, ô số mất số 0) |
| `scripts/docx_lib.js` | `4142eff7` | Đọc, ghi zip của .docx/.xlsx |
| `scripts/dien_mau.js` | `d4419433` | Điền mẫu Word, ô thiếu in «CẦN ĐIỀN», không ghi đè; điền xong tự soát bản in. Chép lại 22/12/2026 từ commit `09c38d4`, cùng `can_trang.js`, `ghep.js` |
| `scripts/can_trang.js` | `54a9ecc9` | `dien_mau.js` cần: căn trang, không để khối chữ ký tách trang. Chép lại 23/12/2026: nhận cả bảng ký của biên bản nhiều bên |
| `scripts/ghep.js` | `ca66ad06` | `dien_mau.js`, `dien_bang.js` cần: trộn `cau_hinh_phong.json` với dữ liệu. Phần ghép ô đất đai để nguyên, không dùng |
| `scripts/dien_bang.js` | `f166ff49` | Điền mẫu Excel (biểu kèm báo cáo, biểu đôn đốc), nhân dòng |
| `scripts/tao_mau.js` | `a409a1b9` | Làm mẫu từ văn bản đã ký |
| `scripts/kiem_tra_mau.js` | `50d2915b` | Soát mẫu không còn dữ liệu thật |
| `scripts/xem_mau.js` | `bc40948c` | In các ô trong mẫu |
| `scripts/loc_trang.js` | `1698280c` | Rút chữ, ảnh từ đơn scan; `kho_luat.js` cần |
| `scripts/kho_luat.js` | `fb20a9d4` | Kho luật (skill `tra-cuu-luat`). Chép lại 28/12/2026: kho gốc đi theo plugin, bỏ `--kho` thì tự tìm hoặc tự tạo kho; tìm không để phụ lục lấn điều đúng. Chép lại 16/12/2026 sau khi sửa ở noi_vu-tu_phap: `--bac`, tách điều văn bản sửa đổi (điều trích không thành điều), phần kèm theo `kt-N`. Lệnh `can-cu` đọc phiếu thẩm định, không dùng ở đây |
| `assets/kho/`, `test/kho_goc.test.js` | — | Kho gốc 64 văn bản, giống hệt noi_vu-tu_phap: tạo bằng `kho_luat.js xuat-goc` ở đó rồi chép cả thư mục sang (28/12/2026). Không sửa tay |
| `scripts/tai_vbpl.js` | `0f1e24af` | Tải toàn văn và tình trạng hiệu lực từ vbpl.vn ra .txt cho `kho_luat.js nap` (skill `tra-cuu-luat`). Chép 21/12/2026 từ noi_vu-tu_phap commit `065b4b6` |
| `scripts/phieu.js` | `dc12249c` | `kho_luat.js` cần (chỉ hàm `chuDocx`); phần phiếu thẩm định không dùng |
| `test/ghep.test.js`, `test/loc_trang.test.js`, `test/loc_trang_poppler.test.js`, `test/tai_vbpl.test.js`, `test/can_trang.test.js` | — | Bài kiểm tra đi kèm script trên. `loc_trang_poppler.test.js` dòng 33: chữ trang mẫu đổi sang tiêu đề đơn thư cho khớp `tu_khoa_moc.json` |
| `test/dong_goi.test.js` | — | Các bài `đóng gói:` của `noi_vu-tu_phap/test/khung.test.js` (trừ bài kiểm tra cả repo), thêm phần đầu file |

Không chép `test/kho_luat.test.js`, `test/phieu.test.js` vì gắn với danh mục luật đất đai và phiếu thẩm định của
noi_vu-tu_phap; `test/khung.test.js` của repo này có một bài chạy `khoi-tao`, `soat` trên `can_cu.json` riêng.

## Đã sửa sau khi chép (khác bản noi_vu-tu_phap)

| File | Sửa gì, ngày | Đưa ngược về noi_vu-tu_phap? |
|---|---|---|
| `scripts/phieu.js` | Xuất thêm `doan`, `ghiWord` cho `phieu_don.js` dùng (16/12/2026), `ghiPhan` cho `bang_xlsx.js` (23/12/2026). Dấu xuống dòng mang phông Times New Roman, trước đó Word hiểu là Calibri (23/12/2026) | Phần phông: đã sửa cả hai bên |

## Viết mới cho plugin này

`assets/can_cu.json` (mã văn bản chung trùng noi_vu-tu_phap; không chép đè cả file: đồng bộ `kiem_tra` từng mã từ noi_vu-tu_phap và kho luật, giữ `dung_cho` và văn bản riêng, lần gần nhất 22/12/2026), `assets/cau_hinh_phong.json` (giữ tên file vì
`ghep.js`, `kiem_tra_mau.js` đọc đúng tên này), `assets/linh_vuc_don_vi.json`, `assets/khung/thoi_han.json`,
`QUY_TAC.md`, `skills/*`, `test/khung.test.js`, `scripts/so_don.js` + `test/so_don.test.js` (14/12/2026; lệnh `cau-hinh` 16/12/2026),
`scripts/phieu_don.js` + `test/phieu_don.test.js` (16/12/2026).
Bản 0.4.0 (28/12/2026): mang sẵn kho luật trong plugin (`assets/kho/`); máy mới không phải chép thư mục `Kho luật`.

Bản 0.3.1 (23/12/2026): sửa sau khi đóng vai cán bộ chạy thử gói đã cài: câu ghép trong văn bản, văn bản giao đơn tố cáo, phông phiếu đề xuất, cảnh báo Tết theo âm lịch, đơn dễ báo cáo hai lần, tổng cộng dở trong lời văn, ô chờ nhập tách khỏi ô sai.

Bản 0.3.0 (23/12/2026): `scripts/van_ban.js` + `assets/mau_van_ban/`, `sang_thang.js`, `bang_xlsx.js`, `tiep_dan.js`, `han_kntc.js`, `don_doc.js`,
`bao_cao.js`; `so_don.js` thêm `soat`, `cap-nhat`; `thoi_han.json` thêm 10 bước; `can_cu.json` thêm TT 06/2025, TT 06/2024, TT 01/2024 (hết hiệu lực),
Luật Tổ chức chính quyền địa phương; `test/van_ban.test.js`, `test/cong_cu.test.js`.

Bản 0.5.0 (30/12/2026): chạy đủ trong Claude Chat (đám mây Linux), bỏ hẳn phần gọi Excel. `scripts/xlsx_sua.js` (ghi ô, tính lại công thức) mới;
`sang_thang.js`, `bao_cao.js dien` ghi thẳng file .xlsx, đã đối chiếu với kết quả bản cũ chạy bằng Excel: giá trị, công thức trùng khớp;
`so_don.js cau-hinh` nhớ đường dẫn biểu tính từ thư mục gốc. `chung/QUY_TAC.md` mục "Chạy ở đâu" viết lại.

`assets/tu_khoa_moc.json`: cùng cấu trúc với bản của noi_vu-tu_phap (`loc_trang.js` đọc), từ khoá thay bằng của
đơn thư, giữ nguyên khối `nguong` (14/12/2026, cho skill `tiep-nhan-don`).

## Không chép

`dau_trang.js`, `giay_to_tham_dinh.json`, `khung/tham_dinh.json`, `khung/tieu_chi_*.json` (riêng thẩm định đất đai).

## Cập nhật lõi

Sửa ở noi_vu-tu_phap trước, chạy test ở đó, rồi chép nguyên văn đúng file đó sang đây, chạy
`node --test "test/*.test.js"` và sửa bảng trên (SHA-256, commit, ngày). Không sửa trực tiếp bản ở đây.
