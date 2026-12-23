#!/usr/bin/env node
/**
 * bao_cao.js — số liệu báo cáo tiếp công dân, xử lý đơn (6 biểu của Thành phố) và biểu 01 PCTN.
 *
 *   node bao_cao.js so-lieu --bieu "<biểu theo dõi>.xlsx" --tu YYYY-MM-DD --den YYYY-MM-DD [--goc <gốc>] --ra so_lieu.json
 *        Đếm từ biểu theo dõi và sổ tiếp công dân, ĐỀ XUẤT số cho từng ô, kèm nguồn; ô không đếm được thì để null (cán bộ điền).
 *   node bao_cao.js dien --bieu-mau "<biểu báo cáo>.xlsx" --ky "Tháng 12" --so-lieu so_lieu.json --ra "<biểu mới>.xlsx"
 *        Điền vào BẢN SAO bằng Excel đã cài: dòng của kỳ, cột theo chữ cái (sheet 01 PCTN: theo mã số). Từ chối ô có công thức,
 *        ô còn null thì giữ nguyên và báo lại. Sửa luôn dòng "Số liệu tính từ ngày…". Đọc lại file và kiểm chéo.
 *   node bao_cao.js kiem --bieu-mau "<biểu>.xlsx" --ky "Tháng 12"          Chỉ kiểm chéo.
 *   node bao_cao.js loi-van --bieu-mau "<biểu>.xlsx" --ky "Tháng 12" --tu … --den … [--bieu-truoc "<biểu năm trước>.xlsx"] --ra du_lieu.json
 *        Dữ liệu cho mẫu bao_cao_tcd của van_ban.js, kèm so sánh với kỳ trước.
 *   Kỳ: "Tháng 1"…"Tháng 12", "Quý I"…"Quý IV", "6 tháng đầu năm", "9 tháng đầu năm", "NĂM".
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const so = require('./so_don.js');
const { dem: demTiep } = require('./tiep_dan.js');

const dung = (s) => { throw new so.LoiDung(s); };
const { chuCot, soCot, boDau, ddmmyyyy } = so;
const laNgay = (s) => /^\d{4}-\d\d-\d\d$/.test(s || '');
const canKy = (tu, den) => { if (!laNgay(tu) || !laNgay(den) || tu > den) dung('Cần --tu và --den dạng YYYY-MM-DD, --tu trước --den.'); };

/* ------------------------------------------------------------ đếm số liệu ---- */

