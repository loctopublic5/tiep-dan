#!/usr/bin/env node
/**
 * can_trang.js — căn trang khi in cho mọi văn bản Word máy soạn.
 *
 * 1) chuanTrang(xml)  — chạy trong dien_mau.js, không cần Word:
 *    - Lề theo Nghị định 30/2020: khổ dọc trên/dưới ≥ 20 mm, trái ≥ 30 mm, phải 15–20 mm;
 *      khổ ngang (bảng) mỗi cạnh ≥ 15 mm (không ép lề trái 30 mm để bảng rộng không tràn).
 *    - Khối chữ ký (bảng có "Nơi nhận"/chức danh người ký) không bị cắt ngang trang: mọi dòng của bảng
 *      "không tách", các dòng giữ liền dòng sau, và đoạn chữ ngay trước bảng giữ liền bảng — tràn thì
 *      Word kéo theo ≥ 2 dòng nội dung sang trang sau, không bao giờ để trang chỉ có chữ ký.
 *
 *    - Chữ trong khối ký theo Phụ lục I NĐ 30/2020 (chuanChuKy): Nơi nhận, danh sách, dòng Lưu, chức vụ, họ tên.
 *
 * 2) thuGon(files)  — chạy sau khi soạn (soan.js), CẦN Microsoft Word (đo số trang thật):
 *    văn bản nhiều trang mà trang cuối ít chữ (thường chỉ là phần ký tràn sang) thì thử thu khoảng cách
 *    đoạn rồi giãn dòng theo từng mức; mức nhẹ nhất bớt được một trang thì giữ, không bớt được thì để
 *    nguyên (đã có 1) bảo đảm chữ ký đi cùng nội dung). Không đổi cỡ chữ, không đổi lề.
 *
 *   node can_trang.js "<a.docx>" ["<b.docx>" …]      # thu gọn tại chỗ, in kết quả
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const L = require('./docx_lib.js');

const MM = 56.7; // twip / mm
const RE_KY = /Nơi nhận|[Kk]ý, ghi rõ họ tên|TRƯỞNG PHÒNG|CHỦ TỊCH|NGƯỜI LẬP|ĐẠI DIỆN|Đại diện chủ sử dụng đất|CHỮ KÝ|\{\{(truong_phong|nguoi_ky_ubnd|ky_ubnd_dong_\d)\}\}/;

/** Chèn phần tử con vào <w:pPr>/<w:trPr> đúng chỗ theo thứ tự lược đồ (Word báo hỏng nếu sai thứ tự). */
function themVaoPPr(p, the) {
  if (p.includes(`<w:${the}/>`)) return p;
  if (!/<w:pPr>/.test(p)) return p.replace(/^(<w:p(?:\s[^>]*)?>)/, `$1<w:pPr><w:${the}/></w:pPr>`);
  // keepNext, keepLines đứng ngay sau pStyle (nếu có), trước mọi thứ khác
  return /<w:pPr><w:pStyle [^>]*\/>/.test(p)
    ? p.replace(/(<w:pPr><w:pStyle [^>]*\/>(?:<w:keepNext\/>)?)/, `$1<w:${the}/>`)
    : p.replace('<w:pPr>', `<w:pPr><w:${the}/>`);
}
function khongTachDong(tr) {
  if (tr.includes('<w:cantSplit/>')) return tr;
  if (!/<w:trPr>/.test(tr)) return tr.replace(/^(<w:tr(?:\s[^>]*)?>)/, '$1<w:trPr><w:cantSplit/></w:trPr>');
  const sau = tr.match(/<w:trPr>[\s\S]*?(<w:(?:trHeight|tblHeader|tblCellSpacing|jc|hidden|ins|del|trPrChange)\b)/);
  return sau ? tr.replace(sau[1], `<w:cantSplit/>${sau[1]}`) : tr.replace('</w:trPr>', '<w:cantSplit/></w:trPr>');
}

