'use strict';
/**
 * ghep.js — ghép các ô suy ra từ dữ kiện gốc, để một dữ kiện chỉ ghi MỘT lần trong ho_so.json
 * mà ra đúng cách viết của từng văn bản ở cả 4 bước. Ô nào hồ sơ đã ghi sẵn thì giữ nguyên.
 * dien_mau.js gọi ghep() trước khi điền.
 *
 * Dữ kiện gốc:
 *   nguoi:     [{goi, ho_ten, nam_sinh, cccd, ngay_cap, noi_cap, dia_chi, quan_he?, ty_le?}]
 *   dai_dien:  true = người đầu tiên đứng tên đại diện cho cả danh sách (thừa kế, nhiều đồng sử dụng)
 *   phan:      [{dien_tich, thoi_diem, nguon_goc}] — mỗi phần diện tích có thời điểm/nguồn gốc riêng
 *   thua_cu, to_cu, thua_moi, to_moi  (thua_moi/to_moi = false: không có số mới)
 *   ky_ubnd:   "pho_chu_tich" | "chu_tich"
 *   ky_phong:  "pho_truong_phong" | "truong_phong" (văn bản phòng ký: báo cáo cấp phòng)
 *   giay_to:   [{ten, so, ngay, tac_gia, ghi_chu}] — cho danh mục và mục lục hồ sơ (bước 4)
 */

const coGiaTri = (v) => v !== undefined && v !== null && v !== false && String(v).trim() !== '';
const vietHoa = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const hoac = (v, o) => (coGiaTri(v) ? v : `«CẦN ĐIỀN: ${o}»`);

/** Số thửa, số tờ theo từng cách viết. false = không có số mới; rỗng hoặc lệch nhau = chưa biết. */
function ghepThua({ thua_cu: tc, to_cu: oc, thua_moi: tm, to_moi: om }) {
  if (!coGiaTri(tc) || !coGiaTri(oc)) return {};
  if (tm === false && om === false) {
    return {
      mo_ta_thua: `${tc}, tờ bản đồ số ${oc}`,
      so_thua_pctt: tc, so_to_pctt: oc,
      o_thua_dsck: tc, o_to_dsck: oc,
      thua_cap_gcn: tc, to_cap_gcn: oc,
    };
  }
  if (tm === false || om === false) return {}; // một bên false, một bên có số: lệch, để cán bộ xem
  // Chưa có trích đo: số cũ đọc từ đơn vẫn in ra, chỉ phần số mới hỏi «CẦN ĐIỀN».
  tm = hoac(tm, 'thua_moi'); om = hoac(om, 'to_moi');
  return {
    mo_ta_thua: `${tc} (thửa mới ${tm}), tờ bản đồ số ${oc} (tờ bản đồ mới ${om})`,
    so_thua_pctt: `${tc} (thửa mới theo bản đồ 2 cấp: ${tm})`,
    so_to_pctt: `${oc} (tờ bản đồ mới theo bản đồ 2 cấp: ${om})`,
    o_thua_dsck: [tm, `(cũ là thửa số ${tc})`],
    o_to_dsck: `${om} (cũ là tờ BĐ ${oc})`,
    thua_cap_gcn: tm, to_cap_gcn: om,
  };
}

/** Người đề nghị theo ba kiểu đã gặp trong văn bản đã ký:
 *  đại diện  → "ông A (là người đại diện cấp GCN cho các ông (bà): B, C, A)" — cán bộ chọn 26/11/2026
 *  vợ chồng  → "ông A và vợ là bà B"
 *  một người → "ông A" */