function soLieu(bieu, { tu, den, goc }) {
  canKy(tu, den);
  const { sheets } = so.docBieu(bieu);
  const moi = so.gopDon(sheets).filter((d) => d.ngay_nhan && d.ngay_nhan >= tu && d.ngay_nhan <= den);
  const dem = so.dem(bieu, { tu, den });
  const loai = (l) => moi.filter((d) => d.loai === l);
  const lv = (ds, re) => ds.filter((d) => re.test(boDau(d.linh_vuc))).length;
  const KN = loai('KN'), TC = loai('TC'), PA = loai('KNPA');
  const DAT = /dat dai|gpmb/, CS = /chinh sach/;
  const sThang = sheets.find((s) => so.laSheetThang(s) && s.thang === +den.slice(5, 7));
  const paThang = sThang ? sThang.don.filter((d) => d.loai === 'KNPA') : null;
  const nguon = [], can_bo_dien = [];
  const o = {
    '01 TCD': {},
    '02 XLD': {
      C: null, D: moi.length, E: null, H: null, J: null, K: null, L: lv(KN, DAT), M: lv(KN, CS), N: KN.length - lv(KN, DAT) - lv(KN, CS),
      P: null, Q: null, R: null, S: null, T: null, U: null, W: lv(PA, CS), X: lv(PA, DAT), Y: PA.length - lv(PA, CS) - lv(PA, DAT),
      Z: paThang ? paThang.length : null, AA: paThang ? paThang.filter((d) => d.da_xong).length : null, AD: null, AE: null,
    },
    '03 GQKN': { D: KN.length, F: null, G: null, H: null, I: null },
    '04 GQTC': { D: TC.length, F: null, G: null, H: null, I: null },
    '05 KQTH': { D: null, E: null, U: null, V: null },
    '06 QLKNTC': { B: null, E: null, F: null },
  };
  nguon.push(`02 XLD, 03, 04 (đơn mới): đếm theo NGÀY NHẬN trong biểu theo dõi, ${ddmmyyyy(tu)}–${ddmmyyyy(den)}: ${moi.length} đơn (KN ${KN.length}, TC ${TC.length}, KNPA ${PA.length}).`);
  if (paThang) nguon.push(`02 XLD cột Z, AA: đơn KNPA trên sheet "${sThang.sheet.ten}" và số đã đánh dấu xong.`);
  if (dem.phat_sinh_o_sheet?.lech) can_bo_dien.push(`Lệch: đếm theo ngày nhận ${moi.length} đơn, mục ĐƠN PHÁT SINH của sheet "${dem.phat_sinh_o_sheet.sheet}" có ${dem.phat_sinh_o_sheet.so_don}. Cán bộ chốt lấy số nào (cột D, 02 XLD).`);
  // Sheet tháng ghi theo tháng dương lịch, kỳ báo cáo 15 → 14: báo cáo trước lấy số của sheet mà kỳ này đếm theo ngày nhận thì có đơn bị tính hai lần.
  const cu = sheets.filter((s) => s !== sThang && so.laSheetThang(s)).map((s) => [s.sheet.ten, s.don.filter((d) => d.phat_sinh && d.ngay_nhan && d.ngay_nhan >= tu && d.ngay_nhan <= den).length]).filter(([, n]) => n);
  for (const [ten, n] of cu) can_bo_dien.push(`Dễ tính hai lần: ${n} đơn nhận trong kỳ này nằm ở mục ĐƠN PHÁT SINH của sheet "${ten}". Báo cáo trước lấy số của sheet đó thì ${n} đơn này đã báo cáo rồi. Hỏi cán bộ báo cáo trước đếm theo sheet hay theo ngày nhận, và dùng một cách cho cả năm.`);
  if (dem.khong_ro_ngay_nhan) can_bo_dien.push(`${dem.khong_ro_ngay_nhan} đơn trong biểu không rõ ngày nhận nên chưa đếm.`);
  const laLoai = moi.filter((d) => !['KN', 'TC', 'KNPA'].includes(d.loai));
  if (laLoai.length) can_bo_dien.push(`${laLoai.length} đơn không rõ loại (dòng ${laLoai.slice(0, 8).map((d) => `${d.dong} sheet ${d.sheet}`).join('; ')}): chưa vào cột nào.`);
  const t = goc ? demTiep(goc, { tu, den }) : null;
  if (t && t.tong.luot) {
    for (const [c, v] of Object.entries(t.cot_bieu_01)) o['01 TCD'][chuCot(+c + 1)] = v; // cột 5 của biểu nằm ở cột F
    nguon.push('01 TCD: sổ tiếp công dân (tiep_dan.js dem).'); can_bo_dien.push(...t.canh_bao);
  } else {
    for (let c = 6; c <= 22; c++) o['01 TCD'][chuCot(c)] = null;
    can_bo_dien.push('01 TCD: sổ tiếp công dân chưa có lượt nào trong kỳ, cán bộ nhập từ sổ giấy (hoặc ghi vào sổ bằng tiep_dan.js them rồi đếm lại).');
  }
  can_bo_dien.push(
    '02 XLD: C kỳ trước chuyển sang; E đã xử lý; H số vụ việc; J, K khiếu nại lần đầu, lần hai; P, Q tố cáo lần đầu, tiếp; R–U lĩnh vực tố cáo; AD, AE hướng dẫn, chuyển đơn. Có đơn không thuộc thẩm quyền thì trừ khỏi L–N, R–U, W–Y.',
    '03, 04: F đang xem xét, G đã thụ lý, H không thụ lý, I rút, đình chỉ; các cột quyết định, kết luận nếu có.', '05, 06: theo hồ sơ thi hành và văn bản chỉ đạo của xã.');
  return { ky: { tu, den }, _nguon: nguon, _can_bo_dien: can_bo_dien, so_lieu: o };
}

