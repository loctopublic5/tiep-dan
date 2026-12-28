#!/usr/bin/env node
/**
 * kho_luat.js — "bộ nhớ" tra cứu luật của phòng: danh mục văn bản + toàn văn từng điều + nhật ký tra cứu,
 * dùng lại giữa các phiên. Plugin mang sẵn kho gốc (assets/kho, chỉ đọc); kho sống nằm ngoài plugin để cập nhật
 * plugin không mất phần cán bộ tra thêm.
 *
 * Bỏ --kho: dùng `Kho luật/` ở thư mục đang đứng hoặc thư mục cha nếu có, không thì `Kho luật Quốc Oai/` trong
 * thư mục người dùng (hai plugin dùng chung); lệnh nào cũng tự tạo, tự bổ sung từ kho gốc trước khi chạy.
 *
 *   node kho_luat.js khoi-tao [--kho "<kho>"]
 *        Tạo kho hoặc bổ sung từ assets/can_cu.json và kho gốc, in đường dẫn kho. Không đè ô đã có; toàn văn chỉ
 *        thay khi bản của plugin nạp sau bản trong kho.
 *   node kho_luat.js xuat-goc --kho <kho>
 *        Người làm plugin: chép danh mục và toàn văn của kho vào assets/kho. Không chép nhật ký tra cứu.
 *   node kho_luat.js nap --kho <kho> --ma <mã> --file <văn bản .docx|.pdf có chữ|.txt> [--hop-nhat] [--nguon "<mô tả/link>"]
 *        [--bac A|B --hieu-luc "<tình trạng hiệu lực đọc ở trang nguồn>"]
 *        Tách toàn văn thành từng điều: dieu/<mã>/dieu-173.txt, muc_luc.txt. 0 token. --hop-nhat khi file là
 *        văn bản hợp nhất (VBHN) — bản đã gộp các luật sửa đổi. --bac + --hieu-luc: tải từ trang chính thức và đã
 *        đọc tình trạng hiệu lực ở đó thì ghi luôn một lần kiểm (cần --nguon là link).
 *   node kho_luat.js tim --kho <kho> "<từ khoá>" [--ma <mã>]
 *        Tìm trong toàn văn đã nạp và nhật ký tra cứu cũ. Không tốn lượt connector.
 *   node kho_luat.js xem --kho <kho> --ma <mã> --dieu <số>
 *   node kho_luat.js luu-dieu --kho <kho> --ma <mã> --dieu <số> --bac A|B --nguon "<link>" --file <đoạn.txt>
 *        Lưu MỘT điều lấy được từ connector (khi chưa có toàn văn), để lần sau khỏi tra lại.
 *   node kho_luat.js ghi --kho <kho> --file <tra_cuu.json>
 *        Ghi một lượt tra cứu vào nhat_ky.jsonl (soát: văn bản có trong danh mục, nguồn có bậc).
 *   node kho_luat.js can-cu --kho <kho> --phieu <tham_dinh.json> [--hom-nay YYYY-MM-DD]
 *        Mỗi tiêu chí của phiếu thẩm định cần văn bản / điều nào, cái nào đã sẵn trong kho (kiểm bậc A/B
 *        còn hạn + có toàn văn điều), cái nào phải tra trước khi kết luận.
 *   node kho_luat.js soat --kho <kho> [--hom-nay YYYY-MM-DD]
 *        Văn bản chưa kiểm, kiểm quá hạn, sắp/vừa qua mốc hiệu lực, đã bị sửa mà toàn văn chưa hợp nhất.
 *
 * Bậc nguồn: A chính thức (Công báo, vbpl.vn, cổng Chính phủ/Quốc hội/Bộ/TP Hà Nội, bản ký đóng dấu);
 * B cơ sở dữ liệu có đối chiếu số ký hiệu + cơ quan (Lawgical); C báo chí, trang tổng hợp, kết quả
 * Perplexity/tìm web — chỉ để phát hiện, KHÔNG làm căn cứ.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ASSETS = path.join(__dirname, '../assets');
const KHO_GOC = path.join(ASSETS, 'kho'); // <mã>.json = { van_ban, tep: { 'dieu-1.txt': chữ } }: ít file hơn một file mỗi điều
const HAN_KIEM_TRA = 30;   // ngày: quá hạn thì kiểm lại hiệu lực trước khi trích
const SAP_MOC = 60;        // ngày: mốc hiệu lực trong khoảng này thì báo
const DEM_TU = 6000;       // ký tự đầu mỗi điều được tính điểm khi tìm
const BAC = ['A', 'B', 'C'];
const docJson = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const ghiJson = (p, o) => fs.writeFileSync(p, JSON.stringify(o, null, 2) + '\n');
class LoiDung extends Error {}
const dung = m => { throw new LoiDung(m); };

const boDau = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const p = kho => ({ dm: path.join(kho, 'danh_muc.json'), nk: path.join(kho, 'nhat_ky.jsonl'), dieu: path.join(kho, 'dieu') });
const khoMacDinh = (dang = process.cwd()) => [dang, path.dirname(dang)].map(d => path.join(d, 'Kho luật')).find(k => fs.existsSync(p(k).dm))
  || path.join(require('os').homedir(), 'Kho luật Quốc Oai');
const ngayNay = () => new Date().toISOString().slice(0, 10);
const cachNgay = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);

function moKho(kho) {
  if (!fs.existsSync(p(kho).dm)) dung(`Chưa có kho ở ${kho}. Chạy: node kho_luat.js khoi-tao --kho "${kho}"`);
  return docJson(p(kho).dm);
}
function timVb(dm, ma) { return dm.van_ban.find(v => v.ma === ma) || dung(`Không có văn bản mã '${ma}' trong danh mục. Thêm vào danh_muc.json trước (ma, so_hieu, co_quan, ten).`); }

/** Văn bản đã có: không đè gì của kho, chỉ điền ô còn trống và thêm lần kiểm / văn bản sửa đổi mới của bản plugin. */
function gop(v, h) {
  for (const [k, gt] of Object.entries(h)) if (typeof gt === 'string' && gt && !v[k]) v[k] = gt;
  const daCo = new Set((v.kiem_tra || []).map(x => x.ngay + x.bac + x.noi_dung));
  v.kiem_tra = [...(v.kiem_tra || []), ...(h.kiem_tra || []).filter(x => !daCo.has(x.ngay + x.bac + x.noi_dung))];
  v.sua_doi_boi = [...new Set([...(v.sua_doi_boi || []), ...(h.sua_doi_boi || [])])];
}