function ghepNguoi({ nguoi, dai_dien: daiDien }) {
  if (!Array.isArray(nguoi) || !nguoi.length || !nguoi.every((n) => coGiaTri(n.ho_ten))) return {};
  // Đại diện: văn bản chỉ gọi người đầu ("ông A … của các ông (bà): B, C"), người sau không cần ông/bà.
  if (!(daiDien ? [nguoi[0]] : nguoi).every((n) => coGiaTri(n.goi))) return {};
  const [dau, ...sau] = nguoi;
  const ten = (n) => `${n.goi} ${n.ho_ten}`;
  const noi = (n) => (n.quan_he ? `${n.quan_he} là ${ten(n)}` : ten(n));
  const giayTo = (n) => `${vietHoa(n.goi)} ${n.ho_ten}, sinh năm: ${hoac(n.nam_sinh, 'nam_sinh')}, Căn cước công dân số: ${hoac(n.cccd, 'cccd')}; ngày cấp: ${hoac(n.ngay_cap, 'ngay_cap')}; nơi cấp: ${hoac(n.noi_cap, 'noi_cap')};`;
  const tomTat = (n) => `${ten(n)}, sinh năm: ${hoac(n.nam_sinh, 'nam_sinh')}, căn cước công dân số: ${hoac(n.cccd, 'cccd')}`;
  const ghiChuDaiDien = `(là người đại diện cấp GCN cho các ông (bà): ${nguoi.map((n) => n.ho_ten).join(', ')})`;

  let nguoiDeNghi; let pcttTen; let pcttGiayTo; let chuSuDung;
  if (daiDien) {
    nguoiDeNghi = `${ten(dau)} ${ghiChuDaiDien}`;
    pcttTen = [`${ten(dau)} - sinh năm: ${hoac(dau.nam_sinh, 'nam_sinh')}`, ghiChuDaiDien];
    pcttGiayTo = [giayTo(dau)];
    chuSuDung = `${nguoiDeNghi}, sinh năm: ${hoac(dau.nam_sinh, 'nam_sinh')}, căn cước công dân số: ${hoac(dau.cccd, 'cccd')}. Thường trú tại: ${hoac(dau.dia_chi, 'dia_chi')}`;
  } else {
    nguoiDeNghi = [ten(dau), ...sau.map(noi)].join(' và ');
    pcttTen = [`${ten(dau)} - sinh năm: ${hoac(dau.nam_sinh, 'nam_sinh')}`,
      ...sau.map((n) => `Và ${noi(n)} - sinh năm: ${hoac(n.nam_sinh, 'nam_sinh')}`)];
    pcttGiayTo = nguoi.map(giayTo);
    const cungDiaChi = nguoi.every((n) => n.dia_chi === dau.dia_chi);
    chuSuDung = [tomTat(dau), ...sau.map((n) => `${n.quan_he ? `${n.quan_he} là ` : ''}${tomTat(n)}`)].join(' và ') +
      (cungDiaChi ? `. ${sau.length ? 'Cùng thường' : 'Thường'} trú tại: ${hoac(dau.dia_chi, 'dia_chi')}`
        : `. Thường trú tại: ${nguoi.map((n) => n.dia_chi).join('; ')}`);
  }
  return {
    nguoi_de_nghi: nguoiDeNghi,
    nguoi_chinh: ten(dau),
    dia_chi_nguoi_de_nghi: dau.dia_chi,
    pctt_ten: pcttTen,
    pctt_giay_to: pcttGiayTo,
    chu_su_dung: chuSuDung,
    // Công văn, tờ trình miễn giảm: người được miễn giảm là một cá nhân, ghi đủ giấy tờ.
    nguoi_chinh_ca_nhan: `${ten(dau)}, sinh năm ${hoac(dau.nam_sinh, 'nam_sinh')}, CCCD số ${hoac(dau.cccd, 'cccd')} do ${hoac(dau.noi_cap, 'noi_cap')} cấp ngày ${hoac(dau.ngay_cap, 'ngay_cap')}, địa chỉ thường trú: ${hoac(dau.dia_chi, 'dia_chi')}`,
    hang_nguoi: nguoi.map((n) => ({ ho_ten: n.ho_ten, dia_chi: n.dia_chi, cccd: n.cccd, ty_le: n.ty_le || false })), // cột "(nếu có)": không ghi thì để trống
  };
}

/** Thửa một phần: in thẳng. Nhiều phần (vd. 189 m² trước 1993 + 49,1 m² lấn chiếm): mỗi phần một
 *  dòng "+ …" như danh sách công khai đã ký. */
function ghepPhan({ phan }) {
  if (!Array.isArray(phan) || !phan.length) return {};
  if (phan.length === 1) {
    return { o_thoi_diem: phan[0].thoi_diem, o_nguon_goc: phan[0].nguon_goc, thoi_diem_pctt: phan[0].thoi_diem };
  }
  return {
    o_thoi_diem: phan.map((p) => `+ ${p.dien_tich}m2 ${p.thoi_diem}`),
    o_nguon_goc: phan.map((p) => `+ ${p.nguon_goc}`),
    thoi_diem_pctt: phan.map((p) => `${p.dien_tich}m2 ${p.thoi_diem}`).join('; '),
  };
}

/** Người ký văn bản của UBND xã: mặc định KT. CHỦ TỊCH – PHÓ CHỦ TỊCH. */
function ghepKyUbnd(d) {
  if (!coGiaTri(d.chu_tich) || !coGiaTri(d.pho_chu_tich)) return {};
  const ct = d.ky_ubnd === 'chu_tich';
  return {
    ky_ubnd_dong_1: ct ? false : 'KT. CHỦ TỊCH',
    ky_ubnd_dong_2: ct ? 'CHỦ TỊCH' : 'PHÓ CHỦ TỊCH',
    nguoi_ky_ubnd: ct ? d.chu_tich : d.pho_chu_tich,
    // shortcut: "Ông" cố định vì hai lãnh đạo hiện tại đều là nam — đổi người thì xem lại.
    chu_tri_hop: ct ? `Ông: ${d.chu_tich} - Chủ tịch UBND xã` : `Ông: ${d.pho_chu_tich} - Phó Chủ tịch UBND xã`,
  };
}

