'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { giuKhoiKy } = require('../chung/scripts/can_trang.js');

const p = (s) => `<w:p><w:r><w:t>${s}</w:t></w:r></w:p>`;
const bang = (...o) => `<w:tbl><w:tr>${o.map((c) => `<w:tc>${p(c)}</w:tc>`).join('')}</w:tr></w:tbl>`;

test('khối ký của biên bản nhiều bên (không có "Nơi nhận") cũng giữ liền đoạn cuối', () => {
  const ra = giuKhoiKy(p('Đoạn cuối.') + bang('NGƯỜI XÁC MINH (Ký, ghi rõ họ tên)', 'NGƯỜI GHI (Ký, ghi rõ họ tên)'));
  assert.match(ra, /keepNext[\s\S]*Đoạn cuối/);
  assert.match(ra, /cantSplit/);
});
test('bảng nội dung thường không bị coi là khối ký', () => {
  const xml = p('Danh sách:') + bang('STT', 'Họ tên');
  assert.equal(giuKhoiKy(xml), xml);
});