/** Gộp danh sách văn bản vào danh mục kho, trả về mã vừa thêm. Chỉ ghi khi có đổi: nhiều lệnh có thể chạy cùng lúc. */
function gopDanhMuc(kho, hat, sauGop = () => {}) {
  fs.mkdirSync(p(kho).dieu, { recursive: true });
  const cu = fs.existsSync(p(kho).dm) ? fs.readFileSync(p(kho).dm, 'utf8') : '';
  const dm = cu ? JSON.parse(cu) : { _ghi_chu: 'Kho luật của phòng. Sửa tay được; soát bằng kho_luat.js soat.', van_ban: [] };
  const truoc = JSON.stringify(dm);
  const co = new Map(dm.van_ban.map(v => [v.ma, v]));
  const moi = [];
  for (const h of hat) {
    if (co.has(h.ma)) gop(co.get(h.ma), h);
    else { const v = { kiem_tra: [], sua_doi_boi: [], ...h, toan_van: null }; dm.van_ban.push(v); co.set(h.ma, v); moi.push(h.ma); }
  }
  sauGop(co);
  if (!cu || JSON.stringify(dm) !== truoc) ghiJson(p(kho).dm, dm);
  return moi;
}

const khoiTao = kho => gopDanhMuc(kho, docJson(path.join(ASSETS, 'can_cu.json')).van_ban);

/** Bổ sung từ kho gốc của plugin. Toàn văn chỉ chép khi kho chưa có hoặc bản trong kho nạp trước bản của plugin. */
function napGoc(kho, goc = KHO_GOC) {
  const cac = fs.readdirSync(goc).filter(f => f.endsWith('.json')).map(f => docJson(path.join(goc, f)));
  const toanVan = [];
  const them = gopDanhMuc(kho, cac.map(g => g.van_ban), co => {
    for (const { van_ban: h, tep } of cac) {
      const v = co.get(h.ma);
      if (!h.toan_van || (v.toan_van && v.toan_van.nap_ngay >= h.toan_van.nap_ngay)) continue;
      const thuMuc = path.join(p(kho).dieu, h.ma);
      if (v.toan_van) fs.rmSync(thuMuc, { recursive: true, force: true });
      fs.mkdirSync(thuMuc, { recursive: true });
      for (const [ten, chu] of Object.entries(tep)) fs.writeFileSync(path.join(thuMuc, ten), chu);
      v.toan_van = h.toan_van;
      toanVan.push(h.ma);
    }
  });
  return { them, toan_van: toanVan };
}

