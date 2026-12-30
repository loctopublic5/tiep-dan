#!/usr/bin/env node
/**
 * sang_thang.js — mở sheet tháng mới cho biểu theo dõi đơn (việc cán bộ làm tay đầu mỗi tháng). Không cần Excel.
 *
 *   node sang_thang.js --bieu <xlsx> --thang <1-12> --nam <yyyy> --ra "<file MỚI.xlsx>" [--dong-trong 40]
 *
 * Không bao giờ sửa biểu gốc: ghi ra file mới — cán bộ mở soát, ưng thì dùng thay.
 *  - Lấy sheet tháng mới nhất: bỏ đơn đã giải quyết, đơn còn lại dồn lên phần "Tháng … chuyển sang", đánh lại số thứ tự,
 *    bỏ gộp dọc (mỗi dòng đủ tên), công thức trong dòng đơn thành giá trị, xoá ghi nháp bên phải cột "Chưa giải quyết".
 *  - Chừa sẵn --dong-trong dòng có kẻ khung dưới "ĐƠN PHÁT SINH" để so_don.js them ghi tiếp.
 *  - Sang NĂM mới (--nam khác năm của biểu): file mới chỉ giữ sheet tháng mới và sheet KNTC; các tháng cũ vẫn ở biểu cũ.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const L = require('./docx_lib.js');
const so = require('./so_don.js');
const X = require('./xlsx_sua.js');

const dung = (s) => { throw new so.LoiDung(s); };

/** Tính trước mọi thứ cần sửa. */
function keHoach(file, { thang, nam, dongTrong = 40 }) {
  if (!(thang >= 1 && thang <= 12) || !(nam >= 2020 && nam <= 2100)) dung('Cần --thang 1-12 và --nam yyyy.');
  const { b, sheets } = so.docBieu(file);
  const s = so.sheetThang(sheets);
  const cuoi = s.don.map((d) => d.ngay_nhan).filter(Boolean).filter((n) => n <= `${nam}-12-31`).sort().pop();
  if (!cuoi) dung('Sheet tháng mới nhất không có ngày nhận nào đọc được — không biết biểu của năm nào.');
  const namCu = +cuoi.slice(0, 4) - (s.thang === 12 && +cuoi.slice(5, 7) === 1 ? 1 : 0);
  if (nam * 12 + thang !== namCu * 12 + s.thang + 1) dung(`Sheet mới nhất là "${s.sheet.ten}" năm ${namCu}; tháng tiếp theo phải là tháng ${(s.thang % 12) + 1}/${s.thang === 12 ? namCu + 1 : namCu}.`);
  const o = so.docO(s.sheet, b.ss);
  let ps = null, chuyen = null;
  for (const [r, m] of o) for (const v of m.values()) {
    if (ps === null && /^don phat sinh/.test(so.boDau(v))) ps = r;
    if (chuyen === null && /chuyen sang\s*:/.test(so.boDau(v))) chuyen = r;
  }
  if (!ps || !chuyen) dung(`Sheet "${s.sheet.ten}" không có dòng "Tháng … chuyển sang:" hoặc "ĐƠN PHÁT SINH" — mở sheet tháng mới bằng tay.`);
  const mo = s.don.filter((d) => d.da_xong === null);
  if (mo.length) dung(`Dòng ${mo.map((d) => d.dong).join(', ')} chưa rõ đã hay chưa giải quyết (cột đã/chưa trống hoặc mâu thuẫn). Ghi rõ rồi chạy lại.`);
  const gop = [...s.sheet.xml.matchAll(/<mergeCell\b[^>]*?ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g)]
    .filter((m) => +m[2] > chuyen && +m[4] > +m[2]).map((m) => `${m[1]}${m[2]}:${m[3]}${m[4]}`);
  const con = s.don.filter((d) => !d.da_xong), laDon = new Set(s.don.map((d) => d.dong)), cotCuoi = Math.max(...Object.values(s.cot));
  const khac = [...o].filter(([r, m]) => r > chuyen && r !== ps && !laDon.has(r) && [...m].some(([c, v]) => c <= cotCuoi && typeof v === 'string' && so.boDau(v).trim())).map(([r]) => r);
  const tieuDe = String(o.get(1)?.get(1) ?? '').replace(/(tháng\s*)\d+(\s*(?:\/|năm)\s*\d{4})?/gi, (m, a, b2) => a + thang + (b2 ? b2.replace(/\d{4}/, nam) : ''));
  return {
    nguon: s.sheet.ten, ten_moi: `Tháng ${thang}`, thang_cu: s.thang, thang, nam, nam_moi: nam !== namCu,
    dong_chuyen: chuyen, dong_ps: ps, dong_dau: s.don[0].dong, dong_cuoi: s.don[s.don.length - 1].dong,
    xoa: s.don.filter((d) => d.da_xong).map((d) => d.dong), con: con.length, giu: con.map((d) => d.dong), tieu_de: tieuDe, gop, dong_trong: dongTrong,
    cot_cuoi: cotCuoi, cot_stt: s.cot.stt, cot_ten: s.cot.ten, cot_da: s.cot.da_xong, cot_chua: s.cot.chua_xong,
    giu_sheet: sheets.filter((x) => x.kntc).map((x) => x.sheet.ten),
    canh_bao: khac.length ? [`Dòng ${khac.join(', ')} của sheet "${s.sheet.ten}" có chữ nhưng không phải dòng đơn, không chép sang.`] : [],
  };
}