function chuanLe(xml) {
  return xml.replace(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/g, (s) => {
    const ngang = /w:orient="landscape"/.test(s);
    return s.replace(/<w:pgMar [^>]*\/>/, (m) => {
      const lay = (k) => Number((m.match(new RegExp(`w:${k}="(-?\\d+)"`)) || [])[1] || 0);
      const dat = (mm, k, v) => mm.replace(new RegExp(`w:${k}="-?\\d+"`), `w:${k}="${Math.round(v)}"`);
      let r = m;
      if (ngang) for (const k of ['top', 'bottom', 'left', 'right']) r = dat(r, k, Math.max(lay(k), 15 * MM));
      else {
        const kep = (k, a, b) => { r = dat(r, k, Math.min(Math.max(lay(k), a * MM), b * MM)); };
        kep('top', 20, 25); kep('bottom', 20, 25); kep('left', 30, 35); kep('right', 15, 20);
      }
      return r;
    });
  });
}

const giuDoan = (s) => s.replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g, (p) => themVaoPPr(p, 'keepNext'));

function giuKhoiKy(xml) {
  const bangKy = [...xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g)]
    .filter((m) => !/<w:tbl>/.test(m[0].slice(5)) && RE_KY.test(L.chuPhang(m[0]))) // bỏ bảng lồng, bảng không chữ ký
    .map((m) => [m.index, m.index + m[0].length]);
  const sua = []; // [đầu, cuối, chữ mới] trên xml gốc, không chồng nhau
  for (const [dau, cuoi] of bangKy) {
    // bảng chữ ký: không tách dòng, các dòng (trừ dòng cuối) giữ liền dòng sau
    const RE_TR = /<w:tr[\s>][\s\S]*?<\/w:tr>/g;
    const soDong = (xml.slice(dau, cuoi).match(RE_TR) || []).length;
    let i = 0;
    sua.push([dau, cuoi, xml.slice(dau, cuoi).replace(RE_TR, (tr) => (++i < soDong ? giuDoan(khongTachDong(tr)) : khongTachDong(tr)))]);
    // lùi về trước: đoạn trống xen giữa + đoạn có chữ gần nhất giữ liền bảng chữ ký. Nội dung kết thúc bằng
    // một bảng (phiếu chuyển: cả Mẫu 19 nằm trong bảng) thì giữ dòng cuối của bảng đó.
    for (let k = dau; ;) {
      const truoc = xml.slice(0, k).replace(/\s+$/, '');
      if (truoc.endsWith('</w:tbl>')) {
        const hetBang = truoc.length - 8;
        if (bangKy.some(([a, b]) => b === hetBang + 8 && a < hetBang)) break; // bảng chữ ký khác: đã xử lý
        const dauDong = Math.max(truoc.lastIndexOf('<w:tr ', hetBang), truoc.lastIndexOf('<w:tr>', hetBang));
        const cuoiDong = truoc.indexOf('</w:tr>', dauDong) + 7;
        if (dauDong > 0) sua.push([dauDong, cuoiDong, giuDoan(khongTachDong(xml.slice(dauDong, cuoiDong)))]);
        break;
      }
      if (!truoc.endsWith('</w:p>')) break;
      const dauP = [...truoc.matchAll(/<w:p(?=[\s>])/g)].pop().index;
      const p = truoc.slice(dauP);
      if (/<w:txbxContent|<w:tbl>/.test(p)) break;
      sua.push([dauP, truoc.length, themVaoPPr(p, 'keepNext')]);
      if (L.chuPhang(p).trim()) break;
      k = dauP;
    }
  }
  sua.sort((a, b) => b[0] - a[0]);
  let ra = xml;
  for (const [a, b, moi] of sua) ra = ra.slice(0, a) + moi + ra.slice(b);
  return ra;
}

