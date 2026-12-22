'use strict';
// Khung plugin: manifest, 9 skill, file dữ liệu, kho luật khởi tạo được, repo qua chốt chặn đóng gói.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { kiemTra, danhSachDongGoi } = require('../dong_goi.js');
const K = require('../chung/scripts/kho_luat.js');

const GOC = path.join(__dirname, '..');
const docJson = p => JSON.parse(fs.readFileSync(path.join(GOC, p), 'utf8'));
const SKILL = ['tiep-nhan-don', 'giao-don', 'don-doc', 'tra-cuu-luat', 'bao-cao-tcd', 'kntc-thu-tuc',
  'tiep-cong-dan', 'bao-cao-pctn', 'ke-hoach-nam'];

test('plugin.json: tên tiep-dan, có version', () => {
  const m = docJson('.claude-plugin/plugin.json');
  assert.strictEqual(m.name, 'tiep-dan');
  assert.match(m.version, /^\d+\.\d+\.\d+$/);
});

test('đủ 9 skill, frontmatter name trùng thư mục, có description', () => {
  assert.deepStrictEqual(fs.readdirSync(path.join(GOC, 'skills')).sort(), [...SKILL].sort());
  for (const ten of SKILL) {
    const s = fs.readFileSync(path.join(GOC, 'skills', ten, 'SKILL.md'), 'utf8');
    const fm = s.match(/^---\n([\s\S]*?)\n---\n/);
    assert.ok(fm, `${ten}: thiếu frontmatter`);
    assert.match(fm[1], new RegExp(`^name: ${ten}$`, 'm'));
    const mo = fm[1].match(/^description: (.+)$/m);
    assert.ok(mo && JSON.parse(mo[1]).length > 50, `${ten}: description quá ngắn`);
  }
});

test('can_cu.json, thoi_han.json, linh_vuc_don_vi.json khớp nhau', () => {
  const vb = docJson('chung/assets/can_cu.json').van_ban;
  const ma = new Set(vb.map(v => v.ma));
  assert.strictEqual(ma.size, vb.length, 'mã văn bản trùng');
  for (const v of vb) {
    assert.ok(v.ma && v.so_hieu && v.ten && v.loai && v.co_quan, `${v.ma}: thiếu trường`);
    for (const s of v.dung_cho) assert.ok(SKILL.includes(s), `${v.ma}: dung_cho '${s}' không phải skill`);
  }
  for (const b of docJson('chung/assets/khung/thoi_han.json').buoc)
    assert.ok(ma.has(b.can_cu), `thoi_han ${b.ma}: can_cu '${b.can_cu}' không có trong can_cu.json`);
  assert.ok(docJson('chung/assets/linh_vuc_don_vi.json').linh_vuc.every(l => l.ma && l.don_vi));
  assert.ok('gia_tri' in docJson('chung/assets/cau_hinh_phong.json'));
});

test('kho luật: khoi-tao từ can_cu.json, chạy lại không thêm, soat chạy được', () => {
  const kho = fs.mkdtempSync(path.join(os.tmpdir(), 'kho-'));
  assert.strictEqual(K.khoiTao(kho).length, docJson('chung/assets/can_cu.json').van_ban.length);
  assert.deepStrictEqual(K.khoiTao(kho), []);
  assert.deepStrictEqual(K.soat(kho, '2026-12-14').loi, []);
});

test('kho luật: nạp kèm --bac ghi lần kiểm, văn bản hết chưa_kiem_tra; --bac thiếu link thì từ chối', () => {
  const kho = fs.mkdtempSync(path.join(os.tmpdir(), 'kho-'));
  K.khoiTao(kho);
  const f = path.join(kho, 'vb.txt');
  fs.writeFileSync(f, 'NGHỊ ĐỊNH\n' + 'Điều 1. Phạm vi\nNội dung thử nghiệm đủ dài. '.repeat(20) + '\nĐiều 2. Hiệu lực\nCó hiệu lực.\n');
  assert.throws(() => K.nap(kho, 'nd_154_2026', f, { bac: 'A', hieuLuc: 'Còn hiệu lực', nguon: 'tải về' }));
  K.nap(kho, 'nd_154_2026', f, { bac: 'A', hieuLuc: 'Còn hiệu lực', nguon: 'https://vbpl.vn/x' });
  const hom = new Date().toISOString().slice(0, 10);
  assert.ok(!K.soat(kho, hom).chua_kiem_tra.some(x => x.startsWith('nd_154_2026')));
});

test('đóng gói: repo hiện tại qua kiểm tra', () => {
  const ds = [];
  const di = d => { for (const e of fs.readdirSync(path.join(GOC, d), { withFileTypes: true })) e.isDirectory() ? di(`${d}/${e.name}`) : ds.push(`${d}/${e.name}`); };
  ['.claude-plugin', 'chung', 'skills'].forEach(di);
  assert.deepStrictEqual(kiemTra(ds), []);
});

test('đóng gói: chỉ có skill đã làm xong', () => {
  const skill = danhSachDongGoi().filter(p => p.endsWith('/SKILL.md')).map(p => p.split('/')[1]);
  assert.deepStrictEqual(skill, ['tiep-nhan-don', 'tra-cuu-luat']);
});
