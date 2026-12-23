#!/usr/bin/env node
/**
 * phieu.js — phiếu thẩm định dùng chung cho mọi skill td-.
 *
 *   node phieu.js doc  --ho-so "<thư mục hồ sơ>" --ra "<thư mục thẩm định>"
 *        Rút chữ mọi .docx trong hồ sơ (dự thảo phong-kte soạn) ra <ra>/_du_thao/*.txt để đọc.
 *        PDF thì dùng loc_trang.js.
 *   node phieu.js tao  --loai gcn|cmd|xddo|vi_pham|du_thao|gpmb --ho-so "<…>" --ra "<…>"
 *        Tạo <ra>/tham_dinh.json từ khung + bộ tiêu chí, mọi kết quả để trống.
 *   node phieu.js kiem "<tham_dinh.json>"
 *        Soát phiếu: thiếu tiêu chí, kết quả sai, "Đạt" không có nguồn… Mã 1 nếu còn lỗi.
 *   node phieu.js word "<tham_dinh.json>" [--ghi-de]
 *        Ra "Phiếu thẩm định.docx" cạnh tham_dinh.json (soát trước, còn lỗi thì không ra).
 *   node phieu.js ykien-tao "<tham_dinh.json>"
 *        Phiếu ĐÃ DUYỆT → nháp y_kien.json cạnh đó (mỗi tiêu chí Không đạt / Cần xem một ý).
 *   node phieu.js ykien-word "<y_kien.json>" [--ghi-de]
 *        Soát ý kiến khớp phiếu đã duyệt, ra "Ý kiến thẩm định.docx".
 *
 * Không bao giờ ghi vào thư mục hồ sơ (hồ sơ là của Phòng Hạ tầng, chỉ đọc), không ghi đè.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const L = require('./docx_lib.js');

const ASSETS = path.join(__dirname, '../assets');
const KET_QUA = { dat: 'Đạt', khong_dat: 'Không đạt', can_xem: 'Cần xem', chua_den_buoc: 'Chưa đến bước' };
const LOAI = ['gcn', 'cmd', 'xddo', 'vi_pham', 'du_thao', 'gpmb'];
const TEN_LOAI = { gcn: 'Cấp GCN lần đầu', cmd: 'Chuyển mục đích sử dụng đất', xddo: 'Xác định lại diện tích đất ở', vi_pham: 'Xử lý vi phạm hành chính về đất đai', du_thao: 'Dự thảo nghị quyết, quyết định', gpmb: 'Giải phóng mặt bằng' };
const docJson = p => JSON.parse(fs.readFileSync(p, 'utf8'));

class LoiDung extends Error {}
const dung = msg => { throw new LoiDung(msg); };

function nam(p) { return path.resolve(p).toLowerCase(); }
function trongThuMuc(con, cha) { const r = path.relative(nam(cha), nam(con)); return r === '' || (!r.startsWith('..') && !path.isAbsolute(r)); }
function ktRa(hoSo, ra) {
  if (!fs.existsSync(hoSo)) dung(`Không thấy hồ sơ: ${hoSo}`);
  if (fs.statSync(hoSo).isDirectory() && trongThuMuc(ra, hoSo))
    dung('Thư mục --ra nằm trong thư mục hồ sơ. Hồ sơ chỉ đọc: chọn chỗ khác (vd <gốc>/Thẩm định/<tên hồ sơ>).');
}

/** Mỗi đoạn Word một dòng. */
function chuDocx(file) {
  const z = L.docZip(file); // một số file (Công báo) ghi tên mục zip bằng dấu \
  const xml = L.layNoiDung(z, 'word/document.xml') || L.layNoiDung(z, 'word\\document.xml') || '';
  return xml.split(/<\/w:p>/).map(d => L.chuPhang(d).trim()).filter(Boolean).join('\n');
}

function docHoSo(hoSo, ra) {
  ktRa(hoSo, ra);
  const tat = [];
  const di = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) di(p); else if (/\.docx$/i.test(e.name) && !e.name.startsWith('~$')) tat.push(p); } };
  fs.statSync(hoSo).isDirectory() ? di(hoSo) : tat.push(hoSo);
  const dich = path.join(ra, '_du_thao');
  fs.mkdirSync(dich, { recursive: true });
  return tat.map(f => {
    const txt = path.join(dich, path.basename(f).replace(/\.docx$/i, '.txt'));
    fs.writeFileSync(txt, chuDocx(f));
    return { docx: f, txt };
  });
}

