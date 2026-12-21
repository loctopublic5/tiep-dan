#!/usr/bin/env node
/**
 * tai_vbpl.js — tải toàn văn một văn bản từ vbpl.vn (CSDL quốc gia về pháp luật, nguồn bậc A) ra .txt để
 * `kho_luat.js nap`, kèm tình trạng hiệu lực ghi trên chính trang đó.
 *
 *   node tai_vbpl.js <link vbpl.vn | ItemID> --ra <file.txt> [--ghi-de]
 *   node tai_vbpl.js --html <trang đã lưu.html> --ra <file.txt>      (không mạng: trang cán bộ đã lưu)
 *
 * Nhận link mới (…/van-ban/chi-tiet/<tên>--<mã>), link cũ (…vbpq-toanvan.aspx?ItemID=174275, hay gặp trong
 * kết quả tìm web) hoặc mã trần. In JSON: so_hieu, ten, tinh_trang, hieu_luc_tu, het_hieu_luc, nguon (link
 * chuẩn của trang), so_dieu, hieu_luc_doc (chuỗi dùng luôn cho --hieu-luc của kho_luat.js nap).
 * Không tìm theo số hiệu: tìm trên vbpl.vn (hoặc tìm web) lấy link trước.
 * Trang chỉ có bản scan / không có toàn văn: dừng, báo — tìm bản khác, không nạp.
 */
'use strict';
const fs = require('fs');

function dung(msg) { const e = new Error(msg); e.dung = true; throw e; }

/** Mã văn bản từ link mới, link cũ (ItemID=) hoặc mã trần. */
function layMa(s) {
  s = String(s || '').trim();
  const cu = s.match(/[?&]ItemID=(\d+)/i);
  if (cu) return cu[1];
  const moi = s.match(/--([0-9a-f-]+)\/?(?:[?#].*)?$/i);
  if (moi) return moi[1];
  if (/^[0-9a-f-]+$/i.test(s) && /\d/.test(s)) return s;
  return dung(`Không nhận ra mã văn bản vbpl.vn trong "${s.slice(0, 120)}"`);
}

/** Ghép dữ liệu React Server Components mà trang Next.js nhúng trong các thẻ self.__next_f.push. */
function luongDuLieu(html) {
  let f = '';
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g)) f += JSON.parse('"' + m[1] + '"');
  return f;
}

/** Đối tượng JSON bắt đầu ở vị trí i (dấu {), đếm ngoặc bỏ qua chuỗi. */
function catDoiTuong(s, i) {
  let sau = 0, trongChuoi = false;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (trongChuoi) { if (c === '\\') j++; else if (c === '"') trongChuoi = false; continue; }
    if (c === '"') trongChuoi = true;
    else if (c === '{') sau++;
    else if (c === '}' && --sau === 0) return s.slice(i, j + 1);
  }
  return null;
}

const THUC_THE = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', apos: "'" };
function htmlRaChu(h) {
  return h.replace(/<(style|script|head)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(br|\/p|\/div|\/h\d|\/li|\/tr|\/table)[^>]*>/gi, '\n').replace(/<\/t[dh]>/gi, '\t').replace(/<[^>]+>/g, '')
    .replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (x, e) => e[0] === '#'
      ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1))
      : (THUC_THE[e.toLowerCase()] ?? x))
    .replace(/[ \t\u00a0]+\n/g, '\n').replace(/\n[ \t\u00a0]+/g, '\n').replace(/\n\s*\n+/g, '\n\n').trim();
}

const ngay = (s) => (s && /^\d{4}-\d\d-\d\d/.test(s) ? s.slice(0, 10) : '');

