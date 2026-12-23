#!/usr/bin/env node
/**
 * sang_thang.js — mở sheet tháng mới cho biểu theo dõi đơn (việc cán bộ làm tay đầu mỗi tháng). CẦN Microsoft Excel.
 *
 *   node sang_thang.js --bieu <xlsx> --thang <1-12> --nam <yyyy> --ra "<file MỚI.xlsx>" [--dong-trong 40]
 *
 * Không bao giờ sửa biểu gốc: chép ra file mới rồi làm trên bản chép — cán bộ mở soát, ưng thì dùng thay.
 *  - Lấy sheet tháng mới nhất: bỏ đơn đã giải quyết, đơn còn lại dồn lên phần "Tháng … chuyển sang", đánh lại số thứ tự,
 *    bỏ gộp dọc (mỗi dòng đủ tên), công thức trong dòng đơn thành giá trị, xoá ghi nháp bên phải cột "Chưa giải quyết".
 *  - Chừa sẵn --dong-trong dòng có kẻ khung dưới "ĐƠN PHÁT SINH" để so_don.js them ghi tiếp.
 *  - Sang NĂM mới (--nam khác năm của biểu): file mới chỉ giữ sheet tháng mới và sheet KNTC; các tháng cũ vẫn ở biểu cũ.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const so = require('./so_don.js');

const dung = (s) => { throw new so.LoiDung(s); };

/** Tính trước mọi thứ cần sửa (không cần Excel). */
function keHoach(file, { thang, nam, dongTrong = 40 }) {
  if (!(thang >= 1 && thang <= 12) || !(nam >= 2020 && nam <= 2100)) dung('Cần --thang 1-12 và --nam yyyy.');
  const { b, sheets } = so.docBieu(file);
  const s = so.sheetThang(sheets);
  const cuoi = s.don.map((d) => d.ngay_nhan).filter(Boolean).filter((n) => n <= `${nam}-12-31`).sort().pop();
  if (!cuoi) dung('Sheet tháng mới nhất không có ngày nhận nào đọc được — không biết biểu của năm nào.');
  const namCu = +cuoi.slice(0, 4) - (s.thang === 12 && +cuoi.slice(5, 7) === 1 ? 1 : 0);
  if (nam * 12 + thang !== namCu * 12 + s.thang + 1) dung(`Sheet mới nhất là "${s.sheet.ten}" năm ${namCu}; tháng tiếp theo phải là tháng ${(s.thang % 12) + 1}/${s.thang === 12 ? namCu + 1 : namCu}.`);
  const o = so.docO(s.sheet, b.ss);
  let ps = null, chuyen = null;
  for (const [r, m] of o) for (const v of m.values()) {
    if (ps === null && /^don phat sinh/.test(so.boDau(v))) ps = r;
    if (chuyen === null && /chuyen sang\s*:/.test(so.boDau(v))) chuyen = r;
  }
  if (!ps || !chuyen) dung(`Sheet "${s.sheet.ten}" không có dòng "Tháng … chuyển sang:" hoặc "ĐƠN PHÁT SINH" — mở sheet tháng mới bằng tay.`);
  const mo = s.don.filter((d) => d.da_xong === null);
  if (mo.length) dung(`Dòng ${mo.map((d) => d.dong).join(', ')} chưa rõ đã hay chưa giải quyết (cột đã/chưa trống hoặc mâu thuẫn). Ghi rõ rồi chạy lại.`);
  const gop = [...s.sheet.xml.matchAll(/<mergeCell\b[^>]*?ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g)]
    .filter((m) => +m[2] > chuyen && +m[4] > +m[2]).map((m) => `${m[1]}${m[2]}:${m[3]}${m[4]}`);
  const con = s.don.filter((d) => !d.da_xong);
  return {
    nguon: s.sheet.ten, ten_moi: `Tháng ${thang}`, thang_cu: s.thang, thang, nam, nam_moi: nam !== namCu,
    dong_chuyen: chuyen, dong_ps: ps, dong_dau: s.don[0].dong, dong_cuoi: s.don[s.don.length - 1].dong,
    xoa: s.don.filter((d) => d.da_xong).map((d) => d.dong), con: con.length, gop, dong_trong: dongTrong,
    cot_cuoi: Math.max(...Object.values(s.cot)), cot_stt: s.cot.stt, cot_ten: s.cot.ten, cot_da: s.cot.da_xong, cot_chua: s.cot.chua_xong,
    dong_tieu_de: chuyen - 1, giu_sheet: sheets.filter((x) => x.kntc).map((x) => x.sheet.ten),
  };
}

