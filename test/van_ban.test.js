'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
process.env.KHONG_DO_TRANG = '1';
const L = require('../chung/scripts/docx_lib.js');
const V = require('../chung/scripts/van_ban.js');
const { thuMuc } = require('./bieu_gia.js');

const chu = (f) => L.chuPhang(L.layNoiDung(L.docZip(f), 'word/document.xml'));
const don = (dir, loai, them = {}) => {
  const f = path.join(dir, `${loai}.json`);
  fs.writeFileSync(f, JSON.stringify({ ngay_nhan: '2027-01-06', nguon: 'Bưu điện', nguoi_gui: { ho_ten: 'Ngô Thị Kín', dia_chi: 'thôn Bí Mật, xã Quốc Oai', so_nguoi: 1 },
    tom_tat: 'việc san lấp ao chung', yeu_cau: 'kiểm tra', de_xuat: { loai, linh_vuc: 'dat_dai', don_vi: 'Phòng HT-NN và MT' }, da_chot: { nguoi: 'cán bộ', ngay: '2027-01-07' }, giao: { han: '2027-01-20' }, ...them }));
  return f;
};

test('mọi mẫu: căn cứ có trong can_cu.json và chưa hết hiệu lực; soạn được khi chưa có dữ liệu gì', () => {
  const vb = new Map(JSON.parse(fs.readFileSync(path.join(__dirname, '../chung/assets/can_cu.json'), 'utf8')).van_ban.map((v) => [v.ma, v]));
  const dir = thuMuc(), ds = V.dsMau();
  assert.ok(ds.length >= 41);
  for (const m of ds) {
    for (const c of (m.can_cu || '').split(/[,\s]+/).filter(Boolean)) {
      assert.ok(vb.has(c), `${m.ma}: căn cứ ${c} không có trong can_cu.json`);
      assert.ok(!vb.get(c).het_hieu_luc, `${m.ma}: căn cứ ${c} đã hết hiệu lực`);
    }
    const f = path.join(dir, `${m.ma}.docx`);
    V.soan({ mau: m.ma, ra: f, ngay: '2027-01-08' });
    assert.ok(!/\{\{|\]\]|undefined|\[object/.test(chu(f)), `${m.ma}: còn ký hiệu mẫu trong văn bản`);
  }
});

test('mọi skill chỉ nhắc mẫu có thật', () => {
  const ma = new Set(V.dsMau().map((m) => m.ma)), goc = path.join(__dirname, '../skills');
  for (const s of fs.readdirSync(goc)) for (const m of fs.readFileSync(path.join(goc, s, 'SKILL.md'), 'utf8').matchAll(/`((?!giay_to_kem)(?:kn|tc|chuyen|huong_dan|ke_hoach|bao_cao|giay|lich|bien|thong_bao|tu_choi|phieu|phuc|giao|de_nghi)_\w+)`/g)) assert.ok(ma.has(m[1]), `${s}: không có mẫu ${m[1]}`);
});

test('văn bản giao đơn: điền từ don.json, chưa chốt thì từ chối, không ghi đè', () => {
  const dir = thuMuc(), ra = path.join(dir, 'giao.docx');
  const r = V.soan({ mau: 'giao_don', ra, don: don(dir, 'kien_nghi_phan_anh'), ngay: '2027-01-08' });
  const c = chu(ra);
  assert.ok(c.includes('Ngô Thị Kín') && c.includes('20/01/2027') && c.includes('Phòng Hạ tầng'));
  assert.ok(r.can_dien.some((x) => /người ký/.test(x)), 'chưa có tên người ký thì phải báo');
  assert.throws(() => V.soan({ mau: 'giao_don', ra, don: don(dir, 'kien_nghi_phan_anh') }), /đã có/);
  assert.throws(() => V.soan({ mau: 'giao_don', ra: path.join(dir, 'b.docx'), don: don(dir, 'khieu_nai', { da_chot: null }) }), /da_chot/);
  assert.throws(() => V.soan({ mau: 'kn_thong_bao_thu_ly', ra: path.join(dir, 'c.docx'), don: don(dir, 'to_cao') }), /dùng cho đơn/);
});

test('đơn tố cáo: không mẫu nào lộ người tố cáo, trừ mẫu gửi chính người đó hoặc hồ sơ nội bộ', () => {
  const dir = thuMuc();
  for (const m of V.dsMau().filter((x) => (!x.loai_don || x.loai_don.includes('to_cao')) && x.gui_nguoi_to_cao !== 'co')) {
    const ra = path.join(dir, `tc_${m.ma}.docx`);
    try { V.soan({ mau: m.ma, ra, don: don(dir, 'to_cao') }); } catch (e) { assert.match(e.message, /không dùng cho đơn tố cáo/); continue; }
    assert.ok(!/Ngô Thị Kín|Bí Mật/.test(chu(ra)), `${m.ma} lộ người tố cáo`);
  }
  // Tên nằm trong phần tóm tắt: từ chối, không ra file.
  const ra = path.join(dir, 'lo.docx');
  assert.throws(() => V.soan({ mau: 'giao_don', ra, don: don(dir, 'to_cao', { tom_tat: 'bà Ngô thị  Kín tố cáo trưởng thôn' }) }), /đang lộ họ tên/);
  assert.ok(!fs.existsSync(ra));
  // Không có don.json, chỉ ghi loai_don: vẫn phải giấu.
  const r2 = path.join(dir, 'tay.docx');
  V.soan({ mau: 'giao_don', ra: r2, duLieu: { loai_don: 'tố cáo', ho_ten: 'Ngô Thị Kín', dia_chi: 'thôn Bí Mật', tom_tat: 'x' } });
  assert.ok(!/Ngô Thị Kín|Bí Mật/.test(chu(r2)));
});
