---
name: tra-cuu-luat
description: "Tra cứu luật về tiếp công dân, xử lý đơn, khiếu nại, tố cáo, kiến nghị phản ánh, phòng chống tham nhũng (thời hạn, thẩm quyền, mẫu văn bản, chuyển tiếp) cho cán bộ tiếp công dân xã Quốc Oai: đúng văn bản còn hiệu lực tại thời điểm áp dụng, đúng điều khoản, đúng nguồn, dùng kho luật trong máy trước rồi mới tới Lawgical và tìm web. Dùng khi cán bộ hỏi điều nào quy định, căn cứ pháp lý, còn hiệu lực không, có văn bản mới chưa, tra luật; khi các skill khác của plugin cần căn cứ hoặc thời hạn (assets/khung/thoi_han.json); khi cán bộ đưa file văn bản luật để nạp kho hoặc muốn cập nhật kho luật."
---

# Tra cứu luật — đúng văn bản, đúng nguồn, ít lượt

Đọc `../../chung/QUY_TAC.md` trước (`<plugin>` = thư mục cha của `skills/`). Script:
`node <plugin>/chung/scripts/kho_luat.js` (xem đầu file).

**Không bao giờ trích điều luật từ trí nhớ.** Mọi câu chữ của điều luật phải đến từ kho hoặc connector,
có nguồn. Không tìm được thì nói không tìm được.

## 0. Kho luật = bộ nhớ của skill

Plugin mang sẵn kho gốc (danh mục và toàn văn), cán bộ không phải chép gì. Kho sống nằm ngoài plugin, dùng lại
giữa các phiên, `<kho>` là đường dẫn `khoi-tao` in ra: `Kho luật/` trong thư mục làm việc (hoặc thư mục cha) nếu
đã có, không thì `Kho luật Quốc Oai/` trong thư mục người dùng. Không hỏi cán bộ kho ở đâu.
`danh_muc.json` (văn bản, số hiệu, cơ quan, hiệu lực, sửa đổi bởi, các lần kiểm), `dieu/<mã>/dieu-N.txt`
(toàn văn từng điều), `nhat_ky.jsonl` (các lượt tra trước).

Đầu mỗi phiên tra cứu:
```bash
node <plugin>/chung/scripts/kho_luat.js khoi-tao               # in "Kho: <kho>"; lần đầu tạo, về sau chỉ bổ sung từ plugin
node <plugin>/chung/scripts/kho_luat.js soat --kho "<kho>"
```
Gọi `get_account_status` của Lawgical (không tốn lượt) để biết còn bao nhiêu lượt. Báo cán bộ ngắn gọn
các mục `soat` liên quan câu hỏi (vd văn bản quá hạn kiểm, sắp hết hiệu lực).

Cùng máy với plugin noi-vu-tu-phap thì hai plugin dùng chung kho này: `khoi-tao` chỉ thêm phần còn thiếu, không đè.

Điền thời hạn vào `assets/khung/thoi_han.json` (số ngày, loại ngày, điều, mã căn cứ) chỉ từ điều luật đã lấy
được nguyên văn trong kho; cán bộ đổi `da_kiem_tra` thành true.

## 1. Xác định câu hỏi trước khi tra

- Việc gì, **thời điểm áp dụng** là ngày nào (ngày nhận đơn, ngày thụ lý, ngày ký). Luật áp dụng là
  luật có hiệu lực tại thời điểm đó; vụ việc nằm giữa hai luật thì tìm **điều chuyển tiếp**.