function xuatGoc(kho, goc = KHO_GOC) {
  const dm = moKho(kho);
  fs.rmSync(goc, { recursive: true, force: true });
  fs.mkdirSync(goc, { recursive: true });
  for (const v of dm.van_ban) {
    const thuMuc = path.join(p(kho).dieu, v.ma);
    const tep = v.toan_van ? Object.fromEntries(fs.readdirSync(thuMuc).sort().map(f => [f, fs.readFileSync(path.join(thuMuc, f), 'utf8')])) : {};
    // chỉ giữ tên file: đường dẫn trên máy người làm không có nghĩa ở máy khác
    const van_ban = v.toan_van ? { ...v, toan_van: { ...v.toan_van, file: path.basename(v.toan_van.file || '') } } : v;
    ghiJson(path.join(goc, `${v.ma}.json`), { van_ban, tep });
  }
  return dm.van_ban.length;
}

/* ------------------------------------------------------------ nạp toàn văn ---- */

function chuCuaFile(file) {
  const duoi = path.extname(file).toLowerCase();
  if (duoi === '.txt') return fs.readFileSync(file, 'utf8');
  if (duoi === '.docx') return require('./phieu.js').chuDocx(file);
  if (duoi === '.pdf') {
    const { timPoppler } = require('./loc_trang.js');
    if (!timPoppler()) dung('Cần poppler để đọc PDF (winget install oschwartz10612.Poppler).');
    const tam = path.join(require('os').tmpdir(), `kho-${process.pid}.pdf`);
    fs.copyFileSync(file, tam); // poppler trên Windows không đọc được tên có dấu
    try { return execFileSync('pdftotext', ['-enc', 'UTF-8', tam, '-'], { maxBuffer: 256 * 1024 * 1024 }).toString('utf8'); }
    finally { fs.rmSync(tam, { force: true }); }
  }
  dung(`Chưa đọc được ${duoi}. File .doc: mở bằng Word, Lưu thành .docx rồi nạp.`);
}

/** Cắt theo dòng bắt đầu "Điều N." — trả về { dau, dieu: [{so, tieu_de, chu}], muc_luc }. */
function tachDieu(chu) {
  const dong = chu.replace(/\r/g, '').split('\n');
  const dieu = [], mucLuc = [], dau = [];
  let hien = null, phan = 0, daCo = new Set(), truoc = 0;
  // Văn bản sửa đổi (phần đầu có "sửa đổi, bổ sung một số điều"; VBHN ghi "được sửa đổi, bổ sung bởi" thì không) trích nguyên điều của văn bản được sửa,
  // dấu ngoặc “…” có khi thiếu: điều thật của nó đánh số liền 1, 2, 3… không chữ đuôi — điều khác là chữ trích.
  let suaDoi = null;
  for (const d of dong) {
    let m = /^\s*Điều\s+(\d+[a-zđ]?)\s*[.:]\s*(.*)$/i.exec(d);
    if (m && suaDoi === null) { const dt = dau.join(' '); suaDoi = /sửa đổi,?\s*bổ sung (một số|các) điều/i.test(dt) && !/hợp nhất|được sửa đổi,?\s*bổ sung bởi/i.test(dt); }
    if (m && suaDoi && hien && !(/^\d+$/.test(m[1]) && (+m[1] === truoc + 1 || +m[1] === 1))) m = null;
    const n = m ? parseInt(m[1], 10) : 0;
    // Số điều lùi mà không về 1 = điều trích dẫn trong
    // chú thích văn bản hợp nhất (vd "Điều 9. Hiệu lực" của nghị định sửa đổi) → giữ làm chữ của điều đang đọc.
    const noi = m && (!hien || n === 1 || n >= truoc);
    if (noi && !(hien && hien.so === (phan ? `kt${phan > 1 ? phan : ''}-${m[1]}` : m[1]))) {
      // Về lại Điều 1 = văn bản kèm theo (quy định ban hành kèm quyết định) đánh số lại: lưu kt-N, không đè.
      if (daCo.has(m[1])) { phan++; daCo = new Set(); mucLuc.push(`— Văn bản kèm theo (mã điều kt${phan > 1 ? phan : ''}-N) —`); }
      daCo.add(m[1]); truoc = n;
      const so = phan ? `kt${phan > 1 ? phan : ''}-${m[1]}` : m[1];
      hien = { so, tieu_de: m[2].trim(), dong: [d.trim()] };
      dieu.push(hien);
      mucLuc.push(`  Điều ${so}. ${m[2].trim()}`);
    } else if (/^\s*(Chương|Mục)\s+[IVXLC\d]+/i.test(d)) { mucLuc.push(d.trim()); (hien ? hien.dong : dau).push(d.trim()); }
    else (hien ? hien.dong : dau).push(d);
  }
  return { dau: dau.join('\n').trim(), dieu: dieu.map(x => ({ so: x.so, tieu_de: x.tieu_de, chu: x.dong.join('\n').trim() })), muc_luc: mucLuc.join('\n') };
}