// ---------- chữ trong khối ký theo NĐ 30/2020, Phụ lục I ----------
// "Nơi nhận:" cỡ 12 nghiêng đậm; danh sách cỡ 11 đứng; dòng cuối "- Lưu: VT, …." — chức vụ người ký
// IN HOA đậm, họ tên đậm, cùng cỡ (13–14) và căn giữa với chức vụ.
const THU_TU_RPR = ['rStyle', 'rFonts', 'b', 'bCs', 'i', 'iCs', 'caps', 'smallCaps', 'strike', 'dstrike', 'outline',
  'shadow', 'emboss', 'imprint', 'noProof', 'snapToGrid', 'vanish', 'webHidden', 'color', 'spacing', 'w', 'kern',
  'position', 'sz', 'szCs', 'highlight', 'u', 'effect', 'bdr', 'shd', 'fitText', 'vertAlign', 'rtl', 'cs', 'em', 'lang'];
const RE_CON = /<w:(\w+)\b[^>]*\/>|<w:(\w+)\b[^>]*>[\s\S]*?<\/w:\2>/g;

/** Đặt cỡ/đậm/nghiêng cho <w:rPr> (giữ thứ tự lược đồ, Word báo hỏng nếu sai). */
function datRPr(noiDung, { sz, b, i }) {
  const moi = {};
  if (sz) Object.assign(moi, { sz: `<w:sz w:val="${sz}"/>`, szCs: `<w:szCs w:val="${sz}"/>` });
  if (b !== undefined) Object.assign(moi, { b: b ? '<w:b/>' : '<w:b w:val="0"/>', bCs: b ? '<w:bCs/>' : '<w:bCs w:val="0"/>' });
  if (i !== undefined) Object.assign(moi, { i: i ? '<w:i/>' : '<w:i w:val="0"/>', iCs: i ? '<w:iCs/>' : '<w:iCs w:val="0"/>' });
  const con = [...noiDung.matchAll(RE_CON)].map((m) => [m[1] || m[2], m[0]]).filter(([t]) => !(t in moi));
  con.push(...Object.entries(moi));
  const vt = (t) => (THU_TU_RPR.includes(t) ? THU_TU_RPR.indexOf(t) : THU_TU_RPR.length);
  return con.sort((a, c) => vt(a[0]) - vt(c[0])).map(([, x]) => x).join('');
}
const datRun = (p, kieu) => p.replace(/<w:r(?:\s[^>]*)?>(?:<w:rPr>([\s\S]*?)<\/w:rPr>)?/g, (r, rpr = '') =>
  `${r.match(/^<w:r(?:\s[^>]*)?>/)[0]}<w:rPr>${datRPr(rpr, kieu)}</w:rPr>`);
