import { t } from '../locale'
import { useState } from 'react'
import { usePrinting } from '../usePrinting'
import { MoveHorizontal, ChevronDown, ChevronLeft, ChevronRight, Download } from 'lucide-react'
import { columnsFor, downloadCsv, periodLabel } from '../breakdown'
import type { Projection, Row } from '../finance'
import { money, type Currency, type Mode } from '../format'
import { PeriodSwitch } from './Controls'
import '../breakdown.css'

type Props = {
  projection: Projection
  currency: Currency
  mode: Mode
  onMode: (mode: Mode) => void
  onExport: () => void
}

const pageSize = 12
const printGroupSize = 8

function ReportTable({
  rows,
  columns,
  currency,
  mode,
}: Pick<Props, 'currency' | 'mode'> & {
  rows: Row[]
  columns: ReturnType<typeof columnsFor>
}) {
  return (
    <table
      aria-label={`${mode === 'monthly' ? t('Monthly', 'Μηνιαία') : t('Yearly', 'Ετήσια')} ${t('growth in', 'εξέλιξη σε')} ${currency}`}
    >
      <thead>
        <tr>
          <th scope="col">{t('Period', 'Περίοδος')}</th>
          {columns.map(({ key, label }) => (
            <th scope="col" key={key}>
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.month}>
            <th scope="row">{periodLabel(row.month, mode)}</th>
            {columns.map(({ key }) => {
              const amount = row[key]
              return (
                <td key={key} data-column={key}>
                  {amount == null ? '' : money(amount, currency)}
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function PagedReport({ rows, currency, mode }: Pick<Props, 'currency' | 'mode'> & { rows: Row[] }) {
  const [page, setPage] = useState(1)
  const pages = Math.ceil(rows.length / pageSize)
  const start = (page - 1) * pageSize
  // Put the period close beside its label on narrow screens. CSV and print
  // retain the accounting order returned by columnsFor.
  const columns = columnsFor(rows).sort(
    (a, b) => Number(b.key === 'closing') - Number(a.key === 'closing'),
  )
  return (
    <>
      <div
        className="breakdown-scroll"
        role="region"
        aria-label={t(
          'Growth breakdown, scroll horizontally for more columns',
          'Ανάλυση εξέλιξης με οριζόντια κύλιση για περισσότερες στήλες',
        )}
        tabIndex={0}
      >
        <ReportTable
          rows={rows.slice(start, start + pageSize)}
          columns={columns}
          currency={currency}
          mode={mode}
        />
      </div>
      {pages > 1 && (
        <div className="breakdown-pages">
          <span role="status">
            {start + 1}–{Math.min(start + pageSize, rows.length)} {t('of', 'από')} {rows.length}{' '}
            {t('rows', 'γραμμές')}
          </span>
          <div>
            <button
              type="button"
              aria-label={t('Previous page', 'Προηγούμενη σελίδα')}
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <label>
              {t('Page', 'Σελίδα')}
              <select
                aria-label={t('Go to page', 'Μετάβαση στη σελίδα')}
                value={page}
                onChange={(event) => setPage(Number(event.target.value))}
              >
                {Array.from({ length: pages }, (_, i) => (
                  <option key={i}>{i + 1}</option>
                ))}
              </select>
              {t('of', 'από')} {pages}
            </label>
            <button
              type="button"
              aria-label={t('Next page', 'Επόμενη σελίδα')}
              disabled={page === pages}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </>
  )
}

export function Breakdown({ projection, currency, mode, onMode, onExport }: Props) {
  const rows = projection[mode]
  const [open, setOpen] = useState(false)
  const printing = usePrinting()
  const columns = printing ? columnsFor(rows) : []
  return (
    <>
      <div className="breakdown">
        <details onToggle={(event) => setOpen(event.currentTarget.open)}>
          <summary>
            <ChevronDown size={20} aria-hidden="true" />
            {t('Breakdown', 'Ανάλυση')}
          </summary>
          <div className="breakdown-tools">
            <PeriodSwitch mode={mode} onMode={onMode} />
            <span className="scroll-cue">
              <MoveHorizontal size={16} aria-hidden="true" />{' '}
              {t('Scroll for more columns', 'Κύλιση για περισσότερες στήλες')}
            </span>
          </div>
          {open && (
            <PagedReport
              key={`${mode}-${rows.length}`}
              rows={rows}
              currency={currency}
              mode={mode}
            />
          )}
        </details>
        <button
          type="button"
          className="breakdown-export"
          title={t(
            `Export all ${mode} rows in ${currency}`,
            `Εξαγωγή όλων των γραμμών σε ${currency}`,
          )}
          onClick={() => {
            downloadCsv(rows, currency, mode)
            onExport()
          }}
        >
          <Download size={18} aria-hidden="true" />
          {t('Export CSV', 'Εξαγωγή CSV')}
        </button>
      </div>
      {printing && (
        <div className="breakdown-print">
          <h2>
            {mode === 'monthly' ? t('Monthly', 'Μηνιαία') : t('Yearly', 'Ετήσια')}{' '}
            {t('growth breakdown (', 'ανάλυση εξέλιξης (')}
            {currency})
          </h2>
          {Array.from({ length: Math.ceil(rows.length / printGroupSize) }, (_, index) => {
            const start = index * printGroupSize
            const slice = rows.slice(start, start + printGroupSize)
            // Two narrow tables per group fit a portrait page even with fees,
            // purchasing power and a withdrawal shortfall all visible.
            const split = Math.ceil(columns.length / 2)
            return (
              <div key={index}>
                <ReportTable
                  rows={slice}
                  columns={columns.slice(0, split)}
                  currency={currency}
                  mode={mode}
                />
                <ReportTable
                  rows={slice}
                  columns={columns.slice(split)}
                  currency={currency}
                  mode={mode}
                />
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}
