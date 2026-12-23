#!/usr/bin/env node
/**
 * don_doc.js — công văn đôn đốc lấy số trực tiếp từ biểu theo dõi.
 *
 *   node don_doc.js thang --bieu "<biểu>.xlsx" --ra "<thư mục>" [--hom-nay YYYY-MM-DD] [--han-qua YYYY-MM-DD] [--don-vi "<tên>"] [--uoc 30] [--goc <gốc>]
 *        Công văn đôn đốc tổng hợp (Word) và biểu chi tiết kèm theo (Excel). --han-qua: ngày yêu cầu xong đơn quá hạn.
 *   node don_doc.js vu --bieu "<biểu>.xlsx" --dong <số dòng> [--sheet "Tháng 12"] --han-moi YYYY-MM-DD --ra "<file>.docx" [--goc <gốc>]
 *        Công văn đôn đốc một vụ (chỉ đọc biểu).
 * Đơn tố cáo: công văn và biểu không ghi tên, địa chỉ người tố cáo, không chép nội dung (biểu gửi cho mọi đơn vị).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const so = require('./so_don.js');
const { ghiBang } = require('./bang_xlsx.js');
const { soan } = require('./van_ban.js');

const dung = (s) => { throw new so.LoiDung(s); };
const TEN = [[/^phong (ht|ha tang)\b/, 'Phòng Hạ tầng - Nông nghiệp và Môi trường'], [/^(vp|van phong) hdnd( ubnd| ubnd xa)?$/, 'Văn phòng HĐND và UBND xã'], [/^ban (qlda|quan ly du an)[a-z ]*$/, 'Ban Quản lý dự án Đầu tư - Hạ tầng'],
  [/^phong noi vu( tu phap)?$/, 'Phòng Nội vụ - Tư pháp'], [/^phong (vh|van hoa)( xh| xa hoi)?$/, 'Phòng Văn hóa - Xã hội'], [/^phong (kt|kinh te)$/, 'Phòng Kinh tế'], [/^cong an( xa)?$/, 'Công an xã']];
/** Tên đầy đủ của đơn vị ghi tắt trong biểu; ô ghi hai đơn vị thì giữ nguyên. */
const tenDonVi = (v) => { const k = so.khoaDonVi(v); return (TEN.find(([re]) => re.test(k)) || [])[1] || v; };
const HAI = (n) => String(n).padStart(2, '0');
const VIET = { KN: 'khiếu nại', TC: 'tố cáo', KNPA: 'kiến nghị, phản ánh' };

function gom(bieu, { sheet, homNay = so.homNay(), uoc = 30, donVi } = {}) {
  const l = so.loc(bieu, { sheet, homNay, uoc, donVi });
  const don = new Map(so.sheetThang(so.docBieu(bieu).sheets, l.sheet).don.map((d) => [d.dong, d]));
  const dv = {};
  let chua_giao = [];
  for (const [k, v] of Object.entries(l.theo_don_vi)) {
    const tat = ['qua_han', 'sap_han', 'con_han', 'khong_ro_han'].flatMap((n) => v[n].map((d) => ({ ...don.get(d.dong), ...d, nhom: n })));
    if (k === '(chưa giao)') { chua_giao = tat; continue; }
    (dv[tenDonVi(k)] ||= []).push(...tat);
  }
  return { sheet: l.sheet, hom_nay: homNay, don_vi: Object.entries(dv).map(([ten, ds]) => ({ ten, don: ds, qua_han: ds.filter((d) => d.nhom === 'qua_han').length })).sort((a, b) => b.don.length - a.don.length), chua_giao };
}

