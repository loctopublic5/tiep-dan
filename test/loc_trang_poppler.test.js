'use strict';
process.env.KHONG_DO_TRANG = '1'; // không mở Word đo trang trong test
// Cần poppler trên PATH. Không có (hoặc pdftotext là của xpdf, như trong Git Bash) thì bỏ qua.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const GOC = path.join(__dirname, '../chung');
const { timPoppler, locMotHoSo } = require(path.join(GOC, 'scripts/loc_trang.js'));

/** PDF một trang, nội dung là một content stream thô — đủ để poppler đọc, không cần thư viện. */
function taoPdf(file, noiDung) {
  const obj = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${noiDung.length} >>\nstream\n${noiDung}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const viTri = obj.map((o, i) => { const v = pdf.length; pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; return v; });
  const xref = pdf.length;
  pdf += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${viTri.map((v) => `${String(v).padStart(10, '0')} 00000 n \n`).join('')}`;
  pdf += `trailer\n<< /Size ${obj.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  fs.writeFileSync(file, pdf, 'latin1');
}

test('hồ sơ trộn file có chữ với file scan: trang scan vẫn được giữ', { skip: !timPoppler() && 'không có poppler' }, () => {
  const lo = fs.mkdtempSync(path.join(os.tmpdir(), 'lo-'));
  const hoSo = path.join(lo, 'Nguyễn Văn A');
  fs.mkdirSync(hoSo);
  // file 1: trang có lớp chữ (như PDF ký số); file 2: trang chỉ có hình, không chữ (như bản scan)
  taoPdf(path.join(hoSo, '1 đơn.pdf'), 'BT /F1 14 Tf 50 750 Td (DON KIEN NGHI ve viec lan chiem loi di chung cua thon, de nghi UBND xa kiem tra) Tj ET');
  taoPdf(path.join(hoSo, '2 sơ đồ.pdf'), '0 0 0 rg 100 200 395 450 re f');
  const ra = path.join(lo, 'ra');
  const cauHinh = JSON.parse(fs.readFileSync(path.join(GOC, 'assets/tu_khoa_moc.json'), 'utf8'));

  const kq = locMotHoSo({ ten: 'Nguyễn Văn A', pdfs: [path.join(hoSo, '1 đơn.pdf'), path.join(hoSo, '2 sơ đồ.pdf')] }, ra, cauHinh, {});

  assert.strictEqual(kq.lan, 'tron');
  assert.deepStrictEqual(kq.nguon_trang, [
    { file: '1 đơn.pdf', tu: 1, den: 1 }, { file: '2 sơ đồ.pdf', tu: 2, den: 2 },
  ]);
  assert.deepStrictEqual(kq.moc.don_de_nghi, [1]);
  assert.deepStrictEqual(kq.chu, ['trang-001.txt']);
  assert.deepStrictEqual(kq.anh, ['trang-002.jpg']);
  assert.ok(fs.existsSync(path.join(ra, 'Nguyễn Văn A', 'trang-002.jpg')));
  fs.rmSync(lo, { recursive: true, force: true });
});
