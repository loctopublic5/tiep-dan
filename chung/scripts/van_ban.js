#!/usr/bin/env node
/**
 * van_ban.js — soạn mọi văn bản của bộ phận tiếp công dân từ mẫu chữ trong assets/mau_van_ban/<mã>.txt.
 *
 *   node van_ban.js ds [--mau <mã>]
 *        Danh sách mẫu và khi nào dùng; có --mau thì in các ô cần điền của mẫu đó.
 *   node van_ban.js soan --mau <mã> --ra "<file>.docx" [--don don.json] [--du-lieu du_lieu.json] [--goc "<gốc>"]
 *        [--ky TL_CVP|TL_PCVP|TM_CT|TM_PCT|CT|PCT] [--ngay YYYY-MM-DD] [--ghi-de]
 *        Ô không có dữ liệu in «CẦN ĐIỀN: …». --goc: lấy tên người ký ở <gốc>/Tiếp dân/cau_hinh.json, mục "gia_tri"
 *        (thắng cau_hinh_phong.json của plugin, không mất khi cập nhật plugin).
 *
 * Từ chối khi: đơn chưa có da_chot; mẫu không dùng cho loại đơn đó; văn bản về đơn tố cáo lộ tên hoặc địa chỉ người
 * tố cáo (chỉ các mẫu có "gui_nguoi_to_cao: co" được ghi tên).
 *
 * Mẫu chữ (cán bộ sửa được bằng Notepad): phần đầu "khoá: giá trị", dòng "---", rồi thân, mỗi dòng một đoạn.
 *   {{o|nhãn}} ô điền · [[… {{o}} …]] bỏ cả đoạn này khi ô trong đó trống · {{@ma}} cụm chữ trong _cum_tu.json
 *   {{#ds|nhãn}}… lặp dòng cho từng phần tử của ds ({{.}} = phần tử) · {{bang:ten}} bảng từ dữ liệu {cot:[{ten,rong}],hang:[[…]]}
 *   "# " đoạn đậm · "^ " đậm căn giữa · "~ " nghiêng · **đậm** trong dòng · "| a | b |" bảng
 * shortcut: đặt chữ theo bản đã ký năm 2026 của xã và biểu mẫu nghị định; xã đổi mẫu thì sửa file .txt, không sửa mã.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { ghiWord } = require('./phieu.js');
const { giuKhoiKy, soatTrang } = require('./can_trang.js');
const { thamSo, LoiDung, boDau, homNay, tenDonVi } = require('./so_don.js');

const ASSETS = path.join(__dirname, '../assets');
const MAU = path.join(ASSETS, 'mau_van_ban');
const docJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\ufeff/, ''));
const dung = (s) => { throw new LoiDung(s); };
const rong = (v) => v === undefined || v === null || (typeof v === 'string' && !v.trim());
const vn = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v).split('-').reverse().join('/') : String(v).trim());

const LOAI_DON = { khieu_nai: 'khiếu nại', to_cao: 'tố cáo', kien_nghi_phan_anh: 'kiến nghị, phản ánh' };
const TEN_LOAI = { quyet_dinh: 'QUYẾT ĐỊNH', thong_bao: 'THÔNG BÁO', bao_cao: 'BÁO CÁO', ke_hoach: 'KẾ HOẠCH', giay_moi: 'GIẤY MỜI', bien_ban: 'BIÊN BẢN', phieu: 'PHIẾU', ket_luan: 'KẾT LUẬN' };
const KY = {
  TL_CVP: [['TL. CHỦ TỊCH', 'CHÁNH VĂN PHÒNG'], ['chanh_van_phong']],
  TL_PCVP: [['TL. CHỦ TỊCH', 'KT. CHÁNH VĂN PHÒNG', 'PHÓ CHÁNH VĂN PHÒNG'], ['pho_chanh_van_phong']],
  TM_CT: [['TM. ỦY BAN NHÂN DÂN', 'CHỦ TỊCH'], ['chu_tich']],
  TM_PCT: [['TM. ỦY BAN NHÂN DÂN', 'KT. CHỦ TỊCH', 'PHÓ CHỦ TỊCH'], ['pho_chu_tich_phu_trach', 'pho_chu_tich']],
  CT: [['CHỦ TỊCH'], ['chu_tich']],
  PCT: [['KT. CHỦ TỊCH', 'PHÓ CHỦ TỊCH'], ['pho_chu_tich_phu_trach', 'pho_chu_tich']],
};

function docMau(ma) {
  const f = path.join(MAU, `${ma}.txt`);
  if (!/^[a-z0-9_]+$/.test(ma || '') || !fs.existsSync(f)) dung(`Không có mẫu "${ma}". Xem danh sách: van_ban.js ds`);
  const [dau, ...than] = fs.readFileSync(f, 'utf8').replace(/^\ufeff|\r/g, '').split(/^---$/m);
  const m = { ma, than: than.join('---').split('\n').map((d) => d.trimEnd()).filter((d) => d.trim()) };
  let k = '';
  for (const d of dau.split('\n')) {
    const x = d.match(/^([a-z_]+):\s*(.*)$/);
    if (x) { k = x[1]; m[k] = x[2]; } else if (d.trim() && k) m[k] += `\n${d.trim()}`; // dòng tiếp (nơi nhận)
  }
  return m;
}
const dsMau = () => fs.readdirSync(MAU).filter((f) => /^[a-z].*\.txt$/.test(f)).sort().map((f) => docMau(f.slice(0, -4))).sort((a, b) => a.nhom.localeCompare(b.nhom, 'vi'));

/** Các ô của mẫu: [{ o, nhan, tuy_chon }]. */
function cacO(m) {
  const cum = docJson(path.join(MAU, '_cum_tu.json'));
  const chu = [m.vv, m.tieu_de, m.kinh_gui, m.noi_nhan, m.ky_hai_ben, ...m.than].filter(Boolean).join('\n').replace(/\{\{@(\w+)\}\}/g, (a, k) => cum[k] || a);
  const tc = new Set([...chu.matchAll(/\[\[[\s\S]*?\]\]/g)].flatMap((x) => [...x[0].matchAll(/\{\{#?(\w+)/g)].map((y) => y[1])));
  const ra = new Map();
  for (const x of chu.matchAll(/\{\{(#|bang:)?(\w+)(?:\|([^}]*))?\}\}/g)) {
    const c = ra.get(x[2]) || { o: x[2], nhan: '', kieu: x[1] === '#' ? 'danh sách' : x[1] ? 'bảng' : 'chữ', tuy_chon: tc.has(x[2]) };
    if (x[3] && !c.nhan) c.nhan = x[3];
    ra.set(x[2], c);
  }
  return [...ra.values()];
}

/** Dữ liệu gộp: cấu hình phòng < cấu hình ở gốc < don.json < dữ liệu gõ. */
function gopDuLieu({ fileDon, duLieu = {}, goc }) {
  const nen = { ...docJson(path.join(ASSETS, 'cau_hinh_phong.json')).gia_tri };
  const fGoc = goc && path.join(goc, 'Tiếp dân', 'cau_hinh.json');
  if (fGoc && fs.existsSync(fGoc)) for (const [k, v] of Object.entries(docJson(fGoc).gia_tri || {})) if (!rong(v)) nen[k] = v;
  const d = { ...nen };
  let don = null;
  if (fileDon) {
    don = docJson(fileDon);
    const dx = don.de_xuat || {}, ng = don.nguoi_gui || {}, g = don.giao || {};
    if (!don.da_chot) dung('don.json chưa có da_chot (cán bộ chốt phân loại) — không soạn văn bản. Làm lại bước chốt của tiep-nhan-don.');
    const lv = docJson(path.join(ASSETS, 'linh_vuc_don_vi.json')).linh_vuc.find((l) => l.ma === dx.linh_vuc);
    Object.assign(d, {
      ho_ten: ng.ho_ten, dia_chi: ng.dia_chi, so_nguoi_khac: ng.so_nguoi > 1 ? String(ng.so_nguoi - 1) : '',
      ngay_nhan: don.ngay_nhan, ngay_don: don.ngay_viet_don, nguon: don.nguon, tom_tat: don.tom_tat, yeu_cau: don.yeu_cau,
      loai_don: LOAI_DON[dx.loai], don_vi: lv && /^(phong|vp|ban|van phong)/.test(boDau(dx.don_vi || '')) && dx.don_vi.length < lv.don_vi.length ? lv.don_vi : dx.don_vi,
      han: g.han, giay_to_kem: don.giay_to_kem,
    });
    const chuyen = String(don.nguon || '').match(/^(.+?) chuyển đơn,\s*(.+)$/); // nguồn ghi theo kiểu của biểu: "<cơ quan> chuyển đơn, PC số … ngày …"
    if (chuyen) Object.assign(d, { noi_chuyen: chuyen[1], van_ban_chuyen: chuyen[2].replace(/^PC\b/, 'Phiếu chuyển') });
  }
  for (const [k, v] of Object.entries(duLieu)) if (!k.startsWith('_') && (!rong(v) || !(k in d))) d[k] = v;
  if (!rong(d.don_vi)) d.don_vi = tenDonVi(d.don_vi);
  return { d, don };
}

/** Chữ cán bộ gõ khớp với câu quanh ô: không lặp "về việc: Khiếu nại…", "đề nghị: Đề nghị…", không ra hai dấu câu liền nhau. */
function khop(v, truoc, sau) {
  if (/^[.;,]/.test(sau)) v = v.replace(/[.;,\s]+$/, '');
  const lap = /về việc:? $/u.test(truoc) ? /^(khiếu nại|tố cáo|kiến nghị, phản ánh|kiến nghị|phản ánh)( về việc| về)?:? /iu : /đề nghị: $/u.test(truoc) ? /^đề nghị:? /iu : null;
  return lap ? v.replace(lap, '') : v;
}

/** Thay ô trong một đoạn chữ; ghi nhãn ô thiếu vào thieu. */
function thay(chu, d, nhan, thieu, dung_) {
  const lay = (k) => { dung_.add(k); return rong(d[k]) || Array.isArray(d[k]) || typeof d[k] === 'object' ? '' : vn(d[k]); };
  let s = chu.replace(/\[\[([\s\S]*?)\]\]/g, (a, trong) => ([...trong.matchAll(/\{\{(\w+)/g)].some((m) => !lay(m[1])) ? '' : trong));
  s = s.replace(/\{\{(\w+)(?:\|([^}]*))?\}\}/g, (a, k, n, vt, ca) => {
    const v = lay(k);
    if (v) return khop(v.replace(/\*\*/g, ''), ca.slice(0, vt), ca.slice(vt + a.length));
    const ten = n || nhan.get(k) || k; thieu.add(ten); return `«CẦN ĐIỀN: ${ten}»`;
  });
  return s.replace(/ +([,.;:])/g, '$1');
}

// ---------- dựng Word ----------
const x = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function run(chu, { co = 28, dam, nghieng } = {}) {
  const rpr = `<w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/>${dam ? '<w:b/><w:bCs/>' : ''}${nghieng ? '<w:i/><w:iCs/>' : ''}<w:sz w:val="${co}"/><w:szCs w:val="${co}"/></w:rPr>`;
  return String(chu).split('\n').map((d, i) => `<w:r>${rpr}${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${x(d)}</w:t></w:r>`).join('');
}
/** Đoạn văn; **chữ** thành đậm. */
function doan(chu, { co = 28, dam, nghieng, can = 'both', thut = 720, truoc = 120, sau = 120, dong = 264, lien, vien } = {}) {
  const runs = String(chu).split('**').map((p, i) => (p ? run(p, { co, dam: dam || i % 2 === 1, nghieng }) : '')).join('');
  return `<w:p><w:pPr>${lien ? '<w:keepNext/>' : ''}${vien || ''}<w:spacing w:before="${truoc}" w:after="${sau}" w:line="${dong}" w:lineRule="auto"/>${thut ? `<w:ind w:firstLine="${thut}"/>` : ''}<w:jc w:val="${can}"/></w:pPr>${runs}</w:p>`;
}
const giua = (chu, o = {}) => doan(chu, { can: 'center', thut: 0, truoc: 0, sau: 0, dong: 240, ...o });
/** Gạch dưới ngắn ở giữa ô (đường kẻ của quốc hiệu, tên cơ quan). */
const gach = (le) => `<w:p><w:pPr><w:pBdr><w:top w:val="single" w:sz="6" w:space="1" w:color="000000"/></w:pBdr><w:spacing w:before="60" w:after="0" w:line="120" w:lineRule="exact"/><w:ind w:left="${le}" w:right="${le}"/></w:pPr></w:p>`;
const KHONG_VIEN = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((b) => `<w:${b} w:val="nil"/>`).join('');
const CO_VIEN = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((b) => `<w:${b} w:val="single" w:sz="4" w:space="0" w:color="000000"/>`).join('');
function bang(hang, cot, { vien = false, tieuDe = false } = {}) {
  const tong = cot.reduce((a, b) => a + b, 0);
  return `<w:tbl><w:tblPr><w:tblW w:w="${tong}" w:type="dxa"/><w:tblBorders>${vien ? CO_VIEN : KHONG_VIEN}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="70" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${cot.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`
    + hang.map((h, i) => `<w:tr>${tieuDe && i === 0 ? '<w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>' : '<w:trPr><w:cantSplit/></w:trPr>'}${h.map((o, j) => `<w:tc><w:tcPr><w:tcW w:w="${cot[j]}" w:type="dxa"/></w:tcPr>${o || giua('')}</w:tc>`).join('')}</w:tr>`).join('') + '</w:tbl>';
}
const RONG = 9071; // A4 trừ lề trái 30 mm, phải 20 mm
const chiaCot = (ty) => { const t = ty.reduce((a, b) => a + b, 0); const c = ty.map((v) => Math.floor((v / t) * RONG)); c[c.length - 1] += RONG - c.reduce((a, b) => a + b, 0); return c; };
function bangKe(tieuDe, hang, ty) {
  const o = (chu, dam) => doan(chu, { co: 24, dam, can: dam ? 'center' : /^[\d.,]*$/.test(chu) ? 'center' : 'left', thut: 0, truoc: 40, sau: 40, dong: 240 });
  return bang([tieuDe.map((t) => o(t, true)), ...hang.map((h) => tieuDe.map((_, j) => o(String(h[j] ?? ''), false)))], chiaCot(ty || tieuDe.map(() => 1)), { vien: true, tieuDe: true }) + giua('', { co: 12 });
}

function xmlVanBan(m, d, { ky = m.ky, ngay } = {}) {
  const cum = docJson(path.join(MAU, '_cum_tu.json'));
  const mo = (s) => String(s || '').replace(/\{\{@(\w+)\}\}/g, (a, k) => cum[k] || dung(`Mẫu ${m.ma} gọi cụm từ không có: ${k}`));
  const nhan = new Map(cacO(m).map((o) => [o.o, o.nhan])), thieu = new Set(), dungO = new Set();
  const t = (s, dd = d) => thay(mo(s), dd, nhan, thieu, dungO);
  const loai = m.loai;
  const than = [];
  // Phần đầu
  const [nam, thang] = ngay.split('-');
  const diaDanh = `Quốc Oai, ngày      tháng ${Number(thang) < 3 ? thang : Number(thang)} năm ${nam}`; // ngày để trống: văn thư ghi khi phát hành; tháng 1, 2 viết 01, 02
  const trai = [giua('ỦY BAN NHÂN DÂN', { co: 26, dam: !m.don_vi_lap }), giua(m.don_vi_lap ? t(m.don_vi_lap) : 'XÃ QUỐC OAI', { co: 26, dam: true }), gach(1080)];
  if (m.don_vi_lap) trai.splice(0, 1, giua('ỦY BAN NHÂN DÂN\nXÃ QUỐC OAI', { co: 26 }));
  if (m.so) trai.push(giua(`Số:         ${t(m.so)}`, { co: 26, truoc: 60 }));
  if (loai === 'cong_van') trai.push(giua(t(m.vv), { co: 24, truoc: 40 }));
  const phai = [giua('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', { co: 26, dam: true }), giua('Độc lập - Tự do - Hạnh phúc', { co: 28, dam: true }), gach(1290)];
  if (loai !== 'bien_ban' || m.co_ngay) phai.push(giua(diaDanh, { co: 28, nghieng: true, truoc: 60 }));
  than.push(bang([[trai.join(''), phai.join('')]], [3271, 5800]));
  if (loai !== 'cong_van') {
    if (!m.tieu_de_rieng) than.push(giua(TEN_LOAI[loai] || dung(`Mẫu ${m.ma}: loai "${loai}" lạ`), { dam: true, truoc: 240 }));
    const de = t(m.tieu_de).split(' // '), dauDe = de[0];
    for (const dg of de) than.push(giua(dg, { dam: true, truoc: m.tieu_de_rieng && dg === dauDe ? 240 : 0 }));
    than.push(gach(3700));
  } else than.push(giua('', { co: 16 }));
  if (m.kinh_gui) {
    const kg = t(m.kinh_gui).split(' // ');
    if (kg.length === 1) than.push(giua(`Kính gửi: ${kg[0]}`, { truoc: 120, sau: 120 }));
    else than.push(doan('Kính gửi:', { can: 'left', thut: 1700, truoc: 120, sau: 0 }), ...kg.map((k, i) => doan(`- ${k}${i === kg.length - 1 ? '.' : ';'}`, { can: 'left', thut: 2600, truoc: 0, sau: i === kg.length - 1 ? 120 : 0 })));
  }
  // Thân
  const ve = (s, dd) => {
    const kieu = (s.match(/^(#|\^|~) /) || [])[1];
    let chu = t(kieu ? s.slice(2) : s, dd).trimEnd();
    if (!kieu && /[\p{L}\d»]$/u.test(chu)) chu += '.'; // dữ liệu gõ thường thiếu dấu chấm cuối câu
    if (/^\{\{\w/.test(s)) chu = chu.replace(/^\p{Ll}/u, (y) => y.toUpperCase());
    if (!chu.trim() || /^[-+]\s*$/.test(chu.trim())) return; // cả dòng là đoạn tuỳ chọn trống
    for (const dg of chu.split('\n')) than.push(kieu === '^' ? giua(dg, { dam: true, truoc: 120, sau: 60, lien: true }) : doan(dg, { dam: kieu === '#', nghieng: kieu === '~', lien: kieu === '#' }));
  };
  for (let i = 0; i < m.than.length; i++) {
    const s = m.than[i];
    if (s.startsWith('|')) {
      const hang = [];
      while (i < m.than.length && m.than[i].startsWith('|')) hang.push(t(m.than[i++]).replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
      i--; than.push(bangKe(hang[0], hang.slice(1), hang[0].map((h) => (/^(STT|TT)$/.test(h) ? 0.35 : 1))));
      continue;
    }
    const b = s.match(/^\{\{bang:(\w+)(?:\|([^}]*))?\}\}$/);
    if (b) {
      dungO.add(b[1]);
      const v = d[b[1]];
      if (!v || !Array.isArray(v.hang) || !Array.isArray(v.cot)) { thieu.add(b[2] || b[1]); than.push(doan(`«CẦN ĐIỀN: ${b[2] || b[1]}»`)); } else than.push(bangKe(v.cot.map((c) => c.ten || c), v.hang, v.cot.map((c) => c.rong || (/^(STT|TT)$/i.test(c.ten || c) ? 0.35 : 1))));
      continue;
    }
    const l = s.match(/^((?:#|\^|~) )?\{\{#(\w+)(?:\|([^}]*))?\}\}(.*)$/);
    if (l) {
      dungO.add(l[2]);
      const ds = Array.isArray(d[l[2]]) ? d[l[2]] : rong(d[l[2]]) ? [] : [d[l[2]]];
      if (!ds.length) {
        if (l[3] === '') continue; // nhãn trống: danh sách không bắt buộc
        ve((l[1] || '') + l[4].replace(/\[\[[\s\S]*?\]\]/g, '').replace(/\{\{[\s\S]*\}\}/, '{{__ds}}'), { ...d, __ds: `«CẦN ĐIỀN: ${l[3] || l[2]}»` }); thieu.add(l[3] || l[2]); continue;
      }
      ds.forEach((pt, j) => {
        const o = typeof pt === 'object' ? { ...pt, ...(pt.giao ? { giao: tenDonVi(pt.giao) } : {}) } : { _: pt };
        ve((l[1] || '') + l[4].replace(/\{\{\.\}\}/g, '{{_}}').replace(/\{\{stt\}\}/g, j + 1), { ...d, ...o });
      });
      continue;
    }
    ve(s);
  }
  // Khối ký
  than.push(giua('', { co: 12, lien: true }));
  if (m.ky_hai_ben) {
    const ben = m.ky_hai_ben.split(/\s\|\s/).map((s) => t(s.trim()));
    const tach = (y) => (y || '').split(';').map((z) => z.trim());
    const dau = (y) => { const [ten, ghi = '(Ký, ghi rõ họ tên)'] = tach(y); return y ? giua(ten, { co: 26, dam: true, lien: true }) + giua(ghi, { co: 24, nghieng: true, lien: true }) : ''; };
    const cuoi = (y) => giua('\n\n\n', { co: 26, lien: true }) + giua(tach(y)[2] || '', { co: 28, dam: true, lien: true });
    const hang = []; // chức danh một hàng, họ tên một hàng: tên hai bên luôn ngang nhau dù chức danh dài ngắn khác nhau
    for (let i = 0; i < ben.length; i += 2) { const cap = ben.length > 1 ? [ben[i], ben[i + 1]] : [ben[0]]; hang.push(cap.map(dau), cap.map(cuoi)); }
    than.push(bang(hang, chiaCot(hang[0].map(() => 1))));
  } else {
    const k = KY[ky] || dung(`Kiểu ký "${ky}" không có. Dùng: ${Object.keys(KY).join(', ')}`);
    const ten = k[1].map((o) => d[o]).find((v) => !rong(v));
    if (!ten) thieu.add(`họ tên người ký (${k[0][k[0].length - 1].toLowerCase()})`);
    const nn = t(m.noi_nhan || '- Như trên;\n- Lưu: VT.').split('\n').map((s) => s.trim()).filter((s) => s && !/^-\s*;?$/.test(s));
    than.push(bang([[
      doan('Nơi nhận:', { co: 24, dam: true, nghieng: true, can: 'left', thut: 0, truoc: 0, sau: 0, dong: 240 }) + nn.map((s) => doan(s, { co: 22, can: 'left', thut: 0, truoc: 0, sau: 0, dong: 240 })).join(''),
      k[0].map((s) => giua(s, { co: 26, dam: true })).join('') + giua('\n\n\n\n', { co: 26 }) + giua(ten || '«CẦN ĐIỀN: họ tên»', { co: 28, dam: true }),
    ]], [4500, 4571]));
  }
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + than.join('')
    + '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr></w:pPr></w:p>'
    + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1701" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>';
  return { xml, thieu: [...thieu], dungO };
}

/** Chuỗi so tên: bỏ dấu, bỏ ký tự lạ. */
const chuan = (s) => boDau(s).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
function soatToCao(xml, ng) {
  const chu = ` ${chuan(xml.replace(/<\/w:p>/g, ' ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&'))} `;
  const lo = [];
  if (chuan(ng.ho_ten || '').includes(' ') && chu.includes(` ${chuan(ng.ho_ten)} `)) lo.push('họ tên');
  if (chuan(ng.dia_chi || '').length > 8 && chu.includes(` ${chuan(ng.dia_chi)} `)) lo.push('địa chỉ');
  return lo;
}

function soan({ mau, ra, don: fileDon, duLieu = {}, goc, ky, ngay = homNay(), ghiDe = false }) {
  const m = docMau(mau);
  if (!ra || !/\.docx$/i.test(ra)) dung('Cần --ra "<file>.docx".');
  const { d, don } = gopDuLieu({ fileDon, duLieu, goc });
  const loai = don && (don.de_xuat || {}).loai;
  if (loai && m.loai_don && !m.loai_don.split(/[,\s]+/).includes(loai)) dung(`Mẫu ${mau} dùng cho đơn ${m.loai_don}, đơn này là ${loai}.`);
  // Đơn tố cáo: mặc định giấu người tố cáo; chỉ mẫu gửi chính người đó mới được ghi.
  const giau = (loai === 'to_cao' || (don && don.bi_mat_nguoi_to_cao) || m.loai_don === 'to_cao' || boDau(duLieu.loai_don || '') === 'to cao') && m.gui_nguoi_to_cao !== 'co';
  const canh_bao = [];
  if (giau) {
    const can = cacO(m).filter((o) => ['ho_ten', 'dia_chi'].includes(o.o) && !o.tuy_chon);
    if (can.length) dung(`Mẫu ${mau} ghi tên hoặc địa chỉ người gửi đơn, không dùng cho đơn tố cáo.`);
    for (const k of ['ho_ten', 'dia_chi', 'so_dien_thoai', 'so_nguoi_khac', 'cccd']) delete d[k];
    canh_bao.push('Đơn tố cáo: văn bản không ghi tên, địa chỉ người tố cáo. Xem lại phần tóm tắt có chi tiết nào làm lộ người tố cáo không; đơn gốc không gửi kèm cho người bị tố cáo.');
  }
  if (rong(d.nguoi_gui)) d.nguoi_gui = giau ? 'công dân' : rong(d.ho_ten) ? '' : `ông (bà) ${d.ho_ten}`;
  if (rong(d.kem_theo)) d.kem_theo = giau ? 'Nội dung tố cáo gửi kèm theo đã lược bỏ thông tin về người tố cáo' : 'Nội dung chi tiết trong đơn và tài liệu gửi kèm theo';
  const la = Object.keys(duLieu).filter((k) => !k.startsWith('_') && !cacO(m).some((o) => o.o === k) && !/(chu_tich|van_phong|phu_trach)$/.test(k));
  const { xml, thieu } = xmlVanBan(m, d, { ky: ky || m.ky, ngay });
  if (giau) {
    const lo = soatToCao(xml, { ...(don || {}).nguoi_gui, ...(duLieu.ho_ten ? { ho_ten: duLieu.ho_ten } : {}) });
    if (lo.length) dung(`Văn bản đang lộ ${lo.join(', ')} của người tố cáo (thường ở phần tóm tắt nội dung). Sửa dữ liệu rồi soạn lại; chưa ra file.`);
  }
  if (la.length) canh_bao.push(`Dữ liệu không dùng tới (sai tên ô?): ${la.join(', ')}.`);
  if (m.luu_y) canh_bao.push(m.luu_y);
  fs.mkdirSync(path.dirname(path.resolve(ra)), { recursive: true });
  ghiWord(ra, giuKhoiKy(xml), ghiDe);
  return { ra, mau, can_dien: thieu, canh_bao, can_cu: (m.can_cu || '').split(/[,\s]+/).filter(Boolean), trang: soatTrang(ra) };
}

if (require.main === module) {
  const lenh = process.argv[2], t = thamSo(process.argv.slice(3));
  try {
    if (lenh === 'ds' && t.mau) { const m = docMau(t.mau); console.log(JSON.stringify({ ma: m.ma, ten: m.ten, khi_dung: m.khi_dung, loai_don: m.loai_don, ky: m.ky || m.ky_hai_ben, can_cu: m.can_cu, luu_y: m.luu_y, o: cacO(m) }, null, 2)); }
    else if (lenh === 'ds') { let n = ''; for (const m of dsMau()) { if (m.nhom !== n) console.log(`\n[${n = m.nhom}]`); console.log(`  ${m.ma} — ${m.ten}. ${m.khi_dung || ''}`); } }
    else if (lenh === 'soan') console.log(JSON.stringify(soan({ mau: t.mau, ra: t.ra, don: t.don, duLieu: t.du_lieu ? docJson(t.du_lieu) : {}, goc: t.goc, ky: t.ky, ngay: t.ngay, ghiDe: !!t.ghi_de }), null, 2));
    else dung('Lệnh: ds | soan (xem đầu file).');
  } catch (e) { if (!(e instanceof LoiDung) && !/đã có \(cán bộ/.test(e.message)) throw e; console.error('❌ ' + e.message); process.exit(2); }
}
module.exports = { docMau, dsMau, cacO, soan, xmlVanBan, soatToCao };
