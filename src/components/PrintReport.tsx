import type { Report } from '../workspaces/shared'
import { usePrinting } from '../usePrinting'
import { t } from '../locale'

function PrintChart({ report }: { report: Report }) {
  const { series, rows, columns } = report
  const last = Number(rows.at(-1)?.[0])
  if (!series || !last) return null
  const max = Math.max(...series.flatMap((col) => rows.map((row) => Number(row[col]))))
  if (!max || !Number.isFinite(max)) return null
  const short = new Intl.NumberFormat(t('en-US', 'el-GR'), {
    notation: 'compact',
    maximumSignificantDigits: 3,
  })
  const colors = ['#006858', '#465d9e', '#9a4a27']
  const dash = ['', '6 3', '2 3']
  return (
    <figure className="print-chart">
      <svg viewBox="0 0 640 191" role="img" aria-label={report.title}>
        {series.map((col, i) => (
          <g key={col} transform={'translate(' + i * 211 + ' 11)'}>
            <path d="M0 0h24" stroke={colors[i]} strokeDasharray={dash[i]} strokeWidth={2} />
            <text x="30" y="4">
              {columns[col]}
            </text>
          </g>
        ))}
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <path d={'M0 ' + (30 + 33 * i) + 'H554'} stroke="#cedcdd" />
            <text x="562" y={34 + 33 * i}>
              {short.format(max * (1 - i / 4))}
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
              .map((row) =>
                [554 * (Number(row[0]) / last), 162 - 132 * (Number(row[col]) / max)].join(','),
              )
              .join(' ')}
          />
        ))}
        <text y="183">{t('Start', 'Αρχή')}</text>
        <text x="554" y="183" textAnchor="end">
          {columns[0]} {last}
        </text>
      </svg>
    </figure>
  )
}

export function PrintReport({
  report,
  currency,
  includeRows,
}: {
  report: Report
  currency: string
  includeRows: boolean
}) {
  const printing = usePrinting()
  if (!printing) return null
  const { title, summary, columns, rows } = report
  const groups =
    columns.length > 8 ? [columns.slice(0, 7), [columns[0], ...columns.slice(7)]] : [columns]
  const size = groups.length > 1 ? 11 : 14
  const format = (cell: string | number) =>
    typeof cell === 'string'
      ? cell
      : cell.toLocaleString(t('en-US', 'el-GR'), { maximumFractionDigits: 4 })
  return (
    <section className="print-model">
      <p className="report-date">
        {new Date().toLocaleDateString(t('en-US', 'el-GR'), { dateStyle: 'long' })}
      </p>
      <h2>
        {title} · {currency}
      </h2>
      <dl>
        {summary.map(([key, value], i) => (
          <div key={i}>
            <dt>{key}</dt>
            <dd>{format(value)}</dd>
          </div>
        ))}
      </dl>
      <PrintChart report={report} />
      {includeRows &&
        Array.from({ length: Math.ceil(rows.length / size) }, (_, start) => (
          <div key={start}>
            {start === 0 && (
              <h3>
                {t('Projection details', 'Αναλυτική προβολή')} · {currency}
              </h3>
            )}
            {groups.map((group, k) => (
              <table key={k}>
                <thead>
                  <tr>
                    {group.map((col, i) => (
                      <th key={i}>{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(start * size, start * size + size).map((row, i) => (
                    <tr key={i}>
                      {group.map((_, j) => (
                        <td key={j}>{format(row[k && j ? j + 6 : j])}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}
          </div>
        ))}
    </section>
  )
}
