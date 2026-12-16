#!/usr/bin/env node
/**
 * so_don.js — đọc, lọc, đếm và thêm dòng vào BIỂU THEO DÕI TIẾP NHẬN, PHÂN LOẠI, XỬ LÝ ĐƠN THƯ (file .xlsx cán
 * bộ đang dùng, mỗi tháng một sheet, thêm sheet KNTC). Chỉ lệnh `them` ghi file; các lệnh khác chỉ đọc.
 *
 *   node so_don.js doc   --bieu <xlsx> [--ra <don.json>]
 *        Tóm tắt từng sheet (số đơn, theo loại, chưa xong) — không in tên. --ra ghi toàn bộ đơn ra JSON.
 *   node so_don.js loc   --bieu <xlsx> [--sheet "Tháng 12"] [--hom-nay YYYY-MM-DD] [--sap 7] [--don-vi "<chữ>"]
 *        Đơn chưa xong ở sheet tháng mới nhất, chia theo đơn vị: quá hạn, sắp hạn (≤ --sap ngày), còn hạn, không rõ hạn.
 *   node so_don.js dem   --bieu <xlsx> --tu YYYY-MM-DD --den YYYY-MM-DD
 *        Đơn có ngày nhận trong kỳ (gộp các sheet tháng, bỏ trùng vì đơn chưa xong được chép sang tháng sau).
 *   node so_don.js trung --bieu <xlsx> (--ten "<họ tên>" [--dia-chi "<địa chỉ>"] | --don <don.json>)
 *        Các đơn cũ cùng người (sheet tháng và KNTC).
 *   node so_don.js them  --bieu <xlsx> --don <don.json> [--sheet "Tháng 12"] [--van-them]
 *        Thêm đơn đã chốt (da_chot) vào dòng trống đầu tiên của phần "đơn phát sinh" ở sheet tháng.
 *        Trước khi ghi: từ chối nếu Excel đang mở file, chép bản sao "<tên> (sao lưu <giờ>).xlsx" cạnh file.
 *        Không chèn dòng: hết dòng trống đã định dạng thì dừng, bảo cán bộ chèn thêm trong Excel.
 *   node so_don.js cau-hinh --goc <gốc> [--bieu <xlsx> [--xac-nhan]]
 *        Nhớ giữa các phiên, trong "<gốc>/Tiếp dân/cau_hinh.json": đường dẫn biểu, và (--xac-nhan, chỉ chạy sau
 *        khi cán bộ nói số đếm đúng) số đơn từng sheet lúc xác nhận. Không --bieu: chỉ đọc. Đổi biểu thì xoá xác nhận cũ.
 *
 * Cột nhận theo chữ ở dòng tiêu đề, không theo vị trí (STT, Tên công dân, Loại đơn, Giao phòng ban, Văn bản giao,
 * Ngày VB giao, Thời gian hoàn thành, Ghi chú (Ngày nhận đơn), Đã/Chưa giải quyết…). Ô gộp (một người nhiều đơn)
 * lấy giá trị ô đầu. Ngày là chữ "d/m/yyyy" hoặc số ngày của Excel; ô nhiều ngày: ngày nhận lấy ngày đầu, hạn lấy
 * ngày cuối (lần gia hạn sau cùng).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const L = require('./docx_lib.js');

class LoiDung extends Error {}
const dung = (m) => { throw new LoiDung(m); };

/* ------------------------------------------------------------------ chữ, ngày ---- */

const boThoat = (s) => s.replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const thoat = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const sach = (s) => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
const boDau = (s) => sach(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const chuThuong = (s) => boDau(s).replace(/\([^)]*\)/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

const iso = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
const tuSoExcel = (n) => iso(new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000));
/** Mọi ngày trong một ô, theo thứ tự xuất hiện, dạng YYYY-MM-DD. */
function cacNgay(v) {
  if (typeof v === 'number') return v > 20000 && v < 80000 ? [tuSoExcel(v)] : [];
  const ra = [];
  for (const m of String(v ?? '').matchAll(/(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{4})|(?<!\d)([2-7]\d{4})(?!\d)/g)) {
    if (m[4]) { ra.push(tuSoExcel(+m[4])); continue; }
    const d = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
    if (d.getUTCDate() === +m[1] && d.getUTCMonth() === +m[2] - 1) ra.push(iso(d));
  }
  return ra;
}
const ddmmyyyy = (s) => { const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; };
const cachNgay = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const homNay = () => iso(new Date(Date.now() - new Date().getTimezoneOffset() * 60000));