const PS = String.raw`$ErrorActionPreference = 'Stop'
$k = Get-Content -LiteralPath $args[0] -Raw -Encoding UTF8 | ConvertFrom-Json
# PowerShell nhớ kiểu của lần gán Value2 trước rồi báo lỗi ép kiểu khi trộn số với chữ: gán qua InvokeMember.
function Dat($o, $v) { [void][System.__ComObject].InvokeMember('Value2', [Reflection.BindingFlags]::SetProperty, $null, $o, @($v)) }
function Thanh-GiaTri($vung, $chiSheetKhac) {
  try { $ct = $vung.SpecialCells(-4123) } catch { return }
  foreach ($o in $ct.Cells) {
    if ([int]$o.Row -eq [int]$k.dong_ps -and -not $chiSheetKhac) { continue }
    if ($chiSheetKhac -and -not ([string]$o.Formula).Contains('!')) { continue }
    $vv = $o.MergeArea; [void]$vv.Copy(); [void]$vv.PasteSpecial(-4163)
  }
}
$x = New-Object -ComObject Excel.Application; $x.Visible = $false; $x.DisplayAlerts = $false; $x.ScreenUpdating = $false
try {
  $x.AutomationSecurity = 3
  $wb = $x.Workbooks.Open([string]$k.file, 0, $false)
  $cu = $wb.Worksheets.Item([string]$k.nguon)
  $cu.Copy([Type]::Missing, $cu)
  $s = $wb.Worksheets.Item($cu.Index + 1); $s.Name = [string]$k.ten_moi
  if ($s.FilterMode) { $s.ShowAllData() }
  if ($s.AutoFilterMode) { $s.AutoFilterMode = $false }
  $c = [int]$k.cot_cuoi
  # Bỏ ghi nháp bên phải (công thức trỏ sheet khác, #REF!)
  $phai = $s.Range($s.Cells.Item(1, $c + 1), $s.Cells.Item($s.Rows.Count, $s.Columns.Count)); [void]$phai.UnMerge(); [void]$phai.Clear()
  # Công thức trong dòng đơn thành giá trị
  Thanh-GiaTri $s.Range($s.Cells.Item([int]$k.dong_dau, 1), $s.Cells.Item([int]$k.dong_cuoi, $c)) $false
  foreach ($g in $k.gop) {
    $v = $s.Range([string]$g); if (-not $v.MergeCells) { continue }
    if ($v.Column -gt $c) { continue }
    [void]$v.UnMerge()
    if ($v.Column -ne $k.cot_da -and $v.Column -ne $k.cot_chua) { [void]$v.FillDown() }
  }
  # Dòng ĐƠN PHÁT SINH xuống sau đơn cuối, để đơn còn lại nằm liền phần chuyển sang
  $ps = [int]$k.dong_ps; $cuoi = [int]$k.dong_cuoi
  if ($ps -lt $cuoi) { [void]$s.Rows.Item($ps).Cut(); [void]$s.Rows.Item($cuoi + 1).Insert() }
  $xoa = @($k.xoa | ForEach-Object { if ($_ -gt $ps) { $_ - 1 } else { $_ } } | Sort-Object -Descending)
  foreach ($r in $xoa) { [void]$s.Rows.Item($r).Delete() }
  $dau = [int]$k.dong_chuyen + 1; $het = $dau + [int]$k.con - 1; $ps = $het + 1
  foreach ($r in $dau..$het) { Dat $s.Cells.Item($r, [int]$k.cot_stt) ($r - $dau + 1) }
  # Dòng trống có khung cho đơn phát sinh: chép định dạng dòng đơn đầu
  $n = [int]$k.dong_trong
  $duoi = $s.Range($s.Rows.Item($ps + 1), $s.Rows.Item($ps + $n + 200)); [void]$duoi.UnMerge(); [void]$duoi.Clear()
  $mau = $s.Range($s.Cells.Item($dau, 1), $s.Cells.Item($dau, $c))
  $moi = $s.Range($s.Cells.Item($ps + 1, 1), $s.Cells.Item($ps + $n, $c))
  [void]$mau.Copy(); [void]$moi.PasteSpecial(-4122)
  $moi.Interior.Pattern = -4142; $moi.EntireRow.RowHeight = 45
  $da = ($s.Cells.Item(1, [int]$k.cot_da).Address($false, $false) -replace '\d'); $ch = ($s.Cells.Item(1, [int]$k.cot_chua).Address($false, $false) -replace '\d')
  foreach ($q in $da, $ch) {
    $s.Range("$q$($k.dong_chuyen)").Formula = "=SUM($q$($dau):$q$($het))"
    $s.Range("$q$ps").Formula = "=SUM($q$($ps + 1):$q$($ps + $n))"
    if ($s.Range("$($q)1").HasFormula) { $s.Range("$($q)1").Formula = "=$q$($k.dong_chuyen)+$q$ps" }
  }
  Dat $s.Cells.Item([int]$k.dong_chuyen, [int]$k.cot_ten) ([string]$k.chu_chuyen)
  Dat $s.Cells.Item($ps, [int]$k.cot_ten) ([string]$k.chu_ps)
  $tt = [string]$s.Cells.Item(1, 1).Value2
  Dat $s.Cells.Item(1, 1) ([regex]::Replace($tt, '(?i)(tháng\s*)\d+(\s*(?:/|năm)\s*\d{4})?', { param($m) $m.Groups[1].Value + $k.thang + $(if ($m.Groups[2].Success) { ($m.Groups[2].Value -replace '\d{4}', [string]$k.nam) } else { '' }) }))
  [void]$s.Range($s.Cells.Item([int]$k.dong_tieu_de, 1), $s.Cells.Item($ps + $n, $c)).AutoFilter()
  if ($k.nam_moi) {
    foreach ($t in $k.giu_sheet) {
      $g = $wb.Worksheets.Item([string]$t)
      Thanh-GiaTri $g.UsedRange $true
    }
    $giu = @($k.giu_sheet) + [string]$k.ten_moi
    for ($i = $wb.Sheets.Count; $i -ge 1; $i--) { $t = $wb.Sheets.Item($i); if ($giu -notcontains $t.Name) { $t.Visible = -1; [void]$t.Delete() } }
  }
  $s.Activate(); [void]$s.Range('A1').Select()
  $wb.Save(); $wb.Close($false); 'XONG'
} finally { $x.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($x) }
`;

