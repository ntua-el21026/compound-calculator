import { t, localeTag } from './locale'
import type { Row } from './finance'
import type { Currency, Mode } from './format'

const labels = {
  opening: 'Opening balance',
  deposits: 'Deposits',
  requested: 'Requested withdrawals',
  withdrawals: 'Withdrawals',
  shortfall: 'Withdrawal shortfall',
  gross: 'Gross earnings',
  fees: 'Fees',
  net: 'Net earnings',
  invested: 'Net invested',
  earnings: 'Total net earnings',
  closing: 'Closing balance',
  real: 'Inflation-adjusted balance',
} as const satisfies Partial<Record<keyof Row, string>>

export function columnsFor(rows: Row[]) {
  const end = rows.at(-1)
  const hasShortfall = (end?.totalShortfall ?? 0) > 0
  return (Object.keys(labels) as (keyof typeof labels)[])
    .filter((key) => {
      if (key === 'real') return end?.real != null
      if (key === 'requested' || key === 'shortfall') return hasShortfall
      return true
    })
    .map((key) => ({
      key,
      label: key === 'withdrawals' && hasShortfall ? t('Fulfilled withdrawals') : t(labels[key]),
    }))
}

export function periodLabel(month: number, mode: Mode) {
  if (month === 0) return t('Start')
  if (mode === 'monthly')
    return t('Month') + ' ' + month.toLocaleString(localeTag(), { useGrouping: false })
  const remainder = month % 12
  const year = t('Year') + ' ' + Math.ceil(month / 12).toLocaleString(localeTag())
  return remainder ? `${year} (${remainder.toLocaleString(localeTag())} ${t('mo')})` : year
}

export function breakdownCsv(rows: Row[], currency: Currency, mode: Mode) {
  const columns = columnsFor(rows)
  const digits = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
    .maximumFractionDigits
  const amounts = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    useGrouping: false,
    signDisplay: 'negative',
  })
  // Only application-owned labels and unsigned period indices enter text cells.
  // Never serialize form strings. Negative amounts stay numeric in spreadsheets.
  const header = [
    t('Period'),
    t('Elapsed months'),
    ...columns.map(({ label }) => `${label} (${currency})`),
  ]
  const lines = [header.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(',')]
  for (const row of rows) {
    const values = columns.map(({ key }) => {
      const value = row[key]
      return value == null ? '' : amounts.format(value)
    })
    lines.push([periodLabel(row.month, mode), row.month, ...values].join(','))
  }
  return lines.join('\r\n') + '\r\n'
}

export function downloadCsv(rows: Row[], currency: Currency, mode: Mode) {
  const csv = new Blob([breakdownCsv(rows, currency, mode)], { type: 'text/csv;charset=utf-8' })
  const link = document.createElement('a')
  link.download = `compound-${mode}-${currency}.csv`
  link.href = URL.createObjectURL(csv)
  document.body.append(link)
  link.click()
  link.remove()
  // Allow WebKit to start the download before releasing the object URL.
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