/* ------------------------------------------------------------------ đọc xlsx ---- */

const soCot = (c) => [...c].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
const chuCot = (n) => { let s = ''; for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };

function moBieu(file) {
  if (!fs.existsSync(file)) dung(`Không thấy file ${file}`);
  const cacMuc = L.docZip(file);
  const lay = (ten) => { const x = L.layNoiDung(cacMuc, ten); return x == null ? '' : String(x); };
  const ss = [...lay('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    boThoat(m[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').replace(/<[^>]+>/g, '')));
  const wb = lay('xl/workbook.xml');
  const rels = lay('xl/_rels/workbook.xml.rels');
  const sheets = [...wb.matchAll(/<sheet\b([^>]*?)\/?>/g)].map((m, chiSo) => {
    const ten = boThoat((m[1].match(/\bname="([^"]*)"/) || [])[1] || '');
    const rid = (m[1].match(/\br:id="([^"]*)"/) || [])[1];
    const rel = [...rels.matchAll(/<Relationship\b([^>]*?)\/?>/g)].map((r) => r[1]).find((r) => r.includes(`Id="${rid}"`)) || '';
    const dich = (rel.match(/Target="([^"]*)"/) || [])[1] || '';
    const muc = dich.startsWith('/') ? dich.slice(1) : `xl/${dich}`;
    return { ten: ten.normalize('NFC'), chiSo, muc, xml: lay(muc) };
  });
  return { file, cacMuc, ss, wb, sheets };
}