/** Căn giữa, bỏ thụt lề, bỏ dấu cách/tab đầu dòng (tên người ký từng được đẩy vào giữa bằng dấu cách). */
function canGiua(p) {
  let ra = p.replace(/<w:ind\b[^>]*\/>/g, '').replace(/<w:r(?:\s[^>]*)?>(?:<w:rPr>[\s\S]*?<\/w:rPr>)?<w:tab\/><\/w:r>/g, '');
  ra = /<w:jc /.test(ra) ? ra.replace(/<w:jc w:val="\w+"\/>/, '<w:jc w:val="center"/>')
    : /<w:pPr>/.test(ra) ? ra.replace(/(<w:rPr>|<\/w:pPr>)/, '<w:jc w:val="center"/>$1') : ra.replace(/^(<w:p(?:\s[^>]*)?>)/, '$1<w:pPr><w:jc w:val="center"/></w:pPr>');
  let dau = true;
  return ra.replace(/(<w:t(?:\s[^>]*)?>)([^<]*)(<\/w:t>)/g, (m, a, t, c) => {
    if (!dau) return m;
    const bo = t.replace(/^\s+/, '');
    if (bo) dau = false;
    return a + bo + c;
  });
}
/** Thay chữ cả đoạn: chữ mới vào <w:t> đầu, các <w:t> sau để trống (giữ định dạng run đầu). */
function datChu(p, chu) {
  let k = 0;
  return p.replace(/(<w:t)(?:\s[^>]*)?>[^<]*(<\/w:t>)/g, (m, a, c) => (k++ ? `${a}></w:t>` : `${a} xml:space="preserve">${L.themDauXML(chu)}${c}`));
}
const chuLuu = (s) => s.trim().replace(/^-\s*Lưu\s*:?\s*/, '- Lưu: ').replace(/\s*;\s*|\.\s+(?=\S)/g, ', ').replace(/[\s;,.]*$/, '.');
const inHoa = (s) => { const t = s.replace(/\{\{\w+\}\}/g, '').trim(); return t === t.toUpperCase() && (/\p{L}/u.test(t) || /\{\{/.test(s)); };
const coCua = (p) => Number((p.match(/<w:r(?:\s[^>]*)?>(?:<w:rPr>[\s\S]*?<w:sz w:val="(\d+)")?[\s\S]*?<w:t[\s>]/) || [])[1]) || null;

function chuanChuKy(xml) {
  const RE_P = /<w:p(?:\s[^>]*)?\/>|<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g;
  return xml.replace(/<w:tbl>[\s\S]*?<\/w:tbl>/g, (tbl) => {
    if (/<w:tbl>/.test(tbl.slice(5)) || !RE_KY.test(L.chuPhang(tbl).normalize('NFC'))) return tbl;
    const noiNhan = /Nơi\s+nhận/.test(L.chuPhang(tbl).normalize('NFC'));
    return tbl.replace(/<w:tc>[\s\S]*?<\/w:tc>/g, (tc) => {
      const ps = tc.match(RE_P) || [];
      const chu = ps.map((p) => L.chuPhang(p).normalize('NFC').replace(/\s/g, ' ').trim()); // mẫu có chữ tổ hợp, dấu cách cứng
      const moi = [...ps];
      const nn = chu.findIndex((c) => c.startsWith('Nơi nhận'));
      if (nn >= 0) {
        moi[nn] = datRun(ps[nn], { sz: 24, b: true, i: true });
        if (/^Nơi nhận\s*:?$/.test(chu[nn]) && chu[nn] !== 'Nơi nhận:') moi[nn] = datChu(moi[nn], 'Nơi nhận:');
        const ds = chu.map((c, k) => (k > nn && c ? k : -1)).filter((k) => k >= 0);
        for (const k of ds) moi[k] = datRun(ps[k], { sz: 22, b: false, i: false });
        const luu = ds.pop();
        if (luu !== undefined && /^-\s*Lưu\b/.test(chu[luu]) && chuLuu(chu[luu]) !== chu[luu]) moi[luu] = datChu(moi[luu], chuLuu(chu[luu]));
      } else {
        // khối người ký: tên (đoạn có chữ cuối) — ≥1 đoạn trống — các dòng chức vụ IN HOA ngay trên
        const ten = chu.map((c, k) => (c ? k : -1)).filter((k) => k >= 0).pop();
        let k = ten - 1;
        while (k >= 0 && !chu[k]) k--;
        const cv = [];
        if (ten !== undefined && k < ten - 1 && chu[ten].length < 60 && !chu[ten].startsWith('-')) {
          while (k >= 0 && chu[k] && inHoa(chu[k])) cv.unshift(k--);
        }
        if (cv.length) {
          const c0 = coCua(ps[cv[cv.length - 1]]);
          const sz = c0 === 26 || c0 === 28 ? c0 : (noiNhan ? 28 : undefined);
          for (const j of [...cv, ten]) moi[j] = canGiua(datRun(ps[j], { sz, b: true }));
        }
      }
      let ra = tc;
      ps.forEach((p, j) => { if (moi[j] !== p) ra = ra.replace(p, moi[j]); });
      return ra;
    });
  });
}

/** Đoạn trống bắt buộc sau bảng chữ ký (cuối văn bản / cuối mục) thu còn 1pt: chữ ký vừa chạm đáy
 *  trang thì đoạn này bị đẩy sang và in ra một trang trắng. */
function thuDoanTrongCuoi(xml) {
  const cuoi = xml.lastIndexOf('<w:sectPr'); // sectPr của thân văn bản (cuối cùng, ngay trước </w:body>)
  if (cuoi < 0) return xml;
  let dau = cuoi; let bo = 0;
  for (;;) { // bỏ dần các đoạn trống liền nhau ở cuối văn bản
    const truoc = xml.slice(0, dau);
    const m = [...truoc.matchAll(/<w:p(?=[\s>/])/g)].pop();
    if (!m) break;
    const p = truoc.slice(m.index);
    const tron = /^<w:p(?:\s[^>]*)?\/>\s*$/.test(p) || /^<w:p(?:\s[^>]*)?>[\s\S]*<\/w:p>\s*$/.test(p);
    if (!tron || L.chuPhang(p).trim() || /<w:(br|drawing|pict|object|sectPr|tbl)\b/.test(p)) break;
    dau = m.index; bo++;
  }
  if (!bo || !/<\/w:tbl>\s*$/.test(xml.slice(0, dau))) return xml; // chỉ khi cuối văn bản là bảng chữ ký + đoạn trống
  // shortcut: bảng chạm sát đáy trang thì đoạn 1pt này vẫn sang trang trắng (Word 2007 không bỏ được,
  // đoạn ẩn cũng không) — thuGon() đo thấy trang cuối 0% và thu gọn mức 1 để kéo về; không có Word thì còn.
  const nho = '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr></w:pPr></w:p>';
  return xml.slice(0, dau) + nho + xml.slice(cuoi);
}

const chuanTrang = (xml) => thuDoanTrongCuoi(giuKhoiKy(chuanChuKy(chuanLe(xml))));

// ---------- thu gọn (cần Word) ----------
const MUC = [{ cach: 0.5, dong: 1 }, { cach: 0, dong: 1 }, { cach: 0, dong: 0.92 }, { cach: 0, dong: 0.85 }];

/** Thu khoảng cách đoạn (before/after) và giãn dòng của mọi đoạn; không đụng giãn chữ (w:val). */
function thuXml(xml, { cach, dong }) {
  return xml.replace(/<w:spacing\b[^>]*\/>/g, (s) => {
    if (!/w:(before|after|line)=/.test(s)) return s;
    return s.replace(/w:(before|after)="(\d+)"/g, (a, k, v) => `w:${k}="${Math.round(v * cach)}"`)
      .replace(/w:line="(\d+)"/, (a, v) => {
        const auto = !/w:lineRule="(exact|atLeast)"/.test(s);
        return `w:line="${Math.round(Math.max(auto ? 240 : 280, v * dong))}"`; // tối thiểu: đơn / 14pt
      });
  });
}

function coWord() {
  if (process.platform !== 'win32') return false;
  const r = spawnSync('powershell', ['-NoProfile', '-Command', "if (Get-Item 'Registry::HKEY_CLASSES_ROOT\\Word.Application' -ErrorAction SilentlyContinue) { 'co' }"], { encoding: 'utf8' });
  return /co/.test(r.stdout || '');
}

/** Đo bằng Word: số trang và vị trí cuối văn bản trên trang cuối (tỉ lệ đã dùng của vùng chữ). */
function doTrang(files) {
  const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'do-trang-'));
  fs.writeFileSync(path.join(tam, 'ds.json'), JSON.stringify(files.map((f) => path.resolve(f))), 'utf8');
  const ps = path.join(tam, 'do.ps1');
  fs.writeFileSync(ps, `﻿$ds = Get-Content -LiteralPath '${path.join(tam, 'ds.json')}' -Raw -Encoding UTF8 | ConvertFrom-Json
$i = 0
foreach ($f in $ds) {
  $w = New-Object -ComObject Word.Application; $w.Visible = $false; $w.DisplayAlerts = 0
  try {
    $d = $w.Documents.Open([string]$f, $false, $true)
    $d.Repaginate()  # không dàn trang lại thì Information() trả vị trí cũ
    $p = $d.ComputeStatistics(2)
    $r = $d.Content; $r.Collapse(0)
    $y = $r.Information(6); $ps = $r.PageSetup
    $ky = 0; $truoc = 0; $kyCuoi = 0; $tk = $null
    foreach ($t in $d.Tables) { if ($t.Range.Text -match 'Nơi nhận|ký, ghi rõ họ tên|CHỦ TỊCH|TRƯỞNG PHÒNG|NGƯỜI LẬP|Đại diện chủ sử dụng đất|CHỮ KÝ') { $tk = $t } }
    if ($tk) {
      $ky = $tk.Range.Characters.First.Information(3); $kyCuoi = $tk.Range.Characters.Last.Information(3)
      # đoạn CÓ CHỮ gần nhất trước khối ký (bỏ đoạn trống xen giữa; dòng bảng nội dung cũng tính)
      $pr = $tk.Range.Previous(4, 1); $dem = 0
      while ($pr -and (($pr.Text -replace '[\\s\\a\\r\\x07]', '').Length -eq 0) -and $dem -lt 20) { $pr = $pr.Previous(4, 1); $dem++ }
      if ($pr) { $truoc = $pr.Characters.Last.Information(3) }
    }
    # Phông thật Word dùng (tên lạ như "Times New Roman Bold" Word sẽ thay phông khác) + đoạn văn dài ngoài bảng căn trái
    $fo = @{}; $trai = 0
    foreach ($pa in $d.Paragraphs) {
      $rg = $pa.Range; $tx = ($rg.Text -replace '[\s\a\r\x07]', '')
      if ($tx.Length -eq 0) { continue }
      $n = $rg.Font.Name
      if ($n) { $fo[$n] = 1 } else { foreach ($wd in $rg.Words) { if (($wd.Text -replace '\s', '').Length) { $fo[$wd.Font.Name] = 1 } } }
      if ($pa.Alignment -eq 0 -and $tx.Length -gt 80 -and -not $rg.Information(12)) { $trai++ }
    }
    "$i|$p|$y|$($ps.PageHeight)|$($ps.TopMargin)|$($ps.BottomMargin)|$ky|$truoc|$kyCuoi|$(($fo.Keys | Sort-Object) -join ';')|$trai"
    $d.Close($false)
  } catch { "$i|LOI" }
  try { $w.Quit() } catch {}
  [void][Runtime.InteropServices.Marshal]::ReleaseComObject($w)
  $i++
}
`, 'utf8');
  const r = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ps], { encoding: 'utf8', timeout: 60000 + files.length * 30000 });
  fs.rmSync(tam, { recursive: true, force: true });
  const kq = files.map(() => null);
  for (const d of (r.stdout || '').split(/\r?\n/)) {
    const [i, trang, y, cao, tren, duoi, ky, truoc, kyCuoi, phong, trai] = d.trim().split('|');
    if (trang && trang !== 'LOI') {
      kq[Number(i)] = {
        trang: Number(trang), day: (Number(y) - Number(tren)) / (Number(cao) - Number(tren) - Number(duoi)),
        trang_ky: Number(ky) || null, trang_doan_truoc_ky: Number(truoc) || null, trang_cuoi_ky: Number(kyCuoi) || null,
        phong_la: (phong || '').split(';').filter((p) => p && p !== 'Times New Roman'), doan_can_trai: Number(trai) || 0,
      };
    }
  }
  return kq;
}

