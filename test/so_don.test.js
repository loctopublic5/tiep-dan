'use strict';
// Biểu theo dõi GIẢ dựng tại chỗ, theo đúng bố cục biểu thật: tiêu đề dòng 1, tiêu đề cột 2 dòng (H2:K2 gộp),
// dòng 4 "chuyển sang" gộp ngang, đơn tồn tháng trước, dòng "ĐƠN PHÁT SINH", ô gộp dọc một người nhiều đơn,
// ngày là chữ hoặc số Excel. Mọi tên, địa chỉ là giả.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const L = require('../chung/scripts/docx_lib.js');
const so = require('../chung/scripts/so_don.js');

const { taoBieu, thuMuc, T12 } = require('./bieu_gia.js');
const DON = {
  da_chot: true, ngay_nhan: '2026-12-12', nguon: 'Công dân trực tiếp',
  nguoi_gui: { ho_ten: 'Vũ Văn Mới', dia_chi: 'Thôn F' }, tom_tat: 'Kiến nghị <thử> & ghi biểu',
  de_xuat: { loai: 'kien_nghi_phan_anh', linh_vuc: 'dat_dai', don_vi: 'Phòng HT-NN và MT' },
  giao: { so_van_ban: '200/UBND-VP', ngay: '2026-12-13', han: '2026-12-27' },
};
const ghiDon = (dir, d = DON) => { const f = path.join(dir, 'don.json'); fs.writeFileSync(f, JSON.stringify(d)); return f; };

test('so_don: đọc ngày chữ, số Excel, ô nhiều ngày; bỏ ngày sai', () => {
  assert.deepStrictEqual(so.cacNgay('02/12/2026'), ['2026-12-02']);
  assert.deepStrictEqual(so.cacNgay('1/7/2026'), ['2026-07-01']);
  assert.deepStrictEqual(so.cacNgay(46259), ['2026-08-25']);
  assert.deepStrictEqual(so.cacNgay('28/08/2025 13/09/2025'), ['2025-08-28', '2025-09-13']);
  assert.deepStrictEqual(so.cacNgay('31/02/2026'), []);
  assert.deepStrictEqual(so.cacNgay('839/UBND-VP'), []);
});

test('so_don doc: nhận cột theo tiêu đề, bỏ dòng tổng, ô gộp dọc, bỏ sheet Nháp', () => {
  const f = taoBieu(thuMuc());
  const t = Object.fromEntries(so.doc(f).map((s) => [s.sheet, s]));
  assert.deepStrictEqual(Object.keys(t), ['Tháng 11', 'Tháng 12', 'KNTC']);
  assert.strictEqual(t['Tháng 11'].so_don, 3);
  assert.strictEqual(t['Tháng 11'].phat_sinh, 1);
  assert.strictEqual(t['Tháng 12'].so_don, 4);
  assert.deepStrictEqual(t['Tháng 12'].theo_loai, { KNPA: 3, KN: 1 });
  assert.deepStrictEqual(t.KNTC.theo_loai, { TC: 1, KN: 1 });
  assert.strictEqual(t.KNTC.chua_xong, 1);
  const don = so.docBieu(f).sheets.find((s) => s.sheet.ten === 'Tháng 12').don;
  const hai = don.filter((d) => d.ten === 'Đỗ Thị Thử');
  assert.strictEqual(hai.length, 2, 'ô gộp dọc: dòng 9 mang tên của dòng 8');
  assert.strictEqual(hai[1].ngay_nhan, '2026-12-04');
  assert.strictEqual(don[0].han, '2026-12-10', 'hạn lấy ngày cuối (gia hạn)');
  assert.strictEqual(don[0].ngay_vb_giao, '2026-10-05');
});

test('so_don loc: chia quá hạn / sắp hạn / còn hạn theo đơn vị, gộp tên đơn vị viết khác', () => {
  const f = taoBieu(thuMuc());
  const r = so.loc(f, { homNay: '2026-12-14', sap: 7, uoc: 0 });
  assert.strictEqual(r.sheet, 'Tháng 12');
  assert.deepStrictEqual(r.tong, { qua_han: 1, sap_han: 1, con_han: 1, khong_ro_han: 1, qua_han_theo_uoc: 0 });
  const ht = r.theo_don_vi['Phòng HT-NN và MT'];
  assert.strictEqual(ht.qua_han[0].con_ngay, -4);
  assert.strictEqual(so.loc(f, { homNay: '2026-12-14', donVi: 'vp hđnd & ubnd' }).tong.con_han, 1);
});

test('so_don loc: ô hạn trống thì ước ngày nhận + 30 ngày, có đánh dấu', () => {
  const f = taoBieu(thuMuc());
  const r = so.loc(f, { homNay: '2027-01-10' });
  const uoc = Object.values(r.theo_don_vi).flatMap((v) => v.qua_han).filter((d) => d.uoc);
  assert.deepStrictEqual(uoc.map((d) => [d.dong, d.han, d.con_ngay]), [[9, '2027-01-03', -7]]);
  assert.strictEqual(r.tong.qua_han_theo_uoc, 1);
  assert.strictEqual(r.tong.khong_ro_han, 0);
});