function thang(bieu, { ra, homNay = so.homNay(), hanQua, donVi, uoc = 30, goc, sheet } = {}) {
  if (!ra) dung('Cần --ra là thư mục để ghi công văn và biểu.');
  if (hanQua && !(/^\d{4}-\d\d-\d\d$/.test(hanQua) && hanQua > homNay)) dung('--han-qua phải là ngày YYYY-MM-DD sau hôm nay.');
  const g = gom(bieu, { sheet, homNay, uoc, donVi });
  if (!g.don_vi.length) dung('Không có đơn nào đang mở.');
  const tong = g.don_vi.reduce((n, d) => n + d.don.length, 0);
  const cu_the = [];
  g.don_vi.forEach((v, i) => {
    cu_the.push(`**${i + 1}. Đối với ${v.ten}:** Tập trung, khẩn trương kiểm tra, xác minh ${HAI(v.don.length)} đơn, UBND xã đã có văn bản giao, tham mưu UBND xã giải quyết, trả lời công dân theo quy định. Trong đó:`);
    if (v.qua_han) cu_the.push(`+ Đối với ${HAI(v.qua_han)} đơn quá hạn giải quyết, thời gian hoàn thành xong trước ngày ${hanQua ? so.ddmmyyyy(hanQua) : '«CẦN ĐIỀN: hạn hoàn thành đơn quá hạn»'}.`);
    const kt = v.don.filter((d) => ['KN', 'TC'].includes(d.loai)).length;
    if (kt) cu_the.push(`+ Đối với ${HAI(kt)} đơn khiếu nại, tố cáo: kiểm tra, xem xét điều kiện thụ lý, tham mưu thụ lý và giải quyết đảm bảo thời gian theo quy định.`);
    if (v.don.length > v.qua_han) cu_the.push('+ Các đơn còn lại thời gian hoàn thành theo nội dung văn bản giao.');
  });
  const canh_bao = [];
  const uocSo = g.don_vi.flatMap((v) => v.don).filter((d) => d.uoc && d.nhom === 'qua_han').length;
  if (uocSo) canh_bao.push(`${uocSo} đơn "quá hạn" là tạm tính (ô thời hạn trống, lấy ngày nhận + ${uoc} ngày); biểu ghi rõ "tạm tính". Cán bộ xem lại trước khi trình.`);
  if (g.chua_giao.length) canh_bao.push(`${g.chua_giao.length} đơn chưa ghi đơn vị giao (dòng ${g.chua_giao.map((d) => d.dong).join(', ')}) không có trong công văn: giao đơn trước.`);
  if (!hanQua && g.don_vi.some((v) => v.qua_han)) canh_bao.push('Chưa có --han-qua: công văn đang để «CẦN ĐIỀN».');
  const duoi = `${donVi ? ` ${g.don_vi[0].ten}` : ''} ${so.ddmmyyyy(homNay).replace(/\//g, '-')}`;
  const fBieu = path.join(ra, `Biểu đơn chưa có kết quả${duoi}.xlsx`), fCv = path.join(ra, `CV đôn đốc${duoi}.docx`);
  for (const f of [fBieu, fCv]) if (fs.existsSync(f)) dung(`${f} đã có — cán bộ có thể đã sửa tay, đổi thư mục hoặc tên file cũ.`);
  fs.mkdirSync(ra, { recursive: true });
  let n = 0;
  const hang = g.don_vi.flatMap((v) => [`${v.ten}: ${v.don.length} đơn${v.qua_han ? `, quá hạn ${v.qua_han}` : ''}`, ...v.don.map((d) => {
    const tc = d.loai === 'TC';
    return [++n, tc ? 'Công dân (đơn tố cáo)' : d.ten, tc ? '' : d.dia_chi || '', tc ? 'Theo văn bản giao' : d.noi_dung || '', VIET[d.loai] || d.loai || '', d.ngay_nhan ? so.ddmmyyyy(d.ngay_nhan) : '', d.vb_giao || '',
      d.han ? so.ddmmyyyy(d.han) : '', { qua_han: `Quá hạn ${-d.con_ngay} ngày`, sap_han: `Còn ${d.con_ngay} ngày`, con_han: `Còn ${d.con_ngay} ngày`, khong_ro_han: 'Chưa có hạn' }[d.nhom] + (d.uoc ? ' (hạn tạm tính)' : '')];
  })]);
  ghiBang(fBieu, { sheet: 'Đơn chưa có kết quả', tren: ['ỦY BAN NHÂN DÂN XÃ QUỐC OAI'], tieuDe: ['BIỂU THEO DÕI ĐƠN CHƯA CÓ KẾT QUẢ GIẢI QUYẾT', `(Tính đến ngày ${so.ddmmyyyy(homNay)}; kèm theo Công văn số          /UBND-VP ngày      /${homNay.slice(5, 7)}/${homNay.slice(0, 4)} của UBND xã Quốc Oai)`],
    cot: [['STT', 6], ['Họ và tên', 20], ['Địa chỉ', 20], ['Nội dung đơn', 48], ['Loại đơn', 12], ['Ngày nhận', 12], ['Văn bản giao', 18], ['Thời hạn', 12], ['Tình trạng', 18]].map(([ten, rong]) => ({ ten, rong })), hang });
  const cv = soan({ mau: 'don_doc_thang', ra: fCv, goc, ngay: homNay, duLieu: {
    kinh_gui_don_vi: g.don_vi.map((v) => v.ten).join(' // '), tinh_den: homNay, tong: HAI(tong),
    don_vi_so_don: g.don_vi.map((v) => ({ ten: v.ten, so: HAI(v.don.length), qua_han: v.qua_han ? HAI(v.qua_han) : '' })), cu_the } });
  return { cong_van: fCv, bieu: fBieu, sheet: g.sheet, tong, theo_don_vi: Object.fromEntries(g.don_vi.map((v) => [v.ten, { don: v.don.length, qua_han: v.qua_han }])), can_dien: cv.can_dien, trang: cv.trang, canh_bao: [...canh_bao, ...cv.canh_bao] };
}

