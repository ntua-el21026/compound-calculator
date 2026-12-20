import { describe, expect, it } from 'vitest'
import * as fc from 'fast-check'
import { calculate, defaultPlan } from '../src/finance'
import {
  defaultTimeline,
  timeline,
  validTimeline,
  type Phase,
  type Transaction,
} from '../src/planning/timeline'

const phase = (patch: Partial<Phase> = {}): Phase => ({
  months: 12,
  rate: 0,
  inflation: 0,
  fee: 0,
  deposit: 0,
  withdrawal: 0,
  depositChange: 0,
  withdrawalChange: 0,
  timing: 'end',
  ...patch,
})
const project = (initial: number, phases: Phase[], transactions: Transaction[] = []) =>
  timeline(initial, { phases, transactions })

describe('Investment timeline', () => {
  it('carries the exact balance and cumulative price level across partial years', () => {
    const { periods, rows, final } = project(1000, [
      phase({ rate: 10, inflation: 8, fee: 1 }),
      phase({ months: 6, rate: -8, inflation: -2, fee: 0.5 }),
    ])
    const balance = 1000 * 1.1 * 0.99 * Math.sqrt(0.92 * 0.995)
    expect(periods).toEqual([
      { start: 0, end: 12 },
      { start: 12, end: 18 },
    ])
    expect(rows[12].phase).toBe(1)
    expect(rows[13].opening).toBe(rows[12].closing)
    expect(rows[13].phase).toBe(2)
    expect(final.closing).toBeCloseTo(balance, 10)
    expect(final.real).toBeCloseTo(balance / (1.08 * Math.sqrt(0.98)), 10)
  })

  it('distinguishes beginning from closing flows at a boundary', () => {
    const { rows, depletionMonth, totals } = project(
      0,
      [
        phase({ months: 1, withdrawal: 100 }),
        phase({ months: 1, deposit: 50, timing: 'begin', rate: 12 }),
      ],
      [
        { kind: 'deposit', month: 1, amount: 80 },
        { kind: 'withdrawal', month: 2, amount: 40 },
      ],
    )
    expect(depletionMonth).toBe(1)
    expect(rows[1]).toMatchObject({ deposits: 80, closing: 0, withdrawals: 80, shortfall: 20 })
    expect(rows[2].closing).toBeCloseTo(50 * 1.12 ** (1 / 12) - 40, 10)
    expect(totals).toMatchObject({ deposits: 130, requested: 140, withdrawals: 120, shortfall: 20 })
  })

  it('aggregates unsorted simultaneous transactions, caps withdrawals, and preserves first depletion', () => {
    const transactions: Transaction[] = [
      { month: 2, kind: 'withdrawal', amount: 100 },
      { month: 2, kind: 'deposit', amount: 40 },
      { month: 2, kind: 'deposit', amount: 30 },
      { month: 4, kind: 'withdrawal', amount: 100 },
      { month: 3, kind: 'deposit', amount: 10 },
    ]
    const phases = [phase({ months: 4 })]
    const result = project(30, phases, transactions)
    expect(result).toEqual(project(30, phases, transactions.toReversed()))
    expect(result.depletionMonth).toBe(2)
    expect(result.rows[2]).toMatchObject({
      oneDeposit: 70,
      oneWithdrawal: 100,
      shortfall: 0,
      closing: 0,
    })
    expect(result.final).toMatchObject({ shortfall: 90, closing: 0 })
  })

  it('keeps large same-month amounts identical across input permutations', () => {
    const entries = [700000000000.005, 1234567.89, 20.05, 99999999999.005].map((amount) => ({
      month: 1,
      kind: 'deposit' as const,
      amount,
    }))
    const a = project(0, [phase()], entries)
    expect(a).toEqual(project(0, [phase()], [entries[1], entries[0], entries[3], entries[2]]))
    expect(a.final.closing).toBe(800001234586.95)
  })
  it('indexes cash flows on phase anniversaries and resets their bases in each phase', () => {
    const p = phase({
      deposit: 100,
      withdrawal: 20,
      months: 13,
      inflation: 4,
      depositChange: 'inflation',
      withdrawalChange: 10,
    })
    const { rows } = project(0, [
      p,
      { ...p, withdrawalChange: 'inflation', inflation: -5, timing: 'begin' },
    ])
    expect(rows[12]).toMatchObject({ deposits: 100, withdrawals: 20 })
    expect(rows[13]).toMatchObject({ deposits: 104, withdrawals: 22 })
    expect(rows[14]).toMatchObject({ deposits: 100, withdrawals: 20 })
    expect(rows[26]).toMatchObject({ deposits: 95, withdrawals: 19 })
  })

  it('matches a piecewise annuity with a lump sum and independent interest assumptions', () => {
    const { final } = project(
      1000,
      [
        phase({ months: 30, rate: 6, deposit: 75 }),
        phase({ months: 60, rate: 3, withdrawal: 100, timing: 'begin' }),
      ],
      [{ month: 14, kind: 'deposit', amount: 5000 }],
    )
    const i = 1.06 ** (1 / 12),
      j = 1.03 ** (1 / 12)
    const accumulated = 1000 * i ** 30 + (75 * (i ** 30 - 1)) / (i - 1) + 5000 * i ** 16
    expect(final.closing).toBeCloseTo(
      accumulated * j ** 60 - (100 * j * (j ** 60 - 1)) / (j - 1),
      7,
    )
  })

  it('conserves tiny returns and survives severe correlated losses and deflation', () => {
    expect(project(1e8, [phase({ rate: 1e-14 })]).totals.net).toBeCloseTo(1e-8, 20)
    const { final } = project(1, [phase({ months: 1200, rate: -99, inflation: -99 })])
    expect(final.real).toBeCloseTo(1, 11)
    expect(final.closing).toBeGreaterThan(0)
  })

  it('prevents malformed, out-of-bounds, or ambiguous imports', () => {
    expect(validTimeline(defaultTimeline)).toBe(true)
    const good = { phases: [phase()], transactions: [] }
    for (const bad of [
      null,
      [],
      {},
      { ...good, id: 'secret' },
      { ...good, phases: [] },
      { ...good, phases: [null] },
      { ...good, phases: Array(13).fill(phase()) },
      { ...good, phases: [phase({ months: 1200 }), phase()] },
      ...[
        { months: 0 },
        { months: 0.1 },
        { rate: -100 },
        { rate: Infinity },
        { fee: 100 },
        { deposit: NaN },
        { withdrawal: -1 },
        { depositChange: 'unknown' },
        { timing: 'daily' },
        { custom: 'x' },
      ].map((p) => ({ ...good, phases: [{ ...phase(), ...p }] })),
      ...[
        { month: 0 },
        { month: 13 },
        { month: 1.5 },
        { kind: 'fee' },
        { amount: -1 },
        { amount: 0 },
        { label: 'x' },
      ].map((t) => ({ ...good, transactions: [{ month: 1, kind: 'deposit', amount: 1, ...t }] })),
      { ...good, transactions: Array(61).fill({ month: 1, kind: 'deposit', amount: 1 }) },
    ])
      expect(validTimeline(bad)).toBe(false)
    expect(() => project(0, [phase({ rate: 1000, months: 1200, deposit: 1 })])).toThrow(RangeError)
    expect(() => project(0, [phase({ deposit: 1e12 })])).toThrow(RangeError)
    expect(() => project(NaN, [phase()])).toThrow(RangeError)
  })

  it('matches the calculator for a single monthly phase over varied cash flows and timing', () => {
    fc.assert(
      fc.property(
        fc.record({
          months: fc.integer({ min: 1, max: 180 }),
          rate: fc.integer({ min: -40, max: 20 }),
          inflation: fc.integer({ min: -5, max: 10 }),
          fee: fc.integer({ min: 0, max: 5 }),
          timing: fc.constantFrom('begin' as const, 'end' as const),
          deposit: fc.integer({ min: 0, max: 500 }),
          withdrawal: fc.integer({ min: 0, max: 500 }),
          depositChange: fc.integer({ min: -100, max: 10 }),
          withdrawalChange: fc.integer({ min: -100, max: 10 }),
        }),
        (p) => {
          const flow = (amount: number, change: number) => ({
            ...defaultPlan.deposit!,
            amount,
            change,
            timing: p.timing,
          })
          const { final } = calculate({
            ...defaultPlan,
            convention: 'apy',
            rate: p.rate,
            years: Math.floor(p.months / 12),
            months: p.months % 12,
            fee: p.fee,
            inflation: p.inflation,
            deposit: flow(p.deposit, p.depositChange),
            withdrawal: flow(p.withdrawal, p.withdrawalChange),
          })
          const result = project(defaultPlan.initial, [p])
          expect(result.final.closing).toBeCloseTo(final.closing, 6)
          expect(result.final.real).toBeCloseTo(final.real!, 6)
          expect(result.totals.fees).toBeCloseTo(final.totalFees, 6)
          expect(result.totals.shortfall).toBeCloseTo(final.totalShortfall, 6)
        },
      ),
      { seed: 218 },
    )
  })

  it('reconciles all monthly activity under arbitrary phase changes', () => {
    const mixed = fc.array(
      fc.record({
        months: fc.integer({ min: 1, max: 32 }),
        rate: fc.integer({ min: -90, max: 35 }),
        inflation: fc.integer({ min: -10, max: 10 }),
        fee: fc.integer({ min: 0, max: 8 }),
        deposit: fc.integer({ min: 0, max: 1000 }),
        withdrawal: fc.integer({ min: 0, max: 2000 }),
        withdrawalChange: fc.constant('inflation' as const),
        depositChange: fc.integer({ min: -100, max: 50 }),
        timing: fc.constantFrom('begin' as const, 'end' as const),
      }),
      { minLength: 1, maxLength: 6 },
    )
    fc.assert(
      fc.property(mixed, (phases) => {
        const { rows, totals } = project(100, phases, [{ month: 1, kind: 'deposit', amount: 10 }])
        for (const row of rows) {
          expect(row.closing).toBeGreaterThanOrEqual(0)
          expect(row.closing).toBeCloseTo(
            row.opening + row.deposits - row.withdrawals + row.gross - row.fees,
            7,
          )
          expect(row.requested).toBeCloseTo(row.shortfall + row.withdrawals, 7)
        }
        expect(totals.net).toBeCloseTo(totals.gross - totals.fees, 7)
      }),
      { seed: 221 },
    )
  })
})
