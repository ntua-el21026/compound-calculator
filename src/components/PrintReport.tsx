import type { Report } from '../workspaces/shared'
import { usePrinting } from '../usePrinting'
import { localeTag, t } from '../locale'
import { precise } from '../reports'

function PrintChart({ report }: { report: Report }) {
  const { series, columns } = report
  const rows = report.monthlyRows ?? report.rows
  const time = typeof rows[0]?.[0] === 'string' ? 1 : 0
  const last = Number(rows.at(-1)?.[time])
  if (!series?.length || !last) return null
  const values = series.flatMap((col) => rows.map((row) => Number(row[col])))
  const max = Math.max(0, ...values),
    min = Math.min(0, ...values)
  if (!Number.isFinite(max - min) || max === min) return null
  const y = (v: number) => 10 + (130 * (max - v)) / (max - min)
  const short = new Intl.NumberFormat(localeTag(), {
    notation: 'compact',
    maximumSignificantDigits: 3,
  })
  const colors = ['#006858', '#465d9e', '#9a4a27']
  const dash = ['', '6 3', '2 3']
  return (
    <figure className="print-chart">
      <figcaption>
        {series.map((col, i) => (
          <span key={col}>
            <svg width="26" height="10" aria-hidden="true">
              <path d="M0 5h24" stroke={colors[i]} strokeDasharray={dash[i]} strokeWidth={2} />
            </svg>
            {columns[col]}
          </span>
        ))}
      </figcaption>
      <svg viewBox="0 0 640 168" role="img" aria-label={report.title}>
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <path d={'M0 ' + (10 + 32.5 * i) + 'H536'} stroke="#cedcdd" />
            <text x="544" y={14 + 32.5 * i}>
              {short.format(max - ((max - min) * i) / 4)}
            </text>
          </g>
        ))}
        {series.map((col, i) => (
          <polyline
            key={col}
            fill="none"
            stroke={colors[i]}
            strokeWidth={i ? 1.6 : 2.4}
            strokeDasharray={dash[i]}
            points={rows
              .map((row) => [(536 * Number(row[time])) / last, y(Number(row[col]))].join(','))
              .join(' ')}
          />
        ))}
        <text y="161">{t('Start')}</text>
        <text x="536" y="161" textAnchor="end">
          {columns[time]} {precise(last)}
        </text>
      </svg>
    </figure>
  )
}

function Details({ pairs, group }: { pairs: Report['summary']; group: string }) {
  return (
    <dl className={group}>
      {pairs.map(([label, value], i) => (
        <div key={i}>
          <dt>{label}</dt>
          <dd>{typeof value === 'number' ? precise(value) : value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function PrintReport({ report, currency }: { report: Report; currency: string }) {
  const printing = usePrinting()
  if (!printing) return null
  const { title, summary, assumptions, columns, rows } = report
  // Keep the period key in every band. Native thead repetition lets pages
  // fill naturally, including on Letter paper and with translated headers.
  const numbers = new Intl.NumberFormat(localeTag(), {
    maximumFractionDigits: 6,
    signDisplay: 'negative',
  })
  const format = (cell: number | string) =>
    typeof cell === 'string'
      ? cell
      : cell !== 0 && Math.abs(cell) < 1e-6
        ? precise(cell)
        : numbers.format(cell)
  const longest = Math.max(
    0,
    ...rows.map((row) =>
      Math.max(...row.map((cell) => (typeof cell === 'number' ? format(cell).length : 0))),
    ),
  )
  const capacity = longest > 17 ? 4 : longest > 14 ? 5 : 7
  const bands = Math.max(1, Math.ceil((columns.length - 1) / (capacity - 1)))
  const count = Math.ceil((columns.length - 1) / bands)
  const indexes = columns.map((_, i) => i)
  return (
    <section className="print-model" data-summary={!rows.length || undefined}>
      <div className="report-heading">
        <h2>
          {title} · {currency}
        </h2>
        <p className="report-date">
          {new Date().toLocaleDateString(localeTag(), { dateStyle: 'long' })}
        </p>
        <p className="report-note">
          Michail Athanasios Peppas · {t('Illustrative projections based on your assumptions.')}
        </p>
      </div>
      <Details pairs={summary} group="report-results" />
      <PrintChart report={report} />
      {assumptions?.length ? (
        <section>
          <h3>{t('Assumptions')}</h3>
          <Details pairs={assumptions} group="report-inputs" />
        </section>
      ) : null}
      {rows.length > 0 && (
        <section>
          <h3>
            {t('Projection details')} · {currency}
          </h3>
          {Array.from({ length: bands }, (_, i) => {
            const group = [0, ...indexes.slice(1 + i * count, 1 + (i + 1) * count)]
            return (
              <table key={i}>
                <thead>
                  <tr>
                    {group.map((j) => (
                      <th key={j} scope="col">
                        {columns[j]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, k) => (
                    <tr key={k}>
                      {group.map((j) => (
                        <td key={j} data-index={j}>
                          {format(row[j])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          })}
        </section>
      )}
    </section>
  )
}
