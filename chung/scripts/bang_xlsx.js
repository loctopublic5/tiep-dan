/**
 * bang_xlsx.js — ghi một bảng ra Excel mới (sổ tiếp công dân, biểu kèm công văn đôn đốc). Không cần cài Excel.
 *   ghiBang(ra, { sheet, tren: ['dòng đầu', …], tieuDe: ['TÊN BẢNG', …], cot: [{ ten, rong }], hang: [[…]] })
 * Một hàng là chuỗi (không phải mảng) = dòng nhóm, in đậm và gộp hết bảng. Không ghi đè file đã có.
 */
'use strict';
const fs = require('fs');
const { ghiPhan } = require('./phieu.js');
const { chuCot, LoiDung } = require('./so_don.js');

const x = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// Kiểu: 0 thường, 1 tiêu đề giữa đậm, 2 đầu cột, 3 ô chữ, 4 ô giữa, 5 dòng nhóm
const STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="12"/><name val="Times New Roman"/></font><font><b/><sz val="12"/><name val="Times New Roman"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="2"><border/><border><left style="thin"/><right style="thin"/><top style="thin"/><bottom style="thin"/></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="6">'
  + [[0, 0, 'left'], [1, 0, 'center'], [1, 1, 'center'], [0, 1, 'left'], [0, 1, 'center'], [1, 1, 'left']].map(([f, b, h]) => `<xf fontId="${f}" borderId="${b}" fillId="0" numFmtId="0" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${h}" vertical="center" wrapText="1"/></xf>`).join('') + '</cellXfs></styleSheet>';

function ghiBang(ra, { sheet = 'Bảng', tren = [], tieuDe = [], cot, hang }) {
  if (!/\.xlsx$/i.test(ra || '')) throw new LoiDung('File bảng phải có đuôi .xlsx.');
  if (fs.existsSync(ra)) throw new LoiDung(`${ra} đã có — chọn tên khác, không ghi đè.`);
  const cuoi = chuCot(cot.length), gop = [], dong = [];
  const o = (r, c, v, s) => (typeof v === 'number' ? `<c r="${chuCot(c)}${r}" s="${s}"><v>${v}</v></c>` : `<c r="${chuCot(c)}${r}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${x(v ?? '')}</t></is></c>`);
  const caDong = (v, s) => { const r = dong.length + 1; gop.push(`A${r}:${cuoi}${r}`); dong.push(`<row r="${r}">${cot.map((_, i) => o(r, i + 1, i ? '' : v, s)).join('')}</row>`); };
  tren.forEach((v) => caDong(v, 0)); tieuDe.forEach((v) => caDong(v, 1));
  const dau = dong.length + 1;
  dong.push(`<row r="${dau}">${cot.map((c, i) => o(dau, i + 1, c.ten, 2)).join('')}</row>`);
  for (const h of hang) {
    if (typeof h === 'string') { caDong(h, 5); continue; }
    const r = dong.length + 1;
    dong.push(`<row r="${r}">${cot.map((_, i) => o(r, i + 1, h[i], typeof h[i] === 'number' || /^\d\d\/\d\d\/\d{4}$/.test(h[i] || '') ? 4 : 3)).join('')}</row>`);
  }
  const ten = x(sheet).slice(0, 31).replace(/"/g, '');
  const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"', dauXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  ghiPhan(ra, {
    '[Content_Types].xml': `${dauXml}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    '_rels/.rels': `${dauXml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${dauXml}<workbook ${ns} xmlns:r="${rel}"><sheets><sheet name="${ten}" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">'${ten.replace(/'/g, "''")}'!$${dau}:$${dau}</definedName></definedNames></workbook>`,
    'xl/_rels/workbook.xml.rels': `${dauXml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': STYLES,
    'xl/worksheets/sheet1.xml': `${dauXml}<worksheet ${ns}><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><cols>${cot.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.rong || 14}" customWidth="1"/>`).join('')}</cols><sheetData>${dong.join('')}</sheetData>${gop.length ? `<mergeCells count="${gop.length}">${gop.map((g) => `<mergeCell ref="${g}"/>`).join('')}</mergeCells>` : ''}<pageMargins left="0.5" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`,
  });
  return ra;
}
module.exports = { ghiBang };