function taoPhieu(loai, hoSo, ra) {
  if (!LOAI.includes(loai)) dung(`--loai phải là một trong: ${LOAI.join(', ')}`);
  ktRa(hoSo, ra);
  const dich = path.join(ra, 'tham_dinh.json');
  if (fs.existsSync(dich)) dung(`${dich} đã có — không ghi đè. Sửa tiếp file đó, hoặc xoá nếu muốn làm lại từ đầu.`);
  const khung = docJson(path.join(ASSETS, 'khung/tham_dinh.json'));
  const bo = docJson(path.join(ASSETS, `khung/tieu_chi_${loai}.json`));
  const phieu = { ...khung, loai, thu_muc_ho_so: path.resolve(hoSo),
    tieu_chi: bo.tieu_chi.map(t => ({ ma: t.ma, ten: t.ten, cach_kiem: t.cach_kiem, can_cu: t.can_cu, ...(t.dieu ? { dieu: t.dieu } : {}), ket_qua: '', ly_do: '', nguon: [] })) };
  delete phieu._da_duyet_mau;
  fs.mkdirSync(ra, { recursive: true });
  fs.writeFileSync(dich, JSON.stringify(phieu, null, 2) + '\n');
  return dich;
}

/** Trả về { loi, canh_bao, dem }. Lỗi = phiếu chưa dùng được; cảnh báo = nên xem lại. */
function soatPhieu(phieu) {
  const loi = [], canh_bao = [], dem = { dat: 0, khong_dat: 0, can_xem: 0, chua_den_buoc: 0 };
  let buocSau = new Set();
  if (!LOAI.includes(phieu.loai)) loi.push(`loai '${phieu.loai}' không hợp lệ`);
  else {
    const bo = docJson(path.join(ASSETS, `khung/tieu_chi_${phieu.loai}.json`)).tieu_chi;
    buocSau = new Set(bo.filter(t => t.buoc_sau).map(t => t.ma));
    const can = bo.map(t => t.ma);
    const co = (phieu.tieu_chi || []).map(t => t.ma);
    for (const m of can) if (!co.includes(m)) loi.push(`thiếu tiêu chí '${m}' (không được xoá tiêu chí; không áp dụng thì ghi can_xem kèm lý do)`);
  }
  for (const t of phieu.tieu_chi || []) {
    const ten = `tiêu chí '${t.ma}'`;
    if (!(t.ket_qua in KET_QUA)) { loi.push(`${ten}: ket_qua phải là dat | khong_dat | can_xem | chua_den_buoc (đang là '${t.ket_qua}')`); continue; }
    dem[t.ket_qua]++;
    if (t.ket_qua === 'chua_den_buoc' && !buocSau.has(t.ma)) loi.push(`${ten}: "Chưa đến bước" chỉ dùng cho tiêu chí của bước sau (${[...buocSau].join(', ') || 'loại này không có'})`);
    const nguon = Array.isArray(t.nguon) ? t.nguon.filter(s => String(s).trim()) : [];
    if (!String(t.ly_do || '').trim()) loi.push(`${ten}: thiếu ly_do`);
    if (t.ket_qua === 'dat' && !nguon.length) loi.push(`${ten}: "Đạt" phải có trang nguồn — không có thì ghi can_xem`);
    if (t.ket_qua === 'khong_dat' && !nguon.length) loi.push(`${ten}: "Không đạt" phải có nguồn`);
    if (t.dieu && (t.ket_qua === 'dat' || t.ket_qua === 'khong_dat') && !nguon.some(s => /Điều\s*\d/i.test(s)))
      canh_bao.push(`${ten}: tiêu chí pháp lý nhưng nguồn chưa dẫn điều luật đã tra (vd "Luật ĐĐ 2024 Điều 173 k1 (kho, 44/VBHN-VPQH)")`);
    if (t.ket_qua === 'khong_dat' && nguon.length === 1) canh_bao.push(`${ten}: "Không đạt" mới có một nguồn — lệch thì nên ghi cả hai chỗ lệch nhau`);
  }
  if (phieu.ghi_chu_khac !== undefined && !Array.isArray(phieu.ghi_chu_khac)) loi.push('ghi_chu_khac phải là mảng, mỗi ý một phần tử');
  const trang = phieu.trang_ho_so || {};
  const maGiayTo = docJson(path.join(ASSETS, 'giay_to_tham_dinh.json')).giay_to.map(g => g.ma);
  for (const [so, ma] of Object.entries(trang)) if (!maGiayTo.includes(ma)) loi.push(`trang_ho_so trang ${so}: '${ma}' không có trong giay_to_tham_dinh.json`);
  if (Object.keys(trang).length) {
    // Dẫn trang PDF chưa phân loại = có thể dẫn trang chưa từng mở.
    const dan = new Set((phieu.tieu_chi || []).flatMap(t => (t.nguon || []).flatMap(s => /PDF/.test(s) ? [...String(s).matchAll(/tr\.\s*(\d+)/g)].map(m => m[1]) : [])));
    for (const so of dan) if (!(String(Number(so)) in trang)) canh_bao.push(`nguồn dẫn PDF tr.${Number(so)} nhưng trang này chưa có trong trang_ho_so`);
  }
  const d = phieu.da_duyet;
  if (d !== null && d !== undefined && !(d && String(d.nguoi || '').trim() && String(d.ngay || '').trim()))
    loi.push('da_duyet phải là null (chưa duyệt) hoặc { "nguoi": "…", "ngay": "…" } do cán bộ ghi');
  if (d && phieu.trang_thai !== 'da_duyet') canh_bao.push("đã có da_duyet nhưng trang_thai chưa là 'da_duyet'");
  return { loi, canh_bao, dem };
}