/* ---------------------------------------------------------------- đọc biểu ---- */

const chuan = (s) => boDau(String(s ?? '')).replace(/\s+/g, ' ').trim();
function docBang(file) {
  const b = so.moBieu(file);
  return b.sheets.map((s) => ({ ten: s.ten, xml: s.xml, o: so.docO(s, b.ss) }));
}
const timSheet = (bang, ten) => bang.find((s) => chuan(s.ten) === chuan(ten)) || bang.find((s) => chuan(s.ten).startsWith(chuan(ten).slice(0, 2) + ' ') && /pctn/.test(chuan(s.ten)) === /pctn/.test(chuan(ten)));
const dongKy = (s, ky) => { for (const [r, m] of s.o) if (chuan(m.get(1)) === chuan(ky)) return r; return 0; };
const coCongThuc = (s, ref) => { const m = s.xml.match(new RegExp(`<c\\b[^>]*\\br="${ref}"[^>]*?(?:/>|>([\\s\\S]*?)</c>)`)); return !!(m && /<f\b/.test(m[1] || '')); };

/** Kiểm chéo theo ghi chú cuối từng biểu. Mỗi dòng: sheet, vế trái, phép, vế phải (cộng các cột; "02 XLD!I" = cột ở sheet khác). */
const LUAT = [
  ['01 TCD', 'B', '=', 'F L R'], ['01 TCD', 'C', '=', 'G M S'], ['01 TCD', 'D', '=', 'H N T'], ['01 TCD', 'E', '=', 'I O U'], ['01 TCD', 'J', '<=', 'G'], ['01 TCD', 'P', '<=', 'M'], ['01 TCD', 'V', '<=', 'S'],
  ['02 XLD', 'B', '=', 'C D'], ['02 XLD', 'E', '<=', 'B'], ['02 XLD', 'F', '<=', 'E'], ['02 XLD', 'F', '=', 'G AC'], ['02 XLD', 'G', '=', 'I O V'], ['02 XLD', 'H', '<=', 'G'],
  ['02 XLD', 'I', '=', 'J K'], ['02 XLD', 'I', '=', 'L M N'], ['02 XLD', 'O', '=', 'P Q'], ['02 XLD', 'O', '=', 'R S T U'], ['02 XLD', 'V', '=', 'W X Y'], ['02 XLD', 'Z', '=', 'AA AB'], ['02 XLD', 'AC', '=', 'AD AE'],
  ['03 GQKN', 'B', '=', 'C D'], ['03 GQKN', 'D', '=', '02 XLD!I'], ['03 GQKN', 'E', '=', 'F G H I'], ['03 GQKN', 'E', '<=', 'B'], ['03 GQKN', 'J', '=', 'K L M N O'], ['03 GQKN', 'W', '<=', 'V'], ['03 GQKN', 'Z', '<=', 'Y'],
  ['04 GQTC', 'B', '=', 'C D'], ['04 GQTC', 'D', '=', '02 XLD!O'], ['04 GQTC', 'E', '=', 'F G H I'], ['04 GQTC', 'E', '<=', 'B'], ['04 GQTC', 'J', '=', 'K L M N O P'], ['04 GQTC', 'Y', '<=', 'X'], ['04 GQTC', 'AB', '<=', 'AA'],
  ['05 KQTH', 'B', '=', 'C D'], ['05 KQTH', 'E', '<=', 'B'], ['05 KQTH', 'O', '<=', 'N'], ['05 KQTH', 'R', '<=', 'Q'], ['05 KQTH', 'S', '=', 'T U'], ['05 KQTH', 'V', '<=', 'S'], ['05 KQTH', 'AG', '<=', 'AF'], ['05 KQTH', 'AJ', '<=', 'AI'],
  ['06 QLKNTC', 'I', '<=', 'G'],
];
/** Cột cộng dồn được: dòng quý, 6 tháng, 9 tháng, năm phải bằng tổng các tháng (công thức trong biểu hay sót tháng). */
const CONG_DON = { '01 TCD': 'F G H I J K L M N Q R S T', '02 XLD': 'D I O V AC', '03 GQKN': 'D J', '04 GQTC': 'D J', '05 KQTH': 'D E U V', '06 QLKNTC': 'B E F' };
const THANG_CUA = { 'quy i': [1, 3], 'quy ii': [4, 6], 'quy iii': [7, 9], 'quy iv': [10, 12], '6 thang dau nam': [1, 6], '9 thang dau nam': [1, 9], nam: [1, 12] };
/** Các ô gõ tay còn trống đứng sau một cột (cột tổng thì xét các cột thành phần). */
function oTrong(bang, ky, sheet, cot) {
  const s = timSheet(bang, sheet), r = s && dongKy(s, ky); if (!r) return [];
  const l = LUAT.find((y) => y[0] === sheet && y[1] === cot && y[2] === '=' && !y[3].includes('!'));
  if (l) return l[3].split(' ').flatMap((p) => oTrong(bang, ky, sheet, p));
  const v = s.o.get(r).get(soCot(cot)); return v === undefined || v === '' ? [`${sheet} cột ${cot}`] : [];
}
function kiem(file, ky) {
  const bang = docBang(file), loi = [], cho_nhap = [], khong_thay = [];
  if (bang.some((s) => /pctn/.test(chuan(s.ten)))) return { loi, ghi_chu: 'Biểu PCTN: không có công thức kiểm chéo, cán bộ so với tháng trước.' };
  const lay = (sheet, c) => { const s = timSheet(bang, sheet), r = s && dongKy(s, ky); if (!r) { khong_thay.push(sheet); return null; } return Number(s.o.get(r).get(soCot(c)) || 0); };
  for (const [sheet, trai, phep, phai] of LUAT) {
    const a = lay(sheet, trai); if (a === null) continue;
    const b = phai.includes('!') ? lay(...phai.split('!')) : phai.split(' ').reduce((n, c) => n + lay(sheet, c), 0);
    if (phep === '=' ? Math.abs(a - b) > 1e-6 : a > b) {
      const cau = `${sheet}, ${ky}: cột ${trai} = ${a}, phải ${phep === '=' ? 'bằng' : 'không lớn hơn'} ${phai.includes('!') ? `cột ${phai.split('!')[1]} của ${phai.split('!')[0]}` : phai.replace(/ /g, '+')} = ${b}.`;
      const trong = [...new Set([[sheet, trai], ...(phai.includes('!') ? [phai.split('!')] : phai.split(' ').map((c) => [sheet, c]))].flatMap(([s, c]) => oTrong(bang, ky, s, c)))];
      if (trong.length) cho_nhap.push(`${cau} Chưa nhập: ${trong.join(', ')}.`); else loi.push(cau);
    }
  }
  const [tu, den] = THANG_CUA[chuan(ky)] || [];
  if (tu) for (const [sheet, cot] of Object.entries(CONG_DON)) {
    const s = timSheet(bang, sheet); if (!s || !dongKy(s, ky)) continue;
    for (const c of cot.split(' ')) {
      let tong = 0; for (let t = tu; t <= den; t++) { const r = dongKy(s, `Tháng ${t}`); tong += Number((r && s.o.get(r).get(soCot(c))) || 0); }
      const a = lay(sheet, c); if (Math.abs(a - tong) > 1e-6) loi.push(`${sheet}, ${ky}: cột ${c} = ${a}, cộng các tháng ${tu}–${den} được ${tong}. Xem lại công thức dòng tổng.`);
    }
  }
  if (khong_thay.length) loi.push(`Không thấy dòng "${ky}" ở: ${[...new Set(khong_thay)].join(', ')}.`);
  return { loi, cho_nhap };
}

