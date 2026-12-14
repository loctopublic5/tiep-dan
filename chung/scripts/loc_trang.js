#!/usr/bin/env node
/**
 * loc_trang.js — Bước 1 của quy trình cuốn chiếu: cắt bỏ trang rác BẰNG CPU.
 *
 * Vì sao cần: một bộ hồ sơ scan 30-80 trang, nhưng chỉ 3-5 trang chứa dữ liệu để
 * soạn văn bản. Đọc cả bộ bằng thị giác tốn hàng chục nghìn token cho mỗi hồ sơ, mà
 * phần lớn số đó tiêu vào mặt sau tờ giấy trắng và các bản photo lặp lại. Script này
 * làm việc lọc đó bằng CPU, không tốn token nào.
 *
 * HAI LÀN, VÌ HỒ SƠ ĐẤT ĐAI CÓ HAI DẠNG:
 *
 *   Làn "lop-chu"  — PDF có lớp văn bản thật (bản in ra PDF, hoặc scan đã OCR sẵn).
 *                    Quét từ khoá mỏ neo trong assets/tu_khoa_moc.json là ra ngay
 *                    trang nào là Đơn đăng ký biến động, trang nào là hợp đồng công
 *                    chứng. Chốt được mỏ neo mà Claude không phải nhìn trang nào cả.
 *
 *   Làn "anh-scan" — PDF scan thuần ảnh. KHÔNG có chữ để quét. Đây là dạng phổ biến
 *                    ở Chi nhánh: đo thật trên ba hồ sơ mẫu, cả file 40 trang chỉ
 *                    rút ra được vài chục ký tự. Làn này CPU chỉ làm được việc loại
 *                    trang trắng và trang trùng, rồi dựng ảnh nhỏ cho các trang còn
 *                    lại để Claude liếc qua mà chọn mỏ neo. Rẻ hơn đọc cả bộ khoảng
 *                    một bậc, nhưng không phải không tốn gì — đừng hứa với người dùng
 *                    là 0 token cho hồ sơ scan.
 *
 * Dùng:
 *   node loc_trang.js --pdf "Nguyễn Văn A.pdf" --ra lam_viec/          (một file = một hồ sơ)
 *   node loc_trang.js --pdf "tải về/Nguyễn Văn A/" --ra lam_viec/      (một THƯ MỤC = một hồ sơ)
 *   node loc_trang.js --thu-muc "lô 18-11/" --ra lam_viec/             (cả lô)
 *   node loc_trang.js --pdf ho_so.pdf --ra lv/ --mini-pdf              (kèm mini.pdf)
 *   node loc_trang.js --pdf ho_so.pdf --ra lv/ --trang 1,7,13          (ép thêm trang)
 *
 * MỘT HỒ SƠ CÓ THỂ LÀ NHIỀU FILE. Tải từ dịch vụ công thì mỗi thành phần (đơn, GCN, căn
 * cước, trích đo…) thường là một PDF riêng. Vì vậy:
 *   --pdf <thư mục>    mọi PDF trong thư mục (kể cả thư mục con) ghép thành MỘT hồ sơ,
 *                      theo thứ tự tên file.
 *   --thu-muc <lô>     mỗi THƯ MỤC CON của lô là một hồ sơ (ghép như trên); PDF nằm rời
 *                      ngay trong lô thì mỗi file là một hồ sơ (bản scan cả bộ một file).
 * Hồ sơ ghép từ nhiều file có thêm "nguon_trang" trong loc.json: trang nào thuộc file nào.
 *
 * Kết quả trong <--ra>/<tên hồ sơ>/:
 *   loc.json          trang nào giữ, trang nào bỏ, bỏ vì lý do gì
 *   trang-007.jpg     ảnh trang scan (cạnh dài canh_dai_anh điểm ảnh); trang có chữ ra trang-007.txt
 *   mini.pdf          bản rút gọn, khi có --mini-pdf và có pdfseparate/pdfunite
 *
 * Cần POPPLER (pdftotext, pdftoppm, pdfinfo; pdfunite khi ghép nhiều file; pdfseparate +
 * pdfunite nếu muốn mini.pdf). Không nhận pdftotext của xpdf — bản đi kèm Git for Windows
 * là xpdf: gặp đường dẫn có dấu thì trả về rỗng không báo lỗi, và không xuất UTF-8.
 * Không cần gói npm nào.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync, spawnSync } = require('child_process');

/* Giấy trắng ở ảnh xám 20dpi nằm quanh 230-250, nét chữ xuống dưới 120. Lấy 190 làm
 * ranh giới thì vết ố và bóng mép giấy vẫn được coi là trắng. */
