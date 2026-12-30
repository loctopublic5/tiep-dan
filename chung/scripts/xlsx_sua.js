/**
 * xlsx_sua.js — sửa ô và tính lại công thức ngay trong file .xlsx, KHÔNG cần Microsoft Excel (chạy được trong Claude Chat, trên Linux).
 *   datO(xml, ref, giá trị)            ghi một ô, giữ kiểu ô
 *   tinhCongThuc(sheets, ss, chi?)     tính lại công thức, ghi kết quả vào từng ô → { xml: {tên sheet: xml}, chua_tinh: ["Sheet!A1"] }
 * shortcut: chỉ hiểu + - * / %, ngoặc, SUM, ô và vùng (cả sheet khác, công thức chia sẻ) — đủ cho các biểu của xã. Gặp hàm khác thì
 * không đoán: bỏ kết quả cũ và kê vào chua_tinh, Excel tự tính khi mở file. Biểu dùng thêm hàm nào thì thêm ở `giaTri`.
 */
'use strict';
const { soCot, oMoi } = require('./so_don.js');

const RE_DONG = /<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g;
const RE_O = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
const thuocTinh = (s, ten) => (s.match(new RegExp(`(?:^|\\s)${ten}="([^"]*)"`)) || [])[1];
const boThoat = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const tachRef = (ref) => { const m = ref.match(/^([A-Z]+)(\d+)$/); return [soCot(m[1]), +m[2]]; };

/** Ghi giá trị vào một ô của dòng đã có trong sheet; ô chưa có thì chèn đúng thứ tự cột. */
function datO(xml, ref, v) {
  const [c, r] = tachRef(ref);
  let thay = false;
  const ra = xml.replace(new RegExp(`(<row\\b[^>]*?\\sr="${r}"[^>]*?)(?:/>|>([\\s\\S]*?)</row>)`), (m, mo, ben = '') => {
    thay = true;
    const o = [...ben.matchAll(RE_O)].map((x) => ({ c: tachRef(thuocTinh(x[1], 'r'))[0], s: thuocTinh(x[1], 's'), xml: x[0] }));
    const cu = o.find((x) => x.c === c);
    if (cu) cu.xml = oMoi(ref, cu.s, v); else o.push({ c, xml: oMoi(ref, undefined, v) });
    return `${mo}>${o.sort((a, b) => a.c - b.c).map((x) => x.xml).join('')}</row>`;
  });
  if (!thay) throw new Error(`không có dòng ${r}`);
  return ra;
}

/* ------------------------------------------------------------ công thức ---- */

const TU = /\s*(?:(\d+(?:\.\d+)?(?:E[+-]?\d+)?)|((?:'(?:[^']|'')+'|[\p{L}_][\p{L}\d_.]*)!)?(\$?[A-Z]{1,3}\$?\d+)(?::(\$?[A-Z]{1,3}\$?\d+))?(?![\p{L}\d_(!])|(SUM)\(|([-+*/%(),]))/uy;
class KhongHieu extends Error {}

function tachTu(f) {
  const ra = []; TU.lastIndex = 0;
  while (TU.lastIndex < f.trimEnd().length) {
    const m = TU.exec(f); if (!m) throw new KhongHieu(f);
    if (m[1]) ra.push({ so: +m[1] });
    else if (m[3]) ra.push({ sheet: m[2] && m[2].slice(0, -1).replace(/^'|'$/g, '').replace(/''/g, "'").normalize('NFC'), tu: m[3], den: m[4] });
    else ra.push({ dau: m[5] ? 'SUM(' : m[6] });
  }
  return ra;
}

/** Tính một công thức. lay(sheet, cột, dòng) → số, chữ hoặc undefined; dx, dy: độ dời của công thức chia sẻ. */
function giaTri(f, lay, dx = 0, dy = 0) {
  const t = tachTu(f); let i = 0;
  const la = (d) => t[i]?.dau === d && (i += 1, true);
  const oCua = (ref) => { const m = ref.match(/^(\$?)([A-Z]+)(\$?)(\d+)$/); return [soCot(m[2]) + (m[1] ? 0 : dx), +m[4] + (m[3] ? 0 : dy)]; };
  const laSo = (v) => { if (v === undefined || v === '') return 0; const n = Number(v); if (!Number.isFinite(n)) throw new KhongHieu('chữ trong phép tính'); return n; };
  const bac3 = () => {
    if (la('-')) return -bac3();
    if (la('+')) return bac3();
    let v;
    if (la('(')) { v = bac1(); if (!la(')')) throw new KhongHieu(f); }
    else if (la('SUM(')) {
      v = 0;
      do {
        const x = t[i];
        if (x?.tu && !['+', '-', '*', '/', '%'].includes(t[i + 1]?.dau)) { // ô, vùng: SUM bỏ qua chữ
          i += 1; const [c1, r1] = oCua(x.tu), [c2, r2] = x.den ? oCua(x.den) : [c1, r1];
          for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) { const y = lay(x.sheet, c, r); if (typeof y === 'number') v += y; }
        } else v += bac1();
      } while (la(','));
      if (!la(')')) throw new KhongHieu(f);
    } else {
      const x = t[i]; i += 1;
      if (x?.so !== undefined) v = x.so; else if (x?.tu && !x.den) v = laSo(lay(x.sheet, ...oCua(x.tu))); else throw new KhongHieu(f);
    }
    while (la('%')) v /= 100;
    return v;
  };
  const bac2 = () => { let v = bac3(); for (;;) { if (la('*')) v *= bac3(); else if (la('/')) { const m = bac3(); if (!m) throw new KhongHieu('chia cho 0'); v /= m; } else return v; } };
  const bac1 = () => { let v = bac2(); for (;;) { if (la('+')) v += bac2(); else if (la('-')) v -= bac2(); else return v; } };
  const v = bac1();
  if (i !== t.length) throw new KhongHieu(f);
  return Math.round(v * 1e10) / 1e10;
}

