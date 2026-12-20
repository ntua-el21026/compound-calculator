import { describe, expect, it } from 'vitest'
import * as fc from 'fast-check'
import { calculate, defaultPlan } from '../src/finance'
import { defaultRetirement, projectRetirement } from '../src/planning/retirement'
import { defaultTimeline, timeline } from '../src/planning/timeline'
import {
  changeRiskSource,
  riskGrid,
  validRisk,
  defaultRisk,
  simulationInputs,
  type RiskSettings,
  type GridMetric,
  type GridAxis,
} from '../src/planning/risk'
import { compileSource } from '../src/planning/riskSource'
import { simulate, simulateSummary, simulatePaths } from '../src/planning/riskSimulation'
import { sensitivity } from '../src/planning/riskGrid'

const options: RiskSettings = { ...defaultRisk, paths: 500, volatility: 0 }
const retirement = {
  ...defaultRetirement,
  age: 56,
  retirementAge: 60,
  lifeExpectancy: 72,
  tax: 21.5,
  expenses: 3600,
  saving: 850,
}
const sources = {
  retirement,
  timeline: {
    phases: [
      { ...defaultTimeline.phases[0], timing: 'begin' as const, months: 19, withdrawal: 200 },
      { ...defaultTimeline.phases[1], months: 17, rate: -8.5, inflation: 3.1 },
    ],
    transactions: [
      { month: 19, kind: 'withdrawal' as const, amount: 2000 },
      { month: 19, kind: 'deposit' as const, amount: 1500 },
      { month: 23, kind: 'withdrawal' as const, amount: 25_000 },
      { month: 30, kind: 'deposit' as const, amount: 20_000 },
    ],
  },
}

