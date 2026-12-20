import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { xLabels } from '../chart'
import { money, type Currency } from '../format'
import type { Language } from '../locale'
import type { TimelineResult } from '../planning/timeline'

export const phaseLabel = (index: number, lang: Language) =>
  (lang === 'el' ? 'Φάση ' : 'Phase ') + (index + 1)
function geometry(data: TimelineResult, width: number, lang: Language) {
  const { rows, final, periods } = data
  const compact = new Intl.NumberFormat(lang === 'el' ? 'el-GR' : 'en-US', {
    notation: 'compact',
    maximumSignificantDigits: 3,
  })
  const maximum = Math.max(0.01, ...rows.map((r) => Math.max(r.real, r.closing)))
  const magnitude = 10 ** Math.floor(Math.log10(maximum / 4))
  const step = Math.ceil(maximum / (4 * magnitude)) * magnitude
  const ticks = Array.from({ length: 5 }, (_, i) => ({
    value: i * step,
    label: compact.format(i * step),
  }))
  const gutter = 14 + Math.max(...ticks.map((tick) => tick.label.length)) * 7.5
  const left = 7
  const right = Math.max(left + 60, width - gutter)
  const span = right - left
  const top = 43,
    bottom = width < 430 ? 207 : 259
  const x = (month: number) => left + (month / final.month) * span
  const y = (value: number) => bottom - (value / (4 * step)) * (bottom - top)
  const coord = (m: number, v: number) => x(m).toFixed(2) + ',' + y(v).toFixed(2)
  const line = (k: 'real' | 'closing') => rows.map((r) => coord(r.month, r[k])).join(' ')
  const times = xLabels(final.month, span < 370).filter(
    (m) => !m || m === final.month || (x(m) - left > 52 && right - x(m) > 52 && span > 180),
  )
  return {
    left,
    right,
    span,
    top,
    bottom,
    x,
    y,
    ticks,
    times,
    peak: Math.max(maximum, ...rows.map((r) => Math.max(r.deposits, r.withdrawals))),
    nominal: line('closing'),
    real: line('real'),
    blocks: periods.map(({ start, end }) => ({ x: x(start), width: x(end) - x(start) })),
    events: rows.filter((r) => r.oneDeposit || r.oneWithdrawal),
  }
}

