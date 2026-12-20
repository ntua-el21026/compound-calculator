import { thresholdMoney } from '../format'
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
import { money, planName, duration, percent, type Currency } from '../format'
import { makeLink, type Session, backup } from '../library'
import { t, type Language } from '../locale'
import { csvReport, download } from '../reports'
import type { Report, ReportMode } from '../workspaces/shared'
import { downloadCsv } from '../breakdown'
import type { Projection } from '../finance'
import { Preferences } from './Preferences'

interface Props {
  data: Session
  onLanguage: (lang: Language) => void
  onLibrary: () => void
  reportMode: ReportMode
  printable: Report | null
  setReportMode: (mode: ReportMode) => void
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
  reportMode,
  printable,
  setReportMode,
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
                t('Projected value') + ' ' + money(p.final.closing, currency),
                t('Net invested') + ' ' + money(p.final.invested, currency),
                t('Net earnings') + ' ' + money(p.final.earnings, currency),
                t('Annual return after fees') + ' ' + percent(p.netApy),
                ...(p.final.real !== null
                  ? [t('Purchasing power') + ' ' + money(p.final.real, currency)]
                  : []),
                ...(p.final.totalShortfall
                  ? [
                      t('Withdrawal shortfall') +
                        ' ' +
                        thresholdMoney(p.final.totalShortfall, currency),
                    ]
                  : []),
              ].join('\n'),
            )
            .join('\n\n')
    try {
      await navigator.clipboard.writeText(value)
      close()
      notify(isLink ? t('Link copied.') : t('Summary copied.'))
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
          <button className="open-library" onClick={onLibrary} aria-label={t('My plans')}>
            <FolderOpen size={19} />
            <span>{t('My plans')}</span>
          </button>
          <Preferences currency={currency} onLanguage={onLanguage} onCurrency={onCurrency} />
          <button
            className="theme"
            onClick={onTheme}
            aria-label={dark ? t('Switch to light mode') : t('Switch to dark mode')}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          {basic && settings.plans.length === 1 && (
            <button
              className="compare"
              aria-label={t('Compare')}
              title={t('Compare plans')}
              onClick={onCompare}
              disabled={!projections.length}
            >
              <GitCompareArrows size={20} aria-hidden="true" />
              <span>{t('Compare')}</span>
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
              aria-label={t('Share')}
              aria-expanded={open}
              onClick={() => {
                setOpen(!open)
                setManual('')
              }}
              disabled={!projections.length}
            >
              <Upload size={19} aria-hidden="true" />
              <span>{t('Share')}</span>
              <ChevronDown size={16} />
            </button>
            {open && projections.length > 0 && (
              <div className="menu">
                <button onClick={() => copy(true)}>
                  <Link size={17} />
                  {t('Copy link')}
                </button>
                <button onClick={() => copy(false)}>
                  <Copy size={17} />
                  {t('Copy summary')}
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
                    notify(t('CSV download started.'))
                    close()
                  }}
                >
                  <Download size={17} />
                  {t('Download CSV')}
                </button>
                <button
                  onClick={async () => {
                    close()
                    try {
                      const { workbook } = await import('../workbook')
                      const bytes = workbook(printable!, currency)
                      download(
                        filename + '.xlsx',
                        new Uint8Array(bytes),
                        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                      )
                      notify(t('Spreadsheet download started.'))
                    } catch {
                      notify(t('Could not export spreadsheet.'))
                    }
                  }}
                >
                  <FileSpreadsheet size={17} />
                  {t('Download XLSX')}
                </button>
                <button
                  onClick={() => {
                    download(
                      filename + '.json',
                      backup([{ name: t('My plan'), data }]),
                      'application/json',
                    )
                    close()
                  }}
                >
                  <FileJson size={17} />
                  {t('Back up plan (JSON)')}
                </button>
                <button
                  onClick={() => {
                    close()
                    window.print()
                  }}
                >
                  <Printer size={17} />
                  {t('Print')} <span aria-hidden="true">/ PDF</span>
                </button>
                <label className="report-select">
                  {t('Report detail')}
                  <select
                    value={reportMode}
                    onChange={(e) => setReportMode(e.target.value as ReportMode)}
                  >
                    <option value="summary">{t('Summary')}</option>
                    <option value="annual">{t('Annual')}</option>
                    <option value="monthly">{t('Detailed monthly report')}</option>
                  </select>
                </label>
                <p>
                  {t(
                    'Links share only the relevant assumptions. JSON includes all five workspaces.',
                  )}
                </p>
                {manual && (
                  <label>
                    {t('Copy manually')}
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
