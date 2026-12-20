import { describe, expect, it } from 'vitest'
import { calculate, defaultPlan, validate, type Flow, type Plan, type Row } from '../src/finance'

const flow = (patch: Partial<Flow> = {}): Flow => ({
  amount: 100,
  frequency: 12,
  timing: 'end',
  adjustment: 'percent',
  change: 0,
  ...patch,
})
const plan = (patch: Partial<Plan> = {}): Plan => ({
  ...defaultPlan,
  initial: 1_000,
  rate: 0,
  years: 1,
  deposit: null,
  ...patch,
})
const final = (patch: Partial<Plan>) => calculate(plan(patch)).final

describe('accumulation and annualization', () => {
  it('matches both independent lump-sum references', () => {
    expect(final({ initial: 5000, rate: 5, years: 5 }).closing).toBeCloseTo(6416.79, 2)
    expect(final({ initial: 10000, rate: 5, years: 20, compound: 1 }).closing).toBeCloseTo(
      26532.98,
      2,
    )
  })

  it('reproduces the default by the ordinary annuity formula', () => {
    const { final, apy, netApy } = calculate(defaultPlan)
    const i = 0.07 / 12
    const factor = (1 + i) ** 300
    expect(final.closing).toBeCloseTo(10_000 * factor + (500 * (factor - 1)) / i, 6)
    expect(final.closing).toBeCloseTo(462_290.03, 2)
    expect(final.earnings).toBeCloseTo(302_290.03, 2)
    expect(final.totalDeposits).toBe(150_000)
    expect(final.invested).toBe(160_000)
    expect(apy).toBeCloseTo(7.2290080856, 9)
    expect(netApy).toBe(apy)
    expect(final.real).toBeNull()
  })

  it('supports zero duration with both timings, a target and fees', () => {
    const result = calculate(
      plan({
        years: 0,
        rate: 5,
        fee: 1,
        inflation: 2,
        goal: 1000,
        deposit: flow({ timing: 'begin' }),
        withdrawal: flow(),
      }),
    )
    expect(result.monthly).toEqual(result.yearly)
    expect(result.monthly).toHaveLength(1)
    expect(result.final).toMatchObject({
      closing: 1000,
      real: 1000,
      opening: 1000,
      totalDeposits: 0,
      totalRequested: 0,
      totalFees: 0,
    })
    expect(result.goalMonth).toBe(0)
  })

  it('preserves the annual factor across equivalent conventions and representations', () => {
    const annual = (1 + 0.06 / 12) ** 12
    const expected = 1_000 * annual ** 3.25
    const terms = { years: 3, months: 3 }
    for (const compound of [1, 2, 4, 12, 17, 26, 52, 365, 'continuous'] as const) {
      const rate =
        compound === 'continuous' ? Math.log(annual) : compound * (annual ** (1 / compound) - 1)
      expect(final({ ...terms, compound, rate: rate * 100 }).closing).toBeCloseTo(expected, 8)
      for (const assumed of [
        plan({ ...terms, convention: 'apy', rate: (annual - 1) * 100 }),
        plan({ ...terms, convention: 'monthly', rate: 0.5 }),
      ]) {
        const result = calculate({ ...assumed, compound })
        expect(result.apy).toBeCloseTo(100 * (annual - 1), 10)
        expect(result.final.closing).toBeCloseTo(expected, 9)
        expect(result.final).toEqual(calculate(assumed).final)
      }
    }
  })

  it('applies continuous growth to fractional years and supports high valid returns', () => {
    expect(final({ years: 0, months: 4, rate: 12, compound: 'continuous' }).closing).toBeCloseTo(
      1_000 * Math.exp(0.04),
      10,
    )
    expect(final({ rate: 1000, compound: 1 }).closing).toBeCloseTo(11_000, 9)
  })

  it('retains earnings under small rates and extreme nominal losses', () => {
    expect(final({ rate: 1e-14 }).earnings).toBeCloseTo(1e-13, 24)
    expect(final({ rate: -99, convention: 'monthly' }).closing).toBeCloseTo(1e-21, 32)
    expect(final({ rate: -120, compound: 2 }).closing).toBeCloseTo(160, 10)
    expect(final({ rate: -10, convention: 'apy' }).earnings).toBeCloseTo(-100, 10)
  })

  it('does not turn a zero investment into an overflow at extreme rates', () => {
    const result = calculate(
      plan({ years: 100, rate: 1000, convention: 'monthly', initial: 0, inflation: -99.99 }),
    )
    expect(result.final.closing).toBe(0)
    expect(result.final.real).toBe(0)
    expect(result.doublingYears).toBeNull()
  })
})

