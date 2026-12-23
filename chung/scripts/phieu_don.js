#!/usr/bin/env node
/**
 * phieu_don.js — in phiếu đề xuất xử lý đơn (bước 5 của tiep-nhan-don) ra Word để cán bộ trình lãnh đạo.
 *
 *   node phieu_don.js --don "<thư mục đơn>/don.json" [--ghi-de]
 *        Ra "Phiếu đề xuất xử lý đơn.docx" cạnh don.json. Chưa chốt thì phiếu ghi rõ "CHƯA CHỐT — đề xuất của máy".
 *        Ô trống in «CẦN ĐIỀN». Đã có file thì không ghi đè (cán bộ có thể đã sửa tay) trừ khi --ghi-de.
 *        Khối ký không tách trang, kéo theo đoạn cuối (can_trang.giuKhoiKy); có Word thì đo trang, phần ký tràn
 *        thì thu giãn dòng (can_trang.thuGon) và báo "CHỮ KÝ TÁCH TRANG" nếu vẫn tách.
 *
 * Mẫu tạm của plugin (Times New Roman, A4, lề NĐ 30/2020); có mẫu phiếu của xã thì thay.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { doan, ghiWord } = require('./phieu.js');
const { giuKhoiKy, thuGon, moTa } = require('./can_trang.js');

const ASSETS = path.join(__dirname, '../assets');
const docJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const LOAI = { khieu_nai: 'Khiếu nại', to_cao: 'Tố cáo', kien_nghi_phan_anh: 'Kiến nghị, phản ánh' };
const coKhong = (v, ly) => (v === true ? 'Có' : v === false ? 'Không' : '«CẦN XEM»') + (ly ? ` — ${ly}` : '');
const cd = (v) => (String(v ?? '').trim() || '«CẦN ĐIỀN»');
const ngayVN = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s.split('-').reverse().join('/') : cd(s));

const x = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const COT = [3000, 6335]; // tổng 9335 = A4 trừ lề trái 30 mm, phải 15 mm
const vien = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((b) => `<w:${b} w:val="single" w:sz="4" w:space="0" w:color="000000"/>`).join('');
const o = (chu, rong, dam) => `<w:tc><w:tcPr><w:tcW w:w="${rong}" w:type="dxa"/></w:tcPr>${doan(chu, { dam, co: 24 })}</w:tc>`;
const bang = (hang) => `<w:tbl><w:tblPr><w:tblW w:w="9335" w:type="dxa"/><w:tblBorders>${vien}</w:tblBorders></w:tblPr><w:tblGrid>${COT.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`
  + hang.map(([a, b]) => `<w:tr>${o(a, COT[0], true)}${o(b, COT[1], false)}</w:tr>`).join('') + '</w:tbl>';

function xmlPhieu(d) {
  const ch = docJson(path.join(ASSETS, 'cau_hinh_phong.json')).gia_tri;
  const lv = docJson(path.join(ASSETS, 'linh_vuc_don_vi.json'));
  const dx = d.de_xuat || {};
  const tenLv = (lv.linh_vuc.find((l) => l.ma === dx.linh_vuc) || {}).nhan_bieu || dx.linh_vuc;
  const ng = d.nguoi_gui || {};
  const trung = (dx.trung_voi || []).map((t) => (typeof t === 'string' ? t : `${t.sheet || ''} dòng ${t.dong || '?'}${t.ngay_nhan ? `, nhận ${ngayVN(t.ngay_nhan)}` : ''}`));
  const chot = d.da_chot && typeof d.da_chot === 'object'
    ? `Cán bộ đã chốt: ${cd(d.da_chot.nguoi)}, ngày ${ngayVN(d.da_chot.ngay)}${(d.da_chot.sua || []).length ? `; đã sửa: ${d.da_chot.sua.join('; ')}` : ''}.`
    : 'CHƯA CHỐT — các mục "Đề xuất" là đề xuất của máy, cán bộ xem và chốt.';
  const than = [
    doan('ỦY BAN NHÂN DÂN XÃ QUỐC OAI', { giua: true }),
    doan(String(ch.ten_bo_phan || 'Bộ phận tiếp công dân').toUpperCase(), { dam: true, giua: true }),
    doan('PHIẾU ĐỀ XUẤT XỬ LÝ ĐƠN', { dam: true, giua: true, co: 28 }),
    ...(d.bi_mat_nguoi_to_cao || dx.loai === 'to_cao' ? [doan('ĐƠN TỐ CÁO — giữ bí mật người tố cáo: phiếu chỉ dùng nội bộ, không sao gửi người bị tố cáo hay đơn vị của họ.', { dam: true, nghieng: true, co: 24 })] : []),
    doan('I. Thông tin đơn', { dam: true }),
    bang([
      ['Ngày nhận', ngayVN(d.ngay_nhan)], ['Ngày viết đơn', ngayVN(d.ngay_viet_don)], ['Nguồn đơn', cd(d.nguon)],
      ['Người gửi', `${cd(ng.ho_ten)}${ng.so_nguoi > 1 ? ` (và ${ng.so_nguoi - 1} người khác)` : ''}`], ['Địa chỉ', cd(ng.dia_chi)],
      ['Tóm tắt nội dung', cd(d.tom_tat)], ['Yêu cầu', cd(d.yeu_cau)], ['Giấy tờ kèm theo', Array.isArray(d.giay_to_kem) ? d.giay_to_kem.join('; ') || 'Không có' : cd(d.giay_to_kem)],
    ]),
    doan('II. Đề xuất phân loại, xử lý', { dam: true }),
    bang([
      ['Loại đơn', LOAI[dx.loai] || cd(dx.loai)], ['Lĩnh vực', cd(tenLv)], ['Đơn vị đề xuất giao', cd(dx.don_vi)],
      ['Thuộc thẩm quyền xã', coKhong(dx.thuoc_tham_quyen)], ['Đủ điều kiện xử lý', coKhong(dx.du_dieu_kien)],
      ['Lý do', cd(dx.ly_do)], ['Căn cứ', (dx.can_cu || []).join('; ') || '«CẦN XEM: chưa có căn cứ trong kho luật»'],
      ['Đơn cũ cùng người', trung.join('; ') || (Array.isArray(dx.trung_voi) ? 'Không thấy trong biểu' : '«CẦN XEM: chưa dò đơn trùng»')],
    ]),
    ...((d.can_xem || []).length ? [doan('III. Cần xem', { dam: true }), ...d.can_xem.map((c) => doan(`- ${c}`))] : []),
    doan(chot, { dam: true }),
    `<w:tbl><w:tblPr><w:tblW w:w="9335" w:type="dxa"/></w:tblPr><w:tblGrid><w:gridCol w:w="4667"/><w:gridCol w:w="4668"/></w:tblGrid><w:tr>${['Ý KIẾN LÃNH ĐẠO', 'NGƯỜI LẬP PHIẾU'].map((t) => `<w:tc><w:tcPr><w:tcW w:w="4667" w:type="dxa"/></w:tcPr>${doan(t, { dam: true, giua: true })}${doan('\n\n\n', { giua: true })}</w:tc>`).join('')}</w:tr></w:tbl>`,
    doan('Phiếu do máy lập từ don.json để cán bộ trình; quyết định là của người có thẩm quyền. Mẫu tạm của plugin.', { co: 22, nghieng: true, deu: true }),
  ].join('');
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'
    + than + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="850" w:bottom="1134" w:left="1701" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>';
}

function raPhieu(fileDon, ghiDe = false) {
  const d = docJson(fileDon);
  const ra = path.join(path.dirname(fileDon), 'Phiếu đề xuất xử lý đơn.docx');
  ghiWord(ra, giuKhoiKy(xmlPhieu(d)), ghiDe);
  return { ra, da_chot: !!d.da_chot };
}

if (require.main === module) {
  const a = process.argv.slice(2);
  const i = a.indexOf('--don');
  if (i < 0 || !a[i + 1]) { console.error('Cần --don "<thư mục đơn>/don.json"'); process.exit(2); }
  try {
    const r = raPhieu(a[i + 1], a.includes('--ghi-de'));
    console.log(JSON.stringify({ ...r, trang: moTa(thuGon([r.ra])[0]) }, null, 2));
  } catch (e) { console.error(e.message); process.exit(2); }
}

module.exports = { raPhieu, xmlPhieu };
