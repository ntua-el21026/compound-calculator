import { describe, expect, it } from 'vitest'
import { calculate, defaultPlan } from '../src/finance'
import { chartData, xLabels } from '../src/chart'
import { breakdownCsv } from '../src/breakdown'
import { decode, defaults, sharedSettings, shareURL, type Settings } from '../src/state'
import { currencies, money } from '../src/format'

describe('the engine drives chart, headline and export', () => {
  it.each(['monthly', 'yearly'] as const)(
    'uses the exact %s observations including the partial year',
    (mode) => {
      const p = calculate({
        ...defaultPlan,
        months: 7,
        fee: 1.6,
        inflation: 2.1,
        withdrawal: { ...defaultPlan.deposit!, frequency: 26, amount: 121.82 },
      })
      const data = chartData([p], 0, mode)
      const [names, ...body] = breakdownCsv(p[mode], 'EUR', mode).trim().split('\r\n')
      const closing = names.split(',').indexOf('"Closing balance (EUR)"')
      expect(data.lines[0].points.at(-1)?.value).toBe(p.final.closing)
      for (const [i, row] of p[mode].entries()) {
        expect(data.months[i]).toBe(row.month)
        expect(data.lines[0].points[i].value).toBe(row.closing)
        expect(data.lines[1].points[i].value).toBe(row.invested)
        expect(money(Number(body[i].split(',')[closing]), 'EUR')).toBe(money(row.closing, 'EUR'))
      }
    },
  )
  it('projects unequal horizons on a common time axis without inventing trailing data', () => {
    const plans = [0, 5, 1200].map((m) =>
      calculate({ ...defaultPlan, years: Math.floor(m / 12), months: m % 12 }),
    )
    const data = chartData(plans, 1, 'yearly')
    expect(data.lines.map((s) => s.points.at(-1)?.month)).toEqual([0, 5, 1200])
    expect(data.months.slice(0, 3)).toEqual([0, 5, 12])
    expect(data.fill).toBe(false)
  })
  it('uses a signed axis for withdrawals and omits fill on losses', () => {
    const negative = calculate({ ...defaultPlan, rate: -2 })
    const drawn = calculate({
      ...defaultPlan,
      deposit: null,
      withdrawal: { ...defaultPlan.deposit!, amount: 1000 },
    })
    expect(chartData([negative], 0, 'monthly').fill).toBe(false)
    const data = chartData([drawn], 0, 'monthly')
    expect(data.ticks[0]).toBeLessThan(0)
    expect(data.fill).toBe(false)
    expect(data.lines[0].points.at(-1)?.value).toBe(0)
  })
  it('keeps a nondegenerate scale for zero and tiny balances', () => {
    for (const initial of [0, Number.MIN_VALUE, 1e-8]) {
      const data = chartData([calculate({ ...defaultPlan, initial, years: 0 })], 0, 'monthly')
      expect(data.ticks.at(-1)).toBeGreaterThan(data.ticks[0])
      expect(xLabels(data.months[0], true)).toEqual([0])
    }
  })
})

describe('storage and imports', () => {
  const base = 'https://example.test/?unrelated=secret#unused'
  it('shares all plans in the fragment only', () => {
    const settings: Settings = {
      ...defaults,
      active: 2,
      plans: [defaultPlan, { ...defaultPlan, fee: 2 }, { ...defaultPlan, rate: -2 }],
    }
    const url = new URL(shareURL(settings, base))
    expect(url.search).toBe('')
    expect(url.href).not.toContain('secret')
    expect(sharedSettings(url.hash)).toEqual(settings)
    expect(decode(JSON.stringify(settings))).toEqual(settings)
  })
  it.each([
    null,
    [],
    { version: 2 },
    { plans: [] },
    { plans: [null] },
    { plans: Array(4).fill(defaultPlan) },
    { plans: [{ ...defaultPlan, initial: -1 }] },
    { plans: [{ ...defaultPlan, rate: 900 }] },
    { active: 1 },
    { currency: 'ZZZ' },
    { personal: 'ignored' },
    { mode: 'daily' },
  ])('rejects invalid imports %#', (bad) => {
    const raw = JSON.stringify(bad && !Array.isArray(bad) ? { ...defaults, ...bad } : bad)
    expect(decode(raw)).toBeNull()
    expect(sharedSettings('#plan=' + btoa(raw))).toBeNull()
  })
  it('bounds fragment length and handles malformed encodings', () => {
    for (const hash of ['#plan=xyz!', '#plan=' + 'A'.repeat(9000), '#other'])
      expect(sharedSettings(hash)).toBeNull()
  })
  it('formats without performing currency conversion or showing negative zero', () => {
    for (const currency of currencies) {
      expect(money(-0.00001, currency)).toBe(money(0, currency))
      expect(money(1271.03, currency)).toContain('1,271')
    }
    expect(money(1271.8, 'JPY')).toBe('¥1,272')
  })
})