describe('cash flow timeline', () => {
  it('reconciles simultaneous deposits and withdrawals with zero interest', () => {
    const row = final({ initial: 0, deposit: flow(), withdrawal: flow({ amount: 60 }) })
    expect(row).toMatchObject({
      closing: 480,
      totalDeposits: 1200,
      totalWithdrawals: 720,
      totalShortfall: 0,
      earnings: 0,
    })
  })

  it('places beginning payments after the close, including at the origin', () => {
    const end = calculate(plan({ initial: 0, deposit: flow(), rate: 12 }))
    const start = calculate(plan({ initial: 0, deposit: flow({ timing: 'begin' }), rate: 12 }))
    expect(start.monthly[0].closing).toBe(0)
    expect(start.monthly[1].closing).toBeCloseTo(101, 10)
    expect(start.final.closing).toBeCloseTo(end.final.closing * 1.01, 9)
    expect(start.final.closing).toBeGreaterThan(end.final.closing)
    expect(start.final.totalDeposits).toBe(1200)
  })

  it('prioritizes ending withdrawals over incoming start deposits at the same tick', () => {
    const result = calculate(
      plan({
        initial: 0,
        years: 0,
        months: 4,
        deposit: flow({ timing: 'begin', frequency: 4 }),
        withdrawal: flow({ amount: 120, frequency: 4 }),
      }),
    )
    expect(result.monthly[3]).toMatchObject({
      closing: 0,
      withdrawals: 100,
      shortfall: 20,
      deposits: 0,
    })
    expect(result.final).toMatchObject({ closing: 100, totalShortfall: 20, deposits: 100 })
    expect(result.depletionYears).toBe(0.25)
  })

  it('agrees with a discounted sum for mixed schedules and a partial horizon', () => {
    const row = final({
      initial: 5000,
      rate: 8,
      compound: 4,
      years: 2,
      months: 5,
      deposit: flow({ frequency: 52, timing: 'begin', amount: 12 }),
      withdrawal: flow({ frequency: 26, amount: 8 }),
    })
    const t = 29 / 12
    const value = (date: number) => 1.02 ** (4 * (t - date))
    let expected = 5000 * value(0)
    for (let i = 0; i < Math.ceil(52 * t); i++) expected += 12 * value(i / 52)
    for (let i = 1; i <= Math.floor(26 * t); i++) expected -= 8 * value(i / 26)
    expect(row.closing).toBeCloseTo(expected, 8)
  })

  it.each([1, 2, 4, 12, 26, 52, 365])(
    'counts full payments without prorating at %i/year',
    (frequency) => {
      const result = calculate(
        plan({
          years: 2,
          months: 7,
          deposit: flow({ amount: 1, timing: 'begin', frequency }),
          withdrawal: flow({ amount: 1, frequency }),
        }),
      )
      for (const row of result.monthly) {
        expect(row.totalDeposits).toBe(Math.ceil((row.month * frequency) / 12))
        expect(row.totalWithdrawals).toBe(Math.floor((row.month * frequency) / 12))
      }
      expect(result.yearly.map((row) => row.month)).toEqual([0, 12, 24, 31])
    },
  )

  it.each(['begin', 'end'] as const)(
    'adjusts each %s payment according to the year of its period start',
    (timing) => {
      const { yearly } = calculate(
        plan({
          years: 3,
          deposit: flow({ timing, change: 10 }),
          withdrawal: flow({ timing, frequency: 4, adjustment: 'fixed', change: -60 }),
        }),
      )
      expect(yearly[1].deposits).toBe(1200)
      expect(yearly[2].deposits).toBeCloseTo(1320, 9)
      expect(yearly[3].deposits).toBeCloseTo(1452, 9)
      expect(yearly.map((row) => row.withdrawals)).toEqual([0, 400, 160, 0])
    },
  )

  it('keeps negative percentage changes nonnegative', () => {
    const result = calculate(plan({ years: 3, deposit: flow({ change: -100 }) }))
    expect(result.yearly.map((row) => row.deposits)).toEqual([0, 1200, 0, 0])
  })

  it('caps withdrawals and records first exhaustion, exact or underfunded', () => {
    const result = calculate(plan({ initial: 250, withdrawal: flow() }))
    expect(result.depletionYears).toBe(0.25)
    expect(result.monthly[3]).toMatchObject({
      withdrawals: 50,
      shortfall: 50,
      requested: 100,
      closing: 0,
    })
    expect(result.final).toMatchObject({
      totalRequested: 1200,
      totalWithdrawals: 250,
      totalShortfall: 950,
    })
    expect(
      calculate(plan({ initial: 100, withdrawal: flow({ timing: 'begin' }) })).depletionYears,
    ).toBe(0)
    expect(
      calculate(plan({ initial: 0, withdrawal: flow({ amount: 0 }) })).depletionYears,
    ).toBeNull()
  })

  it('uses the first eligible close for the goal, including later reversals', () => {
    const result = calculate(
      plan({
        initial: 0,
        deposit: flow(),
        withdrawal: flow({ frequency: 1, amount: 1100 }),
        goal: 500,
      }),
    )
    expect(result.goalMonth).toBe(5)
    expect(result.goalShortfall).toBe(400)
    expect(result.final.closing).toBe(100)
    expect(calculate(plan({ goal: 2000 })).goalMonth).toBeNull()
    expect(calculate(plan({ goal: 1050, deposit: flow({ timing: 'begin' }) })).goalMonth).toBe(1)
  })
})

