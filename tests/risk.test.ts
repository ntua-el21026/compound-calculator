import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { calculate, defaultPlan, type Plan } from '../src/finance'
import { defaultRisk, riskPath, validRisk } from '../src/planning/risk'
import { simulate } from '../src/planning/riskSimulation'

const options = { ...defaultRisk, paths: 500 }
const lump = { ...defaultPlan, deposit: null, rate: 8, convention: 'apy' as const, years: 1 }

describe('variable market paths', () => {
  it('settles ending withdrawals before beginning deposits and excludes the next period', () => {
    const result = riskPath(
      {
        ...lump,
        initial: 0,
        years: 0,
        months: 2,
        deposit: { ...defaultPlan.deposit!, timing: 'begin', amount: 100 },
        withdrawal: { ...defaultPlan.deposit!, amount: 150 },
      },
      [0],
    )
    expect(result).toEqual({
      closes: [0, 0],
      final: 0,
      shortfall: 100,
      depleted: true,
      reached: false,
    })
  })
  it('applies annual factors, fee drag and fractional years geometrically', () => {
    const { closes } = riskPath({ ...lump, years: 2, months: 6, fee: 2 }, [-10, 20, 44])
    const b1 = 10_000 * 0.9 * 0.98,
      b2 = b1 * 1.2 * 0.98
    expect(closes).toHaveLength(4)
    expect(closes[1]).toBeCloseTo(b1, 9)
    expect(closes[2]).toBeCloseTo(b2, 9)
    expect(closes[3]).toBeCloseTo(b2 * Math.sqrt(1.44 * 0.98), 9)
  })
  it('accounts for timing under a reversal of identical market returns', () => {
    const plan = {
      ...lump,
      years: 2,
      withdrawal: { ...defaultPlan.deposit!, amount: 1000, frequency: 1 },
    }
    expect(riskPath(plan, [-50, 100]).final).toBeCloseTo(7000, 9)
    expect(riskPath(plan, [100, -50]).final).toBeCloseTo(8500, 9)
  })
  it('retains first depletion on recovery, including a zero starting payment that grows later', () => {
    const result = riskPath(
      {
        ...lump,
        initial: 100,
        years: 2,
        deposit: {
          ...defaultPlan.deposit!,
          frequency: 1,
          amount: 0,
          adjustment: 'fixed',
          change: 500,
        },
        withdrawal: { ...defaultPlan.deposit!, frequency: 1, amount: 100 },
      },
      [0, 0],
    )
    expect(result).toMatchObject({ depleted: true, shortfall: 0, closes: [100, 0, 400] })
  })
  it('matches the event engine across random calendar, adjustment and withdrawal combinations', () => {
    const flow = fc.record({
      amount: fc.integer({ min: 0, max: 900 }),
      timing: fc.constantFrom('begin' as const, 'end' as const),
      frequency: fc.constantFrom(1, 2, 4, 12, 26, 52, 365),
      adjustment: fc.constantFrom('percent' as const, 'fixed' as const),
      change: fc.integer({ min: -50, max: 25 }),
    })
    fc.assert(
      fc.property(
        fc.record({
          initial: fc.integer({ min: 0, max: 1_000_000 }),
          fee: fc.integer({ min: 0, max: 10 }),
          rate: fc.integer({ min: -60, max: 30 }),
          years: fc.integer({ min: 0, max: 15 }),
          months: fc.integer({ min: 0, max: 11 }),
          deposit: fc.option(flow),
          withdrawal: fc.option(flow),
        }),
        (changes) => {
          const plan: Plan = { ...lump, ...changes, goal: 200_000 }
          const original = calculate(plan)
          const path = riskPath(plan, Array(original.yearly.length - 1).fill(plan.rate))
          expect(path.depleted).toBe(original.depletionYears !== null)
          expect(path.reached).toBe(original.goalMonth !== null)
          expect(path.shortfall).toBeCloseTo(original.final.totalShortfall, 5)
          for (const [i, row] of original.yearly.entries()) {
            expect(Math.abs(path.closes[i] - row.closing)).toBeLessThan(1e-6 + row.closing * 1e-11)
          }
        },
      ),
      { numRuns: 150, seed: 8126 },
    )
  })
  it('rejects invalid path lengths, missing years, nonpositive factors and unbounded values', () => {
    for (const sequence of [[], [1, 2], [-100], [NaN], [Infinity], Array(1)])
      expect(() => riskPath(lump, sequence)).toThrow(RangeError)
    expect(() => riskPath({ ...lump, initial: 1e12 }, [1000])).toThrow(RangeError)
  })
})

