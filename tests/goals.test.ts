import { describe, expect, it } from 'vitest'
import * as fc from 'fast-check'
import { calculate, defaultPlan, type Plan } from '../src/finance'
import { defaultGoals, solveGoal, validGoals, type GoalSettings } from '../src/planning/goals'

const flat = { ...defaultPlan, rate: 0, years: 1, initial: 0, deposit: null }
function solve(
  plan: Plan,
  mode: GoalSettings['mode'],
  target: number,
  basis: GoalSettings['basis'] = 'nominal',
  unit: 1 | 100 = 100,
) {
  const result = solveGoal({
    plan,
    settings: {
      ...defaultGoals,
      mode,
      basis,
      ...(mode === 'withdrawal' ? { reserve: target } : { target }),
    },
    unit,
  })
  if (result.status !== 'solved') throw new Error(result.status)
  return result
}

describe('Goal Planner', () => {
  it('finds the least recurring payment on the currency lattice', () => {
    const result = solve(defaultPlan, 'contribution', 500000)
    const i = 0.07 / 12
    const factor = (1 + i) ** 300
    const amount = ((500000 - 10000 * factor) * i) / (factor - 1)
    expect(result.value).toBe(Math.ceil(amount * 100) / 100)
    expect(result.solved.final.closing).toBeGreaterThanOrEqual(500000)
    expect(solve(flat, 'contribution', 1000, 'nominal', 1).value).toBe(84)
    expect(solve({ ...flat, initial: 1000 }, 'contribution', 1000).value).toBe(0)
  })

  it('rounds minimum deposits up and sustainable draws down at three decimal places', () => {
    const request = { plan: flat, settings: { ...defaultGoals, target: 1000 }, unit: 1000 as const }
    expect(solveGoal(request)).toMatchObject({ status: 'solved', value: 83.334 })
    expect(
      solveGoal({
        ...request,
        plan: { ...flat, initial: 1000 },
        settings: { ...defaultGoals, mode: 'withdrawal' },
      }),
    ).toMatchObject({ status: 'solved', value: 83.333 })
  })
  it('preserves partial periods, escalation, recurring timing and fully paid withdrawals', () => {
    const plan: Plan = {
      ...flat,
      years: 1,
      months: 3,
      deposit: { ...defaultPlan.deposit!, frequency: 4, timing: 'begin', change: 10 },
      withdrawal: { ...defaultPlan.deposit!, amount: 100, frequency: 1 },
    }
    const result = solve(plan, 'contribution', 5000)
    expect(result.value).toBe(1000)
    expect(result.plan.deposit).toEqual({ ...plan.deposit, amount: 1000 })
    expect(result.solved.final.closing).toBe(5000)
    const early: Plan = {
      ...flat,
      deposit: { ...defaultPlan.deposit!, frequency: 1, amount: 200 },
      withdrawal: { ...defaultPlan.deposit!, frequency: 1, timing: 'begin', amount: 100 },
    }
    expect(solve(early, 'initial', 200).value).toBe(100)
  })

  it('searches each month, including early reversals and overflow after attainment', () => {
    expect(solve({ ...flat, initial: 100 }, 'duration', 100).value).toBe(0)
    const extreme = solveGoal({
      plan: defaultPlan,
      unit: 100,
      settings: { ...defaultGoals, mode: 'duration', basis: 'real', inflation: -99, target: 12000 },
    })
    expect(extreme).toMatchObject({ status: 'solved', value: 1, current: null })
    const reversing: Plan = {
      ...flat,
      deposit: defaultPlan.deposit,
      withdrawal: { ...defaultPlan.deposit!, amount: 6000, frequency: 1 },
    }
    expect(solve(reversing, 'duration', 5000).value).toBe(10)
    const fast: Plan = { ...flat, initial: 100, convention: 'monthly', rate: 100 }
    expect(solve(fast, 'duration', 399).value).toBe(2)
    expect(solve({ ...flat, initial: 1000, inflation: -10 }, 'duration', 1100, 'real').value).toBe(
      11,
    )
  })

  it('solves in stated rate units for all conventions and accounts for fees', () => {
    const plan = { ...flat, initial: 10000, years: 10, fee: 1 }
    const target = 20000,
      net = 2 ** 0.1 / 0.99
    for (const [type, rate] of [
      [{ convention: 'apy' }, 100 * (net - 1)],
      [{ convention: 'monthly' }, 100 * (net ** (1 / 12) - 1)],
      [{ compound: 23 }, 2300 * (net ** (1 / 23) - 1)],
      [{ compound: 'continuous' }, 100 * Math.log(net)],
    ] as const) {
      const result = solve({ ...plan, ...type }, 'rate', target)
      expect(result.value).toBe(Math.ceil(rate * 1e6) / 1e6)
      expect(calculate({ ...result.plan, rate: result.value - 1e-6 }).final.closing).toBeLessThan(
        target,
      )
    }
    expect(solve({ ...flat, initial: 1000, convention: 'apy' }, 'rate', 900).value).toBe(-10)
  })

  it('discounts purchasing power and transfers the nominal equivalent', () => {
    const result = solve({ ...flat, inflation: 5 }, 'initial', 1000, 'real')
    expect(result.value).toBe(1050)
    expect(result.plan.goal).toBeCloseTo(1050, 8)
    expect(result.solved.final.real).toBeCloseTo(1000, 8)
  })

  it('finds sustainable withdrawals, allowing exact depletion only without shortfalls', () => {
    const result = solve({ ...flat, initial: 1200 }, 'withdrawal', 0)
    expect(result.value).toBe(100)
    expect(result.solved.final.totalShortfall).toBe(0)
    expect(result.solved.final.closing).toBe(0)
    expect(solve({ ...flat, initial: 1300 }, 'withdrawal', 100).value).toBe(100)
    const monthly = 0.06 / 12
    expect(solve({ ...flat, rate: 6, initial: 200000, years: 20 }, 'withdrawal', 0).value).toBe(
      Math.floor(((200000 * monthly) / (1 - (1 + monthly) ** -240)) * 100) / 100,
    )
  })

  it('recovers viable plans when the baseline exceeds the real balance limit', () => {
    const plan = { ...flat, initial: 1000000, years: 25 }
    const settings: GoalSettings = {
      ...defaultGoals,
      mode: 'initial',
      basis: 'real',
      inflation: -50,
      target: 1000000,
    }
    const result = solveGoal({ plan, settings, unit: 100 })
    expect(result).toMatchObject({ status: 'solved', current: null, value: 0.03 })
    const drawing = solveGoal({
      plan: { ...plan, initial: 3000000 },
      settings: { ...settings, mode: 'withdrawal', inflation: -46 },
      unit: 100,
    })
    expect(drawing).toMatchObject({ status: 'solved', current: null, value: 10000 })
  })
  it('distinguishes no events, impossible cases, invalid imports and amount limits', () => {
    expect(() => solve({ ...flat, years: 0 }, 'contribution', 100)).toThrow('no-period')
    expect(() => solve({ ...flat, years: 0 }, 'rate', 100)).toThrow('no-period')
    expect(() => solve(flat, 'withdrawal', 100)).toThrow('infeasible')
    expect(() => solve(flat, 'duration', 1)).toThrow('infeasible')
    expect(() => solve(flat, 'rate', 1)).toThrow('infeasible')
    expect(() => solve({ ...flat, rate: 1000, initial: 1e12 }, 'initial', 1)).toThrow('limit')
    for (const bad of [
      { bogus: true },
      { target: Infinity },
      { reserve: -1 },
      { reserve: NaN },
      { mode: 'foo' },
      { target: 0 },
      { inflation: -100 },
      { basis: null },
      { target: '100' },
    ])
      expect(validGoals({ ...defaultGoals, ...bad })).toBe(false)
    expect(validGoals(defaultGoals)).toBe(true)
  })

  it('preserves the full century of daily deposits and withdrawals', () => {
    const plan = {
      ...defaultPlan,
      years: 100,
      initial: 0,
      rate: 0,
      deposit: { ...defaultPlan.deposit!, amount: 200, frequency: 365 },
      withdrawal: { ...defaultPlan.deposit!, amount: 100, frequency: 365 },
    }
    const target = 36500 * 100
    expect(solve(plan, 'duration', target).value).toBe(1200)
    expect(solve(plan, 'contribution', target).value).toBe(200)
    expect(solve(plan, 'withdrawal', target).value).toBe(100)
    expect(solve(plan, 'rate', target).value).toBe(0)
  })
  it('inverts mixed schedules without changing their conventions or payment timing', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(4, 12, 26, 52, 365),
        fc.constantFrom(1, 2, 4, 12),
        fc.boolean(),
        fc.integer({ min: 1, max: 10 }),
        fc.integer({ min: 0, max: 11 }),
        fc.integer({ min: -500, max: 1300 }),
        (deposits, draws, early, years, months, rate) => {
          const plan: Plan = {
            ...defaultPlan,
            initial: 50000,
            rate: rate / 100,
            years,
            months,
            fee: 0.65,
            deposit: {
              amount: 50,
              frequency: deposits,
              timing: early ? 'begin' : 'end',
              adjustment: 'fixed',
              change: 5,
            },
            withdrawal: {
              amount: 100,
              frequency: draws,
              timing: early ? 'end' : 'begin',
              adjustment: 'percent',
              change: 2,
            },
          }
          const target = calculate(plan).final.closing
          expect(solve(plan, 'initial', target).value).toBe(50000)
          expect(solve(plan, 'contribution', target).value).toBe(50)
          expect(solve(plan, 'rate', target).value).toBe(plan.rate)
          expect(solve(plan, 'withdrawal', target).value).toBe(100)
        },
      ),
      { seed: 408, numRuns: 24 },
    )
  })
  it('matches independently discounted principal over randomized APY and inflation pairs', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -500, max: 1500 }),
        fc.integer({ min: -250, max: 750 }),
        fc.integer({ min: 1, max: 360 }),
        fc.integer({ min: 1, max: 100000 }),
        (growth, inflation, months, target) => {
          const exact = target * ((1 + inflation / 10000) / (1 + growth / 10000)) ** (months / 12)
          const result = solve(
            {
              ...flat,
              convention: 'apy',
              rate: growth / 100,
              inflation: inflation / 100,
              years: Math.floor(months / 12),
              months: months % 12,
            },
            'initial',
            target,
            'real',
          )
          expect(result.value).toBeGreaterThanOrEqual(exact - 1e-7)
          expect(result.value).toBeLessThanOrEqual(exact + 0.0100001)
        },
      ),
      { seed: 8433, numRuns: 60 },
    )
  })
})