describe('fees, purchasing power and reports', () => {
  it('matches integrated fee attribution independent of reporting or offsetting daily flows', () => {
    const terms = plan({ initial: 800, rate: 8, convention: 'apy', fee: 2, years: 17, months: 3 })
    const { final, netApy, doublingYears } = calculate(terms)
    const factor = 1.08 * 0.98
    const expected = 800 * factor ** 17.25
    const exposure = (expected - 800) / Math.log(factor)
    expect(final.closing).toBeCloseTo(expected, 9)
    expect(final.totalGross).toBeCloseTo(exposure * Math.log(1.08), 9)
    expect(final.totalFees).toBeCloseTo(-exposure * Math.log(0.98), 9)
    expect(netApy).toBeCloseTo(100 * (factor - 1), 10)
    expect(doublingYears).toBeCloseTo(Math.log(2) / Math.log(factor), 10)
    const offset = flow({ frequency: 365, amount: 1 })
    const split = calculate({ ...terms, deposit: offset, withdrawal: offset }).final
    for (const key of ['closing', 'totalGross', 'totalFees', 'earnings'] as const) {
      expect(split[key]).toBeCloseTo(final[key], 8)
    }
  })

  it('charges fees even when net growth is zero or gross returns are negative', () => {
    const neutral = calculate(plan({ rate: 100, convention: 'apy', fee: 50 }))
    expect(neutral.final.closing).toBeCloseTo(1000, 10)
    expect(neutral.final.totalFees).toBeCloseTo(1000 * Math.LN2, 10)
    expect(neutral.final.totalGross).toBeCloseTo(neutral.final.totalFees, 10)
    expect(neutral.doublingYears).toBeNull()
    const loss = calculate(plan({ rate: -10, compound: 1, fee: 5 }))
    expect(loss.final.closing).toBeCloseTo(855, 10)
    expect(loss.final.totalFees).toBeGreaterThan(0)
    expect(loss.doublingYears).toBeNull()
  })

  it.each([3, -2, 0])('deflates by the effective inflation factor at %i percent', (inflation) => {
    const { monthly } = calculate(plan({ inflation, years: 2, months: 7, deposit: flow() }))
    for (const row of monthly) {
      expect(row.real).toBeCloseTo(
        (1000 + row.month * 100) / (1 + inflation / 100) ** (row.month / 12),
        9,
      )
    }
  })

  it('reconciles every report for deterministic randomized schedules', () => {
    let seed = 13482
    const pick = (limit: number) => {
      seed = (seed * 16807) % 2147483647
      return seed % limit
    }
    const randomFlow = () =>
      flow({
        amount: pick(5000) / 100,
        frequency: [1, 2, 4, 12, 26, 52, 365][pick(7)],
        timing: pick(2) ? 'begin' : 'end',
        adjustment: pick(2) ? 'percent' : 'fixed',
        change: pick(30) - 15,
      })
    function verify(rows: Row[], initial: number) {
      let prior = initial
      for (const row of rows) {
        expect(Object.values(row).every((value) => value === null || Number.isFinite(value))).toBe(
          true,
        )
        expect(row.opening).toBe(prior)
        expect(
          Math.min(row.closing, row.withdrawals, row.deposits, row.fees, row.shortfall),
        ).toBeGreaterThanOrEqual(0)
        expect(row.requested).toBeCloseTo(row.withdrawals + row.shortfall, 7)
        expect(row.earnings).toBeCloseTo(row.totalGross - row.totalFees, 7)
        expect(row.net).toBeCloseTo(row.gross - row.fees, 7)
        expect(row.invested).toBeCloseTo(initial + row.totalDeposits - row.totalWithdrawals, 7)
        expect(row.closing).toBeCloseTo(row.invested + row.earnings, 7)
        expect(row.closing).toBeCloseTo(prior + row.deposits - row.withdrawals + row.net, 7)
        prior = row.closing
      }
    }
    for (let i = 0; i < 32; i++) {
      const terms = plan({
        years: pick(8),
        months: pick(12),
        initial: pick(10000),
        compound: pick(365) + 1,
        rate: pick(35) - 17,
        inflation: pick(10) - 3,
        fee: pick(500) / 100,
        deposit: randomFlow(),
        withdrawal: randomFlow(),
      })
      const { yearly, monthly, final } = calculate(terms)
      verify(monthly, terms.initial)
      verify(yearly, terms.initial)
      expect(monthly).toHaveLength(terms.years * 12 + terms.months + 1)
      expect(yearly.at(-1)?.closing).toBe(final.closing)
      expect(monthly.at(-1)).toEqual(final)
      for (const row of yearly) expect(row.closing).toBe(monthly[row.month].closing)
    }
  })

  it('handles a century of daily cash flows and preserves decimal cents', () => {
    const result = calculate(
      plan({
        initial: 1e12,
        years: 100,
        deposit: flow({ amount: 0.03, timing: 'begin', frequency: 365 }),
        withdrawal: flow({ amount: 0.01, frequency: 365 }),
      }),
    )
    expect(result.monthly).toHaveLength(1201)
    expect(result.yearly).toHaveLength(101)
    expect(result.final.closing).toBe(1e12 + 730)
  })
})

