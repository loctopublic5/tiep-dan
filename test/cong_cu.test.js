'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
process.env.KHONG_DO_TRANG = '1';
const L = require('../chung/scripts/docx_lib.js');
const so = require('../chung/scripts/so_don.js');
const T = require('../chung/scripts/tiep_dan.js');
const H = require('../chung/scripts/han_kntc.js');
const D = require('../chung/scripts/don_doc.js');
const B = require('../chung/scripts/bao_cao.js');
const S = require('../chung/scripts/sang_thang.js');
const X = require('../chung/scripts/xlsx_sua.js');
const { ghiBang } = require('../chung/scripts/bang_xlsx.js');
const { taoBieu, thuMuc } = require('./bieu_gia.js');

const chu = (f) => L.chuPhang(L.layNoiDung(L.docZip(f), 'word/document.xml'));
const chuXlsx = (f) => { const b = so.moBieu(f); return b.sheets.flatMap((s) => [...so.docO(s, b.ss).values()].flatMap((m) => [...m.values()])).join('\n'); };
const TO_CAO = { A10: 3, B10: 'Ngô Thị Kín', C10: 'Thôn Bí Mật', D10: 'Tố cáo trưởng thôn', E10: 'TC', F10: 'Khác', G10: 'Bưu điện', H10: 'Phòng HT-NN và MT', I10: '210/UBND-VP', J10: '03/12/2026', K10: '10/12/2026', M10: '02/12/2026', N10: 0, O10: 1 };

test('tiep_dan: đếm không trùng vụ, đoàn đông người, ngày Chủ tịch trực không có dân; từ chối ghi trùng', () => {
  const goc = thuMuc();
  const l = (o) => ({ hinh_thuc: 'thuong_xuyen', ho_ten: 'Nguyễn Văn A', noi_dung: 'ngõ đi', vu_viec: 'ngõ đi thôn 1', ...o });
  T.them(goc, [l({ ngay: '2026-11-16', hinh_thuc: 'thu_truong', so_nguoi: 6 }), l({ ngay: '2026-11-17' }), l({ ngay: '2026-11-18', ho_ten: 'Trần Thị B', vu_viec: 'hồ sơ đất' }), { ngay: '2026-12-03', hinh_thuc: 'thu_truong', khong_co_dan: true }]);
  assert.throws(() => T.them(goc, l({ ngay: '2026-11-17' })), /đã có trong sổ/);
  assert.throws(() => T.them(goc, l({ ngay: '2026-02-30' })), /YYYY-MM-DD/);
  const r = T.dem(goc, { tu: '2026-11-15', den: '2026-12-14' });
  assert.deepStrictEqual(r.tong, { luot: 3, nguoi: 8, vu: 2, doan_dong_nguoi: 1 });
  assert.strictEqual(r.cot_bieu_01[10], 2, 'hai ngày Chủ tịch tiếp, gồm ngày không có dân');
  assert.match(T.dem(goc, { tu: '2025-01-01', den: '2025-01-31' }).canh_bao[0], /không phải là 0 lượt/);
});

test('tiep_dan lich: thứ Năm tuần 1 và 3; cảnh báo Tết, và khi dưới 02 ngày một tháng', () => {
  assert.deepStrictEqual(T.lich({ tuThang: '2027-01' }).ngay, ['2027-01-07', '2027-01-21']);
  assert.strictEqual(T.lich({ tuThang: '2026-11', denThang: '2027-02' }).ngay.length, 8, 'qua năm mới');
  assert.ok(T.lich({ tuThang: '2027-06', lan: [1] }).canh_bao.some((c) => /02 ngày/.test(c)));
  const tet = T.lich({ tuThang: '2027-01', denThang: '2027-03' }).canh_bao.join(); // Tết Đinh Mùi 06/02/2027
  assert.ok(/04\/02\/2027/.test(tet) && !/21\/01|18\/02/.test(tet), tet);
});

