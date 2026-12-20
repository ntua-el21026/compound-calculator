import { t, localeTag } from './locale'
import type { Projection } from './finance'
import { duration, planName, type Mode } from './format'

export interface Series {
  label: string
  points: { month: number; value: number }[]
  color: string
  dash?: string
}

export function chartData(
  projections: Projection[],
  active: number,
  mode: Mode,
  goal: number | null = null,
) {
  const compared = projections.length > 1
  const months = [...new Set(projections.flatMap((p) => p[mode].map((row) => row.month)))].sort(
    (a, b) => a - b,
  )

  // A plan can end partway through another plan's year. Use the actual month
  // close there for every ongoing plan, never an interpolation or extrapolation.
  const observations = (projection: Projection) =>
    compared && mode === 'yearly'
      ? months
          .filter((month) => month <= projection.final.month)
          .map((month) => projection.monthly[month])
      : projection[mode]
  const lines: Series[] = projections.map((projection, index) => ({
    label: compared ? planName(index) : t('Portfolio value'),
    color: `var(--plan-${index})`,
    points: observations(projection).map((row) => ({ month: row.month, value: row.closing })),
    dash: [undefined, '9 4', '2 5'][index],
  }))
  const rows = observations(projections[active])
  if (!compared)
    lines.push({
      label: t('Net invested'),
      color: 'var(--capital)',
      dash: '7 5',
      points: rows.map((row) => ({ month: row.month, value: row.invested })),
    })
  const balances = lines.length
  const prefix = compared ? planName(active) + ' ' : ''
  if (rows[0].real !== null)
    lines.push({
      label: prefix + (compared ? t('purchasing power') : t('Purchasing power')),
      color: 'var(--positive)',
      dash: '10 4 2 4',
      points: rows.map((row) => ({ month: row.month, value: row.real! })),
    })
  if (goal !== null)
    lines.push({
      label: prefix + (compared ? t('goal') : t('Goal')),
      color: 'var(--ink)',
      dash: '2 5',
      points: rows.map((row) => ({ month: row.month, value: goal })),
    })
  const values = lines.flatMap((line) => line.points.map((p) => p.value))
  const low = Math.min(0, ...values),
    high = Math.max(0, ...values)
  const target = Math.max(0.002, (high - low || 1) / 5)
  const power = Math.pow(10, Math.floor(Math.log10(target))) || Number.MIN_VALUE
  const step = ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((s) => s * power >= target) ?? 10) * power
  const first = Math.floor(low / step),
    last = Math.ceil(high / step)
  const ticks = Array.from({ length: Math.max(1, last - first) + 1 }, (_, i) => (i + first) * step)
  return {
    lines,
    balances,
    months,
    ticks,
    fill: !compared && low >= 0 && rows.every((r) => r.earnings >= 0),
  }
}

export function xLabels(max: number, narrow: boolean, mode: Mode = 'yearly') {
  const count = narrow ? 3 : 5
  const options =
    mode === 'monthly'
      ? [
          1, 2, 3, 4, 6, 9, 12, 18, 24, 30, 36, 48, 60, 72, 90, 100, 120, 150, 180, 200, 240, 300,
          400, 600,
        ]
      : [1, 2, 3, 4, 6, 9, 12, 24, 36, 48, 60, 72, 120, 180, 240, 300, 360, 480, 600]
  const step = options.find((n) => n * count >= max) ?? 600
  const labels = [0]
  for (let m = step; m < max - step * 0.52; m += step) labels.push(m)
  if (max) labels.push(max)
  return labels
}

export function timeLabel(month: number) {
  if (!month) return t('Start')
  const years = Math.floor(month / 12)
  return [
    years ? years.toLocaleString(localeTag()) + t('y') : '',
    month % 12 ? (month % 12).toLocaleString(localeTag()) + t('m') : '',
  ]
    .filter(Boolean)
    .join(' ')
}

export function inspectionLabel(month: number, mode: Mode) {
  if (mode === 'yearly') return month ? duration(month) : t('Start')
  if (month === 0) return t('Month 0 (Start)')
  return month < 12
    ? `${t('Month')} ${month.toLocaleString(localeTag(), { useGrouping: false })}`
    : `${t('Month')} ${month.toLocaleString(localeTag(), { useGrouping: false })} (${duration(month)})`
}

// Reserve the two inward-facing endpoint labels before fitting centered ticks.
// Only thin axis text. Both chart styles keep every observation inspectable.
export function timeTicks(end: number, mode: Mode, span: number) {
  const monthly = mode === 'monthly'
  const label = (month: number) =>
    monthly
      ? `${month.toLocaleString(localeTag(), { useGrouping: false })} ${t('mo')}`
      : timeLabel(month)
  const candidates = xLabels(end, span < (monthly ? 430 : 290), mode)
  const charWidth = span < 430 ? 8 : 10
  const gap = 9
  const rightLimit = span - label(end).length * charWidth - gap
  let previousRight = label(0).length * charWidth
  const ticks = candidates.flatMap((month) => {
    const text = label(month)
    if (month && month !== end) {
      const center = (month / end) * span
      const half = (text.length * charWidth) / 2
      if (center - half < previousRight + gap || center + half > rightLimit) return []
      previousRight = center + half
    }
    return [{ month, text }]
  })
  // When there is room for only one interior label, use the nearest
  // reporting period to the midpoint instead of an off-centre first tick.
  if (ticks.length === 3) {
    const step = monthly || end < 24 ? 1 : 12
    const month = Math.round(end / (step * 2)) * step
    const center = (month / end) * span
    const half = (label(month).length * charWidth) / 2
    if (center - half >= label(0).length * charWidth + gap && center + half <= rightLimit)
      ticks[1] = { month, text: label(month) }
  }
  return ticks
}

export function nearestPeriod(months: number[], time: number) {
  let left = 0,
    right = months.length - 1
  while (left < right) {
    const mid = Math.floor((left + right) / 2)
    if (months[mid] < time) left = mid + 1
    else right = mid
  }
  return left > 0 && time - months[left - 1] < months[left] - time ? left - 1 : left
}

// The bar view needs room for distinct marks. Sample at regular time
// intervals and retain all plan endpoints. The cursor still visits every row.
export function barLayout(data: ReturnType<typeof chartData>, mode: Mode, width: number) {
  const { lines, months, fill, balances } = data
  const end = months[months.length - 1]
  const groups = fill ? 1 : balances
  const base = mode === 'monthly' ? 1 : 12
  const needed = (end * (groups * 3 + 2)) / width
  const step =
    [1, 2, 3, 4, 6, 12, 24, 36, 60, 120, 240].find((n) => n >= Math.max(needed, base)) ?? 240
  const ends = new Set(lines.slice(0, balances).map((line) => line.points.at(-1)!.month))
  const indices = months.flatMap((m, i) => (m % step === 0 || ends.has(m) ? [i] : []))
  const inset = Math.min(16, (0.4 * width * step) / (end || step))
  const unit = (width - 2 * inset) / (end || step)
  const bars = indices.map((index, i) => {
    const time = months[index]
    const before = i ? time - months[indices[i - 1]] : step
    const after = i + 1 < indices.length ? months[indices[i + 1]] - time : step
    const size = Math.min(2 * inset, 0.8 * unit * Math.min(before, after))
    return { index, size }
  })
  return { inset, bars, groups, interval: step > base ? step : null }
}
