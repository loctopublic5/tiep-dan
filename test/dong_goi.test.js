'use strict';
// Chốt chặn đóng gói — chép nguyên từ test/khung.test.js của noi_vu-tu_phap (các bài "đóng gói:"), xem chung/PHIEN_BAN.md.
const test = require('node:test');
const assert = require('node:assert');
const { kiemTra, chuOffice } = require('../dong_goi.js');

test('đóng gói: chặn PDF, tên có dấu, số căn cước, số điện thoại; cho qua file sạch', () => {
  const doc = p => ({ 'chung/a.md': 'CCCD 001062050325', 'chung/b.md': 'gọi 0986566566', 'chung/c.md': 'sạch' })[p] || '';
  const loi = kiemTra(['chung/hs.pdf', 'chung/Tờ trình.md', 'chung/a.md', 'chung/b.md', 'chung/c.md', 'skills/x/m.docx'], doc);
  assert.strictEqual(loi.length, 5, loi.join('\n'));
  assert.ok(!loi.some(l => l.startsWith('chung/c.md')));
});

test('đóng gói: bắt số điện thoại có dấu chấm, cách, gạch; bỏ qua ngày tháng và số văn bản', () => {
  const co = ['ĐT: 0912.345.678', 'số 033.866.1234', 'gọi 0986 566 566', '0912-345-678',
    'máy bàn 024-3834-5678', '(024) 3834 5678', '02438345678', '0221.3864.123'];
  const khong = ['ngày 01.01.2026', 'Số 3879/UBND-VP', 'mã 1.012756', 'giờ 08.30', 'dãy 0123456789012'];
  for (const s of co) assert.strictEqual(kiemTra(['chung/x.md'], () => s).length, 1, s);
  for (const s of khong) assert.deepStrictEqual(kiemTra(['chung/x.md'], () => s), [], s);
});

test('đóng gói: đọc chữ trong .xlsx và .docx (cả số bị Word cắt run, đầu trang); hai ô số liền nhau không ghép', () => {
  const zip = o => Object.entries(o).map(([ten, xml]) => ({ ten, cach: 0, duLieuNen: Buffer.from(xml) }));
  const coLoi = cacMuc => kiemTra(['chung/assets/mau/x.xlsx'], () => chuOffice(cacMuc)).length;
  assert.strictEqual(coLoi(zip({ 'xl/sharedStrings.xml': '<sst><si><t>ĐT 0912.345.678</t></si></sst>' })), 1);
  assert.strictEqual(coLoi(zip({ 'xl/worksheets/sheet1.xml': '<c t="inlineStr"><is><t>001062050325</t></is></c>' })), 1);
  assert.strictEqual(coLoi(zip({ 'xl/worksheets/sheet2.xml': '<c><v>0</v></c><c><v>12345678</v></c>' })), 0);
  assert.strictEqual(coLoi(zip({ 'word/document.xml': '<w:p><w:r><w:t>0912</w:t></w:r><w:r><w:t>.345.678</w:t></w:r></w:p>' })), 1);
  assert.strictEqual(coLoi(zip({ 'word/header1.xml': '<w:p><w:t>0986566566</w:t></w:p>' })), 1);
  assert.strictEqual(coLoi(zip({ 'xl/styles.xml': '<numFmt formatCode="0912345678"/>', 'xl/sharedStrings.xml': '<t>sạch</t>' })), 0);
});

test('đóng gói: ô Excel kiểu số mất số 0 đầu vẫn bị bắt; số nhỏ, ô chuỗi thì không', () => {
  const o = c => chuOffice([{ ten: 'xl/worksheets/sheet1.xml', cach: 0, duLieuNen: Buffer.from(c) }]);
  const coLoi = c => kiemTra(['chung/assets/mau/x.xlsx'], () => o(c)).length;
  for (const v of ['912345678', '386612345', '2438345678', '1062050325', '79123456789'])
    assert.ok(coLoi(`<c r="A1" s="3"><v>${v}</v></c>`) >= 1, v); // 2438345678 khớp cả máy bàn lẫn căn cước
  assert.strictEqual(coLoi('<c r="A1" t="n"><v>912345678</v></c>'), 1);
  for (const c of ['<c r="A1"><v>12345678</v></c>', '<c r="A1"><v>2026</v></c>', '<c r="A1"><v>99123456789</v></c>',
    '<c r="A1" t="s"><v>912345678</v></c>', '<c r="A1"><f>SUM(B1:B9)</f><v>28</v></c>'])
    assert.strictEqual(coLoi(c), 0, c);
});

