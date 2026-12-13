import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { ChevronDown, ChevronLeft, ChevronRight, Download } from 'lucide-react'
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
}

const pageSize = 12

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
    <table aria-label={`${mode === 'monthly' ? 'Monthly' : 'Yearly'} growth in ${currency}`}>
      <thead>
        <tr>
          <th scope="col">Period</th>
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
  return (
    <>
      <div
        className="breakdown-scroll"
        role="region"
        aria-label="Growth breakdown, scroll horizontally for more columns"
        tabIndex={0}
      >
        <ReportTable
          rows={rows.slice(start, start + pageSize)}
          columns={columnsFor(rows)}
          currency={currency}
          mode={mode}
        />
      </div>
      {pages > 1 && (
        <div className="breakdown-pages">
          <span role="status">
            {start + 1}–{Math.min(start + pageSize, rows.length)} of {rows.length} rows
          </span>
          <div>
            <button
              type="button"
              className="outline"
              aria-label="Previous page"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <label>
              Page
              <select
                aria-label="Go to page"
                value={page}
                onChange={(event) => setPage(Number(event.target.value))}
              >
                {Array.from({ length: pages }, (_, i) => (
                  <option key={i}>{i + 1}</option>
                ))}
              </select>
              of {pages}
            </label>
            <button
              type="button"
              className="outline"
              aria-label="Next page"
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

export function Breakdown({ projection, currency, mode, onMode }: Props) {
  const rows = projection[mode]
  const [open, setOpen] = useState(false)
  const [printing, setPrinting] = useState(false)
  useEffect(() => {
    // Print every row even if the native disclosure is closed. Keep large
    // schedules out of the DOM during interactive edits and preserve page state.
    function beforePrint() {
      flushSync(() => setPrinting(true))
    }
    function afterPrint() {
      setPrinting(false)
    }
    window.addEventListener('beforeprint', beforePrint)
    window.addEventListener('afterprint', afterPrint)
    return () => {
      window.removeEventListener('beforeprint', beforePrint)
      window.removeEventListener('afterprint', afterPrint)
    }
  }, [])

  const columns = columnsFor(rows)
  return (
    <>
      <details className="breakdown" onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary>
          <ChevronDown size={18} aria-hidden="true" />
          Growth breakdown
        </summary>
        <div className="breakdown-tools">
          <PeriodSwitch mode={mode} onMode={onMode} />
          <button
            type="button"
            className="outline"
            onClick={() => downloadCsv(rows, currency, mode)}
          >
            <Download size={16} aria-hidden="true" />
            Export CSV
          </button>
        </div>
        {open && (
          <PagedReport key={`${mode}-${rows.length}`} rows={rows} currency={currency} mode={mode} />
        )}
      </details>
      {printing && (
        <div className="breakdown-print">
          <h2>
            {mode === 'monthly' ? 'Monthly' : 'Yearly'} growth breakdown ({currency})
          </h2>
          {Array.from({ length: Math.ceil(rows.length / pageSize) }, (_, index) => {
            const start = index * pageSize
            const slice = rows.slice(start, start + pageSize)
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
