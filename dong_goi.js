#!/usr/bin/env node
/**
 * dong_goi.js — đóng plugin thành dist/<name>-<version>.zip (lấy từ .claude-plugin/plugin.json) để cài vào Claude.
 * Dùng chung cho noi_vu-tu_phap và tiep-dan: sửa ở noi_vu-tu_phap rồi chép nguyên văn sang.
 *
 *   node dong_goi.js            kiểm tra rồi đóng gói
 *   node dong_goi.js --kiem-tra chỉ kiểm tra, không ghi zip
 *
 * Chỉ đóng .claude-plugin/, chung/, skills/. Dừng (mã 2, không ghi gì) nếu thấy thứ có thể là
 * dữ liệu thật: file PDF/ảnh, file Office ngoài chung/assets/mau, số căn cước 12 chữ số,
 * số điện thoại — vì zip này được gửi đi máy khác.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const L = require('./chung/scripts/docx_lib.js');

const GOC = __dirname;
const THU_MUC = ['.claude-plugin', 'chung', 'skills'];
const CHO_PHEP_OFFICE = /^chung\/assets\/mau\/[^/]+\.(docx|xlsx)$/;
const CAM_DUOI = /\.(pdf|jpe?g|png|tiff?|heic|zip|rar)$/i;
const CCCD = /(?<!\d)\d{12}(?!\d)/;
// Di động: 10 chữ số bắt đầu bằng 0 (0912.345.678, 033 866 1234). Máy bàn: 11 chữ số bắt đầu bằng 02, mã vùng
// có thể trong ngoặc ((024) 3834 5678, 0221.3864.123). Giữa các số được có một dấu chấm, cách hoặc gạch.
// Không nhận xuống dòng làm dấu ngăn: layChu tách các ô Excel bằng \n, hai ô số liền nhau không được thành một số.
const DIEN_THOAI = /(?<!\d)(?:0(?:[. \u00a0-]?\d){9}|\(?02\d\)?(?:[. \u00a0-]?\d){8})(?!\d)/;

// Skill còn ghi "Trạng thái: CHƯA LÀM" vẫn giữ trong repo nhưng không đóng gói: cán bộ chỉ thấy skill dùng được.
// Làm xong skill nào thì xoá dòng trạng thái đó, lần đóng gói sau skill tự hiện.
const CHUA_LAM = /Trạng thái: CHƯA LÀM/;
function skillAn(p) {
  const m = /^skills\/([^/]+)\//.exec(p);
  if (!m) return false;
  const f = path.join(GOC, 'skills', m[1], 'SKILL.md');
  return fs.existsSync(f) && CHUA_LAM.test(fs.readFileSync(f, 'utf8'));
}
const danhSachDongGoi = () => THU_MUC.flatMap(lietKe).filter(p => !skillAn(p)).sort();

function lietKe(thuMuc) {
  const ra = [];
  for (const ten of fs.readdirSync(path.join(GOC, thuMuc), { withFileTypes: true })) {
    const p = `${thuMuc}/${ten.name}`;
    if (ten.isDirectory()) ra.push(...lietKe(p)); else ra.push(p);
  }
  return ra;
}

/** Chữ để dò dữ liệu thật: file chữ đọc thẳng; .docx, .xlsx thì lấy chữ trong các phần XML. */
function layChu(p) {
  if (/\.(docx|xlsx)$/i.test(p)) return chuOffice(L.docZip(path.join(GOC, p)));
  return fs.readFileSync(path.join(GOC, p), 'utf8');
}

/**
 * Word: thân, đầu/chân trang, chú thích, ghi chú; các đoạn chữ (run) trong một đoạn văn nối liền, vì Word
 * hay cắt một số thành nhiều run. Excel: chuỗi dùng chung, mọi ô (chuỗi, số, công thức), đầu/chân trang,
 * ghi chú; mỗi ô một dòng. Ô kiểu số đã mất số 0 đầu thì thêm cả dạng có số 0 (xem soMatKhong).
 */
function chuOffice(cacMuc) {
  const ra = [];
  for (const { ten } of cacMuc) {
    if (/^word\/(document|header\d*|footer\d*|footnotes|endnotes|comments)\.xml$/.test(ten)) {
      // bỏ tọa độ hình vẽ trước: hai tọa độ liền nhau khi bỏ thẻ thành dãy số giả giống số căn cước
      ra.push(L.layNoiDung(cacMuc, ten).replace(/<wp:posOffset>[^<]*<\/wp:posOffset>/g, ' ').replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, ''));
    } else if (/^xl\/(sharedStrings|worksheets\/[^/]+|comments\d*)\.xml$/.test(ten)) {
      const xml = L.layNoiDung(cacMuc, ten);
      ra.push(xml.replace(/<[^>]+>/g, '\n'));
      if (ten.startsWith('xl/worksheets/')) ra.push(...soMatKhong(xml));
    }
  }
  return ra.join('\n');
}

