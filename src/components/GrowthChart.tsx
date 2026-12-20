import { t } from '../locale'
import { memo, useEffect, useId, useMemo, useRef, useState } from 'react'
import { barLayout, chartData, inspectionLabel, nearestPeriod, timeTicks } from '../chart'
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
  goal?: number | null
}

type Data = ReturnType<typeof chartData>
interface Size {
  width: number
  height: number
}
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumSignificantDigits: 4 })

function geometry(data: Data, size: Size, asBars: boolean, mode: Mode, currency: Currency) {
  const { width, height } = size
  const { ticks, months } = data
  const end = months[months.length - 1]
  const bottom = ticks[0],
    top = ticks[ticks.length - 1]
  const layout = asBars ? barLayout(data, mode, width) : null
  const inset = layout?.inset ?? 0
  const span = width - 2 * inset
  const x = (month: number) => inset + (end ? (month / end) * span : 0)
  const y = (value: number) => ((top - value) / (top - bottom)) * height
  const mark = symbol(currency)
  const grid = ticks.map((t) => ({
    t,
    label: (t < 0 ? '−' : '') + mark + compact.format(Math.abs(t)).replace('K', 'k'),
  }))
  // Reserve the same axis column as rates cross thousands and millions.
  const gutter = 16 + Math.max(5 + mark.length, ...grid.map((t) => t.label.length)) * 9
  const labels = timeTicks(end, mode, span)
  return { width, height, end, layout, x, y, grid, gutter, labels, mode }
}

type Geometry = ReturnType<typeof geometry>

function Bars({ data, chart }: { data: Data; chart: Geometry }) {
  const { layout, x, y } = chart
  if (!layout) return null
  return data.lines.slice(0, data.balances).map((line, i) => {
    const path = layout.bars
      .map(({ index, size }) => {
        const point = line.points[index]
        if (!point) return ''
        const slot = size / layout.groups
        const gap = data.fill ? 0 : Math.min(1, slot * 0.18)
        const w = slot - gap
        const left = x(point.month) - size / 2 + (data.fill ? 0 : i * slot + gap / 2)
        const base = data.fill && i === 0 ? data.lines[1].points[index].value : 0
        return `M${left.toFixed(2)},${y(base).toFixed(2)}V${y(point.value).toFixed(2)}h${w.toFixed(2)}V${y(base).toFixed(2)}Z`
      })
      .join('')
    return (
      <path
        key={line.label}
        d={path}
        stroke={data.fill && i === 1 ? line.color : 'none'}
        strokeWidth=".8"
        fill={data.fill && i === 1 ? 'var(--invested-fill)' : line.color}
      />
    )
  })
}