/* ------------------------------------------------------------ Word ---- */

const x = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const RPR = (dam, co = 26, nghieng = false) => `<w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>${dam ? '<w:b/>' : ''}${nghieng ? '<w:i/>' : ''}<w:sz w:val="${co}"/><w:szCs w:val="${co}"/></w:rPr>`;
/** deu: căn đều hai bên, thụt dòng đầu 1 cm — thân văn bản hành chính (NĐ 30/2020). */
const doan = (chu, { dam = false, giua = false, co = 26, nghieng = false, deu = false } = {}) =>
  `<w:p><w:pPr><w:spacing w:before="60" w:after="60"/>${deu ? '<w:ind w:firstLine="567"/><w:jc w:val="both"/>' : giua ? '<w:jc w:val="center"/>' : ''}</w:pPr>${String(chu).split('\n').map((c, i) => `${i ? '<w:r><w:br/></w:r>' : ''}<w:r>${RPR(dam, co, nghieng)}<w:t xml:space="preserve">${x(c)}</w:t></w:r>`).join('')}</w:p>`;
const o = (chu, rong, dam = false) => `<w:tc><w:tcPr><w:tcW w:w="${rong}" w:type="dxa"/></w:tcPr>${doan(chu, { dam, co: 24 })}</w:tc>`;
const COT = [600, 2600, 1200, 2700, 2235]; // tổng 9335 = A4 trừ lề trái 30 mm, phải 15 mm

