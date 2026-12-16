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

const TIEU_DE = {
  A2: 'STT', B2: 'Tên công dân', C2: 'Địa chỉ', D2: 'Nội dung đơn', E2: 'Loại đơn', F2: 'Lĩnh vực', G2: 'Nguồn đơn',
  H2: 'Tình hình, kết quả đã chỉ đạo xử lý, giải quyết của Chủ tịch UBND cấp xã', L2: 'Kết quả giải quyết',
  M2: 'Ghi chú (Ngày nhận đơn)', N2: 'Đã giải quyết', O2: 'Chưa giải quyết',
  H3: 'Giao phòng ban, đơn vị', I3: 'Văn bản giao', J3: 'Ngày VB giao', K3: 'Thời gian hoàn thành',
};
const GOP_TIEU_DE = ['A1:M1', 'A2:A3', 'B2:B3', 'C2:C3', 'D2:D3', 'E2:E3', 'F2:F3', 'G2:G3', 'H2:K2', 'L2:L3', 'M2:M3', 'N2:N3', 'O2:O3'];

function sheetXml(o, gop, { trong = [], autoFilter } = {}, ss) {
  const dong = {};
  for (const [ref, v] of Object.entries(o)) { const r = +ref.match(/\d+/)[0]; (dong[r] ||= []).push([ref, v]); }
  for (const r of trong) dong[r] ||= [];
  const cot = (ref) => ref.match(/[A-Z]+/)[0];
  const rows = Object.keys(dong).map(Number).sort((a, b) => a - b).map((r) => {
    const cs = dong[r].sort((a, b) => cot(a[0]).localeCompare(cot(b[0])));
    const oTrong = trong.includes(r) ? 'ABCDEFGHIJKLMNO'.split('').filter((c) => !cs.some(([ref]) => cot(ref) === c)).map((c) => `<c r="${c}${r}" s="5"/>`) : [];
    const oCo = cs.map(([ref, v]) => {
      if (typeof v === 'number') return `<c r="${ref}" s="3"><v>${v}</v></c>`;
      if (v.startsWith('=')) return `<c r="${ref}"><f>${v.slice(1)}</f><v>0</v></c>`;
      ss.push(v);
      return `<c r="${ref}" s="4" t="s"><v>${ss.length - 1}</v></c>`;
    });
    return `<row r="${r}">${[...oCo, ...oTrong].sort((a, b) => cot(a.match(/r="(\w+)"/)[1]).localeCompare(cot(b.match(/r="(\w+)"/)[1])) || 0).join('')}</row>`;
  });
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:O40"/><sheetData>${rows.join('')}</sheetData>${autoFilter ? `<autoFilter ref="${autoFilter}"/>` : ''}<mergeCells count="${gop.length}">${gop.map((g) => `<mergeCell ref="${g}"/>`).join('')}</mergeCells></worksheet>`;
}

// Đơn giả: [stt, tên, địa chỉ, nội dung, loại, lĩnh vực, nguồn, đơn vị, VB, ngày VB, hạn, kết quả, ngày nhận, đã, chưa]
const T11 = {
  A1: 'BIỂU THEO DÕI TIẾP NHẬN, PHÂN LOẠI, XỬ LÝ ĐƠN THƯ THÁNG 11', ...TIEU_DE,
  B4: 'Tháng 10 chuyển sang: 2 đơn', N4: '=SUM(N5:N6)', O4: '=SUM(O5:O6)',
  A5: 1, B5: 'Trần Thị Mẫu', C5: 'Thôn A', D5: 'Đề nghị cấp GCN', E5: 'KNPA', F5: 'Đất đai ', G5: 'Công dân trực tiếp', H5: 'Phòng HT-NN và MT', I5: '100/UBND-VP', J5: '05/10/2026', K5: '20/11/2026', M5: '01/10/2026', N5: 0, O5: 1,
  A6: 2, B6: 'Lê Văn Giả', C6: 'Thôn B', D6: 'Tố cáo cán bộ thôn', E6: 'TC', F6: 'Khác', G6: 'Bưu điện', H6: 'VP HĐND và UBND', M6: 46300, N6: 1, O6: 0,
  B7: 'ĐƠN PHÁT SINH THÁNG 11', N7: '=SUM(N8:N9)', O7: '=SUM(O8:O9)',
  A8: 1, B8: 'Phạm Văn Ví Dụ', C8: 'Thôn C', D8: 'Tranh chấp ranh giới', E8: 'KNPA', F8: 'Đất đai', G8: 'Công dân trực tiếp', H8: 'Phòng HT-NN và MT', M8: '20/11/2026', N8: 0, O8: 1,
};
const T12 = {
  A1: 'BIỂU THEO DÕI TIẾP NHẬN, PHÂN LOẠI, XỬ LÝ ĐƠN THƯ THÁNG 12', ...TIEU_DE,
  B4: 'Tháng 11 chuyển sang: 2 đơn',
  // Đơn tồn chép từ tháng 11 (cùng người, cùng ngày nhận, cùng nội dung).
  A5: 1, B5: 'Trần Thị Mẫu', C5: 'Thôn A', D5: 'Đề nghị cấp GCN', E5: 'KNPA', F5: 'Đất đai', G5: 'Công dân trực tiếp', H5: 'Phòng HT-NN và MT', I5: '100/UBND-VP', J5: '05/10/2026', K5: '20/11/2026 10/12/2026', M5: '01/10/2026', N5: 0, O5: 1,
  A6: 2, B6: 'Phạm Văn Ví Dụ', C6: 'Thôn C', D6: 'Tranh chấp ranh giới', E6: 'KNPA', F6: 'Đất đai', G6: 'Công dân trực tiếp', H6: 'Phòng HT-NN và MT', K6: '18/12/2026', M6: '20/11/2026', N6: 0, O6: 1,
  B7: 'ĐƠN PHÁT SINH THÁNG 12', N7: '=SUM(N8:N12)', O7: '=SUM(O8:O12)',
  // Một người hai đơn: A8:A9, B8:B9, C8:C9 gộp dọc.
  A8: 1, B8: 'Đỗ Thị Thử', C8: 'Thôn D', D8: 'Phản ánh đường ngõ', E8: 'KNPA', F8: 'Khác', G8: 'Công dân trực tiếp', H8: 'Văn phòng HĐND và UBND', K8: '30/12/2026', M8: '02/12/2026', N8: 0, O8: 1,
  D9: 'Khiếu nại quyết định', E9: 'KN', F9: 'Đất đai', G9: 'Bưu điện', H9: 'Phòng HT-NN và MT', M9: 46360, N9: 0, O9: 1,
};
const KNTC = {
  A1: 'BIỂU THEO DÕI CÁC VỤ KHIẾU NẠI, TỐ CÁO', A3: 'Số TT', B3: 'Tên công dân', C3: 'Địa chỉ', D3: 'Nội dung đơn', E3: 'Lĩnh vực', F3: 'Nguồn đơn', G3: 'Ngày nhận đơn',
  H3: 'Tình hình, kết quả chỉ đạo xử lý', L3: 'Kết quả giải quyết', O3: 'Ghi chú',
  H5: 'VB chỉ đạo giao đơn vị', I5: 'Ngày tháng công văn', J5: 'Thời hạn hoàn thành', K5: 'Giao phòng ban, đơn vị', L5: 'Không thụ lý (lý do)', M5: 'Quyết định thụ lý', N5: 'Kết luận giải quyết', O5: 'Xong', P5: 'Chưa xong',
  A6: 'I', B6: 'TỐ CÁO', A7: 1, B7: 'Lê Văn Giả', C7: 'Thôn B', D7: 'Tố cáo cán bộ thôn', G7: 46300, K7: 'VP HĐND&UBND', O7: 1, P7: 0,
  A8: 'II', B8: 'KHIẾU NẠI', A9: 1, B9: 'Hoàng Văn Mẫu', C9: 'Thôn E', D9: 'Khiếu nại thu hồi đất', G9: '15/7/2026', K9: 'Phòng HT-NN và MT', O9: 0, P9: 1,
};