// Keep the paths, fills and axes independent of the inspection cursor.
const Drawing = memo(function Drawing({
  data,
  chart,
  active,
}: {
  data: Data
  chart: Geometry
  active: number
}) {
  const id = useId()
  const { width, height, x, y, grid, labels, layout, end } = chart
  const { lines, fill, balances } = data
  // Use real monthly observations for the finer scale. Skip closely
  // spaced ticks and leave the labelled marks at full height.
  const stride = Math.max(1, Math.ceil((8 * end) / (width || 1)))
  const paths = lines.map((line) =>
    line.points.map((p) => x(p.month).toFixed(2) + ',' + y(p.value).toFixed(2)),
  )
  return (
    <>
      <defs>
        <linearGradient id={id + '-ink'} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--plan-0)" stopOpacity=".62" />
          <stop offset=".55" stopColor="var(--tint)" stopOpacity=".44" />
          <stop offset="1" stopColor="var(--tint)" stopOpacity=".08" />
        </linearGradient>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--capital)" stopOpacity=".41" />
          <stop offset="1" stopColor="var(--capital)" stopOpacity=".07" />
        </linearGradient>
      </defs>
      {grid.map(({ t, label }) => (
        <g key={t}>
          <line
            x1="0"
            x2={width}
            y1={y(t)}
            y2={y(t)}
            strokeDasharray={t === 0 ? undefined : '3 5'}
            shapeRendering="crispEdges"
            stroke={t === 0 ? 'var(--axis)' : 'var(--grid)'}
          />
          <text x={width + 12} y={y(t)} dy=".35em">
            {label}
          </text>
        </g>
      ))}
      <g key={chart.mode} className="time-axis">
        {chart.mode === 'monthly' &&
          data.months.map((t) =>
            t % stride === 0 && !labels.some((mark) => mark.month === t) ? (
              <line
                key={'m' + t}
                x1={x(t)}
                x2={x(t)}
                y1={height}
                y2={height + 3}
                stroke="var(--axis)"
                opacity=".68"
              />
            ) : null,
          )}
        {labels.map(({ month: t, text }) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={height} y2={height + 6} stroke="var(--axis)" />
            <text x={x(t)} y={height + 24} textAnchor={!t ? 'start' : t === end ? 'end' : 'middle'}>
              {text}
            </text>
          </g>
        ))}
      </g>
      {layout ? (
        <Bars data={data} chart={chart} />
      ) : fill && end > 0 ? (
        <>
          <polygon
            points={`0,${height} ${paths[1].join(' ')} ${width},${height}`}
            fill={`url(#${id})`}
          />
          <polygon
            points={paths[0].join(' ') + ' ' + paths[1].toReversed().join(' ')}
            fill={`url(#${id}-ink)`}
          />
        </>
      ) : null}
      {lines.map((l, i) => {
        if (layout && i < balances) return null
        const last = l.points[l.points.length - 1]
        return (
          <g key={l.label}>
            <polyline
              stroke={l.color}
              strokeWidth={i === active ? 2.7 : 1.7}
              strokeLinejoin="round"
              strokeLinecap="round"
              strokeDasharray={l.dash}
              points={paths[i].join(' ')}
              fill="none"
            />
            {(i === active || (!fill && i < balances) || l.points.length === 1) && (
              <circle
                cx={x(last.month)}
                cy={y(last.value)}
                r={i === active ? 5.5 : 3.5}
                fill={l.color}
                stroke="var(--surface)"
                strokeWidth="1.7"
              />
            )}
          </g>
        )
      })}
    </>
  )
})

function ChartControls({
  mode,
  onMode,
  asBars,
  setBars,
}: Pick<Props, 'mode' | 'onMode'> & { asBars: boolean; setBars: (bars: boolean) => void }) {
  return (
    <div className="chart-toolbar">
      <h2>{t('Portfolio growth', 'Εξέλιξη χαρτοφυλακίου')}</h2>
      <PeriodSwitch mode={mode} onMode={onMode} />
      <div role="group" aria-label={t('Chart style', 'Τύπος γραφήματος')} className="chart-shape">
        <button
          type="button"
          aria-label={t('Area chart', 'Γράφημα περιοχής')}
          aria-pressed={!asBars}
          title={t('Area chart', 'Γράφημα περιοχής')}
          onClick={() => setBars(false)}
        >
          <svg
            width="21"
            height="21"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M2 19 10 10 15 15 22 6" />
          </svg>
        </button>
        <button
          type="button"
          aria-label={t('Bar chart', 'Ραβδόγραμμα')}
          aria-pressed={asBars}
          title={t('Bar chart', 'Ραβδόγραμμα')}
          onClick={() => setBars(true)}
        >
          <svg
            width="21"
            height="21"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="4.25"
            aria-hidden="true"
          >
            <path d="M5 21V14 M12 21V9 M19 21V3" />
          </svg>
        </button>
      </div>
    </div>
  )
}

function Legend({ data, chart }: { data: Data; chart: Geometry }) {
  const { lines, fill, balances } = data
  const { layout } = chart
  const sampled = layout?.interval
  return (
    <div className="legend">
      {lines.map((line, i) => {
        const bar = layout && i < balances
        const label = bar && fill && i === 0 ? t('Net earnings', 'Καθαρά κέρδη') : line.label
        return (
          <span key={line.label}>
            <svg width="22" height="12" aria-hidden="true">
              {bar ? (
                <rect
                  x="5"
                  width="12"
                  height="12"
                  rx="2"
                  fill={fill && i === 1 ? 'var(--invested-fill)' : line.color}
                  stroke={fill && i === 1 ? line.color : 'none'}
                />
              ) : (
                <line
                  x1="1"
                  x2="21"
                  y1="6"
                  y2="6"
                  strokeWidth="2"
                  stroke={line.color}
                  strokeLinecap="round"
                  strokeDasharray={line.dash}
                />
              )}
            </svg>
            {label}
          </span>
        )
      })}
      {sampled ? (
        <span>
          {t('Bars every', 'Στήλες ανά')}{' '}
          {chart.mode === 'monthly' ? sampled + t(' months', ' μήνες') : duration(sampled)}{' '}
          {t('plus endpoints', 'και στα άκρα')}
        </span>
      ) : null}
    </div>
  )
}

