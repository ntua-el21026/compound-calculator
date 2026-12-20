import { t } from './locale'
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
} satisfies Partial<Record<keyof Row, string>>

const greekLabels = {
  opening: 'Αρχικό υπόλοιπο',
  deposits: 'Καταθέσεις',
  requested: 'Αιτούμενες αναλήψεις',
  withdrawals: 'Αναλήψεις',
  shortfall: 'Έλλειμμα αναλήψεων',
  gross: 'Μικτά κέρδη',
  fees: 'Χρεώσεις',
  net: 'Καθαρά κέρδη',
  invested: 'Καθαρό κεφάλαιο',
  earnings: 'Συνολικά καθαρά κέρδη',
  closing: 'Τελικό υπόλοιπο',
  real: 'Πραγματικό υπόλοιπο',
}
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
      label:
        key === 'withdrawals' && hasShortfall
          ? t('Fulfilled withdrawals', 'Αναλήψεις που καλύφθηκαν')
          : t(labels[key], greekLabels[key]),
    }))
}

export function periodLabel(month: number, mode: Mode) {
  if (month === 0) return t('Start', 'Αρχή')
  if (mode === 'monthly') return t('Month ', 'Μήνας ') + month
  const remainder = month % 12
  const year = t('Year ', 'Έτος ') + Math.ceil(month / 12)
  return remainder ? `${year} (${remainder} ${t('mo', 'μ.')})` : year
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
    t('Period', 'Περίοδος'),
    t('Elapsed months', 'Μήνες'),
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