describe('source-aligned risk paths', () => {
  it.each(['timeline', 'retirement'] as const)(
    'drops only invalid calculator overrides when switching to %s',
    (source) => {
      for (const expectedReturn of [NaN, -96, 101]) {
        const draft = { ...options, expectedReturn, target: 200_000 }
        expect(validRisk({ ...draft, source })).toBe(false)
        const next = changeRiskSource(draft, source)
        expect(next).toEqual({ ...draft, source, expectedReturn: null })
        expect(validRisk(next)).toBe(true)
        expect(validRisk(changeRiskSource({ ...draft, volatility: 101 }, source))).toBe(false)
      }
      const valid = { ...options, expectedReturn: 0 }
      expect(changeRiskSource(changeRiskSource(valid, source), 'calculator')).toEqual({
        ...valid,
        source: 'calculator',
      })
    },
  )
  it('keeps nominal paths independent of unavailable inflation-adjusted results', () => {
    const plan = { ...defaultPlan, inflation: -99 }
    expect(() => calculate(plan)).toThrow(RangeError)
    const result = simulate(plan, { ...options, volatility: 15 })
    const plain = simulate(defaultPlan, { ...options, volatility: 15 })
    expect(result.realMedian).toBeNull()
    expect(result.points).toEqual(plain.points)
    expect(result.sensitivity).toEqual(plain.sensitivity)
    expect(result.cases).toEqual(plain.cases)
    expect(result.distribution).toEqual(plain.distribution)
  })
  it('distinguishes underflow of nominal balances from zero purchasing power', () => {
    const plan = {
      ...defaultPlan,
      years: 100,
      initial: 10000,
      convention: 'apy' as const,
      rate: -99.99,
      inflation: -99.99,
      deposit: null,
    }
    const result = simulatePaths(plan, options)
    expect(result.realMedian).toBe(10000)
    expect(result.points.at(-1)!.p50).toBe(0)
    expect(simulatePaths(plan, { ...options, volatility: 0.1 }).realMedian).toBeNull()
  })
  it('checks time-zero goal attainment without rounding the initial deposit', () => {
    const settings: RiskSettings = {
      ...options,
      target: 10000.000000000002,
      grids: { calculator: { x: 'duration', y: 'initial', metric: 'goal', phase: 0 } },
    }
    const model = simulate({ ...defaultPlan, years: 0 }, settings)
    const {
      cells,
      origin: [r, c],
    } = model.sensitivity
    expect(cells[r][c]?.value).toBe(0)
    expect(model.endedAbove).toBe(0)
    expect(model.reached).toBe(0)
  })
  it('uses the exact deterministic calendar at every zero-volatility monthly close', () => {
    const result = timeline(defaultPlan.initial, sources.timeline)
    const pension = projectRetirement(retirement)
    for (const source of ['calculator', 'timeline', 'retirement'] as const) {
      const balances =
        source === 'timeline'
          ? result.rows.map((row) => row.closing)
          : source === 'retirement'
            ? pension.monthly.map((row) => row.balance)
            : calculate(defaultPlan).monthly.map((row) => row.closing)
      const model = simulate(defaultPlan, { ...options, source }, undefined, sources, {
        monthly: true,
      })
      expect(model.monthly!.map((p) => p.p10)).toEqual(balances)
      expect(model.monthly!.map((p) => p.p90)).toEqual(balances)
      expect(model.points).toEqual(
        model.monthly!.filter((p) => p.month % 12 === 0 || p.month === balances.length - 1),
      )
      const expected =
        source === 'timeline'
          ? result.totals.shortfall
          : source === 'retirement'
            ? pension.totalShortfall
            : 0
      expect(model.cases.steady.shortfall).toBe(expected)
      expect(model.shortfalls).toBe(expected ? options.paths : 0)
    }
  })
  it('preserves boundary timing and one-off transactions under heterogeneous phase returns', () => {
    const { rates, run } = compileSource(defaultPlan, { ...options, source: 'timeline' }, sources)
    const path = run((i) => rates[i])
    const canonical = timeline(defaultPlan.initial, sources.timeline)
    expect(path.final).toBeCloseTo(canonical.final.closing, 8)
    expect(path.shortfall).toBeCloseTo(canonical.totals.shortfall, 8)
    expect(path.depleted).toBe(true)
    expect(rates.at(18)).toBeCloseTo(Math.log1p(0.07), 14)
    expect(rates.at(19)).toBeCloseTo(Math.log1p(-0.085), 14)
    expect(path.final).toBeGreaterThan(0)
  })
  it('retains pension offsets, inflation indexation and income tax when the reserve runs out', () => {
    const { rates, run } = compileSource(defaultPlan, { ...options, source: 'retirement' }, sources)
    expect(rates[47]).toBeCloseTo(Math.log1p(0.06), 14)
    expect(rates[48]).toBeCloseTo(Math.log1p(0.04), 14)
    const path = run(() => 0)
    let available = retirement.investments,
      unpaid = 0
    for (let i = 1; i <= 192; i++) {
      const index = 1.02 ** (i / 12)
      if (i <= 48) available += 850 * index
      else {
        const need = 2600 * index
        unpaid += Math.max(0, need - available * 0.785)
        available = Math.max(0, available - need / 0.785)
      }
    }
    expect(path.shortfall).toBeCloseTo(unpaid, 6)
    expect(path.depleted).toBe(true)
    expect(path.final).toBe(0)
  })
  it('uses independent links and reproduces terminal summaries without generating a grid', () => {
    for (const source of ['timeline', 'retirement'] as const) {
      const settings = { ...defaultRisk, paths: 500, source, expectedReturn: -40 }
      expect(simulationInputs({ ...defaultPlan, goal: 1 }, settings).target).toEqual(400_000)
      expect(() => simulate(defaultPlan, settings)).toThrow(RangeError)
      const result = simulatePaths(defaultPlan, settings, undefined, sources, true)
      const last = result.points.at(-1)!
      const summary = simulateSummary({ ...defaultPlan, rate: 20, goal: 1 }, settings, sources)
      expect(summary).toEqual({
        median: last.p50,
        p10: last.p10,
        p90: last.p90,
        depletion: result.depleted / 500,
        target: result.endedAbove / 500,
      })
    }
  })
  it('matches generated monthly investment schedules even when return and fees change at phase boundaries', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            months: fc.integer({ min: 1, max: 36 }),
            deposit: fc.integer({ min: 0, max: 1000 }),
            withdrawal: fc.integer({ min: 0, max: 850 }),
            rate: fc.integer({ min: -40, max: 28 }),
            fee: fc.integer({ min: 0, max: 9 }),
            inflation: fc.integer({ min: -5, max: 7 }),
            timing: fc.constantFrom('begin' as const, 'end' as const),
          }),
          { minLength: 1, maxLength: 5 },
        ),
        (segments) => {
          const s = {
            transactions: [],
            phases: segments.map((p) => ({
              ...defaultTimeline.phases[0],
              ...p,
              withdrawalChange: 'inflation' as const,
            })),
          }
          const original = timeline(20000, s)
          const model = compileSource(
            { ...defaultPlan, initial: 20000 },
            { ...options, source: 'timeline' },
            { timeline: s },
          )
          const sampled = model.run((i) => model.rates[i])
          expect(sampled.final).toBeCloseTo(original.final.closing, 6)
          expect(sampled.shortfall).toBeCloseTo(original.totals.shortfall, 6)
          expect(sampled.depleted).toBe(original.depletionMonth !== null)
        },
      ),
      { seed: 619, numRuns: 60 },
    )
  })
})