test('so_don soat: nêu ngày gõ sai, thiếu văn bản giao, dòng lặp, KN chưa vào KNTC', () => {
  const g = { ...T12 };
  Object.assign(T12, { J6: '12/12026', M5: '01/10/2029', H9: '', D8: T12.D8 });
  const f = taoBieu(thuMuc());
  for (const k of Object.keys(T12)) if (!(k in g)) delete T12[k];
  Object.assign(T12, g);
  const r = so.soat(f, { homNay: '2026-12-20' });
  const loi = Object.fromEntries(r.loi.map((x) => [x.dong, x.loi.join('; ')]));
  assert.match(loi[5], /năm 2029 bất thường/);
  assert.match(loi[6], /"12\/12026" không đọc được/);
  assert.match(loi[9], /chưa ghi đơn vị/);
  assert.match(loi[9], /chưa có văn bản giao sau 16 ngày/);
  assert.match(loi[9], /chưa thấy ở sheet KNTC/);
});

test('so_don cap-nhat: ghi văn bản giao, gia hạn viết thêm dòng, đã xong; sai tên thì từ chối', () => {
  const f = taoBieu(thuMuc());
  const lay = (r) => so.docBieu(f).sheets.find((s) => s.sheet.ten === 'Tháng 12').don.find((x) => x.dong === r);
  assert.throws(() => so.capNhat(f, { dong: 5, ten: 'Người Khác', vbGiao: '1/UBND-VP' }), /không phải "Người Khác"/);
  assert.throws(() => so.capNhat(f, { dong: 5, ten: 'Trần Thị Mẫu', xong: true }), /cần kết quả/);
  assert.throws(() => so.capNhat(f, { dong: 5, ten: 'Trần Thị Mẫu', han: '31/02/2027' }), /không đọc được/);
  so.capNhat(f, { dong: 5, ten: 'Trần Thị Mẫu', vbGiao: '200/UBND-VP', ngayVb: '21/12/2026', han: '05/01/2027' });
  assert.strictEqual(lay(5).vb_giao, '100/UBND-VP 200/UBND-VP');
  assert.strictEqual(lay(5).han, '2027-01-05');
  assert.strictEqual(lay(5).ngay_vb_giao, '2026-10-05', 'giữ ngày giao đầu tiên');
  const r = so.capNhat(f, { dong: 9, ten: 'Đỗ Thị Thử', ketQua: 'Đã trả lời <VB 300>', xong: true }); // tên ở ô gộp, ô kết quả chưa có trong dòng
  assert.ok(fs.existsSync(r.sao_luu));
  assert.deepStrictEqual([lay(9).da_xong, lay(9).ket_qua], [true, 'Đã trả lời <VB 300>']);
  assert.strictEqual(lay(8).da_xong, false, 'dòng cùng người không đổi');
});

test('so_don dem: đếm theo ngày nhận trong kỳ, không đếm hai lần đơn chép sang tháng sau', () => {
  const f = taoBieu(thuMuc());
  const r = so.dem(f, { tu: '2026-11-15', den: '2026-12-14' });
  assert.strictEqual(r.tong_don_nhan, 3);
  assert.deepStrictEqual(r.phat_sinh_o_sheet, { sheet: 'Tháng 12', so_don: 2, lech: 1 }, 'nêu chỗ lệch giữa hai cách đếm');
  assert.deepStrictEqual(r.theo_loai, { KNPA: 2, KN: 1 });
  assert.strictEqual(so.dem(f, { tu: '2026-01-01', den: '2026-12-31' }).tong_don_nhan, 5);
});

test('so_don trung: tìm theo tên không dấu, cả sheet KNTC', () => {
  const f = taoBieu(thuMuc());
  const r = so.trung(f, { ten: 'le van gia', diaChi: 'Thôn B' });
  assert.deepStrictEqual(r.map((d) => d.sheet).sort(), ['KNTC', 'Tháng 11']);
  assert.ok(r.every((d) => d.cung_dia_chi));
});

test('so_don them: ghi dòng trống đầu tiên, giữ định dạng, sao lưu trước, đọc lại được', () => {
  const dir = thuMuc();
  const f = taoBieu(dir);
  const r = so.them(f, { don: ghiDon(dir), bayGio: new Date(2026, 11, 14, 9, 30, 0) });
  assert.strictEqual(r.dong, 10);
  assert.strictEqual(r.stt, 2);
  assert.ok(fs.existsSync(r.sao_luu) && /sao lưu 20261214-093000/.test(r.sao_luu));
  assert.deepStrictEqual(r.canh_bao, [], 'dòng 10 nằm trong SUM(O8:O12)');
  const d = so.docBieu(f).sheets.find((s) => s.sheet.ten === 'Tháng 12').don.find((x) => x.dong === 10);
  assert.strictEqual(d.noi_dung, 'Kiến nghị <thử> & ghi biểu');
  assert.strictEqual(d.loai, 'KNPA');
  assert.strictEqual(d.linh_vuc, 'Đất đai');
  assert.strictEqual(d.han, '2026-12-27');
  assert.strictEqual(d.da_xong, false);
  assert.ok(d.phat_sinh);
  const x = String(L.layNoiDung(L.docZip(f), 'xl/worksheets/sheet3.xml'));
  assert.match(x, /<c r="B10" s="5" t="inlineStr">/, 'giữ kiểu định dạng của ô trống cũ');
  assert.match(x, /<autoFilter ref="A3:O10"\/>/);
  const wb = String(L.layNoiDung(L.docZip(f), 'xl/workbook.xml'));
  assert.match(wb, /'Tháng 12'!\$3:\$10</);
  assert.match(wb, /fullCalcOnLoad="1"/);
  // Lần hai: cùng người cùng ngày nhận → từ chối; --van-them thì ghi dòng 11.
  assert.throws(() => so.them(f, { don: ghiDon(dir) }), /Đã có đơn cùng người/);
  assert.strictEqual(so.them(f, { don: ghiDon(dir), vanThem: true }).dong, 11);
});