/** Người ký văn bản của phòng: mặc định KT. TRƯỞNG PHÒNG – PHÓ TRƯỞNG PHÒNG (như báo cáo phòng đã ký 2026). */
function ghepKyPhong(d) {
  const tp = d.ky_phong === 'truong_phong';
  const ten = tp ? d.truong_phong : d.pho_truong_phong;
  return {
    ky_phong_dong_1: tp ? false : 'KT. TRƯỞNG PHÒNG',
    ky_phong_dong_2: tp ? 'TRƯỞNG PHÒNG' : 'PHÓ TRƯỞNG PHÒNG',
    ...(coGiaTri(ten) ? { nguoi_ky_phong: ten } : {}),
  };
}

/** Một danh sách giấy tờ → danh mục hồ sơ (thứ tự nộp) và mục lục (thứ tự trình ký, ngược lại). */
function ghepGiayTo({ giay_to: gt }) {
  if (!Array.isArray(gt) || !gt.length) return {};
  const dong = gt.map((g) => ({
    ten: g.ten,
    so: coGiaTri(g.so) ? g.so : '-',
    ngay: coGiaTri(g.ngay) ? g.ngay : '-',
    tac_gia: g.tac_gia || '',
    ghi_chu: g.ghi_chu || 'Bản chính',
    noi_dung: [g.ten, coGiaTri(g.so) ? `số ${g.so}` : '', coGiaTri(g.ngay) ? `ngày ${g.ngay}` : ''].filter(Boolean).join(' '),
  }));
  return { hang_danh_muc: dong, hang_muc_luc: [...dong].reverse() };
}

/** "02/10/2026" → "<ô>_chu" = "02 tháng 10 năm 2026" cho dòng "Hôm nay, … ngày … " của biên bản. */
function ghepNgay(d) {
  const nay = new Date();
  const ra = { thang_nam_lap: `${nay.getMonth() + 1}/${nay.getFullYear()}` }; // "Năm lập hồ sơ" của mục lục
  for (const o of ['ngay_hop', 'ngay_xac_minh', 'ngay_cap_gcn']) {
    const m = coGiaTri(d[o]) && String(d[o]).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) ra[`${o}_chu`] = `${m[1].padStart(2, '0')} tháng ${Number(m[2])} năm ${m[3]}`;
  }
  return ra;
}

/** Ô nguồn gốc bảng kê 19a: như mục 3.1.5 nhưng bỏ câu dẫn "…, cụ thể như sau:" ở cuối (sau ô bảng không có gì để dẫn). */
function ghepNguonGoc19a({ nguon_goc: ng }) {
  if (!Array.isArray(ng)) return {};
  return { nguon_goc_19a: ng.map((s, i) => (i === ng.length - 1 ? String(s).replace(/[,.]?\s*cụ thể (?:như sau|là)\s*:?\s*$/i, '.') : s)) };
}

function ghep(duLieu) {
  const ra = { ...duLieu };
  const them = { ...ghepThua(duLieu), ...ghepNguoi(duLieu), ...ghepPhan(duLieu), ...ghepKyUbnd(duLieu), ...ghepKyPhong(duLieu), ...ghepGiayTo(duLieu), ...ghepNgay(duLieu), ...ghepNguonGoc19a(duLieu) };
  for (const [k, v] of Object.entries(them)) {
    const daCo = Array.isArray(ra[k]) ? ra[k].length > 0 : coGiaTri(ra[k]) || ra[k] === false;
    if (!daCo) ra[k] = v;
  }
  return ra;
}

/** Cấu hình phòng + ho_so.json + các ô ghép — dữ liệu dùng chung cho mẫu Word và Excel.
 *  Ô rỗng trong hồ sơ là "chưa ghi", không được đè giá trị cấu hình (tên người ký…).
 *  "<ô>_viet_hoa" / "<ô>_in_hoa" = chính ô đó viết hoa chữ đầu / in hoa cả câu. */
function napDuLieu(duongDanHoSo) {
  const fs = require('fs');
  const path = require('path');
  const cauHinh = JSON.parse(fs.readFileSync(path.join(__dirname, '../assets/cau_hinh_phong.json'), 'utf8')).gia_tri;
  const hoSo = Object.entries(JSON.parse(fs.readFileSync(duongDanHoSo, 'utf8')))
    .filter(([k, v]) => !k.startsWith('_') && !(typeof v === 'string' && v.trim() === ''));
  const d = ghep({ ...cauHinh, ...Object.fromEntries(hoSo) });
  for (const [k, v] of Object.entries(d)) {
    const s = typeof v === 'string' ? v.trim() : '';
    if (!s) continue;
    if (d[`${k}_viet_hoa`] === undefined) d[`${k}_viet_hoa`] = vietHoa(s);
    if (d[`${k}_in_hoa`] === undefined) d[`${k}_in_hoa`] = s.toUpperCase();
  }
  return d;
}

module.exports = { ghep, napDuLieu };