function sangThang(file, { thang, nam, ra, dongTrong } = {}) {
  if (!ra || !/\.xlsx$/i.test(ra)) dung('Cần --ra "<file mới.xlsx>".');
  if (fs.existsSync(ra)) dung(`${path.basename(ra)} đã có — chọn tên khác, không ghi đè.`);
  const k = keHoach(file, { thang, nam, dongTrong });
  so.canExcel();
  const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'sang-thang-'));
  const lam = path.join(tam, 'bieu.xlsx');
  try {
    fs.copyFileSync(file, lam);
    Object.assign(k, { file: lam, chu_chuyen: `Tháng ${k.thang_cu} chuyển sang: ${k.con} đơn`, chu_ps: `ĐƠN PHÁT SINH THÁNG ${k.thang}` });
    fs.writeFileSync(path.join(tam, 'k.json'), JSON.stringify(k));
    fs.writeFileSync(path.join(tam, 'lam.ps1'), '\ufeff' + PS);
    const r = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(tam, 'lam.ps1'), path.join(tam, 'k.json')], { encoding: 'utf8', timeout: 300000 });
    if (!/XONG/.test(r.stdout || '')) dung(`Excel không làm được: ${so.boDau(r.stderr || r.error?.message || '').slice(0, 400)} Biểu gốc giữ nguyên.`);
    // Đọc lại: đủ đơn còn, đúng người, đúng ngày.
    const cu = so.docBieu(file).sheets.find((s) => s.sheet.ten === k.nguon).don.filter((d) => !d.da_xong);
    const moi = so.docBieu(lam).sheets.find((s) => s.sheet.ten === k.ten_moi);
    const khoa = (d) => [d.ten, d.ngay_nhan, d.noi_dung, d.don_vi, d.han].join('|');
    const lech = moi ? cu.filter((d, i) => !moi.don[i] || khoa(d) !== khoa(moi.don[i])).length + Math.abs(cu.length - moi.don.length) : cu.length;
    if (lech) dung(`Đọc lại thấy ${lech} dòng lệch so với sheet "${k.nguon}" — không giao file. Biểu gốc giữ nguyên.`);
    fs.copyFileSync(lam, ra);
  } finally { fs.rmSync(tam, { recursive: true, force: true }); }
  return { file: ra, sheet: k.ten_moi, chuyen_sang: k.con, da_bo: k.xoa.length, dong_trong: k.dong_trong, nam_moi: k.nam_moi, ghi_chu: 'Biểu gốc chưa đổi. Mở file mới soát rồi mới dùng thay.' };
}

if (require.main === module) {
  const t = so.thamSo(process.argv.slice(2));
  try {
    if (!t.bieu) dung('Cần --bieu, --thang, --nam, --ra (xem đầu file).');
    console.log(JSON.stringify(sangThang(t.bieu, { thang: +t.thang, nam: +t.nam, ra: t.ra, dongTrong: t.dong_trong ? +t.dong_trong : undefined }), null, 2));
  } catch (e) { if (!(e instanceof so.LoiDung)) throw e; console.error('❌ ' + e.message); process.exit(2); }
}
module.exports = { keHoach, sangThang };