- Mốc đang cần để ý: Luật 136/2025/QH15 sửa Luật Tiếp công dân, Khiếu nại, Tố cáo (từ 01/7/2026); NĐ 154,
  155, 156/2026 thay hoặc sửa các nghị định hướng dẫn. Kho ghi NĐ 64/2014 hết hiệu lực (Điều 44 NĐ 154/2026),
  TT 04/2021 bị TT 03/2026/TT-TTCP bãi bỏ từ 01/10/2026, không có thông tư thay — quy trình tiếp công dân
  nay ở NĐ 154/2026 Chương IV, VI; TT 05/2021 còn hiệu lực nhưng NĐ 154/2026 cũng quy định xử lý đơn — chỗ
  khác nhau thì báo cán bộ. Trạng thái trên vbpl.vn có thể chậm cập nhật (trang NĐ 64 vẫn ghi "Còn hiệu
  lực"): câu chữ điều "hiệu lực thi hành" của văn bản mới thắng. Đơn nhận trước mốc hiệu lực thì tìm điều
  chuyển tiếp. Đọc mốc từ kho, không nhớ.

## 2. Thứ tự tra — dừng ở bước đầu tiên trả lời được

1. **Kho trong máy** (0 lượt):
   `kho_luat.js tim --kho "<kho>" "<từ khoá>"` rồi `xem --ma <mã> --dieu <N>`. Dùng được ngay khi văn bản
   có lần kiểm bậc A/B trong 30 ngày (`soat` không báo `qua_han`, `chua_kiem_tra`). `tra_cuu_cu` trả về
   các lượt cũ cùng chủ đề: đọc trước, có thể đã có sẵn đáp án.
2. **Tìm web của Claude, chỉ trên trang chính thức** (miễn phí trong gói): `allowed_domains` = vbpl.vn,
   congbao.chinhphu.vn, chinhphu.vn, quochoi.vn, moj.gov.vn, hanoi.gov.vn. Dùng để: phát hiện văn
   bản mới, văn bản hợp nhất, lấy đường dẫn toàn văn chính thức (bậc A). Có connector Perplexity API thì
   có thể dùng `perplexity_search` thay, cùng quy tắc nguồn.
3. **Lawgical** (có hạn mức: sau 20/12/2026 là 8 lượt/ngày, 50 lượt/30 ngày). Dùng cho: xác nhận số
   ký hiệu + cơ quan + loại văn bản, tình trạng hiệu lực, văn bản sửa đổi / hợp nhất, một điều cụ thể.
   - `get_document` / `get_summary`: **số ký hiệu đứng một mình** ("281/2026/NĐ-CP"), hoặc tên đứng một
     mình — không ghép hai thứ. Đối chiếu **cả số, cơ quan và loại văn bản**. Lawgical cũng có
     thể sai: tại 14/12/2026 số "47/2026/QH16" trên Lawgical là một Nghị quyết KT-XH, còn Cổng TTĐT Chính phủ ghi
     đó là Luật Đất đai. Lệch loại thì không dùng kết quả Lawgical, tra trang chính thức (bậc A) để chốt.
   - Không `get_document` cả một Luật hay Nghị định dài (hàng chục nghìn token): cần toàn văn thì nạp kho
     (mục 4). `get_summary` (mục lục) chỉ một lần cho một văn bản, ghi số điều cần vào nhật ký.
   - Một điều cụ thể: `check_compliance` với "Điều N <tên luật> <số hiệu> <nội dung>". Đoạn trích **có thể
     bị cắt giữa điều** (đo 14/12/2026: Điều 173 cắt ngay điểm d). Phần bị cắt thì **không diễn giải**:
     ghi «CẦN XEM», đề nghị nạp toàn văn.
   - Ưu tiên văn bản hợp nhất (…/VBHN-VPQH, …/VBHN-B…) — bản đã gộp sửa đổi.
   - Ô "Tình trạng hiệu lực" có thể **để trống** (NĐ 281/2026): đọc điều "Hiệu lực thi hành" trong văn bản.
   - **Không** dùng `search_legal_docs` với câu hỏi tự do: kết quả đo được toàn quyết định của tỉnh khác.
     Chỉ dùng khi chưa biết số ký hiệu, với từ khoá ngắn là tên văn bản.
   - Còn ≤ 2 lượt: để dành cho xác nhận hiệu lực; hỏi cán bộ trước khi dùng.
4. **Nạp toàn văn** (0 token, dùng mãi). Văn bản có trên vbpl.vn thì máy tự tải:
   ```bash
   node <plugin>/chung/scripts/tai_vbpl.js "<link vbpl.vn hoặc ItemID>" --ra "<kho>/toan_van/<mã>.txt"
   node <plugin>/chung/scripts/kho_luat.js nap --kho "<kho>" --ma <mã> --file "<kho>/toan_van/<mã>.txt" \
     --nguon "<nguon in ra>" --bac A --hieu-luc "<hieu_luc_doc in ra>" [--hop-nhat]
   ```
   - Link lấy bằng tìm web (`site:vbpl.vn <số hiệu>`): nhận cả link mới (`…/van-ban/chi-tiet/…--<mã>`) lẫn link
     cũ (`…?ItemID=174275`). Không có link thì hỏi cán bộ mở vbpl.vn, tìm theo số ký hiệu, chép link.
   - `tai_vbpl.js` in `so_hieu`, `tinh_trang`, `hieu_luc_doc` đọc trên chính trang đó → dùng cho `--hieu-luc`.
     `so_hieu` phải khớp văn bản định nạp, không khớp thì dừng.
   - `hop_nhat: true` (VBHN) → thêm `--hop-nhat`, nhưng đối chiếu danh sách "được sửa đổi, bổ sung bởi" ở đầu
     VBHN với `sua_doi_boi` trong danh mục: thiếu văn bản sửa nào thì VBHN đã cũ — nạp như bản gốc (bỏ
     `--hop-nhat`) và nạp thêm văn bản sửa đó. VBHN không có ô tình trạng: chạy `tai_vbpl.js` trên trang văn bản
     gốc để lấy tình trạng, ghi cả hai vào `--hieu-luc`.
   - Dừng "không có toàn văn dạng chữ" = trang chỉ có scan: tìm bản khác.

   Không có trên vbpl.vn: bản chính thức (.docx từ Công báo hoặc PDF có chữ), rồi:
   ```bash
   node <plugin>/chung/scripts/kho_luat.js nap --kho "<kho>" --ma <mã> --file "<file>" [--hop-nhat] --nguon "<link>" \
     [--bac A --hieu-luc "<tình trạng đọc ở trang nguồn, ngày đọc>"]
   ```
   Có `--bac` (chỉ khi đã đọc tình trạng hiệu lực ngay trên trang chính thức đó) thì kho ghi luôn một lần kiểm,
   căn cứ không còn bị gắn «CẦN XEM» trong 30 ngày. File .doc cũ: mở Word, lưu thành .docx. File scan không có
   chữ (kể cả PDF đã ký có lớp OCR sai dấu): không nạp, tìm bản khác.

## 3. Bậc nguồn

| Bậc | Gồm | Dùng làm căn cứ |
|---|---|---|
| A | Công báo, vbpl.vn, cổng Chính phủ / Quốc hội / Bộ / TP Hà Nội, bản ký đóng dấu | Có |
| B | Lawgical, sau khi đã khớp số ký hiệu + cơ quan + loại | Có, kèm link |
| C | Báo chí, trang tổng hợp, kết quả Perplexity / tìm web ngoài trang chính thức | **Không** — chỉ để biết mà đi tìm bậc A/B |

Nguồn cán bộ chuẩn bị (thư mục tài liệu của phòng) là bậc A **nếu** là bản chính thức, nhưng **phải kiểm
hiệu lực trước khi nạp**: kế hoạch năm 2026 của xã vẫn dẫn NĐ 64/2014 và TT 04/2021 dù đã có NĐ 154/2026.
Thư mục "CĐ TIẾP CÔNG DÂN" toàn bản scan không có chữ: không nạp được, tải bản có chữ. Không nạp hồ sơ vụ
việc có tên người (đơn, kết luận tố cáo, quyết định giải quyết khiếu nại…).

## 4. Trả lời

Mỗi câu trả lời gồm:
- **Kết luận** — một hai câu, áp vào đúng việc cán bộ hỏi.
- **Căn cứ** — điểm, khoản, Điều, tên + số hiệu văn bản; ghi rõ bản hợp nhất hay bản gốc.
- **Hiệu lực** — có hiệu lực tại thời điểm áp dụng không; có điều chuyển tiếp không.
- **Nguồn** — bậc + link (hoặc đường dẫn file trong kho).
- **Mức độ** — `chắc` (bậc A/B, đủ nguyên văn) hoặc `cần xem` (thiếu nguyên văn, chỉ bậc C, quá hạn kiểm).

Trích nguyên văn ngắn, đúng đoạn cần; không chép cả điều dài.

## 5. Ghi nhớ sau mỗi lượt — để lần sau khỏi tra lại

1. Sửa `danh_muc.json`: thêm vào `kiem_tra` của văn bản `{ngay, bac, bang, noi_dung, link}`; văn bản mới phát
   hiện thì thêm dòng (`ma`, `so_hieu`, `loai`, `co_quan`, `ten`, `hieu_luc_tu`, `het_hieu_luc`, `sua_doi_boi`, `dung_cho`).
2. Lấy được nguyên văn một điều từ Lawgical / trang chính thức: lưu vào file tạm rồi
   `kho_luat.js luu-dieu --kho … --ma … --dieu N --bac A|B --nguon "<link>" --file <tạm>`.
3. Ghi lượt tra: viết file tạm `{cau_hoi, ket_luan, can_cu:[{ma, dieu}], nguon:[{bac, link}], ho_so?}` rồi
   `kho_luat.js ghi --kho … --file <tạm>` (kết luận chỉ có nguồn bậc C tự thành `can_xem`).

## 6. Cập nhật kho định kỳ

Khi cán bộ nói "cập nhật kho luật", hoặc `soat` báo `qua_han` / `moc_hieu_luc` / `sua_doi_chua_hop_nhat`:
kiểm lại từng văn bản trong báo cáo theo mục 2 (ưu tiên tìm web chính thức, rồi Lawgical), ghi `kiem_tra`,
nạp văn bản hợp nhất mới nếu có. Báo cán bộ: văn bản nào đổi, ảnh hưởng skill nào (`dung_cho`).

## Không làm

- Không trích điều luật từ trí nhớ; không kết luận chỉ từ nguồn bậc C.
- Không dùng văn bản của tỉnh, thành khác làm căn cứ cho Hà Nội.
- Không tư vấn cho người dân thay cán bộ; câu trả lời là để cán bộ dùng.
- Không ghi `da_kiem_tra: true` — đó là phần cán bộ xác nhận.
