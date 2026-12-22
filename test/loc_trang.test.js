// Chạy từ gốc repo: node --test
'use strict';
process.env.KHONG_DO_TRANG = '1'; // không mở Word đo trang trong test
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { dsHoSo } = require('../chung/scripts/loc_trang.js');

test('lô: mỗi thư mục con là một hồ sơ, PDF rời mỗi file một hồ sơ', () => {
  const lo = fs.mkdtempSync(path.join(os.tmpdir(), 'lo-'));
  const tao = (p) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, ''); };
  tao(path.join(lo, 'Nguyễn Văn A', '10 Trích đo.pdf'));
  tao(path.join(lo, 'Nguyễn Văn A', '2 GCN.pdf'));
  tao(path.join(lo, 'Nguyễn Văn A', 'phụ', '1 Đơn.pdf'));
  tao(path.join(lo, 'Nguyễn Văn A', 'ghi chú.txt'));
  tao(path.join(lo, 'Trần Thị B.pdf'));
  fs.mkdirSync(path.join(lo, 'thư mục rỗng'));

  const ds = dsHoSo({ 'thu-muc': lo });
  assert.deepStrictEqual(ds.map((h) => h.ten), ['Nguyễn Văn A', 'Trần Thị B']);
  // xếp theo số tự nhiên: "2 GCN" trước "10 Trích đo"; thư mục con "phụ" sau cùng
  assert.deepStrictEqual(ds[0].pdfs.map((p) => path.basename(p)), ['2 GCN.pdf', '10 Trích đo.pdf', '1 Đơn.pdf']);
  assert.strictEqual(ds[1].pdfs.length, 1);

  // --pdf <thư mục>: cả thư mục là MỘT hồ sơ
  const mot = dsHoSo({ pdf: path.join(lo, 'Nguyễn Văn A') });
  assert.strictEqual(mot.length, 1);
  assert.strictEqual(mot[0].pdfs.length, 3);

  // thư mục "Trần Thị B/" cạnh file "Trần Thị B.pdf": trùng thư mục kết quả → dừng
  tao(path.join(lo, 'trần thị b', 'GCN.pdf'));
  assert.throws(() => dsHoSo({ 'thu-muc': lo }), /cùng tên/);
  fs.rmSync(lo, { recursive: true, force: true });
});