function docSoLieu(f) {
  if (!f || !fs.existsSync(f)) dung('Cần --so-lieu là file JSON do lệnh so-lieu tạo ra.');
  try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\ufeff/, '')); } catch { return dung(`${path.basename(f)} hỏng cấu trúc JSON (thiếu dấu phẩy, ngoặc?). Mở bằng Notepad sửa lại.`); }
}

/* ---------------------------------------------------------------- điền biểu ---- */

const PS = String.raw`param([string]$f)
$ErrorActionPreference = 'Stop'
$k = Get-Content -LiteralPath $f -Raw -Encoding UTF8 | ConvertFrom-Json
$x = New-Object -ComObject Excel.Application; $x.Visible = $false; $x.DisplayAlerts = $false; $x.ScreenUpdating = $false
try {
  $x.AutomationSecurity = 3
  $wb = $x.Workbooks.Open([string]$k.file, 0, $false)
  foreach ($g in $k.ghi) {
    $o = $wb.Worksheets.Item([string]$g.sheet).Range([string]$g.o)
    if ($g.so) { $v = [double]$g.v } else { $v = [string]$g.v }
    [void][System.__ComObject].InvokeMember('Value2', [Reflection.BindingFlags]::SetProperty, $null, $o, @($v))
  }
  $x.CalculateFull(); $wb.Save(); $wb.Close($false); 'XONG'
} finally { $x.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($x) }
`;