/** Đọc trang chi tiết vbpl.vn: thông tin văn bản + toàn văn dạng chữ. */
function docTrang(html) {
  const f = luongDuLieu(html);
  const i = f.indexOf('"initialDoc":{');
  const tho = i >= 0 && catDoiTuong(f, i + '"initialDoc":'.length);
  if (!tho) dung('Không phải trang chi tiết văn bản của vbpl.vn (không thấy initialDoc).');
  const d = JSON.parse(tho);
  // Toàn văn nằm ở khối RSC mà documentContent.content trỏ tới: "\n<mã>:T<số byte, hex>,<HTML>"
  const ref = String(d.documentContent?.content || '').match(/^\$([0-9a-f]+)$/);
  const dau = ref ? f.indexOf('\n' + ref[1] + ':T') : -1;
  if (dau < 0) dung(`${d.docNum || 'Văn bản'}: trang không có toàn văn dạng chữ (có thể chỉ có bản PDF scan) — tìm bản khác.`);
  const phay = f.indexOf(',', dau);
  const soByte = parseInt(f.slice(dau + ref[1].length + 3, phay), 16);
  const chu = htmlRaChu(Buffer.from(f.slice(phay + 1), 'utf8').subarray(0, soByte).toString('utf8'));
  const soDieu = (chu.match(/^Điều \d+[a-zđ]?\./gm) || []).length;
  if (!soDieu) dung(`${d.docNum || 'Văn bản'}: toàn văn không có "Điều N." — kiểm tra trang trước khi nạp.`);
  const canon = html.match(/<link rel="canonical" href="([^"]+)"/);
  return {
    so_hieu: d.docNum || '', ten: d.title || '', loai: d.docType?.name || '',
    hop_nhat: d.docGroup === 'VBHN',
    tinh_trang: d.effStatus?.name || '',
    ngay_ban_hanh: ngay(d.issueDate), hieu_luc_tu: ngay(d.effFrom), het_hieu_luc: ngay(d.effTo),
    het_mot_phan_tu: ngay(d.partialEffTo),
    nguon: canon ? canon[1] : '', so_dieu: soDieu, toan_van: chu,
  };
}

/** Chuỗi cho --hieu-luc: đúng điều trang ghi, kèm ngày đọc. VBHN không có ô tình trạng → nói rõ. */
function hieuLucDoc(t, homNay = new Date()) {
  const n = `${String(homNay.getDate()).padStart(2, '0')}/${String(homNay.getMonth() + 1).padStart(2, '0')}/${homNay.getFullYear()}`;
  const vn = (s) => s.split('-').reverse().join('/');
  if (!t.tinh_trang) return t.hop_nhat
    ? `Văn bản hợp nhất — xem tình trạng hiệu lực ở trang văn bản gốc (vbpl.vn, đọc ${n})`
    : `vbpl.vn để trống ô tình trạng hiệu lực — đọc điều "Hiệu lực thi hành" (đọc ${n})`;
  const them = [t.hieu_luc_tu && `hiệu lực từ ${vn(t.hieu_luc_tu)}`, t.het_mot_phan_tu && `hết hiệu lực một phần từ ${vn(t.het_mot_phan_tu)}`,
    t.het_hieu_luc && `hết hiệu lực từ ${vn(t.het_hieu_luc)}`].filter(Boolean);
  return `${t.tinh_trang}${them.length ? ', ' + them.join(', ') : ''} (vbpl.vn, đọc ${n})`;
}

async function taiTrang(ma) {
  const url = `https://vbpl.vn/van-ban/chi-tiet/x--${ma}`; // trang nhận mã sau "--", phần tên bỏ qua
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!r.ok) dung(`vbpl.vn trả ${r.status} cho ${url}`);
  return r.text();
}

async function main(argv) {
  const t = { ghi_de: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--ghi-de') t.ghi_de = true;
    else if (argv[i] === '--ra' || argv[i] === '--html') t[argv[i].slice(2)] = argv[++i];
    else t.vao = argv[i];
  }
  if (!t.ra || (!t.vao && !t.html)) dung('Dùng: tai_vbpl.js <link vbpl.vn | ItemID> --ra <file.txt> [--ghi-de]  |  --html <trang.html> --ra <file.txt>');
  if (fs.existsSync(t.ra) && !t.ghi_de) dung(`${t.ra} đã có — thêm --ghi-de nếu muốn thay.`);
  const kq = docTrang(t.html ? fs.readFileSync(t.html, 'utf8') : await taiTrang(layMa(t.vao)));
  fs.writeFileSync(t.ra, kq.toan_van + '\n');
  const { toan_van, ...tt } = kq;
  console.log(JSON.stringify({ ...tt, file: t.ra, hieu_luc_doc: hieuLucDoc(kq) }, null, 2));
}

module.exports = { layMa, docTrang, hieuLucDoc, htmlRaChu };
if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(e.dung ? e.message : e); process.exit(e.dung ? 2 : 1); });