/** sheets: [{ ten, xml }], ss: chuỗi dùng chung. chi: chỉ tính các sheet này (mặc định tất cả). */
function tinhCongThuc(sheets, ss, chi) {
  const o = new Map(), chua_tinh = [];
  for (const s of sheets) {
    const m = new Map(), goc = new Map(); o.set(s.ten, m);
    for (const x of s.xml.matchAll(RE_O)) {
      const ref = thuocTinh(x[1], 'r'), ben = x[2] || '', [c, r] = tachRef(ref), t = thuocTinh(x[1], 't') || 'n';
      const v = (ben.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
      const y = { v: t === 'inlineStr' ? 'chữ' : v === undefined ? undefined : t === 's' ? ss[+v] : t === 'n' || t === 'b' ? +v : t === 'e' ? '#' : boThoat(v) };
      const f = ben.match(/<f\b([^>]*?)(?:\/>|>([\s\S]*?)<\/f>)/);
      if (f) {
        const si = thuocTinh(f[1], 't') === 'shared' ? thuocTinh(f[1], 'si') : undefined;
        if (si !== undefined && f[2]) goc.set(si, { f: boThoat(f[2]), c, r });
        const g = si !== undefined ? goc.get(si) : null;
        Object.assign(y, g ? { f: g.f, dx: c - g.c, dy: r - g.r } : { f: thuocTinh(f[1], 't') === 'array' ? '{mảng}' : boThoat(f[2] || '') });
      }
      m.set(`${c},${r}`, y);
    }
  }
  const tinhO = (ten, y) => {
    if (y.f === undefined || y.xong) { if (y.hong) throw new KhongHieu(y.f); return y.v; }
    if (y.dang) throw new KhongHieu('công thức vòng');
    y.dang = true;
    try {
      y.v = giaTri(y.f, (sheet, c, r) => {
        const s = sheet ?? ten, m = o.get(s); if (!m) throw new KhongHieu(`không có sheet ${s}`);
        const z = m.get(`${c},${r}`); return z && tinhO(s, z);
      }, y.dx, y.dy);
    } catch (e) { if (!(e instanceof KhongHieu)) throw e; y.hong = true; }
    y.xong = true; y.dang = false;
    if (y.hong) throw new KhongHieu(y.f);
    return y.v;
  };
  const xml = {};
  for (const s of sheets) {
    if (chi && !chi.includes(s.ten)) { xml[s.ten] = s.xml; continue; }
    const m = o.get(s.ten);
    xml[s.ten] = s.xml.replace(RE_O, (cu, tt, ben) => {
      const ref = thuocTinh(tt, 'r'), y = m.get(tachRef(ref).join(','));
      if (y.f === undefined) return cu;
      const f = ben.match(/<f\b[^>]*?(?:\/>|>[\s\S]*?<\/f>)/)[0];
      let v = '';
      try { v = `<v>${tinhO(s.ten, y)}</v>`; } catch (e) { if (!(e instanceof KhongHieu)) throw e; chua_tinh.push(`${s.ten}!${ref}`); }
      return `<c${tt.replace(/\st="[^"]*"/, '')}>${f}${v}</c>`;
    });
  }
  return { xml, chua_tinh };
}

/** Bảo Excel tính lại khi mở file. */
const tinhLaiKhiMo = (wb) => (/<calcPr\b/.test(wb) ? wb.replace(/<calcPr\b(?![^>]*fullCalcOnLoad)([^>]*?)\/>/, '<calcPr$1 fullCalcOnLoad="1"/>') : wb.replace(/(<\/definedNames>|<\/sheets>)(?![\s\S]*<\/definedNames>)/, '$1<calcPr fullCalcOnLoad="1"/>'));

module.exports = { datO, giaTri, tinhCongThuc, tinhLaiKhiMo, thuocTinh, RE_DONG, RE_O };
