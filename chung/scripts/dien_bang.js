#!/usr/bin/env node
/**
 * dien_bang.js — điền dữ liệu vào mẫu Excel (.xlsx): danh mục hồ sơ cấp GCN, mục lục hồ sơ.
 *
 *   node dien_bang.js --mau DMHS.xlsx --du-lieu ho_so.json --ra "Danh mục hồ sơ.xlsx" [--ghi-de]
 *
 * Quy ước mẫu (giống mẫu Word):
 *   - Ô chữ chứa "{{ten_o}}" (inline string) → thay bằng giá trị; chưa có → «CẦN ĐIỀN: ten_o».
 *   - MỘT dòng có ô "{{hang_X.truong}}" là dòng mẫu: nhân lên theo mảng hang_X (ghep.js tạo từ
 *     giay_to), "stt" tự đánh số. Mọi dòng, ô gộp, vùng in phía dưới tự dời xuống.
 * Không ghi đè file đã có, trừ khi có --ghi-de (cán bộ có thể đã sửa tay).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const L = require('./docx_lib.js');
const { napDuLieu } = require('./ghep.js');

const thoatXml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const boThoat = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const RE_DONG = /<row\b[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g;

/** Dời số dòng >= tu đi doi dòng: thẻ <row r>, ô <c r>, ô gộp, vùng in, dimension. */
function doiDong(xml, tu, doi) {
  const so = (n) => (Number(n) >= tu ? Number(n) + doi : Number(n));
  return xml
    .replace(/(<row\b[^>]*?\br=")(\d+)"/g, (m, a, n) => `${a}${so(n)}"`)
    .replace(/(<c\b[^>]*?\br=")([A-Z]+)(\d+)"/g, (m, a, cot, n) => `${a}${cot}${so(n)}"`)
    .replace(/(<(?:mergeCell|dimension)\b[^>]*?\bref=")([^"]+)"/g, (m, a, ref) =>
      `${a}${ref.replace(/([A-Z]+)(\d+)/g, (x, cot, n) => `${cot}${so(n)}`)}"`);
}

/** Chữ của một ô inline: <c ... t="inlineStr"><is><t>…</t></is></c>. */
const chuO = (o) => boThoat((o.match(/<t\b[^>]*>([\s\S]*?)<\/t>/g) || []).map((t) => t.replace(/<[^>]+>/g, '')).join(''));
const datChuO = (o, chu) => o.replace(/<is>[\s\S]*<\/is>/, `<is><t xml:space="preserve">${thoatXml(chu)}</t></is>`);

function thayTrongChu(chu, d, conThieu, rieng = {}) {
  return chu.replace(/\{\{([a-zA-Z0-9_.]+)\}\}/g, (m, bien) => {
    const v = bien.includes('.') ? rieng[bien.split('.')[1]] : d[bien];
    const s = Array.isArray(v) ? v.join('; ') : v;
    if (s === undefined || s === null || s === false || String(s).trim() === '') { conThieu.add(bien); return `«CẦN ĐIỀN: ${bien}»`; }
    return String(s);
  });
}

function dienTrang(xml, d, conThieu) {
  // 1. Dòng mẫu: nhân theo mảng.
  const dongMau = (xml.match(RE_DONG) || []).find((r) => /\{\{hang_[a-zA-Z0-9_]+\./.test(chuO(r)));
  if (dongMau) {
    const ten = chuO(dongMau).match(/\{\{(hang_[a-zA-Z0-9_]+)\./)[1];
    const ds = Array.isArray(d[ten]) && d[ten].length ? d[ten] : [{}];
    const soDong = Number(dongMau.match(/\br="(\d+)"/)[1]);
    const ban = ds.map((pt, i) => {
      const r = doiDong(dongMau, soDong, i);
      return r.replace(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g, (o) => (/inlineStr/.test(o) && /\{\{/.test(chuO(o))
        ? datChuO(o, thayTrongChu(chuO(o), d, conThieu, { ...pt, stt: String(i + 1) })) : o));
    }).join('');
    const vt = xml.indexOf(dongMau);
    // Dời phần sau dòng mẫu trước, rồi mới ghép các dòng mới vào (chúng đã đúng số dòng).
    const sau = doiDong(xml.slice(vt + dongMau.length), soDong + 1, ds.length - 1);
    xml = xml.slice(0, vt) + ban + sau;
    xml = xml.replace(/(<dimension\b[^>]*?\bref="[A-Z]+\d+:[A-Z]+)(\d+)"/, (m, a, n) => `${a}${Number(n) + ds.length - 1}"`);
  }
  // 2. Ô thường.
  return xml.replace(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g, (o) => (/inlineStr/.test(o) && /\{\{/.test(chuO(o))
    ? datChuO(o, thayTrongChu(chuO(o), d, conThieu)) : o));
}

function main() {
  const ts = {};
  for (let i = 2; i < process.argv.length; i++) {
    const a = process.argv[i];
    if (a === '--ghi-de') ts.ghiDe = true;
    else if (a.startsWith('--')) ts[a.slice(2)] = process.argv[++i];
  }
  if (!ts.mau || !ts['du-lieu'] || !ts.ra) { console.error('Cần --mau, --du-lieu, --ra.'); process.exit(2); }
  if (fs.existsSync(ts.ra) && !ts.ghiDe) {
    console.error(`Đã có file ${ts.ra} — có thể cán bộ đã sửa tay. Không ghi đè. Hỏi người dùng; đồng ý thì chạy lại kèm --ghi-de.`);
    process.exit(3);
  }
  const d = napDuLieu(ts['du-lieu']);
  const cacMuc = L.docZip(ts.mau);
  const thayThe = {};
  const conThieu = new Set();
  for (const m of cacMuc.filter((x) => /^xl\/worksheets\/sheet\d+\.xml$/.test(x.ten))) {
    thayThe[m.ten] = dienTrang(L.layNoiDung(cacMuc, m.ten), d, conThieu);
  }
  fs.mkdirSync(path.dirname(path.resolve(ts.ra)), { recursive: true });
  L.ghiZip(ts.ra, cacMuc, thayThe);
  console.log(`Kết quả:  ${ts.ra}`);
  if (conThieu.size) {
    console.log(`\nCÒN ${conThieu.size} Ô CHƯA ĐIỀN — đã đánh dấu «CẦN ĐIỀN: ...» ngay trong file:`);
    for (const b of [...conThieu].sort()) console.log(`  - ${b}`);
  } else console.log('\nKhông còn ô trống nào.');
}

if (require.main === module) main();
module.exports = { doiDong, chuO };
