'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const T = require('../chung/scripts/tai_vbpl.js');

// Trang giả theo đúng cách vbpl.vn nhúng dữ liệu (Next.js RSC): initialDoc trỏ tới khối "26:T<số byte hex>,<HTML>".
function trangGia(doc, noiDung) {
  const khoi = `26:T${Buffer.byteLength(noiDung, 'utf8').toString(16)},${noiDung}`;
  const luong = `0:["$","html"]\n5:["$","$L25",null,{"initialDoc":${JSON.stringify(doc)}}]\n${khoi}27:["$","div",null,{"children":"Điều 99. không thuộc văn bản"}]\n`;
  const day = (s) => `<script>self.__next_f.push([1,${JSON.stringify(s)}])</script>`;
  return `<html><head><link rel="canonical" href="https://vbpl.vn/van-ban/chi-tiet/nghi-dinh-so-1-2026--abc-123"/></head><body>`
    + day(luong.slice(0, 40)) + day(luong.slice(40)) + '</body></html>';
}
const DOC = { id: 'abc-123', docGroup: 'VBQPPL', docNum: '1/2026/NĐ-CP', title: 'Nghị định số 1/2026/NĐ-CP thử',
  docType: { name: 'Nghị định' }, issueDate: '2026-01-02T00:00:00', effFrom: '2026-02-01T00:00:00',
  partialEffTo: '2026-08-31T00:00:00', effStatus: { name: 'Hết hiệu lực một phần' }, documentContent: { id: 'x', content: '$26' } };
const ND = '<meta charset="utf-8"><style>p { margin: 0 }</style><p><b>CHÍNH PHỦ</b></p>'
  + '<p>Điều 1. Phạm vi điều chỉnh</p><p>  Nghị định này quy định về đất &amp; nhà ở.</p><table><tr><td>a</td><td>b</td></tr></table>'
  + '<p>Điều 2. Hiệu lực thi hành</p><p>Có hiệu lực từ ngày 01 tháng 02 năm 2026.</p>';

test('nhận mã từ link mới, link cũ ItemID, mã trần; từ chối thứ khác', () => {
  assert.strictEqual(T.layMa('https://vbpl.vn/van-ban/chi-tiet/nghi-dinh-so-123-2024-nd-cp-quy-dinh--174275'), '174275');
  assert.strictEqual(T.layMa('https://vbpl.vn/van-ban/chi-tiet/thong-tu--52a5f5a0-a1fa-11f1-9e30-d727e74a61bb'), '52a5f5a0-a1fa-11f1-9e30-d727e74a61bb');
  assert.strictEqual(T.layMa('https://vbpl.vn/TW/Pages/vbpq-toanvan.aspx?ItemID=179644&dvid=41'), '179644');
  assert.strictEqual(T.layMa('174275'), '174275');
  assert.throws(() => T.layMa('https://thuvienphapluat.vn/van-ban/abc'), /Không nhận ra/);
});

test('đọc trang: thông tin, toàn văn đúng số byte (chữ có dấu), bỏ style, đổi thực thể', () => {
  const t = T.docTrang(trangGia(DOC, ND));
  assert.strictEqual(t.so_hieu, '1/2026/NĐ-CP');
  assert.strictEqual(t.tinh_trang, 'Hết hiệu lực một phần');
  assert.strictEqual(t.hieu_luc_tu, '2026-02-01');
  assert.strictEqual(t.het_mot_phan_tu, '2026-08-31');
  assert.strictEqual(t.hop_nhat, false);
  assert.strictEqual(t.so_dieu, 2); // "Điều 99" ở khối sau không lọt vào
  assert.match(t.nguon, /--abc-123$/);
  assert.match(t.toan_van, /^CHÍNH PHỦ\n/);
  assert.match(t.toan_van, /đất & nhà ở/);
  assert.doesNotMatch(t.toan_van, /margin|Điều 99/);
  assert.strictEqual(T.hieuLucDoc(t, new Date(2026, 11, 21)),
    'Hết hiệu lực một phần, hiệu lực từ 01/02/2026, hết hiệu lực một phần từ 31/08/2026 (vbpl.vn, đọc 21/12/2026)');
});

test('văn bản hợp nhất: không có ô tình trạng thì nói rõ phải xem văn bản gốc', () => {
  const t = T.docTrang(trangGia({ ...DOC, docGroup: 'VBHN', effStatus: null, partialEffTo: null }, ND));
  assert.strictEqual(t.hop_nhat, true);
  assert.match(T.hieuLucDoc(t), /^Văn bản hợp nhất — xem tình trạng hiệu lực ở trang văn bản gốc/);
});

test('trang không có toàn văn chữ / không có Điều / không phải trang văn bản: dừng', () => {
  assert.throws(() => T.docTrang(trangGia({ ...DOC, documentContent: null }, ND)), /không có toàn văn dạng chữ/);
  assert.throws(() => T.docTrang(trangGia(DOC, '<p>Bản scan</p>')), /không có "Điều N\."/);
  assert.throws(() => T.docTrang('<html>trang chủ</html>'), /không thấy initialDoc/);
});

test('dòng lệnh --html: ghi .txt, in JSON; không ghi đè khi thiếu --ghi-de', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'vbpl-'));
  const html = path.join(d, 'trang.html'), ra = path.join(d, 'nd.txt');
  fs.writeFileSync(html, trangGia(DOC, ND));
  const script = path.join(__dirname, '../chung/scripts/tai_vbpl.js');
  const kq = JSON.parse(execFileSync(process.execPath, [script, '--html', html, '--ra', ra], { encoding: 'utf8' }));
  assert.strictEqual(kq.so_dieu, 2);
  assert.ok(!('toan_van' in kq));
  assert.match(fs.readFileSync(ra, 'utf8'), /Điều 2\. Hiệu lực thi hành/);
  assert.throws(() => execFileSync(process.execPath, [script, '--html', html, '--ra', ra], { stdio: 'pipe' }), /đã có/);
});
