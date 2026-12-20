import { useEffect, useRef, useState } from 'react'
import {
  FolderOpen,
  FileSpreadsheet,
  FileJson,
  Upload,
  GitCompareArrows,
  Sun,
  Moon,
  Link,
  Copy,
  Printer,
  Download,
  ChevronDown,
} from 'lucide-react'
import { currencies, money, planName, duration, percent, type Currency } from '../format'
import { makeLink, type Session, backup } from '../library'
import { t } from '../locale'
import { csvReport, calculatorReport, download } from '../reports'
import type { Report } from '../workspaces/shared'
import { downloadCsv } from '../breakdown'
import type { Projection } from '../finance'
import { Select } from './Controls'

interface Props {
  data: Session
  onLanguage: () => void
  onLibrary: () => void
  includeRows: boolean
  setIncludeRows: (include: boolean) => void
  report: Report | null
  projections: Projection[]
  dark: boolean
  onTheme: () => void
  onCurrency: (code: Currency) => void
  notify: (s: string) => void
  onCompare: () => void
}

export function Header({
  data,
  onLanguage,
  onLibrary,
  includeRows,
  setIncludeRows,
  report,
  projections,
  dark,
  onTheme,
  onCurrency,
  notify,
  onCompare,
}: Props) {
  const settings = data.calculator
  const { currency, mode, active } = settings
  const basic = data.tab === 'calculator'
  const filename = 'compound-' + data.tab + '-' + currency
  const [open, setOpen] = useState(false)
  const [manual, setManual] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const share = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    function dismiss(e: Event) {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    if (open) {
      document.addEventListener('pointerdown', dismiss)
      document.addEventListener('focusin', dismiss)
    }
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
    }
  }, [open])
  function close() {
    setOpen(false)
    share.current?.focus()
  }
  async function copy(isLink: boolean) {
    const value = isLink
      ? makeLink(data, location.href)
      : report
        ? ['Compound · ' + report.title, ...report.summary.map(([key, v]) => key + ' ' + v)].join(
            '\n',
          )
        : projections
            .map((p, i) =>
              [
                'Compound · ' + planName(i) + ' · ' + duration(p.final.month),
                t('Projected value ', 'Προβλεπόμενη αξία ') + money(p.final.closing, currency),
                t('Net invested ', 'Καθαρό κεφάλαιο ') + money(p.final.invested, currency),
                t('Net earnings ', 'Καθαρά κέρδη ') + money(p.final.earnings, currency),
                t('Annual return after fees ', 'Ετήσια απόδοση μετά τις χρεώσεις ') +
                  percent(p.netApy),
                ...(p.final.real !== null
                  ? [t('Purchasing power ', 'Αγοραστική δύναμη ') + money(p.final.real, currency)]
                  : []),
                ...(p.final.totalShortfall
                  ? [
                      t('Withdrawal shortfall ', 'Έλλειμμα αναλήψεων ') +
                        money(p.final.totalShortfall, currency),
                    ]
                  : []),
              ].join('\n'),
            )
            .join('\n\n')
    try {
      await navigator.clipboard.writeText(value)
      close()
      notify(
        isLink
          ? t('Link copied.', 'Ο σύνδεσμος αντιγράφηκε.')
          : t('Summary copied.', 'Η σύνοψη αντιγράφηκε.'),
      )
    } catch {
      setManual(value)
    }
  }
  return (
    <header>
      <div className="shell top">
        <div className="brand" translate="no">
          <svg className="emblem" viewBox="0 0 42 42" aria-hidden="true">
            <path fill="currentColor" d="M37 9.5 21 1 4 10v9l17-9 8 4.25z" />
            <path fill="currentColor" opacity=".66" d="m4 22 17-9 8 4.25L12 26.4 4 31z" />
            <path fill="currentColor" d="m4 34 8.3-4.5L21 34l16-9v8l-16 9z" />
            <path fill="currentColor" opacity=".45" d="m15 28 16-9 6 3.2-16 9z" />
          </svg>
          <span>Compound</span>
        </div>
        <div className="utilities">
          <button
            className="open-library"
            onClick={onLibrary}
            aria-label={t('My plans', 'Τα πλάνα μου')}
          >
            <FolderOpen size={19} />
            <span>{t('My plans', 'Τα πλάνα μου')}</span>
          </button>
          <button
            className="switch-lang"
            aria-label={t('ΕΛ · Ελληνικά', 'EN · English')}
            lang={t('el', 'en')}
            onClick={onLanguage}
          >
            {t('ΕΛ', 'EN')}
          </button>
          <div
            className="currency"
            title={t(
              'Changes display units only, without currency conversion',
              'Αλλαγή μονάδας χωρίς μετατροπή νομίσματος',
            )}
          >
            <Select
              label={t('Currency', 'Νόμισμα')}
              value={currency}
              onChange={(s) => onCurrency(s as Currency)}
            >
              {currencies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </div>
          <button
            className="theme"
            onClick={onTheme}
            aria-label={
              dark
                ? t('Switch to light mode', 'Ανοιχτόχρωμο θέμα')
                : t('Switch to dark mode', 'Σκούρο θέμα')
            }
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          {basic && settings.plans.length === 1 && (
            <button
              className="compare"
              aria-label={t('Compare', 'Σύγκριση')}
              title={t('Compare plans', 'Σύγκριση πλάνων')}
              onClick={onCompare}
              disabled={!projections.length}
            >
              <GitCompareArrows size={20} aria-hidden="true" />
              <span>{t('Compare', 'Σύγκριση')}</span>
            </button>
          )}
          <div
            className="share"
            ref={root}
            onKeyDown={(e) => {
              if (e.key === 'Escape') close()
            }}
          >
            <button
              ref={share}
              className="primary"
              aria-label={t('Share', 'Κοινοποίηση')}
              aria-expanded={open}
              onClick={() => {
                setOpen(!open)
                setManual('')
              }}
              disabled={!projections.length}
            >
              <Upload size={19} aria-hidden="true" />
              <span>{t('Share', 'Κοινοποίηση')}</span>
              <ChevronDown size={16} />
            </button>
            {open && projections.length > 0 && (
              <div className="menu">
                <button onClick={() => copy(true)}>
                  <Link size={17} />
                  {t('Copy link', 'Αντιγραφή συνδέσμου')}
                </button>
                <button onClick={() => copy(false)}>
                  <Copy size={17} />
                  {t('Copy summary', 'Αντιγραφή σύνοψης')}
                </button>
                <button
                  onClick={() => {
                    if (report)
                      download(
                        filename + '.csv',
                        '\ufeff' + csvReport(report),
                        'text/csv;charset=utf-8',
                      )
                    else downloadCsv(projections[active][mode], currency, mode)
                    notify(t('CSV download started.', 'Έναρξη λήψης CSV.'))
                    close()
                  }}
                >
                  <Download size={17} />
                  {t('Download CSV', 'Λήψη CSV')}
                </button>
                <button
                  onClick={async () => {
                    close()
                    try {
                      const { workbook } = await import('../workbook')
                      const bytes = workbook(
                        report ?? calculatorReport(projections[active], currency, mode),
                        currency,
                      )
                      download(
                        filename + '.xlsx',
                        new Uint8Array(bytes),
                        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                      )
                      notify(
                        t('Spreadsheet download started.', 'Έναρξη λήψης υπολογιστικού φύλλου.'),
                      )
                    } catch {
                      notify(
                        t(
                          'Could not export spreadsheet.',
                          'Αδυναμία εξαγωγής υπολογιστικού φύλλου.',
                        ),
                      )
                    }
                  }}
                >
                  <FileSpreadsheet size={17} />
                  {t('Download XLSX', 'Λήψη XLSX')}
                </button>
                <button
                  onClick={() => {
                    download(
                      filename + '.json',
                      backup([{ name: t('My plan', 'Το πλάνο μου'), data }]),
                      'application/json',
                    )
                    close()
                  }}
                >
                  <FileJson size={17} />
                  {t('Back up plan (JSON)', 'Αντίγραφο πλάνου (JSON)')}
                </button>
                <button
                  onClick={() => {
                    close()
                    window.print()
                  }}
                >
                  <Printer size={17} />
                  {t('Print', 'Εκτύπωση')} <span aria-hidden="true">/ PDF</span>
                </button>
                {report && (
                  <label className="print-option">
                    <input
                      type="checkbox"
                      checked={includeRows}
                      onChange={(e) => setIncludeRows(e.target.checked)}
                    />
                    {t('Include tables in PDF', 'Πίνακες στο PDF')}
                  </label>
                )}
                <p>
                  {t(
                    'Links include calculator assumptions and the current workspace. JSON includes all five workspaces.',
                    'Οι σύνδεσμοι περιέχουν τις παραδοχές του υπολογιστή και της τρέχουσας ενότητας. Το JSON περιλαμβάνει και τις πέντε ενότητες.',
                  )}
                </p>
                {manual && (
                  <label>
                    {t('Copy manually', 'Αντιγραφή με το χέρι')}
                    <textarea readOnly value={manual} onFocus={(e) => e.target.select()} />
                  </label>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