test('han_kntc: ngày làm việc bỏ cuối tuần, trễ, quá hạn, chưa có mốc', () => {
  assert.strictEqual(H.congLamViec('2027-03-05', 1), '2027-03-08'); // thứ Sáu → thứ Hai
  const r = H.tinh({ loai: 'khieu_nai', homNay: '2027-04-01', moc: { ngay_nhan: '2027-03-01', ngay_thu_ly: '2027-03-11', da_lam: { kn_thu_ly: '2027-03-11' } } });
  const b = (ma) => r.buoc.find((x) => x.ma === ma);
  assert.strictEqual(b('kn_thu_ly').han, '10/03/2027'); // 7 ngày làm việc
  assert.match(b('kn_thu_ly').tinh_trang, /TRỄ 1 ngày/);
  assert.strictEqual(b('kn_giai_quyet_lan_dau').han, '10/04/2027');
  assert.ok(!b('kn_giai_quyet_phuc_tap'), 'không --phuc-tap thì không nêu hạn vụ phức tạp');
  assert.match(b('kn_gui_qd').tinh_trang, /chưa tính/);
  assert.match(H.tinh({ loai: 'to_cao', homNay: '2027-03-20', moc: { ngay_nhan: '2027-03-01' } }).buoc.find((x) => x.ma === 'tc_chuyen').tinh_trang, /QUÁ HẠN 12 ngày/);
});

test('don_doc: số đơn khớp biểu; đơn tố cáo không lộ tên, địa chỉ, nội dung ở cả công văn và biểu kèm', () => {
  const dir = thuMuc(), f = taoBieu(dir, { them12: TO_CAO, dongTrong12: [11, 12] }), goc = fs.readFileSync(f);
  const r = D.thang(f, { ra: path.join(dir, 'ra'), homNay: '2026-12-23', hanQua: '2026-12-30' });
  assert.strictEqual(r.tong, 5);
  assert.deepStrictEqual(r.theo_don_vi['Phòng Hạ tầng - Nông nghiệp và Môi trường'].don, 4);
  const het = chu(r.cong_van) + chuXlsx(r.bieu);
  assert.ok(!/Ngô Thị Kín|Bí Mật|trưởng thôn/.test(het));
  assert.ok(het.includes('Trần Thị Mẫu') && het.includes('30/12/2026'));
  const v = path.join(dir, 'vu.docx');
  D.vu(f, { dong: 10, hanMoi: '2027-01-05', ra: v, homNay: '2026-12-23' });
  assert.ok(!/Ngô Thị Kín|Bí Mật/.test(chu(v)) && chu(v).includes('210/UBND-VP'));
  assert.throws(() => D.vu(f, { dong: 99, ra: v }), /không có đơn ở dòng 99/);
  assert.ok(goc.equals(fs.readFileSync(f)), 'đôn đốc chỉ đọc biểu');
});

test('sang_thang: chỉ chuyển đơn chưa xong; từ chối nhảy tháng', () => {
  const f = taoBieu(thuMuc(), { them12: { N6: 1, O6: 0 } }), k = S.keHoach(f, { thang: 1, nam: 2027 });
  assert.deepStrictEqual([k.ten_moi, k.nam_moi, k.con, k.xoa], ['Tháng 1', true, 3, [6]]);
  assert.throws(() => S.keHoach(f, { thang: 2, nam: 2027 }), /tháng tiếp theo phải là tháng 1\/2027/);
});