/** Thu gọn tại chỗ. Trả về [{file, truoc, sau, muc, ghi_chu}]. */
function thuGon(files, { nguongDay = 0.4 } = {}) {
  if (!files.length) return [];
  if (!coWord()) return files.map((file) => ({ file, ghi_chu: 'không có Microsoft Word — chưa đo/thu gọn trang (khối chữ ký vẫn giữ liền).' }));
  const dau = doTrang(files);
  const kyLien = (d) => (d && d.trang_ky ? d.trang_ky === d.trang_doan_truoc_ky && (!d.trang_cuoi_ky || d.trang_cuoi_ky === d.trang_ky) : null);
  const kiem = (d) => (d ? { phong_la: d.phong_la, doan_can_trai: d.doan_can_trai } : {});
  const ra = files.map((file, i) => ({ file, truoc: dau[i] && dau[i].trang, sau: dau[i] && dau[i].trang, muc: 0, ky_lien: kyLien(dau[i]), ...kiem(dau[i]) }));
  // Chỉ thử với văn bản nhiều trang mà trang cuối dùng chưa tới ~40% — thường là phần ký bị tràn.
  const thu = ra.filter((x, i) => dau[i] && dau[i].trang > 1 && dau[i].day < nguongDay);
  if (!thu.length) return ra;
  const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'thu-gon-'));
  const banThu = [];
  thu.forEach((x, k) => {
    const cacMuc = L.docZip(x.file);
    const goc = L.layNoiDung(cacMuc, 'word/document.xml');
    MUC.forEach((m, j) => {
      const f = path.join(tam, `${k}-${j}.docx`);
      L.ghiZip(f, cacMuc, { 'word/document.xml': thuXml(goc, m) });
      banThu.push({ x, j, f, cacMuc, goc });
    });
  });
  const do2 = doTrang(banThu.map((b) => b.f));
  for (const x of thu) {
    const tot = banThu.map((b, i) => ({ ...b, d: do2[i] })).find((b) => b.x === x && b.d && b.d.trang < x.truoc);
    if (tot) {
      L.ghiZip(x.file, tot.cacMuc, { 'word/document.xml': thuXml(tot.goc, MUC[tot.j]) });
      Object.assign(x, { sau: tot.d.trang, muc: tot.j + 1, ky_lien: kyLien(tot.d) });
    } else x.ghi_chu = 'thu gọn hết mức vẫn không bớt được trang — để nguyên, chữ ký đi cùng đoạn cuối.';
  }
  fs.rmSync(tam, { recursive: true, force: true });
  return ra;
}