const NGUONG_TOI = 190;

function docThamSo(argv) {
  const ts = {};
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const ten = a.slice(2);
    if (ten === 'mini-pdf' || ten === 'giu-trung') ts[ten] = true;
    else ts[ten] = argv[++i];
  }
  return ts;
}

/** Bỏ dấu và viết hoa, để "Đơn đăng ký" khớp cả "DON DANG KY" lẫn "ĐƠN ĐĂNG KÝ". */
function boDau(s) {
  return String(s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toUpperCase().replace(/\s+/g, ' ');
}

function coCongCu(ten) {
  try { execFileSync(ten, ['-v'], { stdio: 'ignore' }); return true; }
  catch (e) { return e.code !== 'ENOENT'; }
}

/** xpdf và poppler cùng tên lệnh, nhưng chỉ poppler in chữ "Poppler" ở -v (ra stderr). */
function laPoppler() {
  const r = spawnSync('pdftotext', ['-v'], { encoding: 'utf8' });
  return /poppler/i.test(`${r.stdout || ''}${r.stderr || ''}`);
}

/** PATH chỉ có xpdf (Git Bash luôn đặt bin của Git lên đầu) thì tìm poppler do winget cài và
 *  đặt lên đầu PATH của chính tiến trình này — các lệnh con thừa hưởng PATH đó. */
function timPoppler() {
  if (laPoppler()) return true;
  const goc = path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Packages');
  if (!fs.existsSync(goc)) return false;
  for (const goi of fs.readdirSync(goc).filter((d) => /^oschwartz10612\.Poppler/i.test(d))) {
    for (const ban of fs.readdirSync(path.join(goc, goi)).filter((d) => /^poppler-/i.test(d))) {
      const bin = path.join(goc, goi, ban, 'Library', 'bin');
      if (!fs.existsSync(path.join(bin, 'pdftotext.exe'))) continue;
      process.env.PATH = `${bin}${path.delimiter}${process.env.PATH}`;
      if (laPoppler()) return true;
    }
  }
  return false;
}

function chay(cmd, args) {
  // stderr giữ trong lỗi ném ra thay vì in ra màn hình: PDF ký số làm poppler in hàng chục dòng
  // "Syntax Error/Warning" vô hại, lấp mất dòng kết quả.
  return execFileSync(cmd, args, { encoding: 'buffer', maxBuffer: 512 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}

const theoTen = (a, b) => a.normalize('NFC').localeCompare(b.normalize('NFC'), 'vi', { numeric: true });

/** Duyệt cây thư mục tìm file .pdf, xếp theo tên. Tự viết thay vì dùng
 *  readdirSync({recursive:true}) vì tuỳ chọn đó chỉ có từ Node 20; bộ script yêu cầu Node 18. */
function timPdf(goc) {
  const ra = [];
  for (const m of fs.readdirSync(goc, { withFileTypes: true }).sort((a, b) => theoTen(a.name, b.name))) {
    const p = path.join(goc, m.name);
    if (m.isDirectory()) ra.push(...timPdf(p));
    else if (/\.pdf$/i.test(m.name)) ra.push(p);
  }
  return ra;
}

/** --pdf <file|thư mục> là một hồ sơ; --thu-muc <lô>: mỗi thư mục con một hồ sơ, PDF rời mỗi file một hồ sơ. */
function dsHoSo(ts) {
  const motHoSo = (p) => fs.statSync(p).isDirectory()
    ? { ten: path.basename(path.resolve(p)), pdfs: timPdf(p) }
    : { ten: path.basename(p).replace(/\.pdf$/i, ''), pdfs: [p] };
  if (ts.pdf) return [motHoSo(ts.pdf)];
  const ra = [];
  for (const m of fs.readdirSync(ts['thu-muc'], { withFileTypes: true }).sort((a, b) => theoTen(a.name, b.name))) {
    const p = path.join(ts['thu-muc'], m.name);
    if (m.isDirectory() || /\.pdf$/i.test(m.name)) ra.push(motHoSo(p));
  }
  // Thư mục "A/" và file "A.pdf" cùng ra <--ra>/A/: hồ sơ sau đè kết quả hồ sơ trước. Windows
  // không phân biệt hoa thường, nên so cả hai vế ở dạng NFC chữ thường.
  const daCo = new Map();
  for (const h of ra.filter((x) => x.pdfs.length)) {
    const khoa = h.ten.normalize('NFC').toLowerCase();
    if (daCo.has(khoa)) throw new Error(`Hai hồ sơ cùng tên "${h.ten}" (một thư mục và một file, hoặc khác nhau chữ hoa) — đổi tên một bên rồi chạy lại.`);
    daCo.set(khoa, h);
  }
  return [...daCo.values()];
}

/** Chép các PDF nguồn vào thư mục tạm dưới tên không dấu rồi ghép thành một file. Mọi lệnh
 *  poppler về sau chỉ chạm đường dẫn không dấu — trên Windows, công cụ dòng lệnh đọc tham số
 *  theo bảng mã ANSI nên tên có dấu có thể vỡ mà không báo lỗi.
 *  shortcut: thư mục tạm của Windows nằm dưới tên người dùng; tên người dùng có dấu thì vẫn vỡ,
 *  khi đó cần đặt biến TEMP về một thư mục không dấu. */
function chuanBiPdf(pdfs, tam) {
  const ban = pdfs.map((p, i) => {
    const dich = path.join(tam, `nguon-${i}.pdf`);
    fs.copyFileSync(p, dich);
    return dich;
  });
  if (ban.length === 1) return { pdf: ban[0], nguonTrang: null };
  const nguonTrang = [];
  let tu = 1;
  ban.forEach((b, i) => {
    const m = /Pages:\s*(\d+)/.exec(chay('pdfinfo', [b]).toString('utf8'));
    if (!m) throw new Error(`pdfinfo không đọc được số trang của ${path.basename(pdfs[i])}`);
    nguonTrang.push({ file: path.basename(pdfs[i]), tu, den: tu + Number(m[1]) - 1 });
    tu += Number(m[1]);
  });
  const ghep = path.join(tam, 'ho_so.pdf');
  chay('pdfunite', [...ban, ghep]);
  return { pdf: ghep, nguonTrang };
}

/* ------------------------------------------------------------------ đọc PGM ---- */

/** pdftoppm -gray xuất PGM nhị phân (P5): header chữ, rồi mảng byte thô một kênh.
 *  Định dạng thô nên đọc được bằng tay, khỏi cần thư viện ảnh nào. */
function docPGM(duongDan) {
  const b = fs.readFileSync(duongDan);
  let i = 0;
  const doc = () => {
    while (i < b.length) {
      if (b[i] === 0x23) { while (i < b.length && b[i] !== 0x0a) i++; }      // bỏ chú thích
      else if (b[i] <= 0x20) i++;                                            // bỏ khoảng trắng
      else break;
    }
    let s = '';
    while (i < b.length && b[i] > 0x20) s += String.fromCharCode(b[i++]);
    return s;
  };
  const magic = doc();
  if (magic !== 'P5') throw new Error(`${duongDan}: không phải PGM nhị phân (${magic})`);
  const rong = Number(doc()), cao = Number(doc()), max = Number(doc());
  i++;                                                                       // đúng 1 byte trắng
  if (!rong || !cao || max !== 255) throw new Error(`${duongDan}: header PGM lạ`);
  // File cụt thì subarray vẫn trả về mảng ngắn, và mọi phép đo sau đó ra NaN mà không
  // báo gì — trang hỏng sẽ lặng lẽ được coi là trang trắng rồi bị loại.
  if (b.length - i < rong * cao) throw new Error(`${duongDan}: PGM cụt, thiếu ${rong * cao - (b.length - i)} byte`);
  return { rong, cao, px: b.subarray(i, i + rong * cao) };
}

/** Tỉ lệ mực và vân tay 8x8, đều tính trên vùng đã cắt lề.
 *  Cắt lề vì mép bản scan hay có viền đen của nắp máy quét; để nguyên thì một trang
 *  trắng tinh vẫn bị tính là có mực và không bao giờ bị loại. */
function doTrang(anh, leCat) {
  const { rong, cao, px } = anh;
  const x0 = Math.floor(rong * leCat), x1 = Math.max(x0 + 1, rong - x0);
  const y0 = Math.floor(cao * leCat), y1 = Math.max(y0 + 1, cao - y0);
  const w = x1 - x0, h = y1 - y0;

  let toi = 0;
  const tong = new Float64Array(64), dem = new Float64Array(64);
  for (let y = y0; y < y1; y++) {
    const hang = y * rong;
    const oY = Math.min(7, Math.floor(((y - y0) * 8) / h)) * 8;
    for (let x = x0; x < x1; x++) {
      const v = px[hang + x];
      if (v < NGUONG_TOI) toi++;
      const o = oY + Math.min(7, Math.floor(((x - x0) * 8) / w));
      tong[o] += v; dem[o]++;
    }
  }
  const vanTay = new Array(64);
  for (let k = 0; k < 64; k++) vanTay[k] = dem[k] ? tong[k] / dem[k] : 255;
  return { tiLeMuc: toi / (w * h), vanTay, ngang: rong > cao };
}

/** Sai khác trung bình giữa hai vân tay, thang 0-255. Dưới ngưỡng là cùng một trang. */
function khacBiet(a, b) {
  let s = 0;
  for (let k = 0; k < 64; k++) s += Math.abs(a[k] - b[k]);
  return s / 64;
}

/* ------------------------------------------------------------- làn lớp chữ ---- */

function tachTrangChu(pdf) {
  try {
    // pdftotext đóng mỗi trang bằng \f, kể cả trang cuối — nên phần tử rỗng cuối cùng
    // là dấu kết thúc chứ không phải một trang thật.
    return chay('pdftotext', ['-layout', '-enc', 'UTF-8', pdf, '-']).toString('utf8').split('\f').slice(0, -1);
  } catch { return null; }
}

function neoTheoTuKhoa(trangChu, cauHinh) {
  const moc = {};
  const boQua = new Set();
  const tuLoaiBo = (cauHinh.loai_bo && cauHinh.loai_bo.tu_khoa || []).map(boDau);

  trangChu.forEach((chu, idx) => {
    const so = idx + 1;
    const phang = boDau(chu);
    let daKhop = false;
    for (const m of cauHinh.moc) {
      if (m.tu_khoa.some((t) => phang.includes(boDau(t)))) {
        if (!moc[m.ma]) moc[m.ma] = [];
        moc[m.ma].push(so);
        daKhop = true;
      }
    }
    // Trang thủ tục chỉ bị loại khi nó KHÔNG đồng thời là một mốc. Phiếu tiếp nhận
    // đôi khi in chung tờ với đơn đăng ký biến động; loại nhầm là mất trang gốc.
    if (!daKhop && tuLoaiBo.some((t) => phang.includes(t))) boQua.add(so);
  });

  const giu = new Set();
  for (const m of cauHinh.moc) {
    for (const so of moc[m.ma] || []) {
      giu.add(so);
      for (const b of m.keo_them || []) if (so + b <= trangChu.length) giu.add(so + b);
    }
  }
  return { moc, giu: [...giu].sort((a, b) => a - b), boQua: [...boQua].sort((a, b) => a - b) };
}

/* ------------------------------------------------------------ làn ảnh scan ---- */

function locTheoAnh(pdf, nguong, thuMucTam) {
  fs.mkdirSync(thuMucTam, { recursive: true });
  const goc = path.join(thuMucTam, 'x');
  chay('pdftoppm', ['-gray', '-r', String(nguong.dpi_do_muc), '-aa', 'no', '-aaVector', 'no', pdf, goc]);

  const tep = fs.readdirSync(thuMucTam)
    .filter((f) => f.startsWith('x-') && f.endsWith('.pgm'))
    .map((f) => ({ f, so: Number(f.slice(2, -4)) }))
    .sort((a, b) => a.so - b.so);
  if (!tep.length) throw new Error('pdftoppm không dựng được trang nào — file hỏng hoặc có mật khẩu?');

  const trang = [];
  const daGiu = [];
  for (const t of tep) {
    const d = doTrang(docPGM(path.join(thuMucTam, t.f)), nguong.le_cat_bo_khi_do_muc);
    const ban = { so: t.so, ti_le_muc: Number(d.tiLeMuc.toFixed(5)), ngang: d.ngang, bo: null };

    if (d.tiLeMuc < nguong.ti_le_muc_trang_trang) ban.bo = 'trang_trang';
    else {
      // Chỉ bản sao XUẤT HIỆN SAU mới bị loại; bản đầu luôn được giữ. Hồ sơ hay kèm
      // nhiều bản photo cùng một tờ, giữ bản đầu là đủ mà không mất trang nào.
      const trung = daGiu.find((g) => khacBiet(g.vanTay, d.vanTay) < nguong.khac_biet_van_tay_coi_la_trung);
      if (trung) { ban.bo = 'trung_lap'; ban.giong_trang = trung.so; }
      else daGiu.push({ so: t.so, vanTay: d.vanTay });
    }
    trang.push(ban);
  }
  for (const t of tep) fs.unlinkSync(path.join(thuMucTam, t.f));
  return trang;
}

/* ------------------------------------------------------------------- xuất ---- */

/** Ảnh JPEG theo CẠNH DÀI (điểm ảnh), không theo dpi: file từ dịch vụ công hay khai ảnh ở 72 ppi
 *  nên khổ trang phình ~73×104 cm, render "80 dpi" ra ảnh 5 MB, 6 giây/trang (đo 25/11/2026). */
function dungAnhNho(pdf, cacTrang, thuMucRa, canhDai) {
  const ra = [];
  for (const so of cacTrang) {
    const goc = path.join(thuMucRa, `.tam-${so}`);
    chay('pdftoppm', ['-jpeg', '-scale-to', String(canhDai), '-f', String(so), '-l', String(so), pdf, goc]);
    const sinh = fs.readdirSync(thuMucRa).filter((f) => f.startsWith(`.tam-${so}-`) && f.endsWith('.jpg'));
    if (!sinh.length) continue;
    const ten = `trang-${String(so).padStart(3, '0')}.jpg`;
    fs.renameSync(path.join(thuMucRa, sinh[0]), path.join(thuMucRa, ten));
    ra.push(ten);
  }
  return ra;
}

function dungMiniPdf(pdf, cacTrang, thuMucRa) {
  if (!coCongCu('pdfseparate') || !coCongCu('pdfunite')) return null;
  const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'mini-'));
  const manh = [];
  try {
    for (const so of cacTrang) {
      chay('pdfseparate', ['-f', String(so), '-l', String(so), pdf, path.join(tam, `t${so}-%d.pdf`)]);
      const f = fs.readdirSync(tam).find((x) => x.startsWith(`t${so}-`));
      if (f) manh.push(path.join(tam, f));
    }
    if (!manh.length) return null;
    const dich = path.join(thuMucRa, 'mini.pdf');
    chay('pdfunite', [...manh, dich]);
    return dich;
  } catch { return null; }
  finally { fs.rmSync(tam, { recursive: true, force: true }); }
}

/* -------------------------------------------------------------- một hồ sơ ---- */

/** Làm cả hồ sơ trong một thư mục tạm không dấu, xong mới chép kết quả sang <gocRa>/<tên>. */
function locMotHoSo(hoSo, gocRa, cauHinh, ts) {
  const thuMucRa = path.join(gocRa, hoSo.ten);
  const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'hoso-'));
  try {
    const raTam = path.join(tam, 'ra');
    fs.mkdirSync(raTam);
    const { pdf, nguonTrang } = chuanBiPdf(hoSo.pdfs, tam);
    const kq = locPdf(pdf, raTam, cauHinh, ts);
    kq.pdf = hoSo.pdfs.map((p) => path.resolve(p));
    kq.ho_so = hoSo.ten;
    if (nguonTrang) kq.nguon_trang = nguonTrang;
    if (kq.mini_pdf) kq.mini_pdf = path.resolve(thuMucRa, 'mini.pdf');
    fs.mkdirSync(thuMucRa, { recursive: true });
    // Xoá kết quả lần chạy trước — chỉ đúng các file script này sinh ra, không đụng file khác
    // (--ra có thể bị chỉ nhầm vào chính thư mục hồ sơ gốc).
    for (const f of fs.readdirSync(thuMucRa)) {
      if (/^(trang-\d+\.(png|jpg|txt)|loc\.json|mini\.pdf)$/.test(f)) fs.unlinkSync(path.join(thuMucRa, f));
    }
    for (const f of fs.readdirSync(raTam)) fs.copyFileSync(path.join(raTam, f), path.join(thuMucRa, f));
    fs.writeFileSync(path.join(thuMucRa, 'loc.json'), JSON.stringify(kq, null, 2), 'utf8');
    return kq;
  } finally { fs.rmSync(tam, { recursive: true, force: true }); }
}