function vu(bieu, { dong, sheet, hanMoi, ra, goc, homNay }) {
  const s = so.sheetThang(so.docBieu(bieu).sheets, sheet), d = s.don.find((y) => y.dong === dong);
  if (!d) dung(`Sheet "${s.sheet.ten}" không có đơn ở dòng ${dong}. Xem số dòng bằng: so_don.js loc.`);
  if (d.da_xong) dung(`Dòng ${dong} đã ghi có kết quả, không cần đôn đốc.`);
  if (hanMoi && !/^\d{4}-\d\d-\d\d$/.test(hanMoi)) dung('--han-moi phải dạng YYYY-MM-DD.');
  const loai = { KN: 'khiếu nại', TC: 'tố cáo', KNPA: 'kiến nghị, phản ánh' }[d.loai];
  const duLieu = { don_vi: d.don_vi && tenDonVi(d.don_vi), ho_ten: d.ten, dia_chi: d.dia_chi, tom_tat: d.noi_dung, loai_don: loai, ngay_nhan: d.ngay_nhan, vb_giao: d.vb_giao, ngay_vb_giao: d.ngay_vb_giao, han: d.han, han_moi: hanMoi };
  return soan({ mau: 'don_doc_vu', ra, goc, duLieu, ngay: homNay });
}

if (require.main === module) {
  const t = so.thamSo(process.argv.slice(2)), lenh = t._[0];
  try {
    if (!t.bieu) dung('Cần --bieu "<biểu theo dõi>.xlsx".');
    if (lenh === 'thang') console.log(JSON.stringify(thang(t.bieu, { ra: t.ra, homNay: t.hom_nay, hanQua: t.han_qua, donVi: t.don_vi, uoc: t.uoc === undefined ? 30 : +t.uoc, goc: t.goc, sheet: t.sheet }), null, 2));
    else if (lenh === 'vu') console.log(JSON.stringify(vu(t.bieu, { dong: +t.dong, sheet: t.sheet, hanMoi: t.han_moi, ra: t.ra, goc: t.goc, homNay: t.hom_nay }), null, 2));
    else dung('Lệnh: thang | vu (xem đầu file).');
  } catch (e) { if (!(e instanceof so.LoiDung) && !/đã có \(cán bộ/.test(e.message)) throw e; console.error('❌ ' + e.message); process.exit(2); }
}
module.exports = { gom, thang, vu, tenDonVi };