const moTa = (x) => (x.ghi_chu && !x.truoc ? x.ghi_chu
  : (x.muc ? `${x.truoc} → ${x.sau} trang (thu gọn mức ${x.muc}/${MUC.length})` : `${x.truoc} trang`)
    + (x.ky_lien === true ? ', chữ ký cùng trang với đoạn cuối' : x.ky_lien === false ? ', ⚠ CHỮ KÝ TÁCH TRANG — xem lại' : '')
    + (x.phong_la && x.phong_la.length ? `, ⚠ PHÔNG KHÁC Times New Roman: ${x.phong_la.join(', ')}` : '')
    + (x.doan_can_trai ? `, ⚠ ${x.doan_can_trai} đoạn văn căn trái (thân văn bản phải căn đều hai bên)` : '')
    + (x.ghi_chu ? ` — ${x.ghi_chu}` : ''));

/** Soát một văn bản vừa ghi (đo bằng Word, thu gọn nếu cần): một dòng "N trang, chữ ký …, ⚠ …".
 *  KHONG_DO_TRANG=1 (test) hoặc máy không có Word thì trả null / ghi chú. */
function soatTrang(file) {
  if (process.env.KHONG_DO_TRANG) return null;
  try { return moTa(thuGon([file])[0]); } catch (e) { return `chưa đo được trang (${e.message}) — mở Word xem trang cuối trước khi trình ký.`; }
}

if (require.main === module) {
  const files = process.argv.slice(2);
  if (!files.length) { console.error('Dùng: node can_trang.js "<a.docx>" …'); process.exit(2); }
  for (const x of thuGon(files)) console.log(`${path.basename(x.file)}: ${moTa(x)}`);
}

module.exports = { soatTrang, chuanTrang, chuanLe, chuanChuKy, giuKhoiKy, thuDoanTrongCuoi, thuXml, thuGon, doTrang, moTa, MUC };