export function GrowthChart({ projections, active, currency, mode, onMode, goal = null }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const help = useId()
  const [size, resize] = useState({ width: 640, height: 260 })
  const [cursor, move] = useState<number | null>(null)
  const [asBars, setBars] = useState(false)
  const printing = usePrinting()
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width && height) resize({ width: Math.round(width), height: Math.round(height) })
    })
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  const data = useMemo(
    () => chartData(projections, active, mode, goal),
    [projections, active, mode, goal],
  )
  const chart = useMemo(
    () => geometry(data, printing ? { width: 600, height: 210 } : size, asBars, mode, currency),
    [data, size, printing, asBars, mode, currency],
  )
  const { months, lines } = data
  const { width, height, x, y, end, gutter } = chart
  const pos = cursor === null ? months.length - 1 : Math.min(cursor, months.length - 1)
  const month = months[pos]
  const hover = lines.flatMap((line) => {
    const point = line.points[pos]
    return point ? [{ ...line, value: point.value }] : []
  })
  const detail = projections.length === 1 ? projections[active][mode][pos] : null
  const text = inspectionLabel(month, mode)
  const pointText = hover.map((p) => p.label + ' ' + money(p.value, currency))
  if (detail) pointText.push(t('Net earnings ', 'Καθαρά κέρδη ') + money(detail.earnings, currency))

  function seek(clientX: number) {
    const bounds = ref.current!.getBoundingClientRect()
    const offset = ((clientX - bounds.left) / bounds.width) * width
    const time = ((offset - x(0)) / (x(end) - x(0) || 1)) * end
    move(nearestPeriod(months, time))
  }

  return (
    <section className="growth" aria-label={t('Growth chart', 'Γράφημα εξέλιξης')}>
      <ChartControls mode={mode} onMode={onMode} asBars={asBars} setBars={setBars} />
      <p id={help} className="chart-hidden">
        {t(
          'Use the arrow keys to inspect each period. Home and End jump to the first and last values. Escape clears the selection. The growth breakdown provides the full table.',
          'Χρησιμοποιήστε τα βέλη για κάθε περίοδο και τα πλήκτρα Home και End για την πρώτη και την τελευταία. Το Escape ακυρώνει την επιλογή. Ο πλήρης πίνακας βρίσκεται στην ανάλυση.',
        )}
      </p>
      <div className="chart" style={{ marginRight: gutter }}>
        <div
          className="plot"
          ref={ref}
          role="slider"
          aria-label={t('Inspect portfolio by period', 'Εξέταση χαρτοφυλακίου ανά περίοδο')}
          aria-describedby={help}
          tabIndex={0}
          aria-valuemin={0}
          aria-valuemax={months.length - 1}
          aria-valuenow={pos}
          aria-valuetext={[text, ...pointText].join(', ')}
          onPointerDown={(e) => {
            e.currentTarget.focus({ preventScroll: true })
            seek(e.clientX)
          }}
          onPointerMove={(e) => seek(e.clientX)}
          onPointerCancel={() => move(null)}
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
              PageUp: pos + 10,
              PageDown: pos - 10,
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
            <Drawing data={data} chart={chart} active={active} />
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
                width < 570
                  ? {
                      left: 0,
                      maxWidth: width + gutter,
                      ...(y(hover[0].value) < height / 2 ? { bottom: 0 } : { top: 0 }),
                    }
                  : x(month) > width / 2
                    ? { top: 0, right: width - x(month) + 14 }
                    : { top: 0, left: x(month) + 14 }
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
                  {t('Net earnings', 'Καθαρά κέρδη')} <b>{money(detail.earnings, currency)}</b>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      <Legend data={data} chart={chart} />
    </section>
  )
}
