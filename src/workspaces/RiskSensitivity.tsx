import { useEffect, useId, useState } from 'react'
import {
  axes,
  metrics,
  riskGrid,
  type GridAxis,
  type GridMetric,
  type GridSettings,
  type RiskSettings,
  type RiskSources,
} from '../planning/risk'
import type { Sensitivity } from '../planning/riskGrid'
import { money, percent, percentLabel, duration, minorScale, type Currency } from '../format'
import { t, localeTag } from '../locale'

function axisNames(settings: RiskSettings): Record<GridAxis, string> {
  const phases = settings.source === 'timeline'
  return {
    duration: phases ? t('Phase duration') : t('Investment duration'),
    initial: t('Initial capital'),
    contribution: phases ? t('Phase contribution') : t('Contribution'),
    return: phases ? t('Phase return') : t('Annual return'),
    fee: phases ? t('Phase fee') : t('Annual fee'),
    inflation: phases ? t('Phase inflation') : t('Inflation'),
    returnAfter: t('Retirement return'),
    retirementAge: t('Retirement age'),
    expenses: t('Monthly expenses'),
  }
}

function outcomes(): Record<GridMetric, string> {
  return {
    nominal: t('Final balance'),
    real: t('Purchasing power'),
    earnings: t('Net earnings'),
    required: t('Required capital'),
    funding: t('Funding surplus or shortfall'),
    goal: t('Goal attainment'),
  }
}

