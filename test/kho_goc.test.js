'use strict';
// Kho gốc đi theo plugin: bổ sung vào kho sống, không đè phần cán bộ. File này dùng nguyên văn ở cả hai plugin.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const K = require('../chung/scripts/kho_luat.js');

const GOC = path.join(__dirname, '../chung/assets/kho');
const SCRIPT = path.join(__dirname, '../chung/scripts/kho_luat.js');
const docJson = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const tam = () => fs.mkdtempSync(path.join(os.tmpdir(), 'khogoc-'));
const vbCua = (kho, ma) => docJson(path.join(kho, 'danh_muc.json')).van_ban.find(v => v.ma === ma);
const ghiGoc = (goc, nap_ngay, chu) => fs.writeFileSync(path.join(goc, 'luat_x.json'), JSON.stringify({
  van_ban: { ma: 'luat_x', so_hieu: '1/2026', ten: 'Luật X', kiem_tra: [{ ngay: nap_ngay, bac: 'A', noi_dung: 'còn' }], toan_van: { nap_ngay } },
  tep: { 'dieu-1.txt': chu } }));

test('kho gốc: đủ văn bản của can_cu.json, số điều khớp, không lộ đường dẫn máy người làm', () => {
  const co = new Set();
  for (const f of fs.readdirSync(GOC)) {
    const { van_ban: v, tep } = docJson(path.join(GOC, f));
    assert.strictEqual(f, `${v.ma}.json`);
    co.add(v.ma);
    if (v.toan_van) {
      assert.strictEqual(Object.keys(tep).filter(t => t.startsWith('dieu-')).length, v.toan_van.so_dieu, v.ma);
      assert.doesNotMatch(v.toan_van.file, /[\\/]/, v.ma);
    }
  }
  for (const v of docJson(path.join(__dirname, '../chung/assets/can_cu.json')).van_ban) assert.ok(co.has(v.ma), `${v.ma}: chưa có trong kho gốc, chạy xuat-goc`);
});

test('napGoc: chép bản mới hơn, giữ bản cán bộ nạp sau, giữ điều lưu lẻ và ô cán bộ sửa', () => {
  const goc = tam(), kho = tam(), dieu = path.join(kho, 'dieu/luat_x/dieu-1.txt');
  ghiGoc(goc, '2026-12-01', 'bản 1');
  assert.deepStrictEqual(K.napGoc(kho, goc), { them: ['luat_x'], toan_van: ['luat_x'] });
  const dm = path.join(kho, 'danh_muc.json'), j = docJson(dm);
  j.van_ban[0].ten = 'tên cán bộ sửa';
  fs.writeFileSync(dm, JSON.stringify(j));
  const lucGhi = fs.statSync(dm).mtimeMs;
  assert.deepStrictEqual(K.napGoc(kho, goc), { them: [], toan_van: [] });
  assert.strictEqual(fs.statSync(dm).mtimeMs, lucGhi, 'không đổi gì thì không ghi lại');

  ghiGoc(goc, '2027-01-10', 'bản 2');
  assert.deepStrictEqual(K.napGoc(kho, goc).toan_van, ['luat_x']);
  assert.strictEqual(fs.readFileSync(dieu, 'utf8'), 'bản 2');
  assert.strictEqual(vbCua(kho, 'luat_x').ten, 'tên cán bộ sửa');
  assert.strictEqual(vbCua(kho, 'luat_x').kiem_tra.length, 2);

  const j2 = docJson(dm); j2.van_ban[0].toan_van.nap_ngay = '2027-02-01'; fs.writeFileSync(dm, JSON.stringify(j2));
  fs.writeFileSync(dieu, 'cán bộ nạp sau');
  ghiGoc(goc, '2027-01-20', 'bản 3');
  assert.deepStrictEqual(K.napGoc(kho, goc).toan_van, []);
  assert.strictEqual(fs.readFileSync(dieu, 'utf8'), 'cán bộ nạp sau');

  // mới lưu lẻ Điều 9, chưa có toàn văn: chép toàn văn vào, không xoá điều đã lưu
  const kho2 = tam();
  fs.writeFileSync(path.join(kho2, 'danh_muc.json'), JSON.stringify({ van_ban: [{ ma: 'luat_x', toan_van: null }] }));
  fs.mkdirSync(path.join(kho2, 'dieu/luat_x'), { recursive: true });
  fs.writeFileSync(path.join(kho2, 'dieu/luat_x/dieu-9.txt'), 'lưu lẻ');
  K.napGoc(kho2, goc);
  assert.deepStrictEqual(fs.readdirSync(path.join(kho2, 'dieu/luat_x')), ['dieu-1.txt', 'dieu-9.txt']);
});

test('xuatGoc: chép danh mục và toàn văn, không chép nhật ký tra cứu', () => {
  const goc = tam(), kho = tam(), ra = path.join(tam(), 'kho');
  ghiGoc(goc, '2026-12-01', 'bản 1');
  K.napGoc(kho, goc);
  fs.writeFileSync(path.join(kho, 'nhat_ky.jsonl'), '{"cau_hoi":"hồ sơ riêng"}\n');
  assert.strictEqual(K.xuatGoc(kho, ra), 1);
  assert.deepStrictEqual(fs.readdirSync(ra), ['luat_x.json']);
  assert.strictEqual(docJson(path.join(ra, 'luat_x.json')).tep['dieu-1.txt'], 'bản 1');
});

test('máy mới, bỏ --kho: tra được ngay, kho ở thư mục người dùng; có `Kho luật/` gần đó thì dùng kho đó', () => {
  const nha = tam(), lam = tam();
  const chay = (cwd, ...a) => execFileSync(process.execPath, [SCRIPT, ...a], { cwd, encoding: 'utf8', env: { ...process.env, USERPROFILE: nha, HOME: nha } });
  assert.match(chay(lam, 'xem', '--ma', 'luat_tiep_cong_dan', '--dieu', '9'), /Điều 9\./);
  assert.ok(fs.existsSync(path.join(nha, 'Kho luật Quốc Oai/danh_muc.json')));
  assert.deepStrictEqual(fs.readdirSync(lam), [], 'không để gì vào thư mục đang làm');
  fs.mkdirSync(path.join(lam, 'Kho luật'));
  fs.writeFileSync(path.join(lam, 'Kho luật/danh_muc.json'), '{"van_ban":[]}');
  fs.mkdirSync(path.join(lam, 'Tiếp dân'));
  chay(path.join(lam, 'Tiếp dân'), 'khoi-tao');
  assert.ok(fs.existsSync(path.join(lam, 'Kho luật/dieu/luat_tiep_cong_dan/dieu-9.txt')));
});

test('tim: điều cuối ôm phụ lục dài không lấn điều đúng chủ đề', () => {
  const goc = tam(), kho = tam();
  fs.writeFileSync(path.join(goc, 'x.json'), JSON.stringify({ van_ban: { ma: 'x', ten: 'X', toan_van: { nap_ngay: '2026-12-01' } }, tep: {
    'dieu-5.txt': 'Điều 5. Thụ lý khiếu nại\nTrong thời hạn quy định, người có thẩm quyền thụ lý khiếu nại.',
    'dieu-9.txt': 'Điều 9. Hiệu lực thi hành\n' + (`Mẫu số. Thụ lý khiếu nại. ${'nội dung khác '.repeat(25)}\n`).repeat(600) } }));
  K.napGoc(kho, goc);
  assert.strictEqual(K.tim(kho, 'thụ lý khiếu nại').dieu[0].dieu, '5');
});