/** Mỗi mã, phần trong file .xlsx phải có thật và không trùng (trùng là Excel không mở được). */
function soatXlsx(f) {
  const m = L.docZip(f), co = new Set(m.map((x) => x.ten)), rel = L.layNoiDung(m, 'xl/_rels/workbook.xml.rels'), wb = L.layNoiDung(m, 'xl/workbook.xml');
  const ids = [...rel.matchAll(/\bId="([^"]+)"/g)].map((x) => x[1]), sheet = [...wb.matchAll(/<sheet\b[^>]*?sheetId="(\d+)" r:id="([^"]+)"/g)];
  for (const ds of [ids, sheet.map((s) => s[1]), sheet.map((s) => s[2]), m.map((x) => x.ten)]) assert.strictEqual(new Set(ds).size, ds.length, `trùng: ${ds}`);
  for (const x of rel.matchAll(/Target="([^"]+)"/g)) assert.ok(co.has(`xl/${x[1]}`), `thiếu ${x[1]}`);
  assert.ok(sheet.every((s) => ids.includes(s[2])));
}
test('sang_thang: ra file mới không cần Excel; sang năm, rồi mở tiếp tháng sau từ chính file đó', () => {
  const dir = thuMuc(), f = taoBieu(dir, { them12: { N6: 1, O6: 0, G8: '=G5' } }), goc = fs.readFileSync(f), t1 = path.join(dir, 't1.xlsx'), t2 = path.join(dir, 't2.xlsx');
  assert.strictEqual(S.sangThang(f, { thang: 1, nam: 2027, ra: t1, dongTrong: 5 }).chuyen_sang, 3);
  assert.ok(goc.equals(fs.readFileSync(f)), 'biểu gốc không đổi');
  soatXlsx(t1);
  const b = so.moBieu(t1), s = b.sheets[0], o = so.docO(s, b.ss);
  assert.deepStrictEqual(b.sheets.map((x) => x.ten), ['Tháng 1', 'KNTC']);
  assert.match(o.get(1).get(1), /THÁNG 1$/);
  assert.deepStrictEqual([o.get(4).get(2), o.get(8).get(2)], ['Tháng 12 chuyển sang: 3 đơn', 'ĐƠN PHÁT SINH THÁNG 1']);
  assert.deepStrictEqual([5, 6, 7].map((r) => o.get(r).get(2)), ['Trần Thị Mẫu', 'Đỗ Thị Thử', 'Đỗ Thị Thử'], 'ô gộp dọc: mỗi dòng đủ tên');
  assert.ok(!o.has(3) || !/Phạm Văn Ví Dụ/.test(JSON.stringify([...o].map(([, m]) => [...m]))), 'đơn đã xong không chuyển sang');
  assert.strictEqual(o.get(4).get(15), 3, 'tổng tính sẵn, không chờ Excel');
  const kieu = (r) => +s.xml.match(new RegExp(`<c r="B${r}" s="(\\d+)"`))[1];
  assert.deepStrictEqual([kieu(5), kieu(9)], [4, 6], 'dòng trống theo khung dòng đơn, bỏ màu tô');
  assert.ok(!/Phạm Văn Ví Dụ/.test(L.layNoiDung(b.cacMuc, 'xl/sharedStrings.xml')), 'chữ của sheet đã bỏ không nằm lại trong file');
  const don = path.join(dir, 'don.json');
  fs.writeFileSync(don, JSON.stringify({ da_chot: { ten: 'x' }, nguoi_gui: { ho_ten: 'Người Mới' }, tom_tat: 'a & b <c>', ngay_nhan: '2027-01-05', de_xuat: { loai: 'to_cao' } }));
  assert.deepStrictEqual(so.them(t1, { don }).canh_bao, [], 'dòng trống nằm trong vùng tổng');
  assert.strictEqual(S.sangThang(t1, { thang: 2, nam: 2027, ra: t2 }).chuyen_sang, 4);
  soatXlsx(t2);
  assert.deepStrictEqual(so.moBieu(t2).sheets.map((x) => x.ten), ['Tháng 1', 'Tháng 2', 'KNTC']);
});

test('sang_thang: biểu đang lọc, có dòng ẩn; tháng không còn đơn nào', () => {
  const dir = thuMuc(), f = taoBieu(dir, { them12: { O5: 1, O8: 1, N5: 1, N8: 1, O6: 1 } }), ra = path.join(dir, 'ra.xlsx'), b = so.moBieu(f), s = b.sheets.find((x) => x.ten === 'Tháng 12');
  L.ghiZip(f, b.cacMuc, { [s.muc]: s.xml.replace('<row r="6"', '<row r="6" hidden="1"').replace('</sheetData>', '</sheetData><autoFilter ref="A3:O9"><filterColumn colId="13"><filters><filter val="1"/></filters></filterColumn></autoFilter>').replace('<sheetData>', '<sheetPr filterMode="1"/><sheetData>') });
  const con = so.docBieu(f).sheets.find((x) => x.sheet.ten === 'Tháng 12').don.filter((d) => !d.da_xong).length;
  const r = S.sangThang(f, { thang: 1, nam: 2027, ra, dongTrong: 3 }), x = so.moBieu(ra).sheets[0].xml;
  assert.strictEqual(r.chuyen_sang, con);
  assert.ok(!/hidden="1"|filterColumn|filterMode/.test(x));
  assert.strictEqual(x.match(/<autoFilter/g).length, 1);
  soatXlsx(ra);
});