test('so_don them: từ chối khi Excel đang mở, chưa chốt, hết dòng trống, sai tháng', () => {
  const dir = thuMuc();
  const f = taoBieu(dir);
  const goc = fs.readFileSync(f);
  assert.throws(() => so.them(f, { don: ghiDon(dir, { ...DON, da_chot: false }) }), /chưa có da_chot/);
  assert.throws(() => so.them(f, { don: ghiDon(dir, { ...DON, de_xuat: { ...DON.de_xuat, loai: 'to_giac' } }) }), /không phải khieu_nai/);
  const khoa = path.join(dir, `~$${path.basename(f).slice(2)}`);
  fs.writeFileSync(khoa, '');
  assert.throws(() => so.them(f, { don: ghiDon(dir) }), /Excel đang mở/);
  fs.unlinkSync(khoa);
  assert.throws(() => so.them(f, { don: ghiDon(dir, { ...DON, ngay_nhan: '2027-01-03' }) }), /sheet mới nhất là "Tháng 12"/);
  assert.ok(goc.equals(fs.readFileSync(f)), 'từ chối thì không đụng vào biểu');
  assert.strictEqual(fs.readdirSync(dir).filter((n) => /sao lưu/.test(n)).length, 0);

  const dir2 = thuMuc();
  const f2 = taoBieu(dir2, { dongTrong12: [] });
  assert.throws(() => so.them(f2, { don: ghiDon(dir2) }), /hết dòng trống/);
});

test('tiep-nhan-don: don.json mẫu trong SKILL.md ghi được vào biểu sau khi chốt', () => {
  const skill = fs.readFileSync(path.join(__dirname, '../skills/tiep-nhan-don/SKILL.md'), 'utf8');
  const mau = JSON.parse(skill.match(/## `don\.json` mẫu[\s\S]*?```json\n([\s\S]*?)```/)[1].replace(/"…"/g, '""'));
  assert.strictEqual(mau.da_chot, null, 'mẫu phải ra với da_chot null');
  const dir = thuMuc();
  const f = taoBieu(dir);
  const r = so.them(f, { don: ghiDon(dir, { ...mau, ngay_nhan: '2026-12-12', da_chot: { nguoi: 'cán bộ tiếp dân', ngay: '2026-12-14' } }) });
  const d = so.docBieu(f).sheets.find((s) => s.sheet.ten === 'Tháng 12').don.find((x) => x.dong === r.dong);
  assert.deepStrictEqual([d.ten, d.loai, d.linh_vuc, d.nguon], ['Nguyễn Văn A', 'KNPA', 'Đất đai', 'Bưu điện']);
});

test('so_don cau-hinh: chuyển thư mục gốc sang chỗ khác vẫn thấy biểu, giữ xác nhận', () => {
  const dir = thuMuc(), goc = path.join(dir, 'may'), goc2 = path.join(dir, 'dam-may'); fs.mkdirSync(goc);
  so.cauHinh(goc, { bieu: taoBieu(goc), xacNhan: true });
  fs.renameSync(goc, goc2);
  const r = so.cauHinh(goc2);
  assert.ok(r.bieu_con && r.xac_nhan && r.bieu.startsWith(goc2));
});

test('so_don cau-hinh: nhớ biểu và số đếm đã xác nhận; đổi biểu thì xoá xác nhận', () => {
  const goc = thuMuc();
  assert.deepStrictEqual(so.cauHinh(goc).xac_nhan, null);
  const f = taoBieu(goc);
  assert.throws(() => so.cauHinh(goc, { xacNhan: true }));
  const ch = so.cauHinh(goc, { bieu: f, xacNhan: true });
  assert.deepStrictEqual(ch.xac_nhan.so_don, { 'Tháng 11': 3, 'Tháng 12': 4, KNTC: 2 });
  assert.strictEqual(so.cauHinh(goc).bieu_con, true, 'phiên sau đọc lại được');
  const f2 = path.join(goc, 'khac.xlsx'); fs.copyFileSync(f, f2);
  assert.strictEqual(so.cauHinh(goc, { bieu: f2 }).xac_nhan, null);
});
