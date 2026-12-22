'use strict';
process.env.KHONG_DO_TRANG = '1'; // không mở Word đo trang trong test
const test = require('node:test');
const assert = require('node:assert');
const { ghep } = require('../chung/scripts/ghep.js');

const goc = { thua_cu: '261', to_cu: '12' };

test('thửa có số mới theo bản đồ 2 cấp', () => {
  const d = ghep({ ...goc, thua_moi: '603', to_moi: '49' });
  assert.strictEqual(d.mo_ta_thua, '261 (thửa mới 603), tờ bản đồ số 12 (tờ bản đồ mới 49)');
  assert.deepStrictEqual(d.o_thua_dsck, ['603', '(cũ là thửa số 261)']);
  assert.strictEqual(d.thua_cap_gcn, '603');
});

test('thửa không có số mới (false): chỉ in số cũ; chưa biết: không ghép', () => {
  assert.strictEqual(ghep({ ...goc, thua_moi: false, to_moi: false }).mo_ta_thua, '261, tờ bản đồ số 12');
  assert.strictEqual(ghep({ ...goc, thua_moi: '', to_moi: '' }).mo_ta_thua, '261 (thửa mới «CẦN ĐIỀN: thua_moi»), tờ bản đồ số 12 (tờ bản đồ mới «CẦN ĐIỀN: to_moi»)');
  assert.strictEqual(ghep({ ...goc, thua_moi: '603', to_moi: false }).mo_ta_thua, undefined);
});

test('người: vợ chồng — một dữ kiện ra đúng cách viết của từng văn bản', () => {
  const d = ghep({ nguoi: [
    { goi: 'ông', ho_ten: 'Trần Văn Minh', nam_sinh: '1962', cccd: '001062050325', ngay_cap: '09/5/2021', noi_cap: 'Cục CS', dia_chi: 'Sơn La', ty_le: '50%' },
    { goi: 'bà', ho_ten: 'Nguyễn Thị Thơm', nam_sinh: '1959', cccd: '001159028899', ngay_cap: '09/5/2021', noi_cap: 'Cục CS', dia_chi: 'Sơn La', quan_he: 'vợ', ty_le: '50%' },
  ] });
  assert.strictEqual(d.nguoi_de_nghi, 'ông Trần Văn Minh và vợ là bà Nguyễn Thị Thơm');
  assert.deepStrictEqual(d.pctt_ten, ['ông Trần Văn Minh - sinh năm: 1962', 'Và vợ là bà Nguyễn Thị Thơm - sinh năm: 1959']);
  assert.strictEqual(d.pctt_giay_to.length, 2);
  assert.match(d.chu_su_dung, /Cùng thường trú tại: Sơn La$/);
  assert.strictEqual(d.hang_nguoi.length, 2);
});

test('người: đại diện cho nhiều đồng thừa kế', () => {
  // người sau không ghi ông/bà (hồ sơ thừa kế 6 người thật) vẫn phải ghép được — bộ test Đoàn 26/11
  const d = ghep({ dai_dien: true, nguoi: [{ goi: 'ông', ho_ten: 'A', nam_sinh: '1954', cccd: '1' }, { goi: '', ho_ten: 'B' }] });
  assert.strictEqual(d.nguoi_de_nghi, 'ông A (là người đại diện cấp GCN cho các ông (bà): A, B)');
  assert.strictEqual(d.pctt_giay_to.length, 1); // 2.5 chỉ người đại diện; bảng kê 19a có đủ cả hai
  assert.strictEqual(d.hang_nguoi.length, 2);
});

test('phần diện tích: một phần in thẳng, nhiều phần mỗi phần một dòng "+"', () => {
  assert.strictEqual(ghep({ phan: [{ dien_tich: '99', thoi_diem: 'Trước ngày 15/10/1993', nguon_goc: 'x' }] }).o_thoi_diem, 'Trước ngày 15/10/1993');
  const d = ghep({ phan: [{ dien_tich: '189,0', thoi_diem: 'Trước ngày 15/10/1993', nguon_goc: 'a' }, { dien_tich: '49,1', thoi_diem: 'sau 15/10/1993 đến trước 01/7/2004', nguon_goc: 'b' }] });
  assert.deepStrictEqual(d.o_thoi_diem, ['+ 189,0m2 Trước ngày 15/10/1993', '+ 49,1m2 sau 15/10/1993 đến trước 01/7/2004']);
  assert.deepStrictEqual(d.o_nguon_goc, ['+ a', '+ b']);
});

test('người ký UBND: mặc định KT. Chủ tịch – Phó Chủ tịch; "chu_tich" thì bỏ dòng KT.', () => {
  const lanhDao = { chu_tich: 'CT', pho_chu_tich: 'PCT' };
  assert.deepStrictEqual([ghep(lanhDao).ky_ubnd_dong_1, ghep(lanhDao).nguoi_ky_ubnd], ['KT. CHỦ TỊCH', 'PCT']);
  const ct = ghep({ ...lanhDao, ky_ubnd: 'chu_tich' });
  assert.deepStrictEqual([ct.ky_ubnd_dong_1, ct.ky_ubnd_dong_2, ct.nguoi_ky_ubnd], [false, 'CHỦ TỊCH', 'CT']);
});

test('giấy tờ: danh mục theo thứ tự nộp, mục lục đảo ngược', () => {
  const d = ghep({ giay_to: [{ ten: 'Đơn' }, { ten: 'Tờ trình', so: '1/TTr', ngay: '05/12/2026' }] });
  assert.deepStrictEqual(d.hang_danh_muc.map((x) => x.noi_dung), ['Đơn', 'Tờ trình số 1/TTr ngày 05/12/2026']);
  assert.deepStrictEqual(d.hang_muc_luc.map((x) => x.ten), ['Tờ trình', 'Đơn']);
});

test('ô đã ghi sẵn trong hồ sơ thì giữ nguyên', () => {
  assert.strictEqual(ghep({ ...goc, thua_moi: '603', to_moi: '49', mo_ta_thua: 'tự ghi' }).mo_ta_thua, 'tự ghi');
});

test('ô nguồn gốc bảng kê 19a bỏ câu dẫn "cụ thể như sau:" của mục 3.1.5', () => {
  const d = ghep({ nguon_goc: ['- 189m2 đất ở theo khoản 2 Điều 138.', '- 49,1m2 lấn chiếm theo Điều 139, cụ thể như sau:'] });
  assert.deepStrictEqual(d.nguon_goc_19a, ['- 189m2 đất ở theo khoản 2 Điều 138.', '- 49,1m2 lấn chiếm theo Điều 139.']);
  assert.deepStrictEqual(ghep({ nguon_goc: ['Đất vườn theo Luật đất đai năm 2024. Cụ thể như sau:'] }).nguon_goc_19a, ['Đất vườn theo Luật đất đai năm 2024.']);
});