function nap(kho, ma, file, { hopNhat = false, nguon = '', bac = '', hieuLuc = '' } = {}) {
  const dm = moKho(kho);
  if (bac && (!['A', 'B'].includes(bac) || !hieuLuc || !/^https?:\/\//.test(nguon))) dung('--bac chỉ A hoặc B, kèm --hieu-luc (tình trạng đọc ở trang nguồn) và --nguon là link.');
  const vb = timVb(dm, ma);
  const chu = chuCuaFile(file);
  if (chu.replace(/\s/g, '').length < 500) dung('File gần như không có chữ (bản scan?). Cần bản có lớp chữ: .docx tải từ vbpl.vn hoặc PDF có chữ.');
  const t = tachDieu(chu);
  if (t.dieu.length < 2) dung('Không tách được điều nào ("Điều N." đầu dòng). Kiểm tra lại file.');
  const thuMuc = path.join(p(kho).dieu, ma);
  fs.rmSync(thuMuc, { recursive: true, force: true });
  fs.mkdirSync(thuMuc, { recursive: true });
  const dauFile = `# ${vb.so_hieu} — ${vb.ten}\n# nguồn: ${nguon || path.basename(file)}${hopNhat ? ' (văn bản hợp nhất)' : ''}; nạp ${ngayNay()}\n`;
  for (const d of t.dieu) fs.writeFileSync(path.join(thuMuc, `dieu-${d.so}.txt`), dauFile + d.chu + '\n');
  fs.writeFileSync(path.join(thuMuc, 'muc_luc.txt'), dauFile + t.muc_luc + '\n');
  fs.writeFileSync(path.join(thuMuc, 'dau.txt'), dauFile + t.dau + '\n');
  vb.toan_van = { file: path.resolve(file), nguon, hop_nhat: hopNhat, so_dieu: t.dieu.length, nap_ngay: ngayNay() };
  if (bac) vb.kiem_tra = [...(vb.kiem_tra || []), { ngay: ngayNay(), bac, bang: 'nap', noi_dung: hieuLuc, link: nguon }];
  ghiJson(p(kho).dm, dm);
  return { so_dieu: t.dieu.length, thu_muc: thuMuc };
}

/* --------------------------------------------------------------- tìm, xem ---- */

function tim(kho, tuKhoa, ma) {
  const tu = boDau(tuKhoa).split(/\s+/).filter(w => w.length > 1);
  if (!tu.length) dung('Cần từ khoá.');
  const kq = [];
  const goc = p(kho).dieu;
  const cacMa = ma ? [ma] : (fs.existsSync(goc) ? fs.readdirSync(goc) : []);
  for (const m of cacMa) {
    const tm = path.join(goc, m);
    if (!fs.existsSync(tm)) continue;
    for (const f of fs.readdirSync(tm).filter(f => /^dieu-/.test(f))) {
      const chu = fs.readFileSync(path.join(tm, f), 'utf8').split('\n').filter(l => !l.startsWith('# ')).join('\n');
      const thuong = boDau(chu);
      if (!tu.every(w => thuong.includes(w))) continue;
      const dong = chu.split('\n').find(l => /^\s*Điều/i.test(l)) || '';
      // Tiêu đề điều nói đúng chủ đề hơn thân điều; chia căn độ dài để điều dài không lấn át.
      const trongTieuDe = tu.filter(w => boDau(dong).includes(w)).length;
      // Điều cuối văn bản ôm cả phụ lục phía sau: chỉ đếm từ trong phần đầu để nó không lấn điều đúng.
      const dau = thuong.slice(0, DEM_TU);
      const diem = Math.round(100 * (trongTieuDe * 3 + tu.reduce((s, w) => s + dau.split(w).length - 1, 0) / Math.sqrt(dau.length / 500 + 1))) / 100;
      const i = Math.max(0, thuong.indexOf(tu.find(w => !boDau(dong).includes(w)) || tu[0], dong.length));
      kq.push({ ma: m, dieu: f.replace(/^dieu-|\.txt$/g, ''), tieu_de: dong.trim().slice(0, 120), doan: chu.slice(Math.max(0, i - 60), i + 160).replace(/\s+/g, ' '), diem });
    }
  }
  const nk = fs.existsSync(p(kho).nk) ? fs.readFileSync(p(kho).nk, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
  const cu = nk.filter(n => tu.every(w => boDau(`${n.cau_hoi} ${n.ket_luan}`).includes(w))).slice(-5);
  return { dieu: kq.sort((a, b) => b.diem - a.diem).slice(0, 8), tra_cuu_cu: cu };
}

function xem(kho, ma, so) {
  const f = path.join(p(kho).dieu, ma, `dieu-${so}.txt`);
  if (!fs.existsSync(f)) dung(`Chưa có Điều ${so} của '${ma}' trong kho. Nạp toàn văn (nap) hoặc tra connector rồi luu-dieu.`);
  return fs.readFileSync(f, 'utf8');
}

function luuDieu(kho, ma, so, { bac, nguon, file }) {
  const dm = moKho(kho);
  const vb = timVb(dm, ma);
  if (!['A', 'B'].includes(bac)) dung('Chỉ lưu điều có nguồn bậc A hoặc B. Bậc C (báo, Perplexity) không làm căn cứ.');
  if (!String(nguon || '').trim()) dung('Cần --nguon (link tới đúng điều).');
  const chu = fs.readFileSync(file, 'utf8').trim();
  if (!new RegExp(`^\\s*Điều\\s+${so}\\b`, 'i').test(chu)) dung(`Đoạn phải bắt đầu bằng "Điều ${so}".`);
  const thuMuc = path.join(p(kho).dieu, ma);
  fs.mkdirSync(thuMuc, { recursive: true });
  const dich = path.join(thuMuc, `dieu-${so}.txt`);
  fs.writeFileSync(dich, `# ${vb.so_hieu} — ${vb.ten}\n# nguồn (bậc ${bac}): ${nguon}; lưu ${ngayNay()}; lấy riêng điều này, chưa có toàn văn\n${chu}\n`);
  return dich;
}

/* ------------------------------------------------------------ nhật ký, soát ---- */

function ghi(kho, fileJson) {
  const dm = moKho(kho);
  const t = docJson(fileJson);
  const loi = [];
  if (!String(t.cau_hoi || '').trim()) loi.push('thiếu cau_hoi');
  if (!String(t.ket_luan || '').trim()) loi.push('thiếu ket_luan');
  for (const c of t.can_cu || []) if (!dm.van_ban.some(v => v.ma === c.ma)) loi.push(`can_cu '${c.ma}' không có trong danh mục`);
  const nguon = t.nguon || [];
  if (!nguon.length) loi.push('thiếu nguon');
  for (const n of nguon) if (!BAC.includes(n.bac) || !String(n.link || n.file || '').trim()) loi.push('mỗi nguon cần bac A|B|C và link hoặc file');
  if (loi.length) dung(`Chưa ghi được:\n- ${loi.join('\n- ')}`);
  // Kết luận chỉ dựa trên nguồn bậc C thì luôn là "cần xem", dù người ghi đặt gì.
  const muc_do = nguon.some(n => n.bac !== 'C') ? (t.muc_do || 'chac') : 'can_xem';
  fs.appendFileSync(p(kho).nk, JSON.stringify({ ngay: ngayNay(), ...t, muc_do }) + '\n');
  return muc_do;
}

const kiemTot = v => (v.kiem_tra || []).filter(k => k.bac === 'A' || k.bac === 'B').sort((a, b) => a.ngay.localeCompare(b.ngay)).pop();

/** Tiêu chí phiếu → văn bản, điều; trạng thái trong kho. phai_tra: việc phải làm (skill tra-cuu-luat) trước khi kết luận. */
function canCu(kho, filePhieu, homNay = ngayNay()) {
  const dm = moKho(kho);
  const phieu = docJson(filePhieu);
  const tieu_chi = [], phai_tra = new Set(), loi = [];
  for (const t of phieu.tieu_chi || []) {
    const can = t.dieu && Object.keys(t.dieu).length ? t.dieu : (t.can_cu ? { [t.can_cu]: '' } : {});
    if (!Object.keys(can).length) continue;
    const vb = Object.entries(can).map(([ma, ds]) => {
      const v = dm.van_ban.find(x => x.ma === ma);
      const dieu = String(ds || '').split(/[,;\s]+/).filter(Boolean);
      if (!v) { phai_tra.add(`${ma}: chưa có trong danh mục kho — thêm (khoi-tao) rồi kiểm`); return { ma, trang_thai: 'khong_co' }; }
      const tot = kiemTot(v);
      const het = v.het_hieu_luc && v.het_hieu_luc <= homNay;
      const trang_thai = het ? 'het_hieu_luc' : !tot ? 'chua_kiem' : cachNgay(tot.ngay, homNay) > HAN_KIEM_TRA ? 'qua_han' : 'san_sang';
      const thieu = dieu.filter(d => !fs.existsSync(path.join(p(kho).dieu, ma, `dieu-${d}.txt`)));
      const ten = `${v.so_hieu || ma}`;
      if (trang_thai === 'chua_kiem') phai_tra.add(`${ten}: chưa kiểm bậc A/B — tra hiệu lực (Lawgical / trang chính thức)`);
      if (trang_thai === 'qua_han') phai_tra.add(`${ten}: kiểm lần cuối ${tot.ngay} — kiểm lại hiệu lực`);
      if (trang_thai === 'het_hieu_luc') phai_tra.add(`${ten}: hết hiệu lực từ ${v.het_hieu_luc} — xác định thời điểm áp dụng, văn bản thay thế`);
      if (thieu.length) phai_tra.add(`${ten}: chưa có Điều ${thieu.join(', ')} trong kho — nạp toàn văn hoặc luu-dieu`);
      return { ma, so_hieu: v.so_hieu, trang_thai, dieu_co: dieu.filter(d => !thieu.includes(d)), dieu_thieu: thieu };
    });
    // "Đạt" chỉ khi mọi căn cứ đã kiểm hiệu lực (bậc A/B, còn hạn) và kho có đủ điều cần đọc
    const chua = vb.filter(x => x.trang_thai !== 'san_sang' || (x.dieu_thieu || []).length);
    if (t.ket_qua === 'dat' && chua.length) loi.push(`'${t.ma}' chấm Đạt nhưng căn cứ chưa sẵn sàng: ${chua.map(x => `${x.so_hieu || x.ma} (${x.trang_thai}${(x.dieu_thieu || []).length ? `, thiếu Điều ${x.dieu_thieu.join(', ')}` : ''})`).join('; ')} — tra xong mới được Đạt, không thì Cần xem`);
    tieu_chi.push({ ma: t.ma, van_ban: vb });
  }
  return { hom_nay: homNay, phai_tra: [...phai_tra], loi, tieu_chi };
}

function soat(kho, homNay = ngayNay()) {
  const dm = moKho(kho);
  const bao = { chua_kiem_tra: [], qua_han: [], moc_hieu_luc: [], sua_doi_chua_hop_nhat: [], chua_co_toan_van: [], loi: [] };
  for (const v of dm.van_ban) {
    const ten = `${v.ma} (${v.so_hieu || 'chưa rõ số'})`;
    if (!v.ma || !v.ten) bao.loi.push(`văn bản thiếu ma/ten: ${JSON.stringify(v).slice(0, 80)}`);
    for (const k of v.kiem_tra || []) if (!BAC.includes(k.bac) || !k.ngay) bao.loi.push(`${ten}: kiem_tra cần ngay và bac A|B|C`);
    const tot = kiemTot(v);
    if (!tot) bao.chua_kiem_tra.push(ten);
    else if (cachNgay(tot.ngay, homNay) > HAN_KIEM_TRA) bao.qua_han.push(`${ten}: kiểm lần cuối ${tot.ngay}`);
    for (const [moc, nhan] of [[v.hieu_luc_tu, 'có hiệu lực'], [v.het_hieu_luc, 'hết hiệu lực']]) {
      if (!moc) continue;
      const con = cachNgay(homNay, moc);
      if (con >= 0 && con <= SAP_MOC) bao.moc_hieu_luc.push(`${ten}: ${nhan} từ ${moc} (còn ${con} ngày)`);
      if (con < 0 && tot && tot.ngay < moc) bao.moc_hieu_luc.push(`${ten}: đã ${nhan} từ ${moc}, chưa kiểm lại sau mốc này`);
    }
    if ((v.sua_doi_boi || []).length && v.toan_van && !v.toan_van.hop_nhat) bao.sua_doi_chua_hop_nhat.push(`${ten}: toàn văn là bản gốc, đã bị sửa bởi ${v.sua_doi_boi.join(', ')} — nạp văn bản hợp nhất`);
    if ((v.dung_cho || []).some(s => s.startsWith('td-')) && !v.toan_van) bao.chua_co_toan_van.push(ten);
  }
  return bao;
}

/* -------------------------------------------------------------------- CLI ---- */

function thamSo(argv) {
  const t = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--hop-nhat') t.hop_nhat = true;
    else if (argv[i].startsWith('--')) t[argv[i].slice(2).replace(/-/g, '_')] = argv[++i];
    else t._.push(argv[i]);
  }
  return t;
}

const LENH = ['khoi-tao', 'nap', 'tim', 'xem', 'luu-dieu', 'ghi', 'can-cu', 'soat', 'xuat-goc'];

if (require.main === module) {
  const [lenh, ...con] = process.argv.slice(2);
  const t = thamSo(con);
  const in_ = o => console.log(typeof o === 'string' ? o : JSON.stringify(o, null, 2));
  try {
    if (!LENH.includes(lenh)) dung(`Lệnh: ${LENH.join(' | ')}`);
    if (lenh === 'xuat-goc' && !t.kho) dung('xuat-goc cần --kho "<kho>".');
    if (lenh === 'khoi-tao' || !t.kho) {
      t.kho = t.kho || khoMacDinh();
      const m = khoiTao(t.kho), g = napGoc(t.kho), them = [...m, ...g.them];
      if (lenh === 'khoi-tao') in_(`Kho: ${t.kho}\n` + (them.length || g.toan_van.length ? `Thêm ${them.length} văn bản, chép toàn văn ${g.toan_van.length} văn bản.` : 'Kho đã đủ văn bản của plugin, không thêm gì.'));
    }
    if (lenh === 'xuat-goc') in_(`Đã ghi ${xuatGoc(t.kho)} văn bản vào ${KHO_GOC}`);
    else if (lenh === 'nap') in_(nap(t.kho, t.ma, t.file, { hopNhat: t.hop_nhat, nguon: t.nguon, bac: t.bac, hieuLuc: t.hieu_luc }));
    else if (lenh === 'tim') in_(tim(t.kho, t._.join(' '), t.ma));
    else if (lenh === 'xem') in_(xem(t.kho, t.ma, t.dieu));
    else if (lenh === 'luu-dieu') in_(luuDieu(t.kho, t.ma, t.dieu, t));
    else if (lenh === 'ghi') in_(`Đã ghi (mức: ${ghi(t.kho, t.file)}).`);
    else if (lenh === 'can-cu') { if (!t.phieu) dung('Cần --phieu "<tham_dinh.json>"'); const c = canCu(t.kho, t.phieu, t.hom_nay); in_(c); process.exit(c.loi.length ? 1 : 0); }
    else if (lenh === 'soat') { const b = soat(t.kho, t.hom_nay); in_(b); process.exit(b.loi.length ? 1 : 0); }
  } catch (e) {
    if (!(e instanceof LoiDung)) throw e;
    console.error(e.message);
    process.exit(2);
  }
}

module.exports = { khoiTao, napGoc, xuatGoc, khoMacDinh, tachDieu, nap, tim, xem, luuDieu, ghi, canCu, soat };