describe('precision at financial boundaries', () => {
  it('avoids false shortfalls, missed depletion and delayed goals with decimal payments', () => {
    for (const amount of [0.1, 0.3, 1.11, 4.14, 8.35, 100.6]) {
      const principal = Number((amount * 12).toFixed(2))
      const result = calculate(plan({ initial: principal, withdrawal: flow({ amount }) }))
      expect(result.depletionYears).toBe(1)
      expect(result.final.closing).toBe(0)
      expect(result.final.totalShortfall).toBe(0)
      const projection = calculate(plan({ initial: 0, deposit: flow({ amount }), goal: principal }))
      expect(projection.goalMonth).toBe(12)
      expect(projection.goalShortfall).toBe(0)
    }
  })

  it('skips inactive schedules but retains later fixed increases from zero', () => {
    const terms = plan({ years: 100, rate: -99.99, inflation: -99.99, convention: 'apy' })
    expect(final({ ...terms, deposit: flow({ amount: 0 }) })).toEqual(final(terms))
    for (const timing of ['begin', 'end'] as const) {
      const deposit = flow({ timing, amount: 0, adjustment: 'fixed', change: 10 })
      const rows = calculate(plan({ years: 3, deposit })).yearly
      expect(rows.map((row) => row.deposits)).toEqual([0, 0, 120, 240])
    }
  })

  it('preserves a 0.001 withdrawal deficit after trillions of cumulative deposits', () => {
    const deposit = { ...defaultPlan.deposit!, amount: 300000000000 }
    const result = calculate({
      ...defaultPlan,
      rate: 0,
      years: 1,
      initial: 0,
      deposit,
      withdrawal: { ...deposit, amount: 300000000000.001 },
    })
    for (const row of result.monthly.slice(1)) expect(row.shortfall).toBeGreaterThan(0.0009)
    expect(result.final.totalShortfall).toBeCloseTo(0.012, 3)
  })
  it('preserves actual cent shortfalls at the upper input limit', () => {
    const row = final({ initial: 1e12 - 0.01, withdrawal: flow({ frequency: 1, amount: 1e12 }) })
    expect(row.totalShortfall).toBeCloseTo(0.01, 2)
  })

  it('does not imply doubling at a numerically neutral rate', () => {
    const result = calculate(plan({ convention: 'apy', rate: 5, fee: (100 * 5) / 105 }))
    expect(result.netApy).toBe(0)
    expect(result.doublingYears).toBeNull()
  })

  it('preserves real value when severe deflation offsets nominal losses', () => {
    const row = final({ years: 100, rate: -99.99, inflation: -99.99, convention: 'apy' })
    expect(row.real).toBeCloseTo(1000, 9)
  })
})

