import type { Report } from './workspaces/shared'
import { columnsFor, periodLabel } from './breakdown'
import type { Currency, Mode } from './format'
import { money } from './format'
import type { Projection } from './finance'
import { t } from './locale'

export function download(name: string, data: BlobPart, type: string) {
  const link = document.createElement('a')
  link.download = name
  link.href = URL.createObjectURL(new Blob([data], { type }))
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 3000)
}
export function csvReport(report: Report) {
  return (
    [report.columns, ...report.rows]
      .map((row) =>
        row
          .map((cell) => {
            if (typeof cell === 'number') return String(cell)
            const safe = /^\s*[=+@-]/.test(cell) ? "'" + cell : cell
            return '"' + safe.replaceAll('"', '""') + '"'
          })
          .join(','),
      )
      .join('\r\n') + '\r\n'
  )
}
export function calculatorReport(projection: Projection, currency: Currency, mode: Mode): Report {
  const columns = columnsFor(projection[mode])
  return {
    title: t('Growth projection', 'Προβολή επένδυσης'),
    summary: [[t('Final balance', 'Τελικό υπόλοιπο'), money(projection.final.closing, currency)]],
    columns: [
      t('Period', 'Περίοδος'),
      t('Elapsed months', 'Μήνες'),
      ...columns.map((c) => c.label + ' (' + currency + ')'),
    ],
    rows: projection[mode].map((row) => [
      periodLabel(row.month, mode),
      row.month,
      ...columns.map(({ key }) => row[key] ?? ''),
    ]),
  }
}
