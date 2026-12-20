import { useId, useMemo, useState } from 'react'
import { duration, money, type Currency } from '../format'
import { localeTag, t, type Language } from '../locale'
import './funding.css'

// A pending search or incomplete draft would otherwise collapse the result
// above the active field and scroll the mobile keyboard out of position.
export function holdResultHeight(event: React.FocusEvent<HTMLElement>) {
  const panel = event.currentTarget.previousElementSibling
  if (panel instanceof HTMLElement && panel.querySelector('.p-value')) {
    panel.style.setProperty('--reading-height', panel.getBoundingClientRect().height + 'px')
  }
}

interface ChartProps {
  lines: { label: string; values: number[] }[]
  currency: Currency
  lang: Language
  age?: number
  retirement?: number
}

function geometry(lines: ChartProps['lines']) {
  const end = lines[0].values.length - 1
  const peak = Math.max(0.01, ...lines.flatMap((line) => line.values))
  const magnitude = 10 ** Math.floor(Math.log10(peak / 4))
  const step =
    [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((n) => n * 4 * magnitude >= peak) ?? 10
  const top = 4 * step * magnitude
  const paths = lines.map(({ values }) =>
    values
      .map((n, m) => ((m / (end || 1)) * 1000).toFixed(2) + ',' + ((1 - n / top) * 200).toFixed(2))
      .join(' '),
  )
  return { top, paths, end }
}

export function FundingChart({ lines, currency, lang, age, retirement }: ChartProps) {
  const id = useId()
  const [cursor, move] = useState<number | null>(null)
  const { top, paths, end } = useMemo(() => geometry(lines), [lines])
  const compact = new Intl.NumberFormat(localeTag(lang), {
    notation: 'compact',
    maximumSignificantDigits: 3,
  })
  const month = Math.min(end, cursor ?? retirement ?? end)
  const x = (n: number) => (n / (end || 1)) * 100 + '%'
  const label = age
    ? t('Age') + ' ' + duration(age * 12 + month, lang)
    : month
      ? duration(month, lang)
      : t('Start')
  const colors = ['var(--plan-0)', 'var(--capital)', 'var(--ink)']
  const values = lines.map(({ values }) => money(values[month], currency, lang))
  const seek = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    move(Math.round(end * Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))))
  }
  if (!end) return null
  return (
    <div className="funding-chart">
      <div className="funding-readout">
        <strong>{label}</strong>
        {lines.map(({ label }, i) => (
          <span key={label}>
            <span>
              <i style={{ borderColor: colors[i] }} />
              {label}
            </span>
            <b>{values[i]}</b>
          </span>
        ))}
      </div>
      <div
        className="funding-plot"
        dir="ltr"
        role="slider"
        tabIndex={0}
        aria-label={t('Inspect funding by month')}
        aria-valuemin={0}
        aria-valuemax={end}
        aria-valuenow={month}
        aria-valuetext={[label, ...lines.map((l, i) => l.label + ' ' + values[i])].join(', ')}
        onPointerDown={(e) => {
          e.currentTarget.focus({ preventScroll: true })
          seek(e)
        }}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse' || e.buttons) seek(e)
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') move(null)
        }}
        onPointerCancel={() => move(null)}
        onBlur={() => move(null)}
        onKeyDown={(e) => {
          const keys: Record<string, number> = {
            ArrowUp: month + 1,
            ArrowRight: month + 1,
            ArrowDown: month - 1,
            ArrowLeft: month - 1,
            PageUp: month + 12,
            PageDown: month - 12,
            Home: 0,
            End: end,
          }
          if (e.key === 'Escape') move(null)
          if (Object.hasOwn(keys, e.key)) {
            e.preventDefault()
            move(Math.min(end, Math.max(0, keys[e.key])))
          }
        }}
      >
        <svg
          aria-hidden="true"
          width="100%"
          height="100%"
          viewBox="0 0 1000 200"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id={id} x2="0" y2="1">
              <stop offset="0" stopColor="var(--plan-0)" stopOpacity=".36" />
              <stop offset="1" stopColor="var(--tint)" stopOpacity=".035" />
            </linearGradient>
          </defs>
          {retirement !== undefined && (
            <rect
              x={x(retirement)}
              width={x(end - retirement)}
              height="200"
              fill="var(--capital)"
              opacity=".07"
            />
          )}
          {[0, 1, 2, 3, 4].map((tick) => (
            <line
              key={tick}
              x1={0}
              x2={1000}
              y1={tick * 50}
              y2={tick * 50}
              stroke="var(--grid)"
              strokeDasharray={tick === 4 ? '' : '3 5'}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <polygon points={'0,200 ' + paths[0] + ' 1000,200'} fill={'url(#' + id + ')'} />
          {paths.map((points, i) => (
            <polyline
              key={i}
              points={points}
              fill="none"
              stroke={colors[i]}
              strokeWidth={i ? 2 : 2.8}
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
              strokeDasharray={['', '7 4', '2 4'][i]}
            />
          ))}
          {retirement !== undefined && (
            <line
              x1={x(retirement)}
              x2={x(retirement)}
              y2="200"
              stroke="var(--capital)"
              vectorEffect="non-scaling-stroke"
            />
          )}
          <line
            x1={x(month)}
            x2={x(month)}
            y2="200"
            stroke="var(--muted)"
            strokeDasharray="3 4"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {lines.map(({ label, values }, i) => (
          <i
            key={label}
            style={{
              left: x(month),
              bottom: (100 * values[month]) / top + '%',
              background: colors[i],
            }}
          />
        ))}
        {[0, 1, 2, 3, 4].map((tick) => (
          <span key={tick} style={{ bottom: tick * 25 + '%' }}>
            {tick ? compact.format((tick * top) / 4) : currency + ' 0'}
          </span>
        ))}
        <div className="funding-axis" dir="ltr">
          <span>{age ? t('Age') + ' ' + age.toLocaleString(localeTag(lang)) : t('Start')}</span>
          {age && retirement !== undefined ? (
            retirement / end >= 0.26 &&
            retirement / end <= 0.74 && (
              <span style={{ left: x(retirement) }}>
                {t('Retirement') + ' '}
                {(age + retirement / 12).toLocaleString(localeTag(lang))}
              </span>
            )
          ) : end >= 24 ? (
            <span style={{ left: x(Math.floor(end / 24) * 12) }}>
              {duration(Math.floor(end / 24) * 12, lang)}
            </span>
          ) : null}
          <span>
            {age ? (age + end / 12).toLocaleString(localeTag(lang)) : duration(end, lang)}
          </span>
        </div>
      </div>
    </div>
  )
}