function locPdf(pdf, thuMucRa, cauHinh, ts) {
  const nguong = cauHinh.nguong;
  const trangChu = tachTrangChu(pdf) || [];
  // Lớp chữ xét TỪNG TRANG, không lấy trung bình cả bộ: hồ sơ tải từ dịch vụ công trộn file ký
  // số (có chữ) với file scan (không chữ). Lấy trung bình thì cả bộ bị coi là có chữ, các trang
  // scan không khớp từ khoá nào và bị bỏ hết — mất cả đơn đề nghị mà không báo gì.
  const kyTu = trangChu.map((c) => c.replace(/\s/g, '').length);
  const coChu = (so) => (kyTu[so - 1] || 0) >= nguong.ky_tu_moi_trang_coi_la_co_lop_chu;
  const trangCoChu = kyTu.map((_, i) => i + 1).filter(coChu);
  const coTrangScan = !trangChu.length || trangCoChu.length < trangChu.length;
  const epTrang = ts.trang
    ? ts.trang.split(',').map((x) => Number(x.trim())).filter(Boolean)
    : [];

  const kq = { tong_trang: trangChu.length, lan: null, giu: [], bo: {}, moc: {}, anh: [], chu: [], canh_bao: [] };

  /* Trang có chữ — mỏ neo bằng từ khoá. Trang scan không có chữ nên không khớp gì ở đây. */
  let giuChu = [];
  if (trangCoChu.length) {
    const n = neoTheoTuKhoa(trangChu, cauHinh);
    kq.moc = n.moc;
    kq.bo.theo_tu_khoa_thu_tuc = n.boQua;
    giuChu = n.giu;
    if (!giuChu.length) {
      kq.canh_bao.push('Có trang có chữ nhưng không khớp mốc nào — bảng từ khoá có thể chưa phủ dạng hồ sơ này. Giữ tạm 6 trang có chữ đầu tiên.');
      giuChu = trangCoChu.slice(0, 6);
    }
  }

  /* Trang scan — CPU chỉ loại được trang trắng và trang trùng. */
  let giuAnh = [];
  if (coTrangScan) {
    const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'loctrang-'));
    let trang;
    try { trang = locTheoAnh(pdf, nguong, tam); }
    finally { fs.rmSync(tam, { recursive: true, force: true }); }

    kq.tong_trang = trang.length;
    const scan = trang.filter((t) => !coChu(t.so));
    kq.bo.trang_trang = scan.filter((t) => t.bo === 'trang_trang').map((t) => t.so);
    kq.bo.trung_lap = ts['giu-trung'] ? [] : scan.filter((t) => t.bo === 'trung_lap').map((t) => t.so);
    giuAnh = scan.filter((t) => (ts['giu-trung'] ? t.bo !== 'trang_trang' : !t.bo)).map((t) => t.so);
    // Giữ lại số đo của TỪNG trang, kể cả trang bị bỏ. Bỏ nhầm một trang thật là lỗi
    // im lặng — không có bảng này thì không ai biết đường mà chỉnh lại ngưỡng.
    kq.chi_tiet_trang = scan;
  }

  kq.lan = !trangCoChu.length ? 'anh-scan' : coTrangScan ? 'tron' : 'lop-chu';
  kq.giu = [...new Set([...giuChu, ...giuAnh, ...epTrang])].sort((a, b) => a - b);
  if (kq.lan === 'lop-chu' && !kq.moc.don_de_nghi) {
    kq.canh_bao.push('Không thấy đơn đề nghị (Mẫu 15 hoặc đơn chuyển mục đích) — kiểm tra hồ sơ có đủ đơn chưa.');
  }

  // Trang có chữ ra file .txt (đọc thẳng, không tốn ảnh); trang scan ra ảnh .jpg.
  for (const so of kq.giu.filter(coChu)) {
    const ten = `trang-${String(so).padStart(3, '0')}.txt`;
    fs.writeFileSync(path.join(thuMucRa, ten), trangChu[so - 1], 'utf8');
    kq.chu.push(ten);
  }
  const giuDangAnh = kq.giu.filter((so) => !coChu(so));
  if (giuDangAnh.length > nguong.toi_da_anh_nho) {
    kq.canh_bao.push(
      `Còn ${giuDangAnh.length} trang scan sau khi lọc, quá mức ${nguong.toi_da_anh_nho} — chỉ dựng ảnh cho ${nguong.toi_da_anh_nho} trang đầu. ` +
      'Xem thêm bằng --trang nếu chưa đủ căn cứ.');
  }
  kq.anh = dungAnhNho(pdf, giuDangAnh.slice(0, nguong.toi_da_anh_nho), thuMucRa, Number(ts['canh-dai'] || nguong.canh_dai_anh));

  if (ts['mini-pdf']) {
    const mini = dungMiniPdf(pdf, kq.giu, thuMucRa);
    if (mini) kq.mini_pdf = mini;
    else kq.canh_bao.push('Không dựng được mini.pdf — thiếu pdfseparate/pdfunite.');
  }
  return kq;
}