function Heatmap({
  data,
  grid,
  currency,
}: {
  data: Sensitivity
  grid: GridSettings
  currency: Currency
}) {
  const [[i, j], select] = useState(data.origin)
  const name = useId()
  const selected = data.cells[i][j]
  const values = data.cells.flatMap((row) => row.flatMap((item) => (item ? [item.value] : [])))
  const low = Math.min(...values),
    high = Math.max(...values)
  const number = new Intl.NumberFormat(localeTag(), { maximumFractionDigits: 2 })
  const tiny = 1 / minorScale(currency)
  const compact = new Intl.NumberFormat(localeTag(), {
    notation: 'compact',
    maximumSignificantDigits: 3,
  })
  const short = (n: number) =>
    Math.abs(n) > 0 && Math.abs(n) < tiny
      ? (n < 0 ? '−' : '') + '<' + tiny.toLocaleString(localeTag())
      : compact.format(n).replace(/[\u00a0\u202f]/g, ' ')
  function axis(a: GridAxis, n: number, small = false) {
    switch (a) {
      case 'duration':
        return small
          ? n % 12 === 0
            ? number.format(n / 12) + t('y')
            : number.format(n) + t('m')
          : duration(n)
      case 'retirementAge':
        return number.format(n)
      case 'initial':
      case 'contribution':
      case 'expenses':
        return small ? short(n) : money(n, currency)
      default:
        return small ? percentLabel(number.format(n)) : percent(n)
    }
  }
  const amount = (n: number, small = false) =>
    grid.metric === 'goal'
      ? n
        ? small
          ? '✓'
          : t('Met')
        : small
          ? '×'
          : t('Missed')
      : small
        ? short(n)
        : money(n, currency)
  const heading = (row: number, col: number) =>
    axis(grid.y, data.y[row]) + ' · ' + axis(grid.x, data.x[col])
  return (
    <>
      <div className="risk-map-wrap">
        <table className="risk-map" aria-label={t('Sensitivity heatmap') + ' · ' + currency}>
          <thead>
            <tr>
              <th scope="col">{currency}</th>
              {data.x.map((value, k) => (
                <th key={k} scope="col" title={axis(grid.x, value)}>
                  <bdi>{axis(grid.x, value, true)}</bdi>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.cells.map((row, r) => (
              <tr key={r}>
                <th scope="row" title={axis(grid.y, data.y[r])}>
                  <bdi>{axis(grid.y, data.y[r], true)}</bdi>
                </th>
                {row.map((cell, c) => {
                  const ratio = cell && high > low ? (cell.value - low) / (high - low) : 0
                  if (!cell)
                    return (
                      <td key={c}>
                        <span title={t('Outside model limits')}>—</span>
                      </td>
                    )
                  return (
                    <td key={c}>
                      <label>
                        <input
                          type="radio"
                          name={name}
                          checked={r === i && c === j}
                          aria-label={heading(r, c) + ' · ' + amount(cell.value)}
                          onChange={() => select([r, c])}
                        />
                        <span
                          style={{
                            background:
                              'color-mix(in srgb, var(--accent) ' +
                              (4 + 33 * ratio) +
                              '%, var(--surface))',
                          }}
                        >
                          <bdi>{amount(cell.value, true)}</bdi>
                        </span>
                      </label>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="risk-difference" aria-live="polite">
        <span>{heading(i, j)}</span>
        <strong>{selected ? amount(selected.value) : t('Outside model limits')}</strong>
      </p>
      {values.length < data.x.length * data.y.length && (
        <p className="p-sub">{t('A dash marks an unavailable result.')}</p>
      )}
    </>
  )
}

function Matrix({ job, grid, currency }: { job: string; grid: GridSettings; currency: Currency }) {
  const [result, display] = useState<Sensitivity | null>()
  useEffect(() => {
    let worker: Worker | undefined
    const timeout = setTimeout(() => {
      try {
        const instance = new Worker(new URL('../planning/riskGrid.worker.ts', import.meta.url), {
          type: 'module',
        })
        worker = instance
        instance.onmessage = (event: MessageEvent<Sensitivity | null>) => {
          display(event.data)
          instance.terminate()
        }
        instance.onerror = () => display(null)
        instance.postMessage(JSON.parse(job))
      } catch {
        display(null)
      }
    }, 50)
    return () => {
      clearTimeout(timeout)
      worker?.terminate()
    }
  }, [job])
  if (result === undefined)
    return (
      <p className="risk-grid-wait" role="status">
        {t('Computing sensitivity…')}
      </p>
    )
  if (!result) return <p className="p-error">{t('Outside model limits')}</p>
  return <Heatmap data={result} grid={grid} currency={currency} />
}

export function SensitivityGrid({
  settings,
  currency,
  change,
  baseJob,
  sources,
}: {
  settings: RiskSettings
  currency: Currency
  change: (patch: Partial<RiskSettings>) => void
  baseJob: string
  sources: RiskSources
}) {
  const source = settings.source ?? 'calculator'
  const grid = riskGrid(settings)
  const names = axisNames(settings),
    labels = outcomes()
  const set = (edit: Partial<GridSettings>) =>
    change({ grids: { ...settings.grids, [source]: { ...grid, ...edit } } })
  const phases = sources.timeline?.phases.length ?? 1
  const job = JSON.stringify({ ...JSON.parse(baseJob), settings })
  return (
    <section className="risk-section">
      <h2>{t('Sensitivity')}</h2>
      <p className="p-sub">{t('Fixed projections. Select a cell for its exact value.')}</p>
      <div className="p-row">
        {(['x', 'y'] as const).map((key) => (
          <label key={key} className="p-field">
            {key === 'x' ? t('Horizontal axis') : t('Vertical axis')}
            <select
              value={grid[key]}
              onChange={(e) => {
                const other = key === 'x' ? 'y' : 'x'
                const value = e.target.value as GridAxis
                set({ [key]: value, [other]: value === grid[other] ? grid[key] : grid[other] })
              }}
            >
              {axes[source].map((v) => (
                <option key={v} value={v}>
                  {names[v]}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <div className={source === 'timeline' ? 'p-row' : undefined}>
        <label className="p-field">
          {t('Outcome')}
          <select
            value={grid.metric}
            onChange={(e) => set({ metric: e.target.value as GridMetric })}
          >
            {metrics[source].map((v) => (
              <option key={v} value={v}>
                {labels[v]}
              </option>
            ))}
          </select>
        </label>
        {source === 'timeline' && (
          <label className="p-field">
            {t('Phase')}
            <select
              value={Math.min(grid.phase, phases - 1)}
              onChange={(e) => set({ phase: Number(e.target.value) })}
            >
              {Array.from({ length: phases }, (_, k) => (
                <option key={k} value={k}>
                  {k + 1}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {grid.metric === 'goal' && (
        <p className="p-sub">{t('Goal attainment is measured at the horizon.')}</p>
      )}
      <Matrix key={job} job={job} grid={grid} currency={currency} />
    </section>
  )
}