export function TimelineChart({
  data,
  lang,
  currency,
  active,
}: {
  lang: Language
  currency: Currency
  data: TimelineResult
  active: number
}) {
  const t = (en: string, el: string) => (lang === 'el' ? el : en)
  const id = useId()
  const ref = useRef<HTMLDivElement>(null)
  const [width, resize] = useState(640)
  const [cursor, move] = useState<number | null>(null)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width) resize(Math.round(entry.contentRect.width))
    })
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  const chart = useMemo(() => geometry(data, width, lang), [data, width, lang])
  const { x, y, left, right, top, bottom, events } = chart
  const { rows, final } = data
  const month = Math.min(cursor ?? final.month, final.month)
  const row = rows[month]
  const cash = (n: number) => money(n, currency, lang)
  const when = phaseLabel(row.phase - 1, lang) + ' · ' + t('Month ', 'Μήνας ') + month
  const detail = [
    [t('Balance', 'Υπόλοιπο'), cash(row.closing)],
    [t('Purchasing power', 'Αγοραστική δύναμη'), cash(row.real)],
    [t('Deposited', 'Καταθέσεις'), cash(row.deposits)],
    [t('Withdrawn', 'Αναλήψεις'), cash(row.withdrawals)],
  ]
  const incidents = [
    row.oneDeposit && t('One-time deposit ', 'Έκτακτη κατάθεση ') + cash(row.oneDeposit),
    row.oneWithdrawal && t('One-time request ', 'Έκτακτη ανάληψη ') + cash(row.oneWithdrawal),
    row.shortfall && t('Shortfall ', 'Έλλειμμα ') + cash(row.shortfall),
  ].filter(Boolean)
  const jump = (direction: 1 | -1) => {
    const target =
      direction === 1
        ? (events.find((r) => r.month > month) ?? events[0])
        : (events.findLast((r) => r.month < month) ?? events.at(-1)!)
    move(target.month)
    ref.current?.focus({ preventScroll: true })
  }
  function seek({ clientX, clientY }: { clientX: number; clientY: number }) {
    const bounds = ref.current!.getBoundingClientRect()
    const offset = ((clientX - bounds.left) * width) / bounds.width
    const raw = Math.max(0, Math.min(final.month, ((offset - left) * final.month) / chart.span))
    // On a narrow chart several months can share a pixel. A tap near a
    // diamond selects the nearest marked close, even at the 100-year limit.
    let nearest = Math.round(raw)
    let distance = 10
    for (const event of events) {
      const d = Math.hypot(x(event.month) - offset, y(event.closing) - (clientY - bounds.top))
      if (d < distance) {
        nearest = event.month
        distance = d
      }
    }
    move(nearest)
  }
  function time(m: number) {
    if (!m) return '0'
    return m % 12 === 0 ? m / 12 + t('y', ' έτ.') : m + t('m', ' μήν.')
  }
  return (
    <section className="tl-trajectory" aria-label={t('Balance by phase', 'Υπόλοιπο ανά φάση')}>
      <div className="tl-legend">
        <span>
          {t('Balance', 'Υπόλοιπο')} · {currency}
        </span>
        <span>{t('Purchasing power', 'Αγοραστική δύναμη')}</span>
        {events.length > 0 && <span>{t('One-time flows', 'Έκτακτες ροές')}</span>}
      </div>
      <div
        ref={ref}
        className="tl-plot"
        role="slider"
        tabIndex={0}
        aria-label={t('Inspect timeline by month', 'Εξέταση ανά μήνα')}
        aria-valuemin={0}
        aria-valuemax={final.month}
        aria-valuenow={month}
        aria-valuetext={[when, ...detail.map((pair) => pair.join(' ')), ...incidents].join(', ')}
        onPointerDown={(e) => {
          e.currentTarget.focus({ preventScroll: true })
          seek(e)
        }}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse' || e.buttons) seek(e)
        }}
        onKeyDown={(e) => {
          const keys: Record<string, number> = {
            ArrowRight: month + 1,
            ArrowLeft: month - 1,
            ArrowUp: month + 1,
            ArrowDown: month - 1,
            PageUp: month + 12,
            PageDown: month - 12,
            Home: 0,
            End: final.month,
          }
          if (e.key === 'Escape') move(null)
          if (Object.hasOwn(keys, e.key)) {
            e.preventDefault()
            move(Math.max(0, Math.min(final.month, keys[e.key])))
          }
        }}
      >
        <svg
          width="100%"
          height={bottom + 34}
          viewBox={`0 0 ${width} ${bottom + 34}`}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--plan-0)" stopOpacity=".33" />
              <stop offset="1" stopColor="var(--tint)" stopOpacity=".04" />
            </linearGradient>
          </defs>
          {chart.blocks.map((block, i) => (
            <g key={i}>
              <line
                x1={block.x}
                x2={Math.max(block.x, block.x + block.width - 2)}
                y1="24"
                y2="24"
                strokeWidth="3"
                stroke={active === i ? 'var(--accent)' : 'var(--border)'}
              />
              {i > 0 && (
                <line
                  x1={block.x}
                  x2={block.x}
                  y1="24"
                  y2={bottom}
                  stroke="var(--muted)"
                  strokeDasharray="4 4"
                />
              )}
              {block.width > 22 && (
                <text
                  x={block.x + block.width / 2}
                  y="14"
                  textAnchor="middle"
                  fontWeight={i === active ? 700 : 500}
                >
                  {block.width > 55 ? phaseLabel(i, lang) : i + 1}
                </text>
              )}
            </g>
          ))}
          {chart.ticks.map((tick) => (
            <g key={tick.value}>
              <line
                x1={left}
                x2={right}
                y1={y(tick.value)}
                y2={y(tick.value)}
                stroke="var(--grid)"
                strokeDasharray={tick.value ? '3 5' : undefined}
                shapeRendering="crispEdges"
              />
              <text x={right + 8} y={y(tick.value)} dy=".35em">
                {tick.label}
              </text>
            </g>
          ))}
          {chart.times.map((m) => (
            <text
              key={m}
              x={x(m)}
              y={bottom + 24}
              textAnchor={!m ? 'start' : m === final.month ? 'end' : 'middle'}
            >
              {time(m)}
            </text>
          ))}
          <polygon
            points={`${left},${bottom} ${chart.nominal} ${right},${bottom}`}
            fill={`url(#${id})`}
          />
          <polyline
            points={chart.nominal}
            stroke="var(--plan-0)"
            strokeWidth="2.7"
            fill="none"
            strokeLinejoin="round"
          />
          <polyline
            points={chart.real}
            stroke="var(--capital)"
            strokeWidth="2"
            fill="none"
            strokeDasharray="6 4"
          />
          {events.map((r) => (
            <g key={r.month} data-event-month={r.month}>
              <path
                transform={`translate(${x(r.month)} ${y(r.closing)})`}
                fill="var(--plan-1)"
                stroke="var(--surface)"
                strokeWidth="1.5"
                d="M0 -7L7 0 0 7 -7 0Z"
              />
            </g>
          ))}
          <line
            x1={x(month)}
            x2={x(month)}
            y1={top - 6}
            y2={bottom}
            stroke="var(--muted)"
            strokeDasharray="2 3"
          />
          <circle cx={x(month)} cy={y(row.real)} r="3" fill="var(--capital)" />
          <circle
            cx={x(month)}
            cy={y(row.closing)}
            r={row.oneDeposit || row.oneWithdrawal ? 3 : 5}
            fill="var(--plan-0)"
            stroke="var(--surface)"
            strokeWidth="1.5"
          />
        </svg>
      </div>
      <div className="tl-inspect">
        <strong>{when}</strong>
        {events.length > 0 && (
          <div>
            <button
              aria-label={t('Previous transaction', 'Προηγούμενη συναλλαγή')}
              onClick={() => jump(-1)}
            >
              <ChevronLeft size={17} aria-hidden="true" />
            </button>
            <span>{t('Transactions', 'Συναλλαγές')}</span>
            <button aria-label={t('Next transaction', 'Επόμενη συναλλαγή')} onClick={() => jump(1)}>
              <ChevronRight size={17} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      <dl className="tl-readout" data-wide={cash(chart.peak).length > 13 || undefined}>
        {detail.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <p className="tl-incident">
        {incidents.join(' · ') ||
          t(
            'Tap the chart or use the arrow keys to inspect a month.',
            'Αγγίξτε το γράφημα ή χρησιμοποιήστε τα βέλη για επιλογή μήνα.',
          )}
      </p>
    </section>
  )
}