function xmlPhieu(phieu, dem) {
  const ch = docJson(path.join(ASSETS, 'cau_hinh_phong.json')).gia_tri;
  const vb = phieu.van_ban_duoc_tham_dinh || {};
  const cd = v => String(v || '').trim() || '«CẦN ĐIỀN»';
  const hang = (cells, dam) => `<w:tr>${cells.map((c, i) => o(c, COT.at(i), dam)).join('')}</w:tr>`;
  const vien = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(b => `<w:${b} w:val="single" w:sz="4" w:space="0" w:color="000000"/>`).join('');
  const bang = `<w:tbl><w:tblPr><w:tblW w:w="9335" w:type="dxa"/><w:tblBorders>${vien}</w:tblBorders></w:tblPr><w:tblGrid>${COT.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`
    + hang(['TT', 'Tiêu chí', 'Kết quả', 'Lý do', 'Nguồn'], true)
    + phieu.tieu_chi.map((t, i) => hang([String(i + 1), t.ten, KET_QUA[t.ket_qua], t.ly_do, (t.nguon || []).join('\n')], false)).join('')
    + '</w:tbl>';
  const duyet = phieu.da_duyet ? `Đã duyệt: ${phieu.da_duyet.nguoi}, ngày ${phieu.da_duyet.ngay}` : 'CHỜ CÁN BỘ DUYỆT — chưa dùng để soạn ý kiến thẩm định';
  const than = [
    doan('UỶ BAN NHÂN DÂN XÃ QUỐC OAI', { giua: true }),
    doan(ch.ten_phong_in_hoa || 'PHÒNG NỘI VỤ – TƯ PHÁP', { dam: true, giua: true }),
    doan('PHIẾU THẨM ĐỊNH HỒ SƠ', { dam: true, giua: true, co: 28 }),
    doan(`Loại hồ sơ: ${TEN_LOAI[phieu.loai]}`),
    doan(`Hồ sơ: ${path.basename(phieu.thu_muc_ho_so || '')}`),
    doan(`Văn bản được thẩm định: số ${cd(vb.so)}, ngày ${cd(vb.ngay)}, ${cd(vb.trich_yeu)}; đơn vị soạn: ${cd(vb.don_vi_soan)}`),
    bang,
    doan(`Tổng hợp: ${dem.dat} đạt, ${dem.khong_dat} không đạt, ${dem.can_xem} cần xem.`, { dam: true }),
    ...(phieu.ghi_chu_khac || []).length ? [doan('Ghi chú khác (ngoài tiêu chí):', { dam: true }), ...phieu.ghi_chu_khac.map(g => doan(`- ${g}`))] : [],
    doan(duyet, { dam: true }),
    doan('Phiếu do máy lập để cán bộ thẩm định đối chiếu; kết luận là của cán bộ. Mẫu tạm của plugin, sẽ thay bằng mẫu phiếu của phòng.', { co: 22 }),
  ].join('');
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'
    + than + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="850" w:bottom="1134" w:left="1701" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>';
}

function ghiDocx(ra, phan) {
  const ngay = ((new Date().getFullYear() - 1980) << 9) | ((new Date().getMonth() + 1) << 5) | new Date().getDate();
  const cacMuc = Object.entries(phan).map(([ten, s]) => {
    const b = Buffer.from(s, 'utf8');
    return { ten, cach: 8, duLieuNen: zlib.deflateRawSync(b), crc: L.tinhCRC(b), coGoc: b.length, thoiGian: 0, ngay };
  });
  L.ghiZip(ra, cacMuc);
}

function ghiWord(ra, documentXml, ghiDe) {
  if (fs.existsSync(ra) && !ghiDe) dung(`${ra} đã có (cán bộ có thể đã sửa tay) — hỏi cán bộ, đồng ý thì chạy lại với --ghi-de.`);
  ghiDocx(ra, {
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/document.xml': documentXml,
  });
}

function raWord(fileJson, ghiDe) {
  const phieu = docJson(fileJson);
  const { loi, dem } = soatPhieu(phieu);
  if (loi.length) dung(`Phiếu còn ${loi.length} lỗi, chưa ra Word:\n- ${loi.join('\n- ')}`);
  const ra = path.join(path.dirname(fileJson), 'Phiếu thẩm định.docx');
  ghiWord(ra, xmlPhieu(phieu, dem), ghiDe);
  return { ra, dem };
}

/* ------------------------------------------------- ý kiến thẩm định ---- */

const THU_TUC = { gcn: 'cấp Giấy chứng nhận lần đầu', cmd: 'chuyển mục đích sử dụng đất', xddo: 'xác định lại diện tích đất ở', vi_pham: 'xử lý vi phạm hành chính về đất đai', du_thao: 'dự thảo văn bản', gpmb: 'giải phóng mặt bằng' };
const NOI_BO = /PDF|\btr\.\s*\d/; // kiểu trích dẫn chỉ dùng trong phiếu nội bộ
const LOAI_Y_KIEN =['thong_nhat', 'de_nghi_bo_sung', 'khong_thong_nhat'];

/** Phiếu dùng được để soạn ý kiến: soát sạch và cán bộ đã duyệt. */
function phieuDaDuyet(fileJson) {
  const phieu = docJson(fileJson);
  const { loi } = soatPhieu(phieu);
  if (loi.length) dung(`Phiếu còn ${loi.length} lỗi:\n- ${loi.join('\n- ')}`);
  if (!phieu.da_duyet) dung('Phiếu chưa được cán bộ duyệt (da_duyet = null). Nhắc cán bộ xem phiếu, ghi da_duyet { nguoi, ngay } rồi mới soạn ý kiến.');
  return phieu;
}

