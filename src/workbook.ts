import { zipSync, strToU8 } from 'fflate'
import type { Report } from './workspaces/shared'
import { language, t } from './locale'

const ns = 'http://schemas.openxmlformats.org'
const sheetNS = ns + '/spreadsheetml/2006/main'
const rel = ns + '/officeDocument/2006/relationships'
const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.'
const xml = (s: string) => strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + s)
function text(value: string) {
  return value
    .replace(/[\p{Cc}\uFFFE\uFFFF]/gu, ' ')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

type Cells = Report['rows'][number]

function row(values: Cells, index: number, widths: number[]) {
  let lines = 1
  const cells = values.map((v, i) => {
    const address = String.fromCharCode(65 + i) + index
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) throw new RangeError('Invalid report value')
      const style = Number.isInteger(v) ? 0 : Math.abs(v) < 1e-8 ? 4 : 2
      return `<c r="${address}" s="${style}"><v>${v}</v></c>`
    }
    const length = [...v].reduce((n, c) => n + (c.codePointAt(0)! > 0x2e80 ? 2 : 1), 0)
    lines = Math.max(lines, Math.ceil(length / (widths[i] * 0.75)))
    return `<c r="${address}" t="inlineStr" s="${index === 1 ? 1 : 3}"><is><t xml:space="preserve">${text(v)}</t></is></c>`
  })
  return `<row r="${index}" ht="${8 + lines * 16}" customHeight="1">${cells.join('')}</row>`
}

function sheet(headers: string[], rows: Cells[], detail = false) {
  const widths = detail ? headers.map((v) => Math.max(26, Math.min(48, v.length + 5))) : [48, 84]
  const cols = widths.map(
    (w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`,
  )
  const data = [headers, ...rows].map((cells, i) => row(cells, i + 1, widths))
  const end = String.fromCharCode(64 + headers.length) + data.length
  return xml(`<worksheet xmlns="${sheetNS}">
    <dimension ref="A1:${end}"/>
    <sheetViews><sheetView workbookViewId="0" rightToLeft="${language() === 'ar' ? 1 : 0}"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
    <cols>${cols.join('')}</cols><sheetData>${data.join('')}</sheetData>
    ${detail ? `<autoFilter ref="A1:${end}"/>` : ''}</worksheet>`)
}

// Text is stored as inline strings. No formulas, executable links or external data.
export function workbook(report: Report, currency: string) {
  const files: Record<string, Uint8Array> = {}
  const sheets = [
    {
      name: t('Assumptions'),
      content: sheet([t('Assumptions'), report.title + ' · ' + currency], report.assumptions ?? []),
    },
    {
      name: t('Results'),
      content: sheet([t('Results'), report.title + ' · ' + currency], report.summary),
    },
    {
      name: t('Detailed data'),
      content: sheet(
        report.columns,
        report.rows.length ? report.rows : (report.monthlyRows ?? []),
        true,
      ),
    },
  ]
  files['[Content_Types].xml'] = xml(`<Types xmlns="${ns}/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="${type}sheet.main+xml"/>
  ${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${type}worksheet+xml"/>`).join('')}
  <Override PartName="/xl/styles.xml" ContentType="${type}styles+xml"/></Types>`)
  files['_rels/.rels'] = xml(
    `<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  )
  files['xl/workbook.xml'] = xml(
    `<workbook xmlns="${sheetNS}" xmlns:r="${rel}"><sheets>${sheets
      .map(
        ({ name }, i) =>
          `<sheet name="${text(name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
      )
      .join('')}</sheets></workbook>`,
  )
  files['xl/_rels/workbook.xml.rels'] =
    xml(`<Relationships xmlns="${ns}/package/2006/relationships">
  ${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}
  <Relationship Id="rId4" Type="${rel}/styles" Target="styles.xml"/></Relationships>`)
  files['xl/styles.xml'] = xml(`<styleSheet xmlns="${sheetNS}">
  <numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00##########"/></numFmts>
  <fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts>
  <fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF006858"/><bgColor indexed="64"/></patternFill></fill></fills>
  <borders count="1"><border/></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="5">
  <xf xfId="0" numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  <xf xfId="0" numFmtId="0" fontId="1" fillId="2" borderId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf>
  <xf xfId="0" numFmtId="164" fontId="0" fillId="0" borderId="0" applyNumberFormat="1"/>
  <xf xfId="0" numFmtId="0" fontId="0" fillId="0" borderId="0" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf>
  <xf xfId="0" numFmtId="11" fontId="0" fillId="0" borderId="0" applyNumberFormat="1"/>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`)
  sheets.forEach(({ content }, i) => {
    files['xl/worksheets/sheet' + (i + 1) + '.xml'] = content
  })
  return zipSync(files, { level: 4 })
}