/**
 * Excel lưu số điện thoại, căn cước gõ vào ô kiểu số thành số nguyên, mất số 0 đầu: 0912345678 → 912345678,
 * 02438345678 → 2438345678, căn cước 001062050325 → 1062050325. Trả lại dạng có số 0 để DIEN_THOAI, CCCD bắt.
 * Chặn nhầm được: số tiền 9–11 chữ số (350000000, 1500000000) cũng khớp — mẫu sạch không nên có số tiền thật.
 */
function soMatKhong(xmlSheet) {
  const ra = [];
  for (const [, thuoc, ben] of xmlSheet.matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
    if (/\bt="(?!n")/.test(thuoc)) continue; // ô chuỗi, công thức chuỗi, đúng/sai, lỗi: chữ đã có ở trên
    const v = (ben.match(/<v>\s*(\d+)\s*<\/v>/) || [])[1];
    if (!v) continue;
    if (/^[35789]\d{8}$/.test(v) || /^2\d{9}$/.test(v)) ra.push(`0${v}`);          // di động, máy bàn
    if (/^\d{10,11}$/.test(v) && Number(v.padStart(12, '0').slice(0, 3)) <= 96) ra.push(v.padStart(12, '0')); // căn cước: mã tỉnh 001–096
  }
  return ra;
}

/** Trả về danh sách lỗi; rỗng = được đóng gói. */
function kiemTra(danhSach, doc = layChu) {
  const loi = [];
  for (const p of danhSach) {
    if (/[^\x20-\x7e]/.test(p)) { loi.push(`${p}: tên file có dấu — zip sẽ hỏng tên, đổi sang không dấu`); continue; }
    if (CAM_DUOI.test(p)) { loi.push(`${p}: không đóng gói PDF/ảnh/file nén (có thể là hồ sơ thật)`); continue; }
    if (/\.(docx|xlsx|doc|xls)$/i.test(p) && !CHO_PHEP_OFFICE.test(p)) { loi.push(`${p}: file Office chỉ được nằm trong chung/assets/mau/`); continue; }
    const chu = doc(p);
    if (CCCD.test(chu)) loi.push(`${p}: có dãy 12 chữ số giống số căn cước`);
    if (DIEN_THOAI.test(chu) && !/(^|\/)cau_hinh_[^/]*\.json$/.test(p)) loi.push(`${p}: có số điện thoại`);
  }
  return loi;
}

function dongZip(danhSach, ra) {
  const bayGio = new Date();
  const ngay = ((bayGio.getFullYear() - 1980) << 9) | ((bayGio.getMonth() + 1) << 5) | bayGio.getDate();
  const cacMuc = danhSach.map(p => {
    const goc = fs.readFileSync(path.join(GOC, p));
    return { ten: p, cach: 8, duLieuNen: zlib.deflateRawSync(goc, { level: 9 }), crc: L.tinhCRC(goc), coGoc: goc.length, thoiGian: 0, ngay };
  });
  fs.mkdirSync(path.dirname(ra), { recursive: true });
  L.ghiZip(ra, cacMuc);
}

if (require.main === module) {
  const danhSach = danhSachDongGoi();
  const loi = kiemTra(danhSach);
  if (loi.length) {
    console.error(`DỪNG — ${loi.length} lỗi, chưa ghi zip:\n- ${loi.join('\n- ')}`);
    process.exit(2);
  }
  const { name, version, description } = JSON.parse(fs.readFileSync(path.join(GOC, '.claude-plugin/plugin.json'), 'utf8'));
  // Claude từ chối cài plugin có description quá 500 ký tự.
  if (String(description || '').length > 500) { console.error(`DỪNG — description trong plugin.json dài ${description.length} ký tự, tối đa 500.`); process.exit(2); }
  if (process.argv.includes('--kiem-tra')) { console.log(`Đạt: ${danhSach.length} file, phiên bản ${version}.`); process.exit(0); }
  const ra = path.join(GOC, 'dist', `${name}-${version}.zip`);
  if (fs.existsSync(ra)) { console.error(`${path.relative(GOC, ra)} đã có — tăng version trong plugin.json hoặc xoá file cũ.`); process.exit(3); }
  dongZip(danhSach, ra);
  console.log(`Đã ghi ${path.relative(GOC, ra)} (${danhSach.length} file).`);
}

module.exports = { kiemTra, chuOffice, danhSachDongGoi };