function taoBieu(dir, { dongTrong12 = [10, 11, 12] } = {}) {
  const ss = [];
  const sh = [
    ['Nháp', sheetXml({ A1: 'nháp', B2: 'Tên công dân', D2: 'Nội dung đơn', A3: 1, B3: 'Không đọc', D3: 'x' }, [], {}, ss)],
    ['Tháng 11', sheetXml(T11, [...GOP_TIEU_DE, 'B4:M4', 'B7:D7'], {}, ss)],
    ['Tháng 12', sheetXml(T12, [...GOP_TIEU_DE, 'B4:M4', 'B7:D7', 'A8:A9', 'B8:B9', 'C8:C9'], { trong: dongTrong12, autoFilter: 'A3:O9' }, ss)],
    ['KNTC', sheetXml(KNTC, ['A1:N1', 'A3:A5', 'B3:B5', 'C3:C5', 'D3:D5', 'E3:E5', 'F3:F5', 'G3:G5', 'H3:K4', 'L3:N4', 'O3:P4', 'B6:C6', 'B8:C8'], {}, ss)],
  ];
  const tep = {
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
    'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sh.map(([t], i) => `<sheet name="${t}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="2" hidden="1">'Tháng 12'!$3:$9</definedName></definedNames><calcPr calcId="191029"/></workbook>`,
    'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sh.map((s, i) => `<Relationship Id="rId${i + 1}" Type="ws" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`,
    ...Object.fromEntries(sh.map(([, x], i) => [`xl/worksheets/sheet${i + 1}.xml`, x])),
  };
  tep['xl/sharedStrings.xml'] = `<?xml version="1.0" encoding="UTF-8"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${ss.map((s) => `<si><t xml:space="preserve">${s.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</t></si>`).join('')}</sst>`;
  const cacMuc = Object.keys(tep).map((ten) => ({ ten, cach: 0, thoiGian: 0, ngay: 33, crc: 0, coGoc: 0, duLieuNen: Buffer.alloc(0) }));
  const f = path.join(dir, 'Biểu theo dõi giả.xlsx');
  L.ghiZip(f, cacMuc, tep);
  return f;
}

const thuMuc = () => fs.mkdtempSync(path.join(os.tmpdir(), 'so_don-'));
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
  const r = so.loc(f, { homNay: '2026-12-14', sap: 7 });
  assert.strictEqual(r.sheet, 'Tháng 12');
  assert.deepStrictEqual(r.tong, { qua_han: 1, sap_han: 1, con_han: 1, khong_ro_han: 1 });
  const ht = r.theo_don_vi['Phòng HT-NN và MT'];
  assert.strictEqual(ht.qua_han[0].con_ngay, -4);
  assert.strictEqual(so.loc(f, { homNay: '2026-12-14', donVi: 'vp hđnd & ubnd' }).tong.con_han, 1);
});

test('so_don dem: đếm theo ngày nhận trong kỳ, không đếm hai lần đơn chép sang tháng sau', () => {
  const f = taoBieu(thuMuc());
  const r = so.dem(f, { tu: '2026-11-15', den: '2026-12-14' });
  assert.strictEqual(r.tong_don_nhan, 3);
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