/** Nháp y_kien.json cạnh tham_dinh.json: mỗi tiêu chí Không đạt / Cần xem một ý. noi_dung để trống, ly_do
 *  của phiếu chép sang tu_phieu để tham khảo: lý do viết cho cán bộ (trang PDF, phỏng đoán), không gửi đi nguyên văn. */
function taoYKien(fileJson) {
  const phieu = phieuDaDuyet(fileJson);
  const dich = path.join(path.dirname(fileJson), 'y_kien.json');
  if (fs.existsSync(dich)) dung(`${dich} đã có — sửa tiếp file đó, không tạo lại.`);
  const y = ma => phieu.tieu_chi.filter(t => t.ket_qua === ma).map(t => ({ ma: t.ma, ten: t.ten, tu_phieu: t.ly_do, noi_dung: '' }));
  const chinh_sua = y('khong_dat'), lam_ro = y('can_xem');
  const ten = path.basename(phieu.thu_muc_ho_so || '').replace(/^(HS|hồ sơ)\s+/i, '').replace(/\s*-\s*kết quả$/i, '').trim();
  const nhap = {
    _huong_dan: 'Viết noi_dung từ tu_phieu thành lời văn hành chính gửi phòng khác: nêu chỗ sai và việc phải sửa, gọi giấy tờ bằng tên (không dẫn PDF, tr.N, không phỏng đoán). luu_y: chọn ý cần gửi trong ghi_chu_tu_phieu, viết lại. Không thêm, không bớt ý so với phiếu đã duyệt — muốn đổi thì sửa phiếu. loai_y_kien: thong_nhat | de_nghi_bo_sung | khong_thong_nhat (khong_thong_nhat chỉ khi cán bộ nói, kèm ly_do_khong_thong_nhat).',
    loai_y_kien: chinh_sua.length || lam_ro.length ? 'de_nghi_bo_sung' : 'thong_nhat',
    ten_ho_so: ten ? `ông/bà ${ten.replace(/\p{L}+/gu, w => w[0] + w.slice(1).toLowerCase())}` : '',
    chinh_sua, lam_ro,
    luu_y: [],
    ghi_chu_tu_phieu: [...(phieu.ghi_chu_khac || [])],
    ly_do_khong_thong_nhat: '',
  };
  fs.writeFileSync(dich, JSON.stringify(nhap, null, 2) + '\n');
  return dich;
}

/** Ý kiến phải khớp phiếu đã duyệt: đúng các tiêu chí Không đạt / Cần xem, không thêm không bớt. */
function soatYKien(yk, phieu) {
  const loi = [];
  if (!LOAI_Y_KIEN.includes(yk.loai_y_kien)) loi.push(`loai_y_kien phải là ${LOAI_Y_KIEN.join(' | ')}`);
  const khop = (ten, ds, kq) => {
    const can = phieu.tieu_chi.filter(t => t.ket_qua === kq).map(t => t.ma).sort().join(',');
    const co = (ds || []).map(i => i.ma).sort().join(',');
    if (can !== co) loi.push(`${ten} phải đúng các tiêu chí ${KET_QUA[kq]} của phiếu đã duyệt [${can}], đang là [${co}]`);
    for (const i of ds || []) {
      if (!String(i.noi_dung || '').trim()) loi.push(`${ten} '${i.ma}': thiếu noi_dung`);
      if (NOI_BO.test(i.noi_dung)) loi.push(`${ten} '${i.ma}': còn dẫn trang PDF / tr.N — văn bản gửi đi gọi giấy tờ bằng tên`);
    }
  };
  khop('chinh_sua', yk.chinh_sua, 'khong_dat');
  khop('lam_ro', yk.lam_ro, 'can_xem');
  const coY = (yk.chinh_sua || []).length + (yk.lam_ro || []).length;
  if (yk.loai_y_kien === 'thong_nhat' && coY) loi.push('thong_nhat nhưng phiếu còn tiêu chí Không đạt / Cần xem — cán bộ sửa phiếu trước, hoặc chọn de_nghi_bo_sung');
  if (yk.loai_y_kien === 'de_nghi_bo_sung' && !coY) loi.push('de_nghi_bo_sung nhưng không có ý nào cần sửa — chọn thong_nhat');
  if (yk.loai_y_kien === 'khong_thong_nhat' && !String(yk.ly_do_khong_thong_nhat || '').trim()) loi.push('khong_thong_nhat phải có ly_do_khong_thong_nhat (cán bộ nêu)');
  if (!Array.isArray(yk.luu_y || [])) loi.push('luu_y phải là mảng');
  else for (const s of yk.luu_y || []) if (NOI_BO.test(s)) loi.push(`luu_y còn dẫn trang PDF / tr.N: ${String(s).slice(0, 60)}`);
  return loi;
}