describe('simulation and sensitivity', () => {
  it('replays the same sample and changes only the stochastic results on reseeding', () => {
    const a = simulate(defaultPlan, options)
    const b = simulate(defaultPlan, { ...options, seed: 10 })
    expect(simulate(defaultPlan, options)).toEqual(a)
    expect(b.points).not.toEqual(a.points)
    expect(b.sensitivity).toEqual(a.sensitivity)
    expect(b.cases).toEqual(a.cases)
    expect(a.points[0]).toMatchObject({ p10: 10_000, p50: 10_000, p90: 10_000 })
    for (const { p10, p25, p50, p75, p90 } of a.points) {
      expect(p10 >= 0 && p10 <= p25 && p25 <= p50 && p50 <= p75 && p75 <= p90).toBe(true)
    }
    expect(a.distribution.reduce((n, b) => n + b.count, 0)).toEqual(options.paths)
    expect(a.reached).toBeGreaterThanOrEqual(a.endedAbove)
  })
  it('checks one-year percentiles and probability against the closed lognormal distribution', () => {
    const sigma = 0.2
    const median = 10_000 * 1.08 * Math.exp((-sigma * sigma) / 2)
    const result = simulate(lump, { ...options, paths: 10000, volatility: 20, target: median })
    const final = result.points.at(-1)!
    // Absolute 1.5% error allowance on each sampled decile and median.
    for (const [sample, z] of [
      [final.p10, -1.28155156554],
      [final.p50, 0],
      [final.p90, 1.28155156554],
    ])
      expect(Math.abs(sample / (median * Math.exp(sigma * z)) - 1)).toBeLessThan(0.015)
    expect(Math.abs(result.endedAbove / 10000 - 0.5)).toBeLessThan(0.02)
  })
  it('reduces exactly to the active calculator under zero volatility, including the last partial year', () => {
    const plan = { ...defaultPlan, months: 5, fee: 0.75 }
    const result = simulate(plan, { ...options, volatility: 0 })
    const expected = calculate(plan).yearly
    expect(result.points).toHaveLength(expected.length)
    result.points.forEach(({ month, p10, p25, p50, p75, p90 }, i) => {
      expect(month).toBe(expected[i].month)
      expect([p10, p25, p50, p75, p90]).toEqual(Array(5).fill(expected[i].closing))
    })
    expect(result.distribution).toEqual([
      { low: expected.at(-1)!.closing, high: expected.at(-1)!.closing, count: options.paths },
    ])
  })
  it('distinguishes ever reaching a target, maintaining it, depletion and missed payments', () => {
    const plan = {
      ...lump,
      rate: 0,
      years: 2,
      withdrawal: { ...defaultPlan.deposit!, frequency: 1, amount: 5000 },
    }
    const test = { ...options, volatility: 0, target: 10_000 }
    expect(simulate(plan, test)).toMatchObject({
      reached: 500,
      endedAbove: 0,
      depleted: 500,
      shortfalls: 0,
    })
    expect(simulate({ ...plan, years: 3 }, test).shortfalls).toBe(500)
  })
  it('applies identical total shock factors on unequal partial horizons without cash flows', () => {
    const { cases } = simulate({ ...lump, years: 4, months: 7 }, options)
    expect(cases.early!.final).toBeCloseTo(cases.steady.final * 0.7, 8)
    expect(cases.late!.final).toBeCloseTo(cases.steady.final * 0.7, 8)
    const sequence = simulate(defaultPlan, options).cases
    expect(sequence.late!.final).toBeLessThan(sequence.early!.final)
  })
  it('derives each heatmap cell independently and keeps the selected horizon near limits', () => {
    for (const months of [0, 1, 7, 12, 48, 120, 1199, 1200]) {
      const plan = { ...lump, years: Math.floor(months / 12), months: months % 12 }
      const result = simulate(plan, { ...options, volatility: 0, expectedReturn: 4 })
      const grid = result.sensitivity
      expect(grid.months).toContain(months)
      expect(new Set(grid.months).size).toBe(5)
      grid.months.forEach((m, j) =>
        grid.returns.forEach((rate, i) => {
          expect(m >= 0 && m <= 1200).toBe(true)
          const value = 10_000 * (1 + rate / 100) ** (m / 12)
          expect(Math.abs(grid.cells[i][j]!.final / value - 1)).toBeLessThan(1e-12)
        }),
      )
    }
  })
  it('marks individual overflowing cells unavailable while rejecting overflowing simulations', () => {
    const plan = { ...lump, years: 100, initial: 1e12, rate: 0 }
    const result = simulate(plan, { ...options, volatility: 0 })
    expect(result.sensitivity.cells[0].at(-1)).toBeNull()
    expect(result.points.at(-1)!.p50).toBe(plan.initial)
    expect(() => simulate({ ...plan, rate: 80 }, options)).toThrow(RangeError)
    expect(() => simulate(plan, { ...options, volatility: 20 })).toThrow(RangeError)
  })
  it('rejects malformed or out-of-range settings before scheduling a worker job', () => {
    expect(validRisk(defaultRisk)).toBe(true)
    expect(validRisk(null)).toBe(false)
    expect(validRisk({})).toBe(false)
    for (const bad of [
      { seed: 0 },
      { seed: 2_147_483_647 },
      { seed: 0.5 },
      { seed: '2' },
      { volatility: NaN },
      { paths: 0 },
      { paths: 1_000_000 },
      { expectedReturn: -100 },
      { target: Infinity },
      { target: 0 },
      { extra: 1 },
    ]) {
      expect(validRisk({ ...options, ...bad })).toBe(false)
      expect(() => simulate(lump, { ...options, ...bad } as typeof options)).toThrow(RangeError)
    }
  })
})