/** Ô của một sheet: Map "r" → Map(cột số → giá trị), đã điền ô gộp. */
function docO(sheet, ss) {
  const dong = new Map();
  for (const r of sheet.xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const rn = +(r[1].match(/\br="(\d+)"/) || [])[1];
    const o = new Map();
    for (const c of (r[2] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = (c[1].match(/\br="([A-Z]+)\d+"/) || [])[1];
      const t = (c[1].match(/\bt="(\w+)"/) || [])[1] || 'n';
      const ben = c[2] || '';
      const v = (ben.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
      let gt;
      if (t === 's' && v !== undefined) gt = ss[+v];
      else if (t === 'inlineStr') gt = boThoat(ben.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').replace(/<[^>]+>/g, ''));
      else if (v !== undefined) gt = t === 'n' ? Number(v) : boThoat(v);
      if (gt !== undefined && gt !== '' && ref) o.set(soCot(ref), typeof gt === 'string' ? gt.normalize('NFC') : gt);
    }
    dong.set(rn, o);
  }
  for (const m of sheet.xml.matchAll(/<mergeCell\b[^>]*?ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g)) {
    const [c1, r1, c2, r2] = [soCot(m[1]), +m[2], soCot(m[3]), +m[4]];
    const goc = dong.get(r1)?.get(c1);
    if (goc === undefined) continue;
    // Vùng dữ liệu: chỉ lấp ô gộp dọc (một người nhiều đơn). Gộp ngang ở đó là dòng tổng ("chuyển sang", "phát sinh").
    if (r1 > 12 && c2 > c1) continue;
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) {
      if (r === r1 && c === c1) continue;
      if (!dong.has(r)) dong.set(r, new Map());
      if (!dong.get(r).has(c)) dong.get(r).set(c, goc);
    }
  }
  return dong;
}

// Thứ tự quan trọng: tiêu đề con cụ thể trước, tiêu đề cha (gộp sang nhiều cột) sau.
const TIEU_DE = [
  ['ngay_nhan', /ngay nhan don/], ['ngay_vb_giao', /ngay vb giao|ngay thang cong van/], ['han', /thoi (gian|han) hoan th/],
  ['vb_giao', /van ban giao|vb chi dao/], ['don_vi', /giao phong ban/], ['khong_thu_ly', /khong thu ly/],
  ['qd_thu_ly', /quyet dinh thu ly/], ['ket_luan', /ket luan giai quyet/], ['ket_qua', /ket qua giai quyet/],
  ['chua_xong', /chua giai quyet|chua xong/], ['da_xong', /da giai quyet|\bxong\b/], ['qua_han', /qua han/],
  ['trong_han', /trong han/], ['stt', /^(so )?tt\b|^stt\b/], ['ten', /ten cong dan/], ['dia_chi', /dia chi/],
  ['noi_dung', /noi dung don/], ['loai', /loai don/], ['linh_vuc', /linh vuc/], ['nguon', /nguon don/],
];

/** Tìm dòng tiêu đề và gán cột. null nếu sheet không phải biểu theo dõi đơn. */
function tieuDe(dong, sheet) {
  let hd = null;
  for (const [rn, o] of dong) if (rn <= 12 && [...o.values()].some((v) => /ten cong dan/.test(boDau(v)))) { hd = rn; break; }
  if (hd === null) return null;
  let het = hd;
  for (const m of sheet.xml.matchAll(/<mergeCell\b[^>]*?ref="[A-Z]+(\d+):[A-Z]+(\d+)"/g)) if (+m[1] === hd) het = Math.max(het, +m[2]);
  const chu = new Map();
  for (let r = hd; r <= het; r++) for (const [c, v] of dong.get(r) || []) if (typeof v === 'string') chu.set(c, `${chu.get(c) || ''} ${boDau(v)}`.trim());
  const cot = {};
  for (const [c, s] of [...chu].sort((a, b) => a[0] - b[0])) {
    const k = TIEU_DE.find(([ma, re]) => cot[ma] === undefined && re.test(s));
    if (k) cot[k[0]] = c;
  }
  if (cot.ten === undefined || (cot.noi_dung === undefined && cot.loai === undefined)) return null;
  const tieuDeSheet = sach(dong.get(1)?.get(1) || '');
  const thang = +((boDau(tieuDeSheet).match(/thang\s*(\d{1,2})\b/) || sheet.ten.match(/(\d{1,2})\s*$/) || [])[1] || 0);
  return { hd, het, cot, thang, kntc: cot.loai === undefined };
}

const LOAI = { kn: 'KN', 'khieu nai': 'KN', tc: 'TC', 'to cao': 'TC', knpa: 'KNPA', 'kien nghi phan anh': 'KNPA', 'kien nghi, phan anh': 'KNPA' };
const chuanLoai = (v) => LOAI[boDau(v).replace(/[^a-z ,]/g, '').trim()] || sach(v);

/** Các đơn trong một sheet (sheet tháng, biểu kèm đôn đốc, KNTC). */
function cacDon(sheet, ss) {
  const dong = docO(sheet, ss);
  const td = tieuDe(dong, sheet);
  if (!td) return null;
  const { cot } = td;
  const ra = [];
  let phatSinh = false, nhom = '';
  for (const rn of [...dong.keys()].sort((a, b) => a - b)) {
    if (rn <= td.het) continue;
    const o = dong.get(rn);
    const g = (k) => (cot[k] === undefined ? undefined : o.get(cot[k]));
    const a = sach(o.get(1) ?? ''), b = sach(o.get(2) ?? '');
    if (/^[IVX]+$/.test(a) || (!/^\d+$/.test(a) && /chuyen sang|phat sinh/.test(boDau(b)))) {
      if (/phat sinh/.test(boDau(b))) phatSinh = true;
      if (/^[IVX]+$/.test(a)) nhom = /to cao/.test(boDau(b)) ? 'TC' : /khieu nai/.test(boDau(b)) ? 'KN' : sach(b);
      continue;
    }
    const noiDung = sach(g('noi_dung') ?? ''), loai = g('loai');
    if (!noiDung && loai === undefined && !sach(g('ten') ?? '')) continue;
    const ngayNhan = cacNgay(g('ngay_nhan')), han = cacNgay(g('han'));
    const so = (k) => { const v = Number(g(k)); return Number.isFinite(v) && g(k) !== undefined ? v : null; };
    const [xong, chua] = [so('da_xong'), so('chua_xong')];
    ra.push({
      sheet: sheet.ten, dong: rn, stt: g('stt') ?? null, ten: sach(g('ten') ?? ''), dia_chi: sach(g('dia_chi') ?? ''),
      noi_dung: noiDung, loai: loai !== undefined ? chuanLoai(loai) : nhom, linh_vuc: sach(g('linh_vuc') ?? ''),
      nguon: sach(g('nguon') ?? ''), don_vi: sach(g('don_vi') ?? ''), vb_giao: sach(g('vb_giao') ?? ''),
      ngay_vb_giao: cacNgay(g('ngay_vb_giao'))[0] || null, ngay_nhan: ngayNhan[0] || null, ngay_nhan_goc: sach(g('ngay_nhan') ?? ''),
      han: han[han.length - 1] || null, han_goc: sach(g('han') ?? ''), ket_qua: sach(g('ket_qua') ?? g('ket_luan') ?? ''),
      da_xong: chua >= 1 ? false : xong >= 1 ? true : chua === 0 && xong !== 0 ? true : null,
      phat_sinh: phatSinh,
    });
  }
  return { ...td, don: ra };
}

/** Mọi sheet là biểu theo dõi đơn. Bỏ sheet "Nháp". */
function docBieu(file) {
  const b = moBieu(file);
  const ra = [];
  for (const s of b.sheets) {
    if (/^nhap$/.test(boDau(s.ten))) continue;
    const d = cacDon(s, b.ss);
    if (d) ra.push({ ...d, sheet: s });
  }
  return { b, sheets: ra };
}

const laSheetThang = (s) => !s.kntc && s.thang > 0 && !/chung/.test(boDau(s.sheet.ten));
function sheetThang(sheets, ten) {
  if (ten) return sheets.find((s) => s.sheet.ten === sach(ten)) || dung(`Không có sheet "${ten}" (hoặc sheet đó không phải biểu theo dõi đơn).`);
  const thang = sheets.filter(laSheetThang);
  if (!thang.length) dung('Không thấy sheet tháng nào (dòng tiêu đề có "Tên công dân", "Loại đơn").');
  return thang.reduce((a, s) => (s.thang >= a.thang ? s : a));
}

const khoaDon = (d) => `${chuThuong(d.ten)}|${d.ngay_nhan || d.ngay_nhan_goc}|${chuThuong(d.noi_dung).slice(0, 60)}`;
/** Đơn của các sheet tháng (và KNTC nếu muốn), bỏ bản chép sang tháng sau: giữ bản ở sheet tháng mới nhất. */
function gopDon(sheets, { kntc = false } = {}) {
  const m = new Map();
  for (const s of [...sheets].sort((a, b) => a.thang - b.thang)) {
    if (!laSheetThang(s) && !(kntc && s.kntc)) continue;
    for (const d of s.don) m.set(s.kntc ? `kntc|${khoaDon(d)}` : khoaDon(d), d);
  }
  return [...m.values()];
}

/** "VP HĐND và UBND" = "Văn phòng HĐND&UBND": cùng khoá khi gom theo đơn vị. */
const khoaDonVi = (v) => chuThuong(v).replace(/\bvp\b/g, 'van phong').replace(/\bva\b/g, ' ').replace(/\s+/g, ' ').trim();
const dem1 = (ds, k) => ds.reduce((o, d) => { const v = d[k] || '(trống)'; o[v] = (o[v] || 0) + 1; return o; }, {});

/* ------------------------------------------------------------------ lệnh đọc ---- */

function doc(file) {
  const { sheets } = docBieu(file);
  return sheets.map((s) => ({
    sheet: s.sheet.ten, loai_sheet: s.kntc ? 'KNTC' : laSheetThang(s) ? `tháng ${s.thang}` : 'khác',
    so_don: s.don.length, phat_sinh: s.don.filter((d) => d.phat_sinh).length, theo_loai: dem1(s.don, 'loai'),
    chua_xong: s.don.filter((d) => d.da_xong === false).length, khong_ro_xong: s.don.filter((d) => d.da_xong === null).length,
    khong_ro_ngay_nhan: s.don.filter((d) => !d.ngay_nhan).length,
  }));
}

function loc(file, { sheet, homNay: hn = homNay(), sap = 7, donVi } = {}) {
  const s = sheetThang(docBieu(file).sheets, sheet);
  const ra = { sheet: s.sheet.ten, hom_nay: hn, sap_han_trong: sap, theo_don_vi: {} };
  const nhomDV = {};
  for (const d of s.don) {
    if (d.da_xong === true) continue;
    if (donVi && !khoaDonVi(d.don_vi).includes(khoaDonVi(donVi))) continue;
    const con = d.han ? cachNgay(hn, d.han) : null;
    const nhom = con === null ? 'khong_ro_han' : con < 0 ? 'qua_han' : con <= sap ? 'sap_han' : 'con_han';
    const k = khoaDonVi(d.don_vi) || '(chưa giao)';
    const dv = (nhomDV[k] ||= (ra.theo_don_vi[d.don_vi || '(chưa giao)'] = { qua_han: [], sap_han: [], con_han: [], khong_ro_han: [] }));
    dv[nhom].push({ dong: d.dong, ten: d.ten, loai: d.loai, vb_giao: d.vb_giao, han: d.han, con_ngay: con, ngay_nhan: d.ngay_nhan });
  }
  ra.tong = Object.fromEntries(['qua_han', 'sap_han', 'con_han', 'khong_ro_han'].map((k) =>
    [k, Object.values(ra.theo_don_vi).reduce((n, v) => n + v[k].length, 0)]));
  return ra;
}

function dem(file, { tu, den }) {
  if (!/^\d{4}-\d\d-\d\d$/.test(tu || '') || !/^\d{4}-\d\d-\d\d$/.test(den || '')) dung('Cần --tu và --den dạng YYYY-MM-DD');
  const tat = gopDon(docBieu(file).sheets);
  const trong = tat.filter((d) => d.ngay_nhan && d.ngay_nhan >= tu && d.ngay_nhan <= den);
  return {
    ky: { tu, den }, tong_don_nhan: trong.length, theo_loai: dem1(trong, 'loai'), theo_linh_vuc: dem1(trong, 'linh_vuc'),
    theo_nguon: dem1(trong, 'nguon'), theo_don_vi: demDonVi(trong),
    khong_thuoc_tham_quyen_uoc: trong.filter((d) => /khong thuoc tham quyen|chuyen don/.test(boDau(`${d.ket_qua} ${d.don_vi}`))).length,
    khong_ro_ngay_nhan: tat.filter((d) => !d.ngay_nhan).length,
    // shortcut: lượt tiếp, số người được tiếp nằm ở sheet "Tổng hợp đơn" — đọc khi làm bao-cao-tcd.
    chua_dem: ['lượt tiếp, số người được tiếp', 'đủ / không đủ điều kiện xử lý', 'thuộc thẩm quyền (cột ước chỉ dò chữ "không thuộc thẩm quyền", "chuyển đơn")'],
  };
}

function demDonVi(ds) {
  const ten = {}, ra = {};
  for (const d of ds) { const k = khoaDonVi(d.don_vi); ten[k] ||= d.don_vi || '(trống)'; ra[ten[k]] = (ra[ten[k]] || 0) + 1; }
  return ra;
}

function trung(file, { ten, diaChi }) {
  if (!sach(ten)) dung('Cần --ten hoặc --don có nguoi_gui.ho_ten');
  const k = chuThuong(ten);
  const ds = gopDon(docBieu(file).sheets, { kntc: true }).filter((d) => chuThuong(d.ten) === k);
  const dc = chuThuong(diaChi || '');
  return ds.map((d) => ({ sheet: d.sheet, dong: d.dong, ten: d.ten, dia_chi: d.dia_chi, cung_dia_chi: dc ? chuThuong(d.dia_chi).includes(dc) || dc.includes(chuThuong(d.dia_chi)) : null,
    ngay_nhan: d.ngay_nhan, loai: d.loai, noi_dung: d.noi_dung.slice(0, 160), don_vi: d.don_vi, da_xong: d.da_xong }));
}

/* ------------------------------------------------------------------ lệnh ghi ---- */

const MA_LOAI = { khieu_nai: 'KN', to_cao: 'TC', kien_nghi_phan_anh: 'KNPA' };

/** don.json → giá trị từng cột (theo tên cột), đúng cách ghi của biểu. */
function giaTriDong(don, nhanLinhVuc = {}) {
  const dx = don.de_xuat || {}, ng = don.nguoi_gui || {}, gi = don.giao || {};
  const ngay = (v) => { const n = cacNgay(/^\d{4}-\d\d-\d\d$/.test(v || '') ? ddmmyyyy(v) : v)[0]; return n ? ddmmyyyy(n) : sach(v); };
  return {
    ten: sach(ng.ho_ten), dia_chi: sach(ng.dia_chi), noi_dung: String(don.tom_tat || '').normalize('NFC').trim(),
    loai: MA_LOAI[dx.loai] || sach(dx.loai), linh_vuc: nhanLinhVuc[dx.linh_vuc] || sach(dx.linh_vuc), nguon: sach(don.nguon),
    don_vi: sach(dx.don_vi), vb_giao: sach(gi.so_van_ban), ngay_vb_giao: gi.ngay ? ngay(gi.ngay) : '', han: gi.han ? ngay(gi.han) : '',
    ngay_nhan: ngay(don.ngay_nhan), da_xong: 0, chua_xong: 1, trong_han: 1, qua_han: 0,
  };
}

function oMoi(ref, s, v) {
  const st = s ? ` s="${s}"` : '';
  if (typeof v === 'number') return `<c r="${ref}"${st}><v>${v}</v></c>`;
  if (v === '' || v == null) return `<c r="${ref}"${st}/>`;
  return `<c r="${ref}"${st} t="inlineStr"><is><t xml:space="preserve">${thoat(v)}</t></is></c>`;
}

/** Excel đang mở file thì có file khoá "~$…" cạnh file, hoặc file không mở để ghi được. */
function dangMo(file) {
  const dir = path.dirname(file), ten = path.basename(file);
  if (fs.readdirSync(dir).some((f) => f.startsWith('~$') && f.length > 4 && ten.endsWith(f.slice(2)))) return true;
  try { fs.closeSync(fs.openSync(file, 'r+')); return false; } catch (e) { if (['EBUSY', 'EPERM', 'EACCES'].includes(e.code)) return true; throw e; }
}

function them(file, { don: fileDon, sheet: tenSheet, vanThem = false, bayGio = new Date(), nhanLinhVuc } = {}) {
  const don = JSON.parse(fs.readFileSync(fileDon, 'utf8'));
  if (!don.da_chot) dung('don.json chưa có da_chot (cán bộ chốt phân loại) — không ghi vào biểu.');
  if (dangMo(file)) dung('Excel đang mở biểu theo dõi — đóng file rồi chạy lại.');
  const { b, sheets } = docBieu(file);
  const s = sheetThang(sheets, tenSheet);
  const gt = giaTriDong(don, nhanLinhVuc || docNhanLinhVuc());
  if (!gt.ten || !gt.noi_dung || !gt.loai) dung('don.json thiếu nguoi_gui.ho_ten, tom_tat hoặc de_xuat.loai.');
  if (!['KN', 'TC', 'KNPA'].includes(gt.loai)) dung(`de_xuat.loai "${gt.loai}" không phải khieu_nai, to_cao, kien_nghi_phan_anh.`);
  const thangNhan = +(cacNgay(gt.ngay_nhan)[0] || '').slice(5, 7);
  if (!tenSheet && thangNhan && thangNhan !== s.thang) dung(`Đơn nhận tháng ${thangNhan} nhưng sheet mới nhất là "${s.sheet.ten}" (tháng ${s.thang}). Tạo sheet tháng mới trong Excel, hoặc chỉ rõ --sheet.`);
  if (!vanThem) {
    const cu = trung(file, { ten: gt.ten }).filter((d) => d.ngay_nhan && d.ngay_nhan === cacNgay(gt.ngay_nhan)[0]);
    if (cu.length) dung(`Đã có đơn cùng người, cùng ngày nhận (${cu.map((d) => `${d.sheet} dòng ${d.dong}`).join(', ')}). Xem lại; đúng là đơn khác thì thêm --van-them.`);
  }

  // Dòng đích: dòng ngay sau đơn cuối cùng; phải có sẵn và trống từ cột A tới cột cuối của biểu.
  const dong = docO(s.sheet, b.ss);
  const cotCuoi = Math.max(...Object.values(s.cot));
  const cuoi = Math.max(s.het, ...s.don.map((d) => d.dong), ...[...dong].filter(([, o]) => /phat sinh/.test(boDau(o.get(2) || ''))).map(([r]) => r));
  const r = cuoi + 1;
  const xml = s.sheet.xml;
  const reDong = new RegExp(`<row\\b[^>]*?\\br="${r}"[^>]*?(?:/>|>[\\s\\S]*?</row>)`);
  const cuDong = (xml.match(reDong) || [])[0];
  const trongTron = cuDong && ![...cuDong.matchAll(/<c\b[^>]*?\br="([A-Z]+)\d+"[^>]*?>([\s\S]*?)<\/c>/g)]
    .some((c) => soCot(c[1]) <= cotCuoi && /<v>|<is>|<f[\s>]/.test(c[2]));
  if (!trongTron) dung(`Sheet "${s.sheet.ten}" hết dòng trống đã định dạng sau dòng ${cuoi}. Chèn thêm dòng trong Excel (trong vùng tổng cộng) rồi chạy lại.`);
  if (/\bhidden="1"/.test(cuDong.match(/<row\b[^>]*>/)[0])) dung(`Dòng ${r} đang bị ẩn (lọc) — bỏ lọc trong Excel rồi chạy lại.`);

  const sttTruoc = s.don.filter((d) => d.phat_sinh === s.don.some((x) => x.phat_sinh)).map((d) => Number(d.stt)).filter(Number.isFinite);
  const stt = (sttTruoc.length ? Math.max(...sttTruoc) : 0) + 1;
  const moTa = { stt, ...gt };
  // Ô cũ (giữ kiểu định dạng s=…), thay ô của các cột biểu có, xếp lại theo cột.
  const oCu = new Map([...cuDong.matchAll(/<c\b([^>]*?)(?:\/>|>[\s\S]*?<\/c>)/g)].map((c) => [soCot(c[1].match(/\br="([A-Z]+)/)[1]), c[0]]));
  const sCot = (n) => ((oCu.get(n) || '').match(/\bs="(\d+)"/) || [])[1];
  for (const [ma, c] of Object.entries(s.cot)) if (ma in moTa) oCu.set(c, oMoi(`${chuCot(c)}${r}`, sCot(c), moTa[ma]));
  const moDong = cuDong.match(/<row\b[^>]*?(?=\/?>)/)[0];
  const dongMoi = `${moDong}>${[...oCu].sort((a, b2) => a[0] - b2[0]).map(([, v]) => v).join('')}</row>`;
  let xmlMoi = xml.replace(reDong, dongMoi);
  // Bộ lọc và vùng _FilterDatabase phải phủ dòng mới.
  xmlMoi = xmlMoi.replace(/(<autoFilter\b[^>]*?ref="[A-Z]+\d+:[A-Z]+)(\d+)"/, (m, a, n) => (+n < r ? `${a}${r}"` : m));
  const wbMoi = b.wb
    .replace(new RegExp(`(<definedName\\b[^>]*?name="_xlnm\\._FilterDatabase"[^>]*?localSheetId="${s.sheet.chiSo}"[^>]*>[^<]*?\\$?)(\\d+)(</definedName>)`),
      (m, a, n, c) => (+n < r ? `${a}${r}${c}` : m))
    // Tổng cộng (SUM) là công thức: bảo Excel tính lại khi mở.
    .replace(/<calcPr\b(?![^>]*fullCalcOnLoad)([^>]*?)\/>/, '<calcPr$1 fullCalcOnLoad="1"/>');

  const mocGio = iso(bayGio).replace(/-/g, '') + '-' + bayGio.toTimeString().slice(0, 8).replace(/:/g, '');
  const saoLuu = path.join(path.dirname(file), `${path.basename(file, '.xlsx')} (sao lưu ${mocGio}).xlsx`);
  fs.copyFileSync(file, saoLuu, fs.constants.COPYFILE_EXCL);
  const tam = `${file}.dang-ghi`;
  try {
    L.ghiZip(tam, b.cacMuc, { [s.sheet.muc]: xmlMoi, 'xl/workbook.xml': wbMoi });
    // Tự soát: đọc lại, dòng mới phải đúng đơn này, số đơn các sheet khác không đổi.
    const kiem = docBieu(tam).sheets;
    const sMoi = kiem.find((x) => x.sheet.ten === s.sheet.ten);
    const dMoi = sMoi && sMoi.don.find((d) => d.dong === r);
    if (!dMoi || dMoi.ten !== gt.ten || sMoi.don.length !== s.don.length + 1) throw new Error('đọc lại không thấy dòng vừa ghi');
    for (const x of sheets) if (x !== s && kiem.find((y) => y.sheet.ten === x.sheet.ten)?.don.length !== x.don.length) throw new Error(`sheet "${x.sheet.ten}" bị đổi`);
    fs.renameSync(tam, file);
  } catch (e) {
    if (fs.existsSync(tam)) fs.unlinkSync(tam);
    dung(`Không ghi được (${e.message}). Biểu giữ nguyên; bản sao: ${saoLuu}`);
  }
  return { sheet: s.sheet.ten, dong: r, stt, sao_luu: saoLuu, canh_bao: canhBaoTong(xmlMoi, s, r) };
}

/** Dòng mới có nằm trong công thức SUM của cột "chưa giải quyết" không. */
function canhBaoTong(xml, s, r) {
  const c = s.cot.chua_xong ?? s.cot.da_xong;
  if (c === undefined) return [];
  const cot = chuCot(c);
  const vung = [...xml.matchAll(new RegExp(`<f>[^<]*?SUM\\(${cot}(\\d+):${cot}(\\d+)\\)`, 'g'))].map((m) => [+m[1], +m[2]]);
  if (vung.some(([a, b]) => a <= r && r <= b)) return [];
  return [`Dòng ${r} không nằm trong công thức tổng (SUM) của cột ${cot}: sửa vùng tổng trong Excel cho đúng.`];
}

function docNhanLinhVuc() {
  const f = path.join(__dirname, '../assets/linh_vuc_don_vi.json');
  if (!fs.existsSync(f)) return {};
  return Object.fromEntries(JSON.parse(fs.readFileSync(f, 'utf8')).linh_vuc.filter((l) => l.nhan_bieu).map((l) => [l.ma, l.nhan_bieu]));
}

/* ------------------------------------------------------------------------- CLI ---- */

function thamSo(argv) {
  const t = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const k = argv[i].slice(2).replace(/-/g, '_');
      if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) t[k] = argv[++i]; else t[k] = true;
    } else t._.push(argv[i]);
  }
  return t;
}

if (require.main === module) {
  const t = thamSo(process.argv.slice(2));
  const lenh = t._[0];
  const in_ = (o) => console.log(JSON.stringify(o, null, 2));
  try {
    if (lenh === 'cau-hinh') { in_(cauHinh(t.goc, { bieu: t.bieu, xacNhan: !!t.xac_nhan })); process.exit(0); }
    if (!t.bieu) dung('Cần --bieu "<biểu theo dõi>.xlsx"');
    if (lenh === 'doc') {
      if (t.ra) {
        const tat = docBieu(t.bieu).sheets.flatMap((s) => s.don);
        fs.writeFileSync(t.ra, JSON.stringify(tat, null, 2) + '\n');
      }
      in_(doc(t.bieu));
    } else if (lenh === 'loc') in_(loc(t.bieu, { sheet: t.sheet, homNay: t.hom_nay, sap: t.sap ? +t.sap : 7, donVi: t.don_vi }));
    else if (lenh === 'dem') in_(dem(t.bieu, { tu: t.tu, den: t.den }));
    else if (lenh === 'trung') {
      const d = t.don ? JSON.parse(fs.readFileSync(t.don, 'utf8')) : null;
      in_(trung(t.bieu, { ten: t.ten || d?.nguoi_gui?.ho_ten, diaChi: t.dia_chi || d?.nguoi_gui?.dia_chi }));
    } else if (lenh === 'them') {
      if (!t.don) dung('Cần --don "<don.json>"');
      in_(them(t.bieu, { don: t.don, sheet: t.sheet, vanThem: !!t.van_them }));
    } else dung('Lệnh: doc | loc | dem | trung | them | cau-hinh (xem đầu file)');
  } catch (e) {
    if (e instanceof LoiDung) { console.error(e.message); process.exit(2); }
    throw e;
  }
}

/* --------------------------------------------------------------- cấu hình ---- */

function cauHinh(goc, { bieu, xacNhan = false } = {}) {
  if (!goc || !fs.existsSync(goc)) dung('Cần --goc là thư mục gốc đã có.');
  const f = path.join(goc, 'Tiếp dân', 'cau_hinh.json');
  const ch = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : { bieu: '', xac_nhan: null };
  if (bieu) {
    if (!fs.existsSync(bieu)) dung(`Không thấy biểu: ${bieu}`);
    const tuyet = path.resolve(bieu);
    if (tuyet !== ch.bieu) Object.assign(ch, { bieu: tuyet, xac_nhan: null });
    if (xacNhan) ch.xac_nhan = { ngay: homNay(), so_don: Object.fromEntries(doc(tuyet).map((x) => [x.sheet, x.so_don])) };
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, JSON.stringify(ch, null, 2) + '\n');
  } else if (xacNhan) dung('--xac-nhan cần --bieu.');
  return { file: f, ...ch, bieu_con: !!ch.bieu && fs.existsSync(ch.bieu) };
}

module.exports = { cauHinh, cacNgay, docBieu, doc, loc, dem, trung, them, giaTriDong, dangMo };