function dien(file, { ky, du, ra }) {
  if (!ra || !/\.xlsx$/i.test(ra)) dung('Cần --ra "<file mới>.xlsx".');
  if (fs.existsSync(ra)) dung(`${path.basename(ra)} đã có — chọn tên khác, không ghi đè.`);
  const { tu, den } = du.ky || {}; canKy(tu, den);
  const bang = docBang(file), ghi = [], loi = [], con_trong = [];
  for (const [ten, cot] of Object.entries(du.so_lieu || {})) {
    const s = timSheet(bang, ten); if (!s) { loi.push(`Không có sheet "${ten}".`); continue; }
    const pctn = /pctn/.test(chuan(s.ten));
    const r = pctn ? 0 : dongKy(s, ky); if (!pctn && !r) { loi.push(`Sheet "${s.ten}" không có dòng "${ky}".`); continue; }
    for (const [c, v] of Object.entries(cot)) {
      let ref;
      if (pctn) { const d = [...s.o].find(([rr, m]) => rr > 7 && String(m.get(1) ?? '').trim() === c); if (!d) { loi.push(`Biểu PCTN không có mã số ${c}.`); continue; } ref = `D${d[0]}`; }
      else if (/^[A-Z]{1,2}$/.test(c)) ref = c + r; else { loi.push(`${ten}: "${c}" không phải tên cột.`); continue; }
      if (v === null || v === '') { con_trong.push(`${s.ten}!${ref}`); continue; }
      if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) { loi.push(`${ten} ${c}: "${v}" không phải số.`); continue; }
      if (coCongThuc(s, ref)) { loi.push(`${ten} ô ${ref} có công thức, không điền đè.`); continue; }
      ghi.push({ sheet: s.ten, o: ref, v, so: true });
    }
  }
  if (loi.length) dung(loi.join('\n'));
  if (!ghi.length) dung('Không có số nào để điền.');
  const soO = ghi.length;
  // Dòng kỳ báo cáo ở đầu mỗi sheet: sửa cả sheet không điền để file thống nhất.
  for (const s of bang) for (const [r, m] of s.o) {
    if (r > 10) continue;
    const thay = new Set();
    for (const [c, v] of m) {
      const cu = String(v);
      let mo = cu.replace(/(Số liệu tính từ ngày\s*)[\d/]+(\s*đến ngày\s*)[\d/]+/i, `$1${ddmmyyyy(tu)}$2${ddmmyyyy(den)}`);
      if (/Kèm theo Báo cáo/i.test(cu)) mo = mo.replace(/tháng\s*\d{1,2}\s*năm\s*\d{4}/i, `tháng ${+den.slice(5, 7)} năm ${den.slice(0, 4)}`).replace(/ngày\s+\/\d{1,2}\/\d{4}/i, `ngày     /${+den.slice(5, 7)}/${den.slice(0, 4)}`);
      if (mo !== cu && !thay.has(cu) && !coCongThuc(s, chuCot(c) + r)) { thay.add(cu); ghi.push({ sheet: s.ten, o: chuCot(c) + r, v: mo, so: false }); }
    }
  }
  so.canExcel();
  const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'bao-cao-'));
  let doc;
  try {
    const lam = path.join(tam, 'bieu.xlsx');
    fs.copyFileSync(file, lam);
    fs.writeFileSync(path.join(tam, 'k.json'), JSON.stringify({ file: lam, ghi }));
    fs.writeFileSync(path.join(tam, 'lam.ps1'), '\ufeff' + PS);
    const r = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(tam, 'lam.ps1'), path.join(tam, 'k.json')], { encoding: 'utf8', timeout: 180000 });
    if (!/XONG/.test(r.stdout || '')) dung(`Excel không làm được: ${boDau(r.stderr || r.error?.message || '').slice(0, 400)} Biểu gốc giữ nguyên.`);
    doc = docBang(lam);
    const sai = ghi.filter((g) => { const [, c, d] = g.o.match(/^([A-Z]+)(\d+)$/); const v = doc.find((s) => s.ten === g.sheet).o.get(+d)?.get(soCot(c)); return g.so ? Number(v || 0) !== g.v : chuan(v) !== chuan(g.v); });
    if (sai.length) dung(`Đọc lại thấy ${sai.length} ô không đúng số đã điền (${sai.slice(0, 5).map((g) => `${g.sheet}!${g.o}`).join(', ')}) — không giao file.`);
    fs.copyFileSync(lam, ra);
  } finally { fs.rmSync(tam, { recursive: true, force: true }); }
  return { ra, ky, da_dien: soO, con_trong, kiem_cheo: kiem(ra, ky), ghi_chu: 'Biểu gốc chưa đổi. Ô còn trống giữ như trong biểu gốc.' };
}

