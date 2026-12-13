import type { Projection } from './finance'
import { planName, type Mode } from './format'

export interface Series {
  label: string
  points: { month: number; value: number }[]
  color: string
  dash?: string
}

export function chartData(projections: Projection[], active: number, mode: Mode) {
  const compared = projections.length > 1
  const lines: Series[] = projections.map((projection, index) => ({
    label: compared ? planName(index) : 'Portfolio value',
    color: `var(--plan-${index})`,
    points: projection[mode].map((row) => ({ month: row.month, value: row.closing })),
    dash: [undefined, '9 4', '2 5'][index],
  }))
  const rows = projections[active][mode]
  if (!compared)
    lines.push({
      label: 'Net invested',
      color: 'var(--capital)',
      dash: '7 6',
      points: rows.map((r) => ({ month: r.month, value: r.invested })),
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
  const months = [...new Set(lines.flatMap((line) => line.points.map((p) => p.month)))].sort(
    (a, b) => a - b,
  )
  return { lines, months, ticks, fill: !compared && low >= 0 && rows.every((r) => r.earnings >= 0) }
}

export function xLabels(max: number, narrow: boolean) {
  const count = narrow ? 3 : 5
  const options = [1, 2, 3, 4, 6, 9, 12, 24, 36, 48, 60, 72, 120, 180, 240, 300, 360, 480, 600]
  const step = options.find((n) => n * count >= max) ?? 600
  const labels = [0]
  for (let m = step; m < max - step * 0.52; m += step) labels.push(m)
  if (max) labels.push(max)
  return labels
}
