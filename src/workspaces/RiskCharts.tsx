import { useState, type PointerEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { nearestPeriod } from '../chart'
import { duration, money, percent, type Currency } from '../format'
import { localeTag, t, type Language } from '../locale'
import type { RiskResult, Percentiles } from '../planning/riskSimulation'

interface Locale {
  lang: Language
  currency: Currency
}
interface ChartProps extends Locale {
  data: RiskResult
  paths: number
  target: number
}
function term(month: number, lang: Language) {
  const yrs = Math.floor(month / 12),
    mos = month % 12
  return (
    [
      yrs ? yrs.toLocaleString(localeTag(lang)) + t('y') : '',
      mos ? mos.toLocaleString(localeTag(lang)) + t('m') : '',
    ]
      .filter(Boolean)
      .join(' ') || (0).toLocaleString(localeTag(lang))
  )
}

function fan(points: Percentiles[], target: number) {
  const end = points.at(-1)!.month
  const high = Math.max(0.01, ...points.map((point) => point.p90))
  const magnitude = 10 ** Math.floor(Math.log10(high / 4))
  const top = Math.ceil(high / (4 * magnitude)) * 4 * magnitude
  const x = (month: number) => (end ? (month * 1000) / end : 500)
  const y = (value: number) => 240 * (1 - value / top)
  function pointsFor(key: Exclude<keyof Percentiles, 'month'>) {
    return points.map((p) => x(p.month).toFixed(2) + ',' + y(p[key]).toFixed(2))
  }
  const lower = pointsFor('p10'),
    upper = pointsFor('p90')
  const outer = [...lower, ...upper.slice().reverse()].join(' ')
  const inner = [...pointsFor('p25'), ...pointsFor('p75').reverse()].join(' ')
  const targetLine = target <= top && end > 0
  return {
    x,
    y,
    end,
    top,
    targetLine,
    marks: (
      <>
        {end > 0 && (
          <>
            <polygon points={outer} fill="var(--tint)" fillOpacity=".15" />
            <polygon points={inner} fill="var(--plan-0)" fillOpacity=".22" />
            {[lower, upper].map((line, i) => (
              <polyline key={i} points={line.join(' ')} className="risk-boundary" />
            ))}
            <polyline points={pointsFor('p50').join(' ')} className="risk-center" />
          </>
        )}
        {targetLine && (
          <line className="risk-goal" x1={0} x2={1000} y1={y(target)} y2={y(target)} />
        )}
      </>
    ),
  }
}

function InspectChart({
  data,
  lang,
  currency,
  paths,
  target,
  histogram,
}: ChartProps & { histogram: boolean }) {
  const { points, distribution: bins } = data
  const cash = (v: number) => money(v, currency, lang)
  const compact = new Intl.NumberFormat(localeTag(lang), {
    notation: 'compact',
    maximumSignificantDigits: 3,
  })
  const short = (v: number) =>
    v > 0 && v < 0.01
      ? v.toLocaleString(localeTag(lang), { notation: 'scientific', maximumSignificantDigits: 2 })
      : compact.format(v)
  const { x, y, end, top, targetLine, marks } = fan(points, target)
  const peak = Math.max(...bins.map((bin) => bin.count))
  const limit = Math.ceil(peak / (paths * 0.2)) * 20
  const total = histogram ? bins.length : points.length
  const [selected, select] = useState(
    histogram ? bins.findIndex((b) => b.count === peak) : total - 1,
  )
  const index = Math.min(selected, total - 1)
  const point = points[histogram ? 0 : index],
    bin = bins[histogram ? index : 0]
  const readout = histogram
    ? [
        bin.low === bin.high ? cash(bin.low) : cash(bin.low) + ' – ' + cash(bin.high),
        bin.count.toLocaleString(localeTag()) + ' ' + t('paths'),
        percent((bin.count * 100) / paths, lang),
      ]
    : [
        duration(point.month, lang),
        'P10 ' + cash(point.p10),
        'P25 ' + cash(point.p25),
        'P50 ' + cash(point.p50),
        'P75 ' + cash(point.p75),
        'P90 ' + cash(point.p90),
      ]
  const ticks = histogram
    ? [short(bins[0].low), short((bins[0].low + bins.at(-1)!.high) / 2), short(bins.at(-1)!.high)]
    : [term(0, lang), term(end / 2, lang), term(end, lang)]
  function inspect(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    select(
      histogram
        ? Math.min(total - 1, Math.floor(ratio * total))
        : nearestPeriod(
            points.map((p) => p.month),
            ratio * end,
          ),
    )
  }
  return (
    <>
      <div className="risk-legend">
        {histogram ? (
          t('Share of paths by final balance')
        ) : (
          <>
            <span className="risk-band">P10–P90</span>
            <span className="risk-inner">P25–P75</span>
            <span className="risk-median">P50 · {t('Median')}</span>
            {targetLine && <span className="risk-target">{t('Target')}</span>}
          </>
        )}
        <span>{currency}</span>
      </div>
      <div
        className="risk-plot"
        dir="ltr"
        role="slider"
        tabIndex={0}
        aria-label={histogram ? t('Inspect balance distribution') : t('Inspect percentiles')}
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={index + 1}
        aria-valuetext={readout.join(', ')}
        onPointerDown={inspect}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse' || e.buttons) inspect(e)
        }}
        onKeyDown={(e) => {
          const values: Record<string, number> = {
            ArrowRight: index + 1,
            ArrowUp: index + 1,
            ArrowLeft: index - 1,
            ArrowDown: index - 1,
            PageUp: index + 5,
            PageDown: index - 5,
            Home: 0,
            End: total - 1,
          }
          if (Object.hasOwn(values, e.key)) {
            e.preventDefault()
            select(Math.max(0, Math.min(total - 1, values[e.key])))
          }
        }}
      >
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} aria-hidden="true" className="risk-tick" style={{ bottom: i * 25 + '%' }}>
            <span>
              {histogram
                ? ((limit * i) / 400).toLocaleString(localeTag(lang), { style: 'percent' })
                : short((top * i) / 4)}
            </span>
          </div>
        ))}
        <svg viewBox="0 0 1000 240" preserveAspectRatio="none" aria-hidden="true">
          {histogram
            ? bins.map((b, i) => {
                const height = (240 * (b.count / paths) * 100) / limit
                return (
                  <rect
                    key={i}
                    x={total === 1 ? 476 : (1000 * (i + 0.04)) / total}
                    width={total === 1 ? 48 : 920 / total}
                    height={height}
                    y={240 - height}
                    fill={index === i ? 'var(--plan-0)' : 'var(--capital)'}
                  />
                )
              })
            : marks}
        </svg>
        {histogram ? (
          <span
            className="risk-bin"
            hidden={total === 1}
            style={{ left: (index * 100) / total + '%', width: 100 / total + '%' }}
          />
        ) : (
          <span className="risk-cross" style={{ left: x(point.month) / 10 + '%' }}>
            <span style={{ top: y(point.p50) / 2.4 + '%' }} />
          </span>
        )}
        <div className="risk-axis" aria-hidden="true">
          {total === 1 ? (
            <span>{ticks[0]}</span>
          ) : (
            <>
              <span>{ticks[0]}</span>
              {(histogram || end % 2 === 0) && <span>{ticks[1]}</span>}
              <span>{ticks[2]}</span>
            </>
          )}
        </div>
      </div>
      <div className="risk-detail">
        <button
          aria-label={t('Previous observation')}
          disabled={index === 0}
          onClick={() => select(index - 1)}
        >
          <ChevronLeft size={17} aria-hidden="true" />
        </button>
        <div aria-live="polite">
          {readout.map((v, i) => (
            <span key={i}>{v}</span>
          ))}
        </div>
        <button
          aria-label={t('Next observation')}
          disabled={index === total - 1}
          onClick={() => select(index + 1)}
        >
          <ChevronRight size={17} aria-hidden="true" />
        </button>
      </div>
      <p className="p-sub">
        {histogram
          ? total === 1
            ? t('Every path has the same final balance.')
            : t('Each range includes its lower bound. Only the last includes its upper bound.')
          : t(
              'Bands span the middle 80% and 50% of balances at each close. They do not track individual paths.',
            )}
      </p>
    </>
  )
}

export function RiskChart({
  histogram,
  setHistogram,
  ...props
}: ChartProps & { histogram: boolean; setHistogram: (value: boolean) => void }) {
  return (
    <section className="p-section risk-chart">
      <div className="risk-toolbar">
        <h3>{t('Simulated outcomes')}</h3>
        <div className="period-switch" role="group" aria-label={t('Outcome chart')}>
          <button aria-pressed={!histogram} onClick={() => setHistogram(false)}>
            {t('Percentiles')}
          </button>
          <button aria-pressed={histogram} onClick={() => setHistogram(true)}>
            {t('Distribution')}
          </button>
        </div>
      </div>
      <InspectChart key={Number(histogram)} {...props} histogram={histogram} />
    </section>
  )
}
