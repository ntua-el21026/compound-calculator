import { describe, expect, it } from 'vitest'
import * as fc from 'fast-check'
import { defaultRetirement, projectRetirement, validRetirement } from '../src/planning/retirement'

const flat = {
  ...defaultRetirement,
  age: 60,
  retirementAge: 60,
  lifeExpectancy: 61,
  investments: 12000,
  growth: 0,
  returnAfter: 0,
  saving: 0,
  expenses: 1300,
  pension: 300,
  inflation: 0,
}

describe('Retirement and financial independence', () => {
  it.each([
    [1, 356208],
    [100, 356207.15],
    [1000, 356207.144],
  ] as const)('quotes the smallest feasible reserve for currency scale %i', (unit, minimum) => {
    const s = {
      ...defaultRetirement,
      age: 65,
      retirementAge: 65,
      lifeExpectancy: 90,
      expenses: 2500,
      pension: 1000,
      returnAfter: 4,
      inflation: 2,
      tax: 0,
    }
    const exact =
      1500 *
      Array.from({ length: 300 }, (_, i) => (1.02 / 1.04) ** ((i + 1) / 12)).reduce(
        (a, b) => a + b,
        0,
      )
    const funded = projectRetirement({ ...s, investments: minimum }, { unit })
    expect(funded.atRetirement.required).toBeCloseTo(exact, 6)
    expect(funded.atRetirement.minimum).toBe(minimum)
    expect(funded.fiMonth).toBe(0)
    expect(funded.firstShortfall).toBeNull()
    expect(funded.surplus).toBe(0)
    const gap = projectRetirement(
      { ...s, investments: (Math.round(minimum * unit) - 1) / unit },
      { unit },
    )
    expect(gap.fiMonth).toBe(1)
    expect(gap.firstShortfall).toBe(300)
    expect(gap.totalShortfall).toBeGreaterThan(0)
    expect(gap.fundingGap).toBe(1 / unit)
  })
  it('keeps an exact minor-unit reserve when the reverse sum drifts by roundoff', () => {
    const exact = projectRetirement({ ...flat, expenses: 0.1, pension: 0, investments: 1.2 })
    expect(exact.atRetirement.minimum).toBe(1.2)
    expect(exact.fundingGap).toBe(0)
    expect(exact.fiMonth).toBe(0)
    expect(exact.firstShortfall).toBeNull()
  })
  it('distinguishes a funded terminal draw from an earlier exhaustion and a genuine shortfall', () => {
    const exact = projectRetirement(flat)
    expect(exact.atRetirement.required).toBe(12000)
    expect(exact.fiMonth).toBe(0)
    expect(exact.depletionMonth).toBe(12)
    expect(exact.firstShortfall).toBeNull()
    expect(exact.final.balance).toBe(0)
    const gap = projectRetirement({ ...flat, investments: 9000 })
    expect(gap.depletionMonth).toBe(9)
    expect(gap.firstShortfall).toBe(10)
    expect(gap.totalShortfall).toBe(3000)
    expect(gap.fiMonth).toBe(3)
    expect(projectRetirement({ ...flat, investments: 0 }).fiMonth).toBeNull()
    expect(projectRetirement({ ...flat, investments: 11999.99 }).totalShortfall).toBeCloseTo(
      0.01,
      8,
    )
  })
  it('grosses up only the uncovered expenses and taxes only funded withdrawals', () => {
    const result = projectRetirement({ ...flat, tax: 20, investments: 15000 })
    expect(result.atRetirement.required).toBe(15000)
    expect(result.taxesPaid).toBe(3000)
    expect(result.firstShortfall).toBeNull()
    const partial = projectRetirement({ ...flat, tax: 20, investments: 1000 })
    expect(partial.taxesPaid).toBe(200)
    expect(partial.monthly[1].shortfall).toBe(200)
    expect(partial.totalShortfall).toBe(11200)
    const surplus = projectRetirement({ ...flat, pension: 1500, tax: 30, investments: 0 })
    expect(surplus.atRetirement.required).toBe(0)
    expect(surplus.final.balance).toBe(0)
    expect(surplus.firstShortfall).toBeNull()
    expect(surplus.depletionMonth).toBeNull()
  })
  it('prices a pension bridge and stops saving before the first draw', () => {
    const result = projectRetirement({
      ...flat,
      retirementAge: 61,
      lifeExpectancy: 62,
      investments: 0,
      expenses: 2000,
      pension: 1000,
      saving: 2000,
    })
    expect(result.monthly[0].required).toBe(36000)
    expect(result.fiMonth).toBe(9)
    expect(result.atRetirement.balance).toBe(24000)
    expect(result.atRetirement.saving).toBe(2000)
    expect(result.atRetirement.drawn).toBe(0)
    expect(result.monthly[13].saving).toBe(0)
    expect(result.monthly[13].drawn).toBe(1000)
    expect(result.final.balance).toBe(12000)
  })
  it('matches an annuity in real terms at equal return and inflation', () => {
    const result = projectRetirement({
      ...flat,
      retirementAge: 70,
      lifeExpectancy: 90,
      growth: 5,
      returnAfter: 5,
      inflation: 5,
      investments: 0,
      saving: 2000,
    })
    expect(result.atRetirement.balance).toBeCloseTo(240000 * 1.05 ** 10, 6)
    expect(result.atRetirement.required).toBeCloseTo(240000 * 1.05 ** 10, 6)
    expect(result.atRetirement.real).toBeCloseTo(240000, 6)
    expect(result.firstShortfall).toBeNull()
    expect(result.depletionMonth).toBe(360)
    expect(result.final.balance).toBe(0)
  })
  it('preserves a material terminal balance when its present value is very small', () => {
    const result = projectRetirement({
      ...flat,
      age: 30,
      retirementAge: 30,
      lifeExpectancy: 80,
      investments: 20000,
      expenses: 1000,
      pension: 0,
      returnAfter: 79.58563260221291,
    })
    // At 5% monthly growth the €1,000 payment is exactly the interest.
    expect(result.final.balance).toBe(20000)
    expect(result.depletionMonth).toBeNull()
  })
  it('rejects invalid ages, malformed plans, extreme taxes and unsafe projections', () => {
    expect(validRetirement(defaultRetirement)).toBe(true)
    for (const bad of [
      { age: 61 },
      { age: 0 },
      { age: 58.5 },
      { retirementAge: 61 },
      { lifeExpectancy: 60 },
      { inflation: -100 },
      { tax: 100 },
      { tax: -1 },
      { expenses: '2000' },
      { growth: NaN },
      { saving: -1 },
      { extra: true },
      { returnAfter: Infinity },
    ]) {
      expect(validRetirement({ ...flat, ...bad })).toBe(false)
      expect(() => projectRetirement({ ...flat, ...bad } as typeof flat)).toThrow('invalid')
    }
    expect(() => projectRetirement({ ...flat, lifeExpectancy: 115, inflation: 100 })).toThrow(
      '10 trillion',
    )
  })
  it('matches independent discounted sums and reconciles every cash flow over generated plans', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -500, max: 1300 }),
        fc.integer({ min: -300, max: 900 }),
        fc.integer({ min: 0, max: 45 }),
        fc.integer({ min: 0, max: 20 }),
        (growth, inflation, tax, years) => {
          const test = {
            ...defaultRetirement,
            age: 40,
            retirementAge: 40 + years,
            returnAfter: growth / 100,
            inflation: inflation / 100,
            tax,
          }
          const result = projectRetirement(test)
          let discounted = 0
          for (let m = 1; m <= (test.lifeExpectancy - test.retirementAge) * 12; m++) {
            discounted +=
              (((test.expenses - test.pension) / (1 - tax / 100)) *
                (1 + inflation / 10000) ** (years + m / 12)) /
              (1 + growth / 10000) ** (m / 12)
          }
          expect(result.atRetirement.required / discounted).toBeCloseTo(1, 11)
          let discrepancy = 0
          for (const row of result.monthly.slice(1)) {
            const before = result.monthly[row.month - 1].balance
            const rate = row.month <= years * 12 ? test.growth : test.returnAfter
            const expected = before * (1 + rate / 100) ** (1 / 12) + row.saving - row.drawn
            discrepancy = Math.max(
              discrepancy,
              Math.abs(expected - row.balance),
              Math.abs(row.expenses - row.pension - row.drawn + row.taxes - row.shortfall),
            )
          }
          expect(discrepancy).toBeLessThan(0.0001)
        },
      ),
      { seed: 552, numRuns: 80 },
    )
  })
})
