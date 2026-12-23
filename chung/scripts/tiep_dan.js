#!/usr/bin/env node
/**
 * tiep_dan.js — sổ tiếp công dân của xã và số liệu Biểu 01/TCD. Dữ liệu ở "<gốc>/Tiếp dân/so_tiep_dan.json" (một chỗ duy nhất).
 *
 *   node tiep_dan.js them --goc <gốc> --file <luot.json> [--van-them]
 *        Ghi một hoặc nhiều lượt: { ngay, hinh_thuc: thuong_xuyen|thu_truong|uy_quyen, nguoi_tiep, ho_ten, dia_chi, cccd, so_nguoi,
 *        noi_dung, vu_viec, loai, co_quan_da_giai_quyet, huong_xu_ly: thu_ly|huong_dan|chuyen_don, theo_doi, ghi_chu }.
 *        vu_viec: tên ngắn giống nhau cho các lượt của cùng một vụ (trống = mỗi người một vụ). Ngày Chủ tịch trực mà không ai
 *        đến: { ngay, hinh_thuc: "thu_truong", khong_co_dan: true }.
 *   node tiep_dan.js dem  --goc <gốc> --tu YYYY-MM-DD --den YYYY-MM-DD      các cột 5–21 của Biểu 01/TCD (TT 06/2025/TT-TTCP)
 *   node tiep_dan.js in   --goc <gốc> --tu … --den … --ra "<sổ>.xlsx"       Sổ tiếp công dân (Mẫu 03/TCD, NĐ 154/2026)
 *   node tiep_dan.js lich --tu-thang YYYY-MM [--den-thang YYYY-MM] [--thu 5] [--lan 1,3] [--nguoi-tiep "<chức danh>"] [--gio "<giờ>"] [--ra lich.json]
 *        Ngày Chủ tịch tiếp định kỳ: thứ --thu (2–6) lần thứ --lan trong tháng; mặc định thứ Năm tuần thứ nhất và thứ ba.
 *        --ra: dữ liệu cho mẫu lich_tiep của van_ban.js.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { thamSo, LoiDung, boDau, ddmmyyyy, homNay, congNgay } = require('./so_don.js');
const { ghiBang } = require('./bang_xlsx.js');
const { gioiThieuLe } = require('./han_kntc.js');

const dung = (s) => { throw new LoiDung(s); };
const HINH_THUC = { thuong_xuyen: 'Thường xuyên', thu_truong: 'Chủ tịch tiếp', uy_quyen: 'Ủy quyền tiếp' };
const HUONG = { thu_ly: 'Thụ lý để giải quyết', huong_dan: 'Trả lại đơn và hướng dẫn', chuyen_don: 'Chuyển đơn đến cơ quan có thẩm quyền' };
const laNgay = (s) => /^\d{4}-\d\d-\d\d$/.test(s || '') && !Number.isNaN(Date.parse(s)) && new Date(Date.parse(s)).toISOString().slice(0, 10) === s;
const fSo = (goc) => { if (!goc || !fs.existsSync(goc)) dung('Cần --goc là thư mục gốc đã có.'); return path.join(goc, 'Tiếp dân', 'so_tiep_dan.json'); };
const docSo = (goc) => { const f = fSo(goc); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : []; };

function them(goc, luot, { vanThem = false } = {}) {
  const so = docSo(goc), moi = [].concat(luot), loi = [];
  moi.forEach((l, i) => {
    const n = `Lượt ${i + 1}: `;
    if (!laNgay(l.ngay)) loi.push(`${n}ngày phải dạng YYYY-MM-DD.`); else if (l.ngay > homNay()) loi.push(`${n}ngày ${ddmmyyyy(l.ngay)} chưa tới.`);
    if (!HINH_THUC[l.hinh_thuc]) loi.push(`${n}hinh_thuc phải là ${Object.keys(HINH_THUC).join(' | ')}.`);
    if (l.khong_co_dan) { if (l.hinh_thuc === 'thuong_xuyen') loi.push(`${n}khong_co_dan chỉ dùng cho ngày Chủ tịch tiếp.`); return; }
    if (!String(l.ho_ten || '').trim() || !String(l.noi_dung || '').trim()) loi.push(`${n}thiếu họ tên hoặc nội dung.`);
    if (l.so_nguoi !== undefined && !(Number.isInteger(l.so_nguoi) && l.so_nguoi > 0)) loi.push(`${n}so_nguoi phải là số nguyên dương.`);
    if (l.huong_xu_ly && !HUONG[l.huong_xu_ly]) loi.push(`${n}huong_xu_ly phải là ${Object.keys(HUONG).join(' | ')}.`);
    if (!vanThem && [...so, ...moi.slice(0, i)].some((c) => c.ngay === l.ngay && boDau(c.ho_ten) === boDau(l.ho_ten))) loi.push(`${n}người này đã có trong sổ ngày ${ddmmyyyy(l.ngay)}. Đúng là lượt khác thì thêm --van-them.`);
  });
  if (loi.length) dung(loi.join('\n'));
  const f = fSo(goc), tam = `${f}.tam`;
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tat = [...so, ...moi].sort((a, b) => (a.ngay < b.ngay ? -1 : a.ngay > b.ngay ? 1 : 0));
  fs.writeFileSync(tam, JSON.stringify(tat, null, 2) + '\n'); fs.renameSync(tam, f);
  return { file: f, da_them: moi.length, tong_trong_so: tat.length };
}

const trongKy = (so, tu, den) => { if (!laNgay(tu) || !laNgay(den) || tu > den) dung('Cần --tu và --den dạng YYYY-MM-DD, --tu trước --den.'); return so.filter((l) => l.ngay >= tu && l.ngay <= den); };
const khoaVu = (l) => boDau(l.vu_viec || `${l.ho_ten}|${l.noi_dung}`);

function dem(goc, { tu, den }) {
  const ds = trongKy(docSo(goc), tu, den);
  const nguoi = (l) => l.so_nguoi || 1;
  // Vụ đã được Thủ trưởng (hoặc người được ủy quyền) tiếp thì không tính lại ở tiếp thường xuyên (ghi chú của Biểu 01/TCD).
  const daDem = new Set(), cot = {};
  for (const [ht, dau] of [['thu_truong', 10], ['uy_quyen', 16], ['thuong_xuyen', 5]]) {
    const cua = ds.filter((l) => l.hinh_thuc === ht), co = cua.filter((l) => !l.khong_co_dan);
    let c = dau;
    if (ht !== 'thuong_xuyen') cot[c++] = new Set(cua.map((l) => l.ngay)).size;
    cot[c++] = co.length; cot[c++] = co.reduce((n, l) => n + nguoi(l), 0);
    const vu = new Set(co.map(khoaVu).filter((k) => !daDem.has(k))); vu.forEach((k) => daDem.add(k)); cot[c++] = vu.size;
    const doan = co.filter((l) => nguoi(l) >= 5); // "Đoàn đông người là đoàn có từ 5 người trở lên" (ghi chú biểu)
    cot[c++] = doan.length; cot[c] = doan.reduce((n, l) => n + nguoi(l), 0);
  }
  const canh_bao = [];
  if (!ds.length) canh_bao.push('Sổ không có lượt nào trong kỳ: chưa ghi sổ, không phải là 0 lượt.');
  if (ds.some((l) => !l.khong_co_dan && !l.vu_viec)) canh_bao.push('Có lượt chưa ghi vu_viec: mỗi lượt đó đang tính là một vụ riêng.');
  return { ky: { tu, den }, cot_bieu_01: cot, tong: { luot: cot[5] + cot[11] + cot[17], nguoi: cot[6] + cot[12] + cot[18], vu: cot[7] + cot[13] + cot[19], doan_dong_nguoi: cot[8] + cot[14] + cot[20] }, canh_bao };
}

function inSo(goc, { tu, den, ra }) {
  const ds = trongKy(docSo(goc), tu, den).filter((l) => !l.khong_co_dan);
  if (!ds.length) dung('Sổ không có lượt nào trong kỳ này.');
  const h = (l, k) => (l.huong_xu_ly === k ? 'x' : '');
  ghiBang(ra, {
    sheet: 'Sổ tiếp công dân', tren: ['ỦY BAN NHÂN DÂN XÃ QUỐC OAI'], tieuDe: ['SỔ TIẾP CÔNG DÂN', `Từ ngày ${ddmmyyyy(tu)} đến ngày ${ddmmyyyy(den)}`],
    cot: [['STT', 6], ['Ngày tiếp', 12], ['Họ tên - Địa chỉ', 26], ['Số căn cước/giấy tờ tùy thân', 16], ['Nội dung vụ việc', 38], ['Phân loại đơn', 13], ['Số người', 8], ['Cơ quan đã giải quyết', 18], [HUONG.thu_ly, 11], [HUONG.huong_dan, 11], [HUONG.chuyen_don, 14], ['Theo dõi kết quả giải quyết', 20], ['Ghi chú', 16]].map(([ten, rong]) => ({ ten, rong })),
    hang: ds.map((l, i) => [i + 1, ddmmyyyy(l.ngay), [l.ho_ten, l.dia_chi].filter(Boolean).join(' - '), l.cccd || '', l.noi_dung, l.loai || '', l.so_nguoi || 1, l.co_quan_da_giai_quyet || '', h(l, 'thu_ly'), h(l, 'huong_dan'), h(l, 'chuyen_don'), l.theo_doi || '', [HINH_THUC[l.hinh_thuc], l.nguoi_tiep, l.ghi_chu].filter(Boolean).join('; ')]),
  });
  return { ra, so_luot: ds.length };
}

function lich({ tuThang, denThang = tuThang, thu = 5, lan = [1, 3], nguoiTiep = 'Chủ tịch UBND xã', gio = '' }) {
  if (![tuThang, denThang].every((t) => /^\d{4}-(0[1-9]|1[0-2])$/.test(t || '')) || tuThang > denThang) dung('Cần --tu-thang YYYY-MM (và --den-thang sau hoặc bằng).');
  if (!(thu >= 2 && thu <= 6) || !lan.length || lan.some((n) => !(n >= 1 && n <= 4))) dung('--thu 2–6, --lan 1–4 (ví dụ 1,3).');
  const ngay = [], canh_bao = [];
  for (let t = tuThang; t <= denThang; t = congNgay(`${t}-28`, 5).slice(0, 7)) {
    const lech = (thu - 1 - new Date(`${t}-01T00:00:00Z`).getUTCDay() + 7) % 7;
    for (const n of lan) ngay.push(congNgay(`${t}-01`, lech + (n - 1) * 7));
  }
  if (lan.length < 2) canh_bao.push('Luật Tiếp công dân (Điều 15 khoản 2 điểm c, bản hợp nhất): Chủ tịch UBND cấp xã tiếp ít nhất 02 ngày trong 01 tháng.');
  for (const n of ngay) { const le = gioiThieuLe(n); if (le) canh_bao.push(`${ddmmyyyy(n)}: ${le} — cán bộ chọn ngày thay.`); }
  return { lich: { cot: [{ ten: 'STT', rong: 0.4 }, { ten: 'Ngày tiếp', rong: 1.4 }, { ten: 'Người tiếp', rong: 1.6 }, { ten: 'Ghi chú', rong: 1 }], hang: ngay.map((n, i) => [String(i + 1), `Thứ ${['', '', 'Hai', 'Ba', 'Tư', 'Năm', 'Sáu'][thu]}, ngày ${ddmmyyyy(n)}`, nguoiTiep, '']) }, ngay, gio_tiep: gio, canh_bao };
}

if (require.main === module) {
  const t = thamSo(process.argv.slice(2)), lenh = t._[0];
  const in_ = (o) => console.log(JSON.stringify(o, null, 2));
  try {
    if (lenh === 'them') { if (!t.file) dung('Cần --file <luot.json>.'); in_(them(t.goc, JSON.parse(fs.readFileSync(t.file, 'utf8')), { vanThem: !!t.van_them })); }
    else if (lenh === 'dem') in_(dem(t.goc, { tu: t.tu, den: t.den }));
    else if (lenh === 'in') in_(inSo(t.goc, { tu: t.tu, den: t.den, ra: t.ra }));
    else if (lenh === 'lich') {
      const r = lich({ tuThang: t.tu_thang, denThang: t.den_thang, thu: t.thu ? +t.thu : undefined, lan: t.lan ? String(t.lan).split(',').map(Number) : undefined, nguoiTiep: t.nguoi_tiep, gio: t.gio });
      if (t.ra) { const { canh_bao, ngay, ...dl } = r; fs.writeFileSync(t.ra, JSON.stringify(dl, null, 2) + '\n'); }
      in_({ ngay: r.ngay.map(ddmmyyyy), canh_bao: r.canh_bao, ...(t.ra ? { ra: t.ra } : {}) });
    } else dung('Lệnh: them | dem | in | lich (xem đầu file).');
  } catch (e) { if (!(e instanceof LoiDung)) throw e; console.error('❌ ' + e.message); process.exit(2); }
}
module.exports = { them, dem, inSo, lich };
