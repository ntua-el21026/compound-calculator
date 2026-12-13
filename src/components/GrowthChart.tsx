import { useId, useMemo, useRef, useState, useEffect } from 'react'
import { chartData, xLabels } from '../chart'
import { money, duration, symbol, type Mode, type Currency } from '../format'
import type { Projection } from '../finance'
import { PeriodSwitch } from './Controls'
import { usePrinting } from '../usePrinting'
import '../chart.css'

interface Props {
  projections: Projection[]
  active: number
  currency: Currency
  mode: Mode
  onMode: (mode: Mode) => void
}

export function GrowthChart({ projections, active, currency, mode, onMode }: Props) {
  const id = useId()
  const ref = useRef<HTMLDivElement>(null)
  const [size, resize] = useState({ width: 640, height: 260 })
  const [cursor, move] = useState<number | null>(null)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width && height) resize({ width, height })
    })
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  const data = useMemo(() => chartData(projections, active, mode), [projections, active, mode])
  const { lines, months, ticks, fill } = data
  const printing = usePrinting()
  const { width, height } = printing ? { width: 600, height: 210 } : size
  const end = months[months.length - 1]
  const bottom = ticks[0],
    top = ticks[ticks.length - 1]
  const x = (month: number) => (end ? (month / end) * width : 0)
  const y = (value: number) => ((top - value) / (top - bottom)) * height
  const paths = useMemo(
    () =>
      data.lines.map((line) =>
        line.points
          .map(
            (p) =>
              (end ? (p.month / end) * width : 0).toFixed(2) +
              ',' +
              (((top - p.value) / (top - bottom)) * height).toFixed(2),
          )
          .join(' '),
      ),
    [data, end, top, bottom, width, height],
  )
  const compact = new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumSignificantDigits: 4,
  })
  const currencyMark = symbol(currency)
  const pos = cursor === null ? months.length - 1 : Math.min(cursor, months.length - 1)
  const month = months[pos]
  const hover = lines.flatMap((line) => {
    const point = line.points.find((p) => p.month === month)
    return point ? [{ ...line, value: point.value }] : []
  })
  const detail = projections.length === 1 ? projections[active][mode][pos] : null
  const text = month === 0 ? 'Start' : duration(month)
  const pointText = hover.map((p) => p.label + ' ' + money(p.value, currency))
  if (detail) pointText.push('Net earnings ' + money(detail.earnings, currency))
  const narrow = width < 420
  function seek(clientX: number) {
    const bounds = ref.current!.getBoundingClientRect()
    const time = ((clientX - bounds.left) / bounds.width) * end
    let i = months.findIndex((m) => m >= time)
    if (i === -1) i = months.length - 1
    else if (i && time - months[i - 1] < months[i] - time) i--
    move(i)
  }
  return (
    <section className="growth" aria-label="Growth chart">
      <div className="row">
        <h2>Portfolio growth</h2>
        <PeriodSwitch mode={mode} onMode={onMode} />
      </div>
      <div className="chart" style={{ marginLeft: currencyMark.length > 1 ? 78 : 54 }}>
        <div
          className="plot"
          ref={ref}
          role="slider"
          aria-label="Inspect portfolio by period"
          tabIndex={0}
          aria-valuemin={0}
          aria-valuemax={months.length - 1}
          aria-valuenow={pos}
          aria-valuetext={[text, ...pointText].join(', ')}
          onPointerDown={(e) => seek(e.clientX)}
          onPointerMove={(e) => seek(e.clientX)}
          onPointerLeave={(e) => {
            if (e.pointerType !== 'touch') move(null)
          }}
          onFocus={(e) => {
            if (e.currentTarget.matches(':focus-visible')) move(pos)
          }}
          onBlur={() => move(null)}
          onKeyDown={(e) => {
            const next: Record<string, number> = {
              ArrowRight: pos + 1,
              ArrowUp: pos + 1,
              ArrowLeft: pos - 1,
              ArrowDown: pos - 1,
              Home: 0,
              End: months.length - 1,
            }
            if (e.key === 'Escape') move(null)
            if (Object.hasOwn(next, e.key)) {
              e.preventDefault()
              move(Math.min(months.length - 1, Math.max(0, next[e.key])))
            }
          }}
        >
          <svg
            data-testid="growth-chart"
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
            width="100%"
            height="100%"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={id} x1="0%" x2="0%" y1="0%" y2="100%">
                <stop offset="0%" stopColor="var(--bar-mid)" stopOpacity=".32" />
                <stop offset="100%" stopColor="var(--bar-mid)" stopOpacity=".04" />
              </linearGradient>
            </defs>
            {ticks.map((t) => (
              <g key={t}>
                <line
                  x1={0}
                  x2={width}
                  y1={y(t)}
                  y2={y(t)}
                  stroke={t === 0 ? 'var(--axis)' : 'var(--grid)'}
                  strokeDasharray={t === 0 ? '' : '4 4'}
                />
                <text x="-12" y={y(t)} textAnchor="end" dy=".35em">
                  {t < 0 ? '−' : ''}
                  {currencyMark}
                  {compact.format(Math.abs(t)).replace('K', 'k')}
                </text>
              </g>
            ))}
            {xLabels(end, narrow).map((t) => {
              const last = t === end
              const label = !end
                ? 'Start'
                : end < 24
                  ? t + (last ? ' mo' : '')
                  : t % 12 === 0
                    ? t / 12 + (last ? ' yrs' : '')
                    : (t < 12 ? '' : Math.floor(t / 12) + 'y ') + (t % 12) + 'm'
              return (
                <text key={t} x={x(t)} y={height + 25} textAnchor={last && end ? 'end' : 'middle'}>
                  {label}
                </text>
              )
            })}
            {fill && (
              <polygon points={`0,${height} ${paths[0]} ${width},${height}`} fill={`url(#${id})`} />
            )}
            {lines.map((l, i) => {
              const last = l.points[l.points.length - 1]
              return (
                <g key={l.label}>
                  <polyline
                    stroke={l.color}
                    strokeWidth={i === active ? 3.5 : 2.5}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    strokeDasharray={l.dash}
                    points={paths[i]}
                    fill="none"
                  />
                  {(i === active || projections.length > 1) && (
                    <circle
                      cx={x(last.month)}
                      cy={y(last.value)}
                      r="6"
                      fill={l.color}
                      stroke="var(--surface)"
                      strokeWidth="3"
                    />
                  )}
                </g>
              )
            })}
            {!printing && cursor !== null && (
              <g>
                <line
                  x1={x(month)}
                  x2={x(month)}
                  y1="0"
                  y2={height}
                  stroke="var(--muted)"
                  strokeDasharray="3 3"
                />
                {hover.map((l) => (
                  <circle
                    key={l.label}
                    cx={x(month)}
                    cy={y(l.value)}
                    r="5"
                    stroke="var(--surface)"
                    strokeWidth="2"
                    fill={l.color}
                  />
                ))}
              </g>
            )}
          </svg>
          {!printing && cursor !== null && (
            <div
              className="readout"
              aria-hidden="true"
              style={
                narrow
                  ? {}
                  : x(month) > width / 2
                    ? { right: width - x(month) + 14 }
                    : { left: x(month) + 14 }
              }
            >
              <strong>{text}</strong>
              {hover.map((l) => (
                <div key={l.label}>
                  {l.label} <b>{money(l.value, currency)}</b>
                </div>
              ))}
              {detail && (
                <div>
                  Net earnings <b>{money(detail.earnings, currency)}</b>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="legend">
        {lines.map((line) => (
          <span key={line.label}>
            <svg width="26" height="10" aria-hidden="true">
              <line
                x1="2"
                x2="26"
                y1="5"
                y2="5"
                strokeWidth="3"
                stroke={line.color}
                strokeLinecap="round"
                strokeDasharray={line.dash}
              />
            </svg>
            {line.label}
          </span>
        ))}
      </div>
    </section>
  )
}