/** Sheet mới dựng từ XML của sheet nguồn. st: { xml: styles.xml } — thêm kiểu ô không tô màu cho dòng trống. */
function dungSheet(xml, k, st, canh_bao) {
  const dau = k.dong_chuyen + 1, het = k.dong_chuyen + k.con, ps = het + 1, cuoi = ps + k.dong_trong, C = k.cot_cuoi;
  const [cDa, cChua, cCuoi] = [k.cot_da, k.cot_chua, C].map(so.chuCot);
  // Dòng → { mở thẻ, ô: Map cột → { s, trong } }; ghi nháp bên phải cột cuối của biểu bỏ hết.
  const dong = new Map();
  for (const m of xml.matchAll(X.RE_DONG)) {
    const o = new Map();
    for (const x of (m[2] || '').matchAll(X.RE_O)) {
      const c = so.soCot(X.thuocTinh(x[1], 'r').match(/[A-Z]+/)[0]);
      if (c <= C) o.set(c, { tt: x[1].replace(/\s*\br="[^"]*"/, ''), trong: x[2] || '' });
    }
    dong.set(+X.thuocTinh(m[1], 'r'), { tt: m[1].replace(/\s*\b(r|spans|hidden)="[^"]*"/g, ''), o });
  }
  const kieu = (o) => o && X.thuocTinh(o.tt, 's');
  const gia = (o) => ({ ...o, trong: o.trong.replace(/<f\b[^>]*?(?:\/>|>[\s\S]*?<\/f>)/, '') });
  const inO = (r, c, o) => `<c r="${so.chuCot(c)}${r}"${o.tt}>${o.trong}</c>`;
  const inDong = (r, tt, o) => `<row r="${r}"${tt}>${[...o].sort((a, b) => a[0] - b[0]).map(([c, x]) => (typeof x === 'string' ? x : inO(r, c, x))).join('')}</row>`;
  const dat = (r, o, c, v) => o.set(c, so.oMoi(`${so.chuCot(c)}${r}`, kieu(o.get(c)), v));
  const tong = (r, o, cot, f) => { const s = kieu(o.get(so.soCot(cot))); o.set(so.soCot(cot), `<c r="${cot}${r}"${s ? ` s="${s}"` : ''}><f>${f}</f></c>`); };
  // Bỏ gộp dọc trong vùng đơn, chép xuống cho mỗi dòng đủ; cột đã/chưa để nguyên, tránh đếm một vụ thành nhiều.
  for (const g of k.gop) {
    const [, a, r1, b, r2] = g.match(/([A-Z]+)(\d+):([A-Z]+)(\d+)/);
    for (let c = so.soCot(a); c <= Math.min(so.soCot(b), C); c++) if (c !== k.cot_da && c !== k.cot_chua) for (let r = +r1 + 1; r <= +r2; r++) { const n = dong.get(+r1)?.o.get(c); if (n && dong.get(r)) dong.get(r).o.set(c, n); }
  }
  const ra = [];
  for (const [r, d] of dong) if (r <= k.dong_chuyen) {
    if (r === 1) {
      dat(1, d.o, 1, k.tieu_de);
      for (const q of [cDa, cChua]) if (/<f\b/.test(d.o.get(so.soCot(q))?.trong || '')) tong(1, d.o, q, `${q}${k.dong_chuyen}+${q}${ps}`);
    }
    if (r === k.dong_chuyen) { dat(r, d.o, k.cot_ten, `Tháng ${k.thang_cu} chuyển sang: ${k.con} đơn`); for (const q of [cDa, cChua]) tong(r, d.o, q, k.con ? `SUM(${q}${dau}:${q}${het})` : '0'); }
    ra.push(inDong(r, d.tt, d.o));
  }
  k.giu.forEach((r, i) => { const d = dong.get(r), o = new Map([...d.o].map(([c, x]) => [c, gia(x)])); dat(dau + i, o, k.cot_stt, i + 1); ra.push(inDong(dau + i, d.tt, o)); });
  const p = dong.get(k.dong_ps);
  dat(ps, p.o, k.cot_ten, `ĐƠN PHÁT SINH THÁNG ${k.thang}`);
  for (const q of [cDa, cChua]) tong(ps, p.o, q, `SUM(${q}${ps + 1}:${q}${cuoi})`);
  ra.push(inDong(ps, p.tt, p.o));
  // Dòng trống có khung: kiểu của dòng đơn đầu, bỏ màu tô.
  const xfs = st.xml.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/), dsXf = [...xfs[1].matchAll(/<xf\b[^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g)].map((m) => m[0]), khongTo = new Map();
  const boTo = (s) => {
    const xf = dsXf[+s]; if (!xf || /\bfillId="0"/.test(xf)) return s;
    if (!khongTo.has(s)) khongTo.set(s, dsXf.push(xf.replace(/\bfillId="\d+"/, 'fillId="0"')) - 1);
    return khongTo.get(s);
  };
  const mau = dong.get(k.giu[0] ?? k.dong_dau).o;
  const oTrong = Array.from({ length: C }, (_, i) => [i + 1, boTo(kieu(mau.get(i + 1)) || '0')]);
  for (let r = ps + 1; r <= cuoi; r++) ra.push(`<row r="${r}" ht="45" customHeight="1">${oTrong.map(([c, s]) => `<c r="${so.chuCot(c)}${r}" s="${s}"/>`).join('')}</row>`);
  st.xml = st.xml.replace(xfs[0], () => `<cellXfs count="${dsXf.length}">${dsXf.join('')}</cellXfs>`);

  // Ô gộp: phần đầu biểu, dòng ĐƠN PHÁT SINH và gộp ngang trong dòng đơn còn lại.
  const gop = [];
  for (const m of xml.matchAll(/<mergeCell\b[^>]*?ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g)) {
    const [r1, r2] = [+m[2], +m[4]]; if (so.soCot(m[3]) > C) continue;
    if (r2 <= k.dong_chuyen) gop.push(`${m[1]}${r1}:${m[3]}${r2}`);
    else if (r1 === r2) { const moi = r1 === k.dong_ps ? ps : k.giu.includes(r1) ? dau + k.giu.indexOf(r1) : 0; if (moi) gop.push(`${m[1]}${moi}:${m[3]}${moi}`); }
  }
  let [dauXml, duoi] = [xml.slice(0, xml.indexOf('<sheetData')), xml.slice(xml.indexOf('</sheetData>') + 12)];
  // Phần gắn với file, dòng cũ (máy in, hình, bảng, định dạng theo điều kiện) không chép được sang dòng mới.
  const bo = [['conditionalFormatting', 'định dạng theo điều kiện'], ['dataValidations', 'danh sách chọn trong ô'], ['drawing', 'hình vẽ'], ['tableParts', 'bảng (Table)'], ['hyperlinks', 'liên kết'], ['legacyDrawing', 'ghi chú (comment)'],
    ['legacyDrawingHF'], ['picture'], ['oleObjects'], ['controls'], ['extLst'], ['ignoredErrors'], ['rowBreaks'], ['autoFilter'], ['sortState'], ['mergeCells']];
  for (const [the, ten] of bo) {
    const moi = duoi.replace(new RegExp(`<${the}\\b[^>]*?(?:/>|>[\\s\\S]*?</${the}>)`, 'g'), '');
    if (moi !== duoi && ten) canh_bao.push(`Sheet cũ có ${ten}, không chép sang sheet mới; cần thì đặt lại trong Excel.`);
    duoi = moi;
  }
  const loc = `<autoFilter ref="A${k.dong_chuyen - 1}:${cCuoi}${cuoi}"/>`, gopXml = gop.length ? `<mergeCells count="${gop.length}">${gop.map((g) => `<mergeCell ref="${g}"/>`).join('')}</mergeCells>` : '';
  const vt = (duoi.match(/^\s*(?:<sheetCalcPr\b[^>]*\/>|<sheetProtection\b[^>]*\/>|<protectedRanges\b[\s\S]*?<\/protectedRanges>|<scenarios\b[\s\S]*?<\/scenarios>)*/) || [''])[0].length;
  duoi = (duoi.slice(0, vt) + loc + duoi.slice(vt).replace(/^(<dataConsolidate\b[\s\S]*?(?:\/>|<\/dataConsolidate>))?(<customSheetViews\b[\s\S]*?<\/customSheetViews>)?/, (m) => m + gopXml)).replace(/(<pageSetup\b[^>]*?)\s+r:id="[^"]*"/, '$1');
  dauXml = dauXml.replace(/\s+xr:uid="[^"]*"/, '').replace(/\s+filterMode="[^"]*"/, '').replace(/<dimension\b[^>]*\/>/, `<dimension ref="A1:${cCuoi}${cuoi}"/>`)
    .replace(/<selection\b[^>]*?(?:\/>|>[\s\S]*?<\/selection>)/g, '').replace(/<sheetView\b[^>]*>/g, (m) => m.replace(/\s+(tabSelected|topLeftCell)="[^"]*"/g, '').replace('<sheetView', '<sheetView tabSelected="1"'))
    .replace(/<pane\b[^>]*>/g, (m) => m.replace(/\btopLeftCell="[^"]*"/, `topLeftCell="${so.chuCot(+(X.thuocTinh(m, 'xSplit') || 0) + 1)}${+(X.thuocTinh(m, 'ySplit') || 0) + 1}"`));
  return { xml: `${dauXml}<sheetData>${ra.join('')}</sheetData>${duoi}`, cuoi };
}

/** Gắn sheet mới vào file; sang năm mới thì bỏ các sheet tháng cũ, phần không còn ai dùng và chữ của chúng. */
function dungFile(b, k, canh_bao) {
  const lay = (ten) => L.layNoiDung(b.cacMuc, ten);
  const nguon = b.sheets.find((s) => s.ten === k.nguon), st = { xml: lay('xl/styles.xml') };
  const { xml, cuoi } = dungSheet(nguon.xml, k, st, canh_bao);
  const giu = b.sheets.filter((s) => !k.nam_moi || k.giu_sheet.includes(s.ten));
  if (giu.some((s) => s.ten === k.ten_moi)) dung(`Biểu đã có sheet "${k.ten_moi}".`);
  const moi = { ten: k.ten_moi, chiSo: nguon.chiSo + 0.5, muc: `xl/worksheets/sheet${1 + Math.max(...b.cacMuc.map((m) => +(m.ten.match(/^xl\/worksheets\/sheet(\d+)\.xml$/) || [])[1] || 0))}.xml`, xml };
  const ds = [...giu, moi].sort((x, y) => x.chiSo - y.chiSo);
  if (k.nam_moi) for (const s of giu) { // công thức trỏ sheet khác thành giá trị
    const si = new Set([...s.xml.matchAll(/<f\b([^>]*)>[^<]*![^<]*<\/f>/g)].map((m) => X.thuocTinh(m[1], 'si')).filter(Boolean));
    s.xml = s.xml.replace(/<f\b([^>]*?)(?:\/>|>([^<]*)<\/f>)/g, (m, tt, f) => (/!/.test(f || '') || si.has(X.thuocTinh(tt, 'si')) ? '' : m));
  }
  for (const s of giu) s.xml = s.xml.replace(/(<sheetView\b[^>]*?)\s+tabSelected="[^"]*"/g, '$1');
  const t = X.tinhCongThuc(ds, b.ss, [k.ten_moi]);
  if (t.chua_tinh.length) canh_bao.push(`Ô ${t.chua_tinh.join(', ')}: máy chưa tính được, mở bằng Excel sẽ tự tính.`);
  moi.xml = t.xml[k.ten_moi];

  const thay = { 'xl/styles.xml': st.xml, ...Object.fromEntries(ds.map((s) => [s.muc, s.xml])) };
  // workbook.xml: danh sách sheet, tên vùng (localSheetId là thứ tự sheet nên phải đánh lại)
  const the = [...b.wb.matchAll(/<sheet\b[^>]*?\/>/g)].map((m) => m[0]);
  const moiId = 1 + Math.max(...the.map((s) => +X.thuocTinh(s, 'sheetId'))), rid = `rIdThang${moiId}`; // theo sheetId: tháng sau mở tiếp từ file này không trùng
  const boTen = b.sheets.filter((s) => !ds.includes(s)).map((s) => s.ten), thuTu = new Map(ds.map((s, i) => [s.chiSo, i]));
  const vungTen = [...b.wb.matchAll(/<definedName\b([^>]*)>([^<]*)<\/definedName>/g)].flatMap(([m, tt, v]) => {
    const id = X.thuocTinh(tt, 'localSheetId');
    if (id === undefined) return boTen.some((x) => v.includes(`${x}!`) || v.includes(`${x}'!`)) ? [] : [m];
    const ra = thuTu.has(+id) ? [m.replace(/localSheetId="\d+"/, `localSheetId="${thuTu.get(+id)}"`)] : [];
    if (+id === nguon.chiSo && /_xlnm\.Print_Titles/.test(tt)) ra.push(`<definedName name="_xlnm.Print_Titles" localSheetId="${thuTu.get(moi.chiSo)}">${v.replace(/(?:'[^']*'|[^',!]+)!/g, `'${k.ten_moi}'!`)}</definedName>`);
    return ra;
  });
  const vung = (ten, an) => `<definedName name="_xlnm.${ten}" localSheetId="${thuTu.get(moi.chiSo)}"${an}>'${k.ten_moi}'!$A$${an ? k.dong_chuyen - 1 : 1}:$${so.chuCot(k.cot_cuoi)}$${cuoi}</definedName>`;
  vungTen.push(vung('_FilterDatabase', ' hidden="1"'));
  if (new RegExp(`Print_Area"[^>]*localSheetId="${nguon.chiSo}"`).test(b.wb)) vungTen.push(vung('Print_Area', ''));
  thay['xl/workbook.xml'] = X.tinhLaiKhiMo(b.wb.replace(/<definedNames>[\s\S]*?<\/definedNames>/, '')
    .replace(/<sheets>[\s\S]*?<\/sheets>/, () => `<sheets>${ds.map((s) => (s === moi ? `<sheet name="${k.ten_moi}" sheetId="${moiId}" r:id="${rid}"/>` : the[s.chiSo])).join('')}</sheets><definedNames>${vungTen.join('')}</definedNames>`)
    .replace(/<workbookView\b[^>]*>/, (m) => m.replace(/\s+(activeTab|firstSheet)="\d+"/g, '').replace('<workbookView', `<workbookView activeTab="${thuTu.get(moi.chiSo)}"`)));
  const LOAI = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet', RELS = 'xl/_rels/workbook.xml.rels';
  const boRid = new Set(b.sheets.filter((s) => !ds.includes(s)).map((s) => X.thuocTinh(the[s.chiSo], 'r:id')));
  thay[RELS] = lay(RELS).replace(/<Relationship\b[^>]*?\/>/g, (m) => (boRid.has(X.thuocTinh(m, 'Id')) || /calcChain/.test(m) ? '' : m)).replace('</Relationships>', `<Relationship Id="${rid}" Type="${LOAI}" Target="${moi.muc.slice(3)}"/></Relationships>`);

  // Chỉ giữ phần còn được trỏ tới (calcChain bỏ, Excel tự lập lại).
  const con = new Set(['[Content_Types].xml']), cho = [''];
  while (cho.length) {
    const ten = cho.pop(), dir = ten.includes('/') ? ten.slice(0, ten.lastIndexOf('/') + 1) : '', rel = `${dir}_rels/${ten.slice(dir.length)}.rels`, x = thay[rel] ?? lay(rel);
    if (ten) con.add(ten); if (!x) continue; con.add(rel);
    for (const m of x.matchAll(/<Relationship\b[^>]*?\/>/g)) if (!/TargetMode="External"/.test(m[0])) { const d = X.thuocTinh(m[0], 'Target'), p = d.startsWith('/') ? d.slice(1) : path.posix.normalize(dir + d); if (!con.has(p)) cho.push(p); }
  }
  thay['[Content_Types].xml'] = lay('[Content_Types].xml').replace(/<Override\b[^>]*?\/>/g, (m) => (con.has(X.thuocTinh(m, 'PartName').slice(1)) ? m : '')).replace('</Types>', `<Override PartName="/${moi.muc}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`);
  if (k.nam_moi) { // chữ của các sheet đã bỏ không nằm lại trong file mới
    const dungSs = new Set(ds.flatMap((s) => [...s.xml.matchAll(/<c\b[^>]*\bt="s"[^>]*><v>(\d+)<\/v>/g)].map((m) => +m[1]))); let i = -1;
    thay['xl/sharedStrings.xml'] = lay('xl/sharedStrings.xml').replace(/<si>[\s\S]*?<\/si>|<si\/>/g, (m) => (dungSs.has(++i) ? m : '<si><t/></si>'));
  }
  const cacMuc = [...b.cacMuc.filter((m) => con.has(m.ten)), { ten: moi.muc, cach: 0, thoiGian: 0, ngay: 33, crc: 0, coGoc: 0, duLieuNen: Buffer.alloc(0) }];
  return { cacMuc, thay: Object.fromEntries(Object.entries(thay).filter(([t]) => con.has(t) || t === moi.muc)) };
}

function sangThang(file, { thang, nam, ra, dongTrong } = {}) {
  if (!ra || !/\.xlsx$/i.test(ra)) dung('Cần --ra "<file mới.xlsx>".');
  if (fs.existsSync(ra)) dung(`${path.basename(ra)} đã có — chọn tên khác, không ghi đè.`);
  const k = keHoach(file, { thang, nam, dongTrong }), canh_bao = [...k.canh_bao], tam = `${ra}.dang-ghi`;
  try {
    const { cacMuc, thay } = dungFile(so.moBieu(file), k, canh_bao);
    L.ghiZip(tam, cacMuc, thay);
    // Đọc lại: đủ đơn còn, đúng người, đúng ngày; sheet giữ lại không đổi số đơn.
    const goc = so.docBieu(file).sheets, sau = so.docBieu(tam).sheets;
    const cu = goc.find((s) => s.sheet.ten === k.nguon).don.filter((d) => !d.da_xong), moi = sau.find((s) => s.sheet.ten === k.ten_moi);
    const khoa = (d) => [d.ten, d.ngay_nhan, d.noi_dung, d.don_vi, d.han].join('|');
    const lech = moi ? cu.filter((d, i) => !moi.don[i] || khoa(d) !== khoa(moi.don[i])).length + Math.abs(cu.length - moi.don.length) : cu.length;
    if (lech) dung(`Đọc lại thấy ${lech} dòng lệch so với sheet "${k.nguon}" — không giao file. Biểu gốc giữ nguyên.`);
    for (const s of goc) if (!k.nam_moi || k.giu_sheet.includes(s.sheet.ten)) if (sau.find((x) => x.sheet.ten === s.sheet.ten)?.don.length !== s.don.length) dung(`Đọc lại thấy sheet "${s.sheet.ten}" bị đổi — không giao file. Biểu gốc giữ nguyên.`);
    fs.renameSync(tam, ra);
  } finally { fs.rmSync(tam, { force: true }); }
  return { file: ra, sheet: k.ten_moi, chuyen_sang: k.con, da_bo: k.xoa.length, dong_trong: k.dong_trong, nam_moi: k.nam_moi, canh_bao, ghi_chu: 'Biểu gốc chưa đổi. Mở file mới soát rồi mới dùng thay.' };
}

if (require.main === module) {
  const t = so.thamSo(process.argv.slice(2));
  try {
    if (!t.bieu) dung('Cần --bieu, --thang, --nam, --ra (xem đầu file).');
    console.log(JSON.stringify(sangThang(t.bieu, { thang: +t.thang, nam: +t.nam, ra: t.ra, dongTrong: t.dong_trong ? +t.dong_trong : undefined }), null, 2));
  } catch (e) { if (!(e instanceof so.LoiDung)) throw e; console.error('❌ ' + e.message); process.exit(2); }
}
module.exports = { keHoach, sangThang };
