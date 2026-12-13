import { describe, expect, it } from 'vitest'
import {
  barLayout,
  chartData,
  inspectionLabel,
  nearestPeriod,
  timeLabel,
  timeTicks,
} from '../src/chart'
import { calculate, defaultPlan } from '../src/finance'

describe('projection chart', () => {
  it('uses observed partial closes where compared plans finish at different times', () => {
    const short = calculate({ ...defaultPlan, years: 1, months: 3 })
    const long = calculate({ ...defaultPlan, years: 3, inflation: 2 })
    const data = chartData([short, long], 1, 'yearly', 100_000)
    expect(data.months).toEqual([0, 12, 15, 24, 36])
    expect(data.lines[0].points.at(-1)?.month).toBe(15)
    expect(data.lines[1].points[2]).toEqual({ month: 15, value: long.monthly[15].closing })
    expect(data.lines[2].points[2]).toEqual({ month: 15, value: long.monthly[15].real })
    expect(data.lines[3].points.every((p) => p.value === 100_000)).toBe(true)
    expect(data.ticks.at(-1)).toBeGreaterThanOrEqual(100_000)
    expect(data.balances).toBe(2)
  })
  it('stops active overlays with their own plan, without altering capital or nominal values', () => {
    const short = calculate({ ...defaultPlan, years: 0, months: 1, inflation: 3 })
    const data = chartData([short, calculate(defaultPlan)], 0, 'yearly', 23_000)
    expect(data.lines.map((line) => line.points.at(-1)?.month)).toEqual([1, 300, 1, 1])
    const single = chartData([short], 0, 'yearly', 23_000)
    expect(single.lines.map((l) => l.points.at(-1)?.value)).toEqual([
      short.final.closing,
      short.final.invested,
      short.final.real,
      23_000,
    ])
  })
  it('stacks positive components only and groups signed bars around zero', () => {
    for (const rate of [7, 0, -7]) {
      const data = chartData([calculate({ ...defaultPlan, rate })], 0, 'monthly')
      const layout = barLayout(data, 'monthly', 320)
      expect(layout.groups).toBe(rate < 0 ? 2 : 1)
      expect(layout.interval).toBeGreaterThan(1)
      expect(layout.bars.every((bar) => bar.size > 0)).toBe(true)
    }
  })
  it('retains the opening, every endpoint and full cursor resolution for dense bars', () => {
    const plans = [13, 29, 1200].map((m) =>
      calculate({ ...defaultPlan, years: Math.floor(m / 12), months: m % 12 }),
    )
    const data = chartData(plans, 2, 'monthly')
    const layout = barLayout(data, 'monthly', 225)
    const shown = layout.bars.map(({ index }) => data.months[index])
    expect(shown).toEqual(expect.arrayContaining([0, 13, 29, 1200]))
    expect(layout.groups).toBe(3)
    expect(shown.length).toBeLessThan(30)
    expect(data.months[nearestPeriod(data.months, 117.7)]).toBe(118)
  })
  it('keeps inspection and bar positions defined for zero duration and partial years', () => {
    const data = chartData([calculate({ ...defaultPlan, years: 0 })], 0, 'monthly')
    const { bars } = barLayout(data, 'monthly', 360)
    expect(bars).toHaveLength(1)
    expect(bars[0].size).toBeGreaterThan(0)
    expect(nearestPeriod(data.months, 120)).toBe(0)
    expect(nearestPeriod([0, 12, 16], 14.1)).toBe(2)
    expect(nearestPeriod([0, 12, 16], 13.9)).toBe(1)
    expect(nearestPeriod([0, 12, 16], -5)).toBe(0)
    expect([0, 1, 12, 16, 1200].map(timeLabel)).toEqual(['Start', '1m', '1y', '1y 4m', '100y'])
  })
})

describe('reporting interval on the time axis', () => {
  it('distinguishes monthly and yearly labels across the same elapsed time', () => {
    expect(timeTicks(300, 'monthly', 1100).map((t) => t.text)).toEqual([
      '0 mo',
      '60 mo',
      '120 mo',
      '180 mo',
      '240 mo',
      '300 mo',
    ])
    expect(timeTicks(300, 'yearly', 1100).map((t) => t.text)).toEqual([
      'Start',
      '5y',
      '10y',
      '15y',
      '20y',
      '25y',
    ])
    expect(inspectionLabel(0, 'yearly')).toBe('Start')
    expect(inspectionLabel(7, 'yearly')).toBe('7 months')
    expect(inspectionLabel(307, 'yearly')).toBe('25 years 7 months')
  })

  it.each([
    [0, 'Month 0 (Start)'],
    [1, 'Month 1'],
    [11, 'Month 11'],
    [12, 'Month 12 (1 year)'],
    [13, 'Month 13 (1 year 1 month)'],
    [300, 'Month 300 (25 years)'],
    [307, 'Month 307 (25 years 7 months)'],
    [1200, 'Month 1200 (100 years)'],
  ] as const)('shows month %i in the readout, including any elapsed years', (month, expected) => {
    expect(inspectionLabel(month, 'monthly')).toBe(expected)
    const ticks = timeTicks(month, 'monthly', 178)
    expect(ticks[0]).toEqual({ month: 0, text: '0 mo' })
    expect(ticks.at(-1)).toEqual({ month, text: month + ' mo' })
    if (!month) expect(ticks).toHaveLength(1)
  })

  it('fits the visible dates for short, partial, default and century horizons in both views', () => {
    for (const mode of ['yearly', 'monthly'] as const) {
      for (const end of [1, 7, 12, 13, 35, 119, 300, 307, 1199, 1200]) {
        const data = chartData(
          [calculate({ ...defaultPlan, years: Math.floor(end / 12), months: end % 12 })],
          0,
          mode,
        )
        for (const width of [178, 235, 290, 430, 700, 1400]) {
          for (const inset of [0, barLayout(data, mode, width).inset]) {
            const span = width - 2 * inset
            const ticks = timeTicks(end, mode, span)
            expect(ticks.map((t) => t.month)).toEqual(expect.arrayContaining([0, end]))
            let previousRight = -8
            for (const { month, text } of ticks) {
              const size = text.length * (width < 550 ? 8 : 10)
              const center = (span * month) / end
              const left = month === 0 ? 0 : center - (month === end ? size : size / 2)
              expect(left - previousRight).toBeGreaterThanOrEqual(8)
              previousRight = left + size
            }
          }
        }
      }
    }
  })

  it('balances a single interior label on narrow charts', () => {
    expect(timeTicks(300, 'monthly', 208).map((t) => t.month)).toEqual([0, 150, 300])
    expect(timeTicks(300, 'yearly', 258).map((t) => t.month)).toEqual([0, 156, 300])
  })

  it('uses the longest plan as the monthly axis and keeps shorter endpoints inspectable', () => {
    const plans = [0, 7, 307].map((m) =>
      calculate({ ...defaultPlan, years: Math.floor(m / 12), months: m % 12 }),
    )
    const data = chartData(plans, 1, 'monthly')
    expect(timeTicks(data.months.at(-1)!, 'monthly', 178).at(-1)?.text).toBe('307 mo')
    const { bars } = barLayout(data, 'monthly', 178)
    for (const [i, plan] of plans.entries()) {
      const index = nearestPeriod(data.months, plan.final.month)
      expect(bars.some((bar) => bar.index === index)).toBe(true)
      expect(data.lines[i].points[index].value).toBe(plan.final.closing)
      expect(data.lines[i].points[index + 1]).toBeUndefined()
    }
  })
})
