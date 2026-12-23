#!/usr/bin/env node
/**
 * han_kntc.js — thời hạn từng bước giải quyết một vụ khiếu nại, tố cáo (hoặc xử lý nội dung công dân đến trực tiếp).
 * Số ngày lấy ở assets/khung/thoi_han.json (chép từ kho luật), script không tự biết số nào.
 *
 *   node han_kntc.js --loai khieu_nai|to_cao|tiep_dan --moc '{"ngay_nhan":"2027-01-06","ngay_thu_ly":"…"}' [--phuc-tap] [--hom-nay YYYY-MM-DD]
 *        Mốc: ngay_nhan, ngay_thu_ly, ngay_doi_thoai, ngay_qd_giai_quyet, ngay_qd_dinh_chi, ngay_ket_luan, ngay_gia_han (ngày hết
 *        hạn được gia hạn từ đó), ngay_nhan_qd, ngay_qd_co_hieu_luc; tiep_dan: ngay_nhan (ngày tiếp), ngay_giai_quyet. Chưa có mốc thì bước đó chưa tính.
 *        Bước đã làm: "da_lam": { "<mã bước>": "YYYY-MM-DD" } — so luôn đúng hạn hay trễ.
 *
 * Ngày làm việc: trừ thứ Bảy, Chủ nhật. shortcut: ngày lễ, Tết chỉ cảnh báo (Tết âm lịch đổi từng năm), cán bộ trừ tay.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { thamSo, LoiDung, ddmmyyyy, homNay, congNgay, cachNgay } = require('./so_don.js');

const dung = (s) => { throw new LoiDung(s); };
const THU = (n) => new Date(`${n}T00:00:00Z`).getUTCDay();
const cuoiTuan = (n) => THU(n) % 6 === 0;
function congLamViec(n, so) { let x = n; while (so > 0) { x = congNgay(x, 1); if (!cuoiTuan(x)) so--; } return x; }
/** Lễ dương lịch, và khoảng 20/1–25/2 có thể là Tết Nguyên đán. '' nếu không vướng. */
function gioiThieuLe(n) {
  const md = n.slice(5);
  if (['01-01', '04-30', '05-01', '09-01', '09-02', '09-03'].includes(md)) return 'ngày nghỉ lễ hoặc sát ngày lễ';
  if (md >= '01-20' && md <= '02-25') return 'có thể trùng dịp Tết Nguyên đán, xem lịch nghỉ Tết';
  if (md >= '04-05' && md <= '04-29') return 'có thể trùng Giỗ Tổ Hùng Vương (10/3 âm lịch)';
  return '';
}
const coLe = (tu, den) => { for (let x = congNgay(tu, 1); x <= den; x = congNgay(x, 1)) if (gioiThieuLe(x) && !cuoiTuan(x)) return true; return false; };

function tinh({ loai, moc = {}, phucTap = false, homNay: hn = homNay() }) {
  const bang = JSON.parse(fs.readFileSync(path.join(__dirname, '../assets/khung/thoi_han.json'), 'utf8')).buoc;
  if (!['khieu_nai', 'to_cao', 'tiep_dan'].includes(loai)) dung('--loai: khieu_nai | to_cao | tiep_dan.');
  for (const [k, v] of Object.entries(moc)) if (k !== 'da_lam' && v && !/^\d{4}-\d\d-\d\d$/.test(v)) dung(`Mốc ${k}: ngày phải dạng YYYY-MM-DD.`);
  const da = moc.da_lam || {}, buoc = [], canh_bao = [];
  for (const b of bang.filter((y) => y.loai === loai)) {
    if (b.khi === 'phuc_tap' && !phucTap) continue;
    if (b.khi === 'thuong' && phucTap) continue;
    const tu = moc[b.tu_moc];
    const r = { ma: b.ma, viec: b.ten, thoi_han: b.so_ngay ? `${b.truoc ? 'trước ít nhất ' : ''}${b.so_ngay} ngày${b.loai_ngay === 'lam_viec' ? ' làm việc' : ''}` : '«CẦN ĐIỀN: thời hạn»', can_cu: `${b.dieu} (${b.can_cu})` };
    if (!tu || !b.so_ngay) r.tinh_trang = `chưa tính (chưa có ${b.tu_moc})`;
    else {
      const han = b.truoc ? congNgay(tu, -b.so_ngay) : b.loai_ngay === 'lam_viec' ? congLamViec(tu, b.so_ngay) : congNgay(tu, b.so_ngay);
      r.han = ddmmyyyy(han);
      if (da[b.ma]) r.tinh_trang = da[b.ma] <= han ? `đã làm ngày ${ddmmyyyy(da[b.ma])}, đúng hạn` : `đã làm ngày ${ddmmyyyy(da[b.ma])}, TRỄ ${cachNgay(han, da[b.ma])} ngày`;
      else { const con = cachNgay(hn, han); r.tinh_trang = con < 0 ? `QUÁ HẠN ${-con} ngày` : `còn ${con} ngày`; }
      if (!b.truoc && b.loai_ngay === 'lam_viec' && coLe(tu, han)) canh_bao.push(`${b.ma}: khoảng ${ddmmyyyy(tu)}–${ddmmyyyy(han)} có thể có ngày lễ, Tết; chưa trừ, cán bộ xem lại.`);
      if (b.loai_ngay === 'lich' && cuoiTuan(han)) canh_bao.push(`${b.ma}: hạn ${ddmmyyyy(han)} rơi vào thứ Bảy hoặc Chủ nhật, nên làm xong trước đó.`);
    }
    if (b.ghi_chu) r.ghi_chu = b.ghi_chu;
    if (!b.da_kiem_tra) r.chua_doi_chieu = true;
    buoc.push(r);
  }
  if (buoc.some((b) => b.chua_doi_chieu)) canh_bao.push('Bảng thời hạn chép từ kho luật nhưng cán bộ chưa đối chiếu (da_kiem_tra: false trong thoi_han.json).');
  return { loai, hom_nay: ddmmyyyy(hn), buoc, canh_bao };
}

if (require.main === module) {
  const t = thamSo(process.argv.slice(2));
  try {
    let moc = {};
    if (t.moc) try { moc = JSON.parse(fs.existsSync(t.moc) ? fs.readFileSync(t.moc, 'utf8') : t.moc); } catch { dung('--moc phải là JSON hoặc file JSON.'); }
    console.log(JSON.stringify(tinh({ loai: t.loai, moc, phucTap: !!t.phuc_tap, homNay: t.hom_nay }), null, 2));
  } catch (e) { if (!(e instanceof LoiDung)) throw e; console.error('❌ ' + e.message); process.exit(2); }
}
module.exports = { tinh, congLamViec, gioiThieuLe };