function xmlYKien(yk, phieu) {
  const ch = docJson(path.join(ASSETS, 'cau_hinh_phong.json')).gia_tri;
  const vb = phieu.van_ban_duoc_tham_dinh || {};
  const cd = v => String(v || '').trim() || '«CẦN ĐIỀN»';
  const tenPhong = 'Phòng Nội vụ – Tư pháp';
  const donVi = cd(vb.don_vi_soan);
  const thuTuc = THU_TUC[phieu.loai];
  const nam = new Date().getFullYear();
  const oBang = (xml, rong) => `<w:tc><w:tcPr><w:tcW w:w="${rong}" w:type="dxa"/></w:tcPr>${xml}</w:tc>`;
  const bang2 = (trai, phai, rT, rP) => `<w:tbl><w:tblPr><w:tblW w:w="${rT + rP}" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid><w:gridCol w:w="${rT}"/><w:gridCol w:w="${rP}"/></w:tblGrid><w:tr>${oBang(trai, rT)}${oBang(phai, rP)}</w:tr></w:tbl>`;
  const dau = bang2(
    doan('UBND XÃ QUỐC OAI', { giua: true, co: 26 }) + doan(ch.ten_phong_in_hoa || 'PHÒNG NỘI VỤ – TƯ PHÁP', { dam: true, giua: true }) +
      doan(`Số:      /${ch.ky_hieu_phong || '«CẦN ĐIỀN»'}`, { giua: true }) + doan(`V/v ý kiến thẩm định hồ sơ ${thuTuc}${yk.ten_ho_so ? ` của ${yk.ten_ho_so}` : ''}`, { giua: true, co: 24 }),
    doan('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', { dam: true, giua: true, co: 24 }) + doan('Độc lập - Tự do - Hạnh phúc', { dam: true, giua: true }) +
      doan(`Quốc Oai, ngày      tháng      năm ${nam}`, { nghieng: true, giua: true }),
    3700, 5635);
  const gach = ds => ds.map(i => doan(`- ${i.noi_dung}`, { deu: true }));
  const mo = `${tenPhong} nhận được ${cd(vb.trich_yeu)}${vb.so ? ` số ${vb.so}` : ''}${vb.ngay ? ` ngày ${vb.ngay}` : ''} của ${donVi} về hồ sơ ${thuTuc} của ${cd(yk.ten_ho_so)}. Sau khi nghiên cứu, đối chiếu với hồ sơ gốc, ${tenPhong} có ý kiến như sau:`;
  const dat = phieu.tieu_chi.filter(t => t.ket_qua === 'dat').map(t => t.ten.replace(/^./, c => c.toLowerCase()));
  const noi = [];
  let stt = 0;
  const muc = s => doan(`${++stt}. ${s}`, { deu: true, dam: true });
  if (yk.loai_y_kien === 'khong_thong_nhat') {
    noi.push(doan(`${tenPhong} không thống nhất với nội dung dự thảo, vì: ${yk.ly_do_khong_thong_nhat}`, { deu: true }));
    if (yk.chinh_sua.length) noi.push(muc('Các nội dung chưa phù hợp:'), ...gach(yk.chinh_sua));
    if (yk.lam_ro.length) noi.push(muc('Các nội dung chưa đủ căn cứ:'), ...gach(yk.lam_ro));
    noi.push(doan(`Đề nghị ${donVi} xem xét lại hồ sơ, báo cáo Chủ tịch UBND xã.`, { deu: true }));
  } else {
    if (dat.length) noi.push(muc('Các nội dung phù hợp với hồ sơ gốc:'), doan(`${dat.join('; ')}.`.replace(/^./, c => c.toUpperCase()), { deu: true }));
    if (yk.chinh_sua.length) noi.push(muc('Các nội dung đề nghị chỉnh sửa:'), ...gach(yk.chinh_sua));
    if (yk.lam_ro.length) noi.push(muc('Các nội dung đề nghị làm rõ, bổ sung:'), ...gach(yk.lam_ro));
    if ((yk.luu_y || []).length) noi.push(muc('Đề nghị lưu ý thêm:'), ...gach(yk.luu_y.map(s => ({ noi_dung: s }))));
    noi.push(doan(yk.loai_y_kien === 'thong_nhat'
      ? `${tenPhong} thống nhất với nội dung dự thảo; đề nghị ${donVi} hoàn thiện hồ sơ, trình Chủ tịch UBND xã xem xét, quyết định.`
      : `Đề nghị ${donVi} chỉnh sửa, bổ sung các nội dung trên, gửi lại ${tenPhong} trước khi trình Chủ tịch UBND xã.`, { deu: true }));
  }
  const cuoi = bang2(
    doan('Nơi nhận:', { dam: true, nghieng: true, co: 24 }) + doan('- Như trên;', { co: 22 }) + doan('- Lưu: VT, NV-TP.', { co: 22 }),
    doan('TRƯỞNG PHÒNG', { dam: true, giua: true }) + doan('\n\n\n', { giua: true }) + doan(cd(ch.truong_phong), { dam: true, giua: true }),
    4400, 4935);
  const than = [dau, doan(''), doan(`Kính gửi: ${donVi}.`, { giua: true }), doan(mo, { deu: true }), ...noi,
    doan(`Trên đây là ý kiến thẩm định của ${tenPhong}./.`, { deu: true }), doan(''), cuoi].join('');
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'
    + than + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="850" w:bottom="1134" w:left="1701" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>';
}