/* ----------------------------------------------------------------- lời văn ---- */

const TRUOC = { 'quy ii': 'Quý I', 'quy iii': 'Quý II', 'quy iv': 'Quý III' };
function loiVan(file, { ky, tu, den, bieuTruoc }) {
  canKy(tu, den);
  const bang = docBang(file);
  const thang = +(chuan(ky).match(/^thang (\d+)$/) || [])[1] || 0;
  const kyTruoc = bieuTruoc ? ky : thang > 1 ? `Tháng ${thang - 1}` : TRUOC[chuan(ky)] || null;
  const bTruoc = bieuTruoc ? docBang(bieuTruoc) : bang;
  const lay = (b, k) => (sheet, c) => { const s = timSheet(b, sheet), r = s && dongKy(s, k); return r ? Number(s.o.get(r).get(soCot(c)) || 0) : null; };
  // Ô chưa nhập khác với số 0; tổng mà còn một thành phần chưa nhập thì cũng là chưa có, không in tổng cộng dở vào lời văn.
  const chuaNhap = (sheet, cot) => oTrong(bang, ky, sheet, cot).length > 0;
  const trong_o = new Set();
  const doc1 = lay(bang, ky), n = (sheet, cot) => { if (doc1(sheet, 'B') !== null && chuaNhap(sheet, cot)) { trong_o.add(`${sheet} cột ${cot}`); return ''; } return doc1(sheet, cot); }, c = kyTruoc ? lay(bTruoc, kyTruoc) : () => null;
  if (doc1('01 TCD', 'B') === null) dung(`Biểu không có dòng "${ky}".`);
  const f = (v) => (v === '' || v === null ? '' : Number(v) < 10 ? `0${v}` : new Intl.NumberFormat('vi-VN').format(v));
  const nhan = bieuTruoc ? 'cùng kỳ năm trước' : kyTruoc && kyTruoc.replace(/^./, (y) => y.toLowerCase());
  const ss = (sheet, cot, dv) => { const a = n(sheet, cot), b = c(sheet, cot); if (b === null || a === '') return ''; return a === b ? `bằng ${nhan}` : `${a > b ? 'tăng' : 'giảm'} ${f(Math.abs(a - b))} ${dv} so với ${nhan} (${f(b)} ${dv})`; };
  const o = {
    ten_ky: ky.replace(/^./, (y) => y.toLowerCase()), tu_ngay: tu, den_ngay: den,
    kn_don: f(n('02 XLD', 'I')), ss_kn: ss('02 XLD', 'I', 'đơn'), tc_don: f(n('02 XLD', 'O')), ss_tc: ss('02 XLD', 'O', 'đơn'),
    luot: f(n('01 TCD', 'B')), nguoi: f(n('01 TCD', 'C')), vu: f(n('01 TCD', 'D')), doan: f(n('01 TCD', 'E')), ss_luot: ss('01 TCD', 'B', 'lượt'),
    tx_luot: f(n('01 TCD', 'F')), tx_nguoi: f(n('01 TCD', 'G')), tx_vu: f(n('01 TCD', 'H')),
    ct_ngay: f(n('01 TCD', 'K')), ct_luot: f(n('01 TCD', 'L')), ct_nguoi: f(n('01 TCD', 'M')), ct_vu: f(n('01 TCD', 'N')),
    uq_ngay: f(n('01 TCD', 'Q')), uq_luot: f(n('01 TCD', 'R')), uq_nguoi: f(n('01 TCD', 'S')), uq_vu: f(n('01 TCD', 'T')),
    don_tong: f(n('02 XLD', 'B')), don_truoc: f(n('02 XLD', 'C')), don_moi: f(n('02 XLD', 'D')), ss_don: ss('02 XLD', 'D', 'đơn'), don_da_xl: f(n('02 XLD', 'E')), don_du_dk: f(n('02 XLD', 'F')),
    don_tq: f(n('02 XLD', 'G')), vu_tq: f(n('02 XLD', 'H')), kn_lan1: f(n('02 XLD', 'J')), kn_lan2: f(n('02 XLD', 'K')), kn_dat: f(n('02 XLD', 'L')), kn_cs: f(n('02 XLD', 'M')), kn_khac: f(n('02 XLD', 'N')),
    tc_lan1: f(n('02 XLD', 'P')), tc_tiep: f(n('02 XLD', 'Q')), pa_don: f(n('02 XLD', 'V')), pa_cs: f(n('02 XLD', 'W')), pa_dat: f(n('02 XLD', 'X')), pa_khac: f(n('02 XLD', 'Y')),
    pa_phai: f(n('02 XLD', 'Z')), pa_da: f(n('02 XLD', 'AA')), pa_dang: f(n('02 XLD', 'AB')), ngoai_tq: f(n('02 XLD', 'AC')), huong_dan: f(n('02 XLD', 'AD')), chuyen: f(n('02 XLD', 'AE')),
    gkn_phai: f(n('03 GQKN', 'B')), gkn_truoc: f(n('03 GQKN', 'C')), gkn_moi: f(n('03 GQKN', 'D')), gkn_vu: f(n('03 GQKN', 'E')), gkn_xem: f(n('03 GQKN', 'F')), gkn_tl: f(n('03 GQKN', 'G')), gkn_ktl: f(n('03 GQKN', 'H')), gkn_rut: f(n('03 GQKN', 'I')), gkn_qd: f(n('03 GQKN', 'J')),
    gtc_phai: f(n('04 GQTC', 'B')), gtc_truoc: f(n('04 GQTC', 'C')), gtc_moi: f(n('04 GQTC', 'D')), gtc_vu: f(n('04 GQTC', 'E')), gtc_xem: f(n('04 GQTC', 'F')), gtc_tl: f(n('04 GQTC', 'G')), gtc_ktl: f(n('04 GQTC', 'H')), gtc_rut: f(n('04 GQTC', 'I')), gtc_kl: f(n('04 GQTC', 'J')),
    qd_phai: f(n('05 KQTH', 'B')), qd_xong: f(n('05 KQTH', 'E')), qd_con: f(n('05 KQTH', 'B') - n('05 KQTH', 'E')), kl_phai: f(n('05 KQTH', 'S')), kl_xong: f(n('05 KQTH', 'V')), kl_con: f(n('05 KQTH', 'S') - n('05 KQTH', 'V')),
    vb_moi: f(n('06 QLKNTC', 'B')), lop: f(n('06 QLKNTC', 'E')), nguoi_hoc: f(n('06 QLKNTC', 'F')),
  };
  for (const [k, phai, xong] of [['qd_con', o.qd_phai, o.qd_xong], ['kl_con', o.kl_phai, o.kl_xong]]) if (phai === '' || xong === '') o[k] = '';
  return { du_lieu: o, chua_nhap: [...trong_o], so_sanh_voi: nhan || 'không có (thêm --bieu-truoc là biểu năm trước)', kiem_cheo: kiem(file, ky) };
}