/* -------------------------------------------------------------------- main ---- */

function main() {
  const ts = docThamSo(process.argv);
  if ((!ts.pdf && !ts['thu-muc']) || !ts.ra) {
    console.error('Cần --pdf <file> (hoặc --thu-muc <thư mục>) và --ra <thư mục>. Xem đầu file loc_trang.js.');
    process.exit(2);
  }
  if (!timPoppler()) {
    console.error('Không tìm thấy poppler (pdftotext đang dùng là của xpdf hoặc không có). ' +
      'Cài bằng: winget install oschwartz10612.Poppler — rồi chạy lại, không cần sửa PATH.');
    process.exit(2);
  }
  for (const cc of ['pdftoppm', 'pdfinfo']) {
    if (!coCongCu(cc)) { console.error(`Thiếu ${cc} (gói poppler). Không lọc được.`); process.exit(2); }
  }

  const cauHinh = JSON.parse(fs.readFileSync(
    path.join(path.resolve(__dirname, '..'), 'assets/tu_khoa_moc.json'), 'utf8'));

  const cacHoSo = dsHoSo(ts);
  if (!cacHoSo.length) { console.error('Không thấy file PDF nào.'); process.exit(2); }
  if (cacHoSo.some((h) => h.pdfs.length > 1) && !coCongCu('pdfunite')) {
    console.error('Có hồ sơ gồm nhiều file PDF nhưng thiếu pdfunite (poppler) để ghép.'); process.exit(2);
  }
  fs.mkdirSync(ts.ra, { recursive: true });

  let tongGoc = 0, tongGiu = 0, soLoi = 0;
  for (const hoSo of cacHoSo) {
    let kq;
    try { kq = locMotHoSo(hoSo, ts.ra, cauHinh, ts); }
    catch (e) {
      soLoi++;
      console.log(`  ✗ ${hoSo.ten.padEnd(40)} ${String(e.message).split('\n')[0]}`);
      continue;
    }

    tongGoc += kq.tong_trang; tongGiu += kq.giu.length;
    const tiLe = kq.tong_trang ? Math.round((1 - kq.giu.length / kq.tong_trang) * 100) : 0;
    const soFile = hoSo.pdfs.length > 1 ? ` [ghép ${hoSo.pdfs.length} file]` : '';
    console.log(`  ✓ ${kq.ho_so.padEnd(40)} ${String(kq.lan).padEnd(9)} ${kq.tong_trang} → ${kq.giu.length} trang (bỏ ${tiLe}%)${soFile}`);
    if (kq.lan !== 'anh-scan') {
      const ten = Object.keys(kq.moc);
      console.log(`      mốc: ${ten.length ? ten.map((m) => `${m}@${kq.moc[m].join(',')}`).join('  ') : '(không thấy)'}`);
    }
    for (const c of kq.canh_bao) console.log(`      ! ${c}`);
  }

  console.log(`\n${cacHoSo.length} hồ sơ${soLoi ? ` (${soLoi} lỗi)` : ''} — ${tongGoc} trang gốc còn ${tongGiu} trang cần đọc.`);
  console.log(`Kết quả: ${path.resolve(ts.ra)}  (mỗi hồ sơ một thư mục, xem loc.json)`);
}

if (require.main === module) main();
module.exports = { dsHoSo, laPoppler, timPoppler, locMotHoSo };