test('xlsx_sua: tính công thức, công thức chia sẻ; hàm lạ thì không đoán', () => {
  const o = { 'A1': 2, 'A2': 3, 'B1': 'chữ', 'C1': 10 }, lay = (s, c, r) => o[`${s ? 'C' : so.chuCot(c)}${r}`];
  for (const [f, v] of [['+A1+A2*2', 8], ['SUM(A1:B2,4)-1', 8], ['(A1-A2)/2', -0.5], ["+'Tháng 1'!Z1", 10], ['A1*50%', 1], ['-A1+A9', -2]]) assert.strictEqual(X.giaTri(f, lay), v, f);
  assert.strictEqual(X.giaTri('$A1*A$1', lay, 2, 1), 30, 'chia sẻ: chỉ dời phần không có $');
  for (const f of ['VLOOKUP(A1,A1:B2,2)', '+#REF!/2', 'A1+B1', 'A1/A9', 'SUM(A1']) assert.throws(() => X.giaTri(f, lay), /./, f);
});

test('bao_cao dien: ghi đúng ô, tính lại tổng, không đè công thức', () => {
  const dir = thuMuc(), f = path.join(dir, 'b.xlsx'), ra = path.join(dir, 'ra.xlsx'), so_lieu = { '01 TCD': { F: 7, G: null } }, ky = { tu: '2026-12-15', den: '2027-01-14' };
  ghiBang(f, { sheet: '01 TCD', tren: ['Số liệu tính từ ngày 15/11/2026 đến ngày 14/12/2026'], tieuDe: ['BIỂU'], cot: Array.from({ length: 8 }, (_, i) => ({ ten: `c${i}`, rong: 6 })), hang: [['Tháng 1', 0, 0, 0, 0, 1, 2, 0]] });
  const b = so.moBieu(f), s = b.sheets[0];
  L.ghiZip(f, b.cacMuc, { [s.muc]: s.xml.replace(/<c r="B4" s="4"><v>0<\/v><\/c>/, '<c r="B4" s="4"><f>F4+L4+R4</f><v>1</v></c>') });
  const r = B.dien(f, { ky: 'Tháng 1', du: { ky, so_lieu }, ra });
  const k = so.moBieu(ra), o = so.docO(k.sheets[0], k.ss);
  assert.deepStrictEqual([o.get(4).get(2), o.get(4).get(6), o.get(4).get(7)], [7, 7, 2]);
  assert.match(o.get(1).get(1), /15\/12\/2026 đến ngày 14\/01\/2027/);
  assert.deepStrictEqual([r.da_dien, r.con_trong], [1, ['01 TCD!G4']]);
  assert.throws(() => B.dien(f, { ky: 'Tháng 1', du: { ky, so_lieu: { '01 TCD': { B: 1 } } }, ra: path.join(dir, 'x.xlsx') }), /có công thức/);
});

test('bao_cao so-lieu: đếm đúng kỳ; ô máy không đếm được để null, không ghi 0', () => {
  const dir = thuMuc(), r = B.soLieu(taoBieu(dir, { them12: TO_CAO, dongTrong12: [11, 12] }), { tu: '2026-11-15', den: '2026-12-14' });
  assert.strictEqual(r.so_lieu['02 XLD'].D, 4);
  assert.deepStrictEqual([r.so_lieu['03 GQKN'].D, r.so_lieu['04 GQTC'].D], [1, 1]);
  assert.strictEqual(r.so_lieu['02 XLD'].C, null);
  assert.ok(Object.values(r.so_lieu['01 TCD']).every((v) => v === null), 'sổ chưa có lượt nào thì không được ghi 0');
});