function raYKien(fileYKien, ghiDe) {
  const thuMuc = path.dirname(fileYKien);
  const phieu = phieuDaDuyet(path.join(thuMuc, 'tham_dinh.json'));
  const yk = docJson(fileYKien);
  const loi = soatYKien(yk, phieu);
  if (loi.length) dung(`Ý kiến còn ${loi.length} lỗi, chưa ra Word:\n- ${loi.join('\n- ')}`);
  const ra = path.join(thuMuc, 'Ý kiến thẩm định.docx');
  ghiWord(ra, xmlYKien(yk, phieu), ghiDe);
  return { ra, loai: yk.loai_y_kien };
}

/* ------------------------------------------------------------- CLI ---- */

function thamSo(argv) {
  const t = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--ghi-de') t.ghi_de = true;
    else if (argv[i].startsWith('--')) t[argv[i].slice(2).replace(/-/g, '_')] = argv[++i];
    else t._.push(argv[i]);
  }
  return t;
}

if (require.main === module) {
  const [lenh, ...con] = process.argv.slice(2);
  const t = thamSo(con);
  try {
    if (lenh === 'doc') {
      if (!t.ho_so || !t.ra) dung('Cần --ho-so và --ra');
      for (const r of docHoSo(t.ho_so, t.ra)) console.log(`${r.txt}  ←  ${path.basename(r.docx)}`);
    } else if (lenh === 'tao') {
      if (!t.loai || !t.ho_so || !t.ra) dung('Cần --loai, --ho-so và --ra');
      console.log(taoPhieu(t.loai, t.ho_so, t.ra));
    } else if (lenh === 'kiem') {
      const { loi, canh_bao, dem } = soatPhieu(docJson(t._[0]));
      console.log(JSON.stringify({ dem, loi, canh_bao }, null, 2));
      process.exit(loi.length ? 1 : 0);
    } else if (lenh === 'word') {
      const { ra, dem } = raWord(t._[0], t.ghi_de);
      console.log(`Đã ghi ${ra} — ${dem.dat} đạt, ${dem.khong_dat} không đạt, ${dem.can_xem} cần xem.`);
    } else if (lenh === 'ykien-tao') {
      console.log(taoYKien(t._[0]));
    } else if (lenh === 'ykien-word') {
      const { ra, loai } = raYKien(t._[0], t.ghi_de);
      console.log(`Đã ghi ${ra} — ý kiến: ${loai}.`);
    } else dung('Lệnh: doc | tao | kiem | word | ykien-tao | ykien-word (xem đầu file).');
  } catch (e) {
    if (!(e instanceof LoiDung)) throw e;
    console.error(e.message);
    process.exit(2);
  }
}

module.exports = { soatPhieu, taoPhieu, docHoSo, raWord, chuDocx, taoYKien, soatYKien, raYKien, doan, ghiWord, ghiPhan: ghiDocx };
