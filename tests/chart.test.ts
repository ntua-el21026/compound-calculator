import { describe, expect, it } from 'vitest'
import { barLayout, chartData, nearestPeriod, timeLabel } from '../src/chart'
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