describe('two-axis sensitivity', () => {
  function grid(
    source: 'calculator' | 'timeline' | 'retirement',
    x: GridAxis,
    y: GridAxis,
    metric: GridMetric,
    phase = 0,
  ) {
    return sensitivity(
      defaultPlan,
      { ...options, source, grids: { [source]: { x, y, metric, phase } } },
      sources,
    )
  }
  it('prices a calculator grid in real terms and isolates invalid real cells', () => {
    const data = grid('calculator', 'fee', 'inflation', 'real')
    const baseline = calculate(defaultPlan)
    expect(data.cells[data.origin[0]][data.origin[1]]!.value).toBe(baseline.final.closing)
    for (const [i, row] of data.cells.entries()) {
      for (const [j, item] of row.entries()) {
        const account = calculate({ ...defaultPlan, fee: data.x[j] })
        expect(item!.value).toBeCloseTo(account.final.closing / (1 + data.y[i] / 100) ** 25, 5)
      }
    }
    const extreme = sensitivity(
      { ...defaultPlan, inflation: -99 },
      {
        ...options,
        grids: { calculator: { x: 'return', y: 'initial', metric: 'real', phase: 0 } },
      },
    )
    expect(extreme.cells.flat().every((item) => item === null)).toBe(true)
  })
  it('isolates the selected timeline phase, keeping transaction dates intact', () => {
    const data = grid('timeline', 'contribution', 'return', 'earnings', 1)
    data.cells.forEach((row, i) =>
      row.forEach((cell, j) => {
        const [a, b] = sources.timeline.phases
        const adjusted = {
          ...sources.timeline,
          phases: [a, { ...b, deposit: data.x[j], rate: data.y[i] }],
        }
        expect(cell!.value).toBe(timeline(10_000, adjusted).totals.net)
      }),
    )
  })
  it('measures retirement capital and signed surplus at the selected age', () => {
    const funding = grid('retirement', 'retirementAge', 'expenses', 'funding')
    const required = grid('retirement', 'retirementAge', 'expenses', 'required')
    funding.cells.forEach((row, i) =>
      row.forEach((cell, j) => {
        const model = projectRetirement({
          ...retirement,
          retirementAge: funding.x[j],
          expenses: funding.y[i],
        })
        expect(cell!.value).toBe(model.surplus - model.fundingGap)
        expect(required.cells[i][j]!.value).toBe(model.atRetirement.minimum)
      }),
    )
  })
  it('marks terminal target attainment separately for each pair', () => {
    const data = grid('calculator', 'initial', 'contribution', 'goal')
    for (const item of data.cells.flat())
      expect(item!.value).toEqual(Number(item!.final >= 400_000))
  })
  it('rejects invalid sources, metrics and duplicate dimensions without rejecting legacy risks', () => {
    expect(validRisk(defaultRisk)).toBe(true)
    expect(validRisk({ ...options, source: 'goals' })).toBe(false)
    const base = riskGrid(options)
    for (const patch of [
      { x: 'return' },
      { y: 'expenses' },
      { metric: 'required' },
      { phase: -1 },
      { unrelated: 1 },
    ]) {
      expect(validRisk({ ...options, grids: { calculator: { ...base, ...patch } } })).toBe(false)
    }
  })
})