test('bao_cao so-lieu: báo đơn đã nằm ở sheet tháng trước (dễ tính hai lần)', () => {
  const f = taoBieu(thuMuc(), {}), b = so.docBieu(f).sheets, s = b.filter(so.laSheetThang).find((x) => x.don.some((d) => d.phat_sinh && d.ngay_nhan));
  const n = s.don.find((d) => d.phat_sinh && d.ngay_nhan).ngay_nhan, sau = new Date(+n.slice(0, 4), +n.slice(5, 7), 14, 12).toISOString().slice(0, 10);
  assert.ok(B.soLieu(f, { tu: n, den: sau })._can_bo_dien.some((c) => /Dễ tính hai lần/.test(c)));
});

/** Biểu báo cáo giả: chỉ sheet 01 TCD và 02 XLD, dòng tháng 1–3 và Quý I. */
function bieuBaoCao(dir, quyF) {
  const f = path.join(dir, `bc${quyF}.xlsx`), A = 'A'.charCodeAt(0);
  const hang = (ten, o) => Array.from({ length: 31 }, (_, i) => (i === 0 ? ten : o[i < 26 ? String.fromCharCode(A + i) : 'A' + String.fromCharCode(A + i - 26)] ?? ''));
  const t = (n) => hang(`Tháng ${n}`, { B: 5, C: 6, D: 4, E: 0, F: 5, G: 6, H: 4, I: 0, L: 0, M: 0, N: 0, O: 0, R: 0, S: 0, T: 0, U: 0 });
  ghiBang(f, { sheet: '01 TCD', tren: [], tieuDe: ['BIỂU'], cot: hang('Kỳ', {}).map((x, i) => ({ ten: i ? `c${i}` : 'Kỳ', rong: 6 })), hang: [t(1), t(2), t(3), hang('Quý I', { B: quyF, C: 18, D: 12, E: 0, F: quyF, G: 18, H: 12 })] });
  return f;
}
test('bao_cao kiem: bắt dòng quý sót tháng và vế cộng sai; loi-van để trống ô chưa nhập', () => {
  const dir = thuMuc(), loiF = (f) => B.kiem(f, 'Quý I').loi.filter((l) => /^01 TCD/.test(l) && /cột F /.test(l));
  assert.strictEqual(loiF(bieuBaoCao(dir, 15)).length, 0);
  // Ô thành phần còn trống: xếp vào "chờ nhập", không báo là sai.
  const thieu = path.join(dir, 'thieu.xlsx');
  ghiBang(thieu, { sheet: '01 TCD', tren: [], tieuDe: ['BIỂU'], cot: [{ ten: 'Kỳ', rong: 6 }, ...Array.from({ length: 21 }, (_, i) => ({ ten: `c${i}`, rong: 6 }))], hang: [['Tháng 1', 5, '', '', '', 3, ...Array(16).fill('')]] });
  const k = B.kiem(thieu, 'Tháng 1');
  assert.strictEqual(B.loiVan(thieu, { ky: 'Tháng 1', tu: '2026-12-15', den: '2027-01-14' }).du_lieu.luot, '', 'tổng còn thiếu thành phần thì không in');
  assert.ok(k.cho_nhap.some((l) => /cột B = 5.*Chưa nhập: 01 TCD cột L, 01 TCD cột R/.test(l)) && !k.loi.some((l) => /cột B = 5/.test(l)), JSON.stringify(k));
  assert.match(loiF(bieuBaoCao(dir, 10))[0], /cột F = 10, cộng các tháng 1–3 được 15/);
  const v = B.loiVan(bieuBaoCao(dir, 12), { ky: 'Tháng 2', tu: '2027-01-15', den: '2027-02-14' });
  assert.strictEqual(v.du_lieu.luot, '05');
  assert.match(v.du_lieu.ss_luot, /bằng tháng 1/);
  assert.strictEqual(v.du_lieu.don_moi, '', 'không có số thì để trống, không in 00');
});