if (require.main === module) {
  const t = so.thamSo(process.argv.slice(2)), lenh = t._[0];
  const in_ = (o) => console.log(JSON.stringify(o, null, 2));
  const ghi = (o) => { if (t.ra) { if (fs.existsSync(t.ra) && !t.ghi_de) dung(`${t.ra} đã có (cán bộ có thể đã sửa số) — thêm --ghi-de nếu làm lại.`); fs.writeFileSync(t.ra, JSON.stringify(o, null, 2) + '\n'); } };
  try {
    if (lenh === 'so-lieu') { if (!t.bieu) dung('Cần --bieu.'); const r = soLieu(t.bieu, { tu: t.tu, den: t.den, goc: t.goc }); ghi(r); in_(r); }
    else if (['dien', 'kiem', 'loi-van'].includes(lenh)) {
      if (!t.bieu_mau || !fs.existsSync(t.bieu_mau)) dung('Cần --bieu-mau là file biểu báo cáo đã có.');
      if (!t.ky && lenh !== 'dien') dung('Cần --ky, ví dụ "Tháng 12".');
      if (lenh === 'dien') in_(dien(t.bieu_mau, { ky: t.ky || '', du: docSoLieu(t.so_lieu), ra: t.ra }));
      else if (lenh === 'kiem') in_(kiem(t.bieu_mau, t.ky));
      else { const r = loiVan(t.bieu_mau, { ky: t.ky, tu: t.tu, den: t.den, bieuTruoc: t.bieu_truoc }); ghi(r.du_lieu); in_(r); }
    } else dung('Lệnh: so-lieu | dien | kiem | loi-van (xem đầu file).');
  } catch (e) { if (!(e instanceof so.LoiDung)) throw e; console.error('❌ ' + e.message); process.exit(2); }
}
module.exports = { soLieu, dien, kiem, loiVan, LUAT };
