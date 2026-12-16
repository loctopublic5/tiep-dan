'use strict';
// Phiếu đề xuất xử lý đơn ra Word, từ don.json mẫu (dữ liệu giả) trong SKILL.md của tiep-nhan-don.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const L = require('../chung/scripts/docx_lib.js');
const { raPhieu } = require('../chung/scripts/phieu_don.js');

const SKILL = fs.readFileSync(path.join(__dirname, '../skills/tiep-nhan-don/SKILL.md'), 'utf8');
const mau = () => JSON.parse(SKILL.match(/## `don.json` mẫu[\s\S]*?```json\n([\s\S]*?)```/)[1]);
const xmlDocx = (f) => L.layNoiDung(L.docZip(f), 'word/document.xml');
const chuDocx = (f) => xmlDocx(f).replace(/<[^>]+>/g, '');

test('phieu_don: chưa chốt in rõ CHƯA CHỐT, ô trống in CẦN ĐIỀN, không ghi đè', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phieu-'));
  const d = mau(); d.nguoi_gui.dia_chi = '';
  const f = path.join(dir, 'don.json'); fs.writeFileSync(f, JSON.stringify(d));
  const { ra } = raPhieu(f);
  const chu = chuDocx(ra);
  assert.match(chu, /PHIẾU ĐỀ XUẤT XỬ LÝ ĐƠN/);
  assert.match(chu, /CHƯA CHỐT/);
  assert.match(chu, /Kiến nghị, phản ánh/);
  assert.match(chu, /«CẦN ĐIỀN»/);
  assert.match(chu, /06\/01\/2027/);
  assert.throws(() => raPhieu(f));
  const xml = xmlDocx(ra), bangKy = xml.slice(xml.lastIndexOf('<w:tbl>'));
  assert.match(bangKy, /<w:cantSplit\/>/, 'khối ký không tách trang');
  const doanTruoc = xml.slice(0, xml.lastIndexOf('<w:tbl>')).match(/<w:p>(?:(?!<w:p>)[\s\S])*<\/w:p>$/)[0];
  assert.match(doanTruoc, /<w:keepNext\/>[\s\S]*CHƯA CHỐT/, 'đoạn cuối đi cùng khối ký');
  d.da_chot = { nguoi: 'cán bộ tiếp dân', ngay: '2027-01-07', sua: [] }; d.de_xuat.loai = 'to_cao';
  fs.writeFileSync(f, JSON.stringify(d));
  const chu2 = chuDocx(raPhieu(f, true).ra);
  assert.match(chu2, /Cán bộ đã chốt/);
  assert.match(chu2, /giữ bí mật người tố cáo/);
});
