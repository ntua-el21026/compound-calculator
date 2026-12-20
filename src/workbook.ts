import { zipSync, strToU8 } from 'fflate'
import type { Report } from './workspaces/shared'

const ns = 'http://schemas.openxmlformats.org'
const sheetNS = ns + '/spreadsheetml/2006/main'
const rel = ns + '/officeDocument/2006/relationships'
const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.'
const xml = (s: string) => strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + s)
function text(value: string) {
  return value
    .replace(/\p{Cc}/gu, ' ')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}
function row(values: (number | string)[], index: number, style: number) {
  const cells = values.map((v, i) => {
    const address = String.fromCharCode(65 + i) + index
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) throw new RangeError('Invalid report value')
      return `<c r="${address}" s="${Number.isInteger(v) ? 0 : 2}"><v>${v}</v></c>`
    }
    return `<c r="${address}" t="inlineStr" s="${style}"><is><t>${text(v)}</t></is></c>`
  })
  return `<row r="${index}">${cells.join('')}</row>`
}

// A single, formula-free SpreadsheetML sheet. Keeping text in inline strings
// preserves labels across locales without evaluating spreadsheet expressions.
export function workbook(report: Report, currency: string) {
  const files: Record<string, Uint8Array> = {}
  files['[Content_Types].xml'] = xml(`<Types xmlns="${ns}/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="${type}sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="${type}styles+xml"/></Types>`)
  files['_rels/.rels'] = xml(
    `<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  )
  files['xl/workbook.xml'] = xml(
    `<workbook xmlns="${sheetNS}" xmlns:r="${rel}"><sheets><sheet name="Compound" sheetId="1" r:id="rId1"/></sheets></workbook>`,
  )
  files['xl/_rels/workbook.xml.rels'] =
    xml(`<Relationships xmlns="${ns}/package/2006/relationships">
  <Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`)
  files['xl/styles.xml'] = xml(`<styleSheet xmlns="${sheetNS}">
  <numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00####"/></numFmts>
  <fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts>
  <fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF006858"/><bgColor indexed="64"/></patternFill></fill></fills>
  <borders count="1"><border/></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="3"><xf xfId="0" numFmtId="0" fontId="0" fillId="0" borderId="0"/><xf xfId="0" numFmtId="0" fontId="1" fillId="2" borderId="0" applyFont="1" applyFill="1"/><xf xfId="0" numFmtId="164" fontId="0" fillId="0" borderId="0" applyNumberFormat="1"/></cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`)
  const start = report.summary.length + 3
  const lines = [
    row(['Compound · ' + currency, report.title], 1, 1),
    ...report.summary.map((cells, i) => row(cells, i + 2, 0)),
    row(report.columns, start, 1),
    ...report.rows.map((cells, i) => row(cells, start + i + 1, 0)),
  ]
  const widths = report.columns.map(
    (label, i) =>
      `<col min="${i + 1}" max="${i + 1}" width="${Math.max(i < 2 ? 38 : 22, label.length + 6)}" customWidth="1"/>`,
  )
  files['xl/worksheets/sheet1.xml'] = xml(
    `<worksheet xmlns="${sheetNS}"><cols>${widths.join('')}</cols><sheetData>${lines.join('')}</sheetData></worksheet>`,
  )
  return zipSync(files, { level: 4 })
}