describe('validation', () => {
  it('rejects invalid shapes and nonfinite fields before projecting', () => {
    const invalid = [
      null,
      undefined,
      [],
      {},
      'bad',
      { ...defaultPlan, version: 1 },
      plan({ initial: -1 }),
      plan({ initial: Infinity }),
      plan({ months: NaN }),
      plan({ deposit: flow({ change: NaN }) }),
      plan({ deposit: flow({ amount: -1 }) }),
      plan({ withdrawal: flow({ frequency: 3 }) }),
      plan({ withdrawal: flow({ change: -101 }) }),
      plan({ fee: 100 }),
      plan({ fee: -1 }),
      plan({ inflation: -100 }),
      plan({ goal: 0 }),
      plan({ initial: 1e12 + 1 }),
      plan({ years: 100, months: 1 }),
      plan({ years: -1 }),
      plan({ years: 1.5 }),
      plan({ months: 12 }),
      plan({ compound: 0 }),
      plan({ compound: 1.3 }),
      plan({ compound: 366 }),
      plan({ rate: NaN }),
      plan({ convention: 'monthly', rate: -100 }),
      plan({ convention: 'apy', rate: -100 }),
      plan({ compound: 4, rate: -400 }),
      plan({ compound: 1, rate: -110 }),
      plan({ rate: 1001 }),
      { ...defaultPlan, withdrawal: { ...flow(), timing: 'later' } },
      { ...defaultPlan, convention: 'simple' },
    ]
    for (const entry of invalid) {
      expect(Object.keys(validate(entry)).length).toBeGreaterThan(0)
      expect(() => calculate(entry as Plan)).toThrow(RangeError)
    }
    expect(validate(defaultPlan)).toEqual({})
    expect(validate(plan({ deposit: flow({ amount: -1 }) }))).toHaveProperty(['deposit.amount'])
  })

  it('refuses overflowing balances, real values and payments', () => {
    expect(() => final({ years: 100, rate: 1000 })).toThrow(/10 trillion/)
    expect(() => final({ years: 100, inflation: -90 })).toThrow(/10 trillion/)
    expect(() => final({ years: 100, withdrawal: flow({ change: 1000 }) })).toThrow(/10 trillion/)
    expect(() => final({ deposit: flow({ amount: 1e12 }) })).toThrow(/10 trillion/)
  })
})
