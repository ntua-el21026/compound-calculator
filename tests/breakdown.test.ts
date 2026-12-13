import { describe, expect, it } from 'vitest'
import { breakdownCsv, columnsFor, periodLabel } from '../src/breakdown'
import { calculate, defaultPlan } from '../src/finance'

describe('growth breakdown and CSV', () => {
  it('exports the initial investment exactly once for a zero horizon', () => {
    const { yearly } = calculate({ ...defaultPlan, years: 0 })
    const csv = breakdownCsv(yearly, 'EUR', 'yearly')
    expect(csv).not.toContain('Inflation-adjusted')
    expect(csv.trimEnd().split('\r\n').slice(1)).toEqual([
      'Start,0,10000.00,0.00,0.00,0.00,0.00,0.00,10000.00,0.00,10000.00',
    ])
  })

  it('reports the full and partial years with their correct payment totals', () => {
    const { yearly } = calculate({ ...defaultPlan, rate: 0, years: 1, months: 3 })
    const lines = breakdownCsv(yearly, 'EUR', 'yearly').trimEnd().split('\r\n')
    expect(lines[1]).toMatch(/^Start,0,/)
    expect(lines[2]).toMatch(/^Year 1,12,10000\.00,6000\.00,/)
    expect(lines[3]).toMatch(/^Year 2 \(3 mo\),15,16000\.00,1500\.00,/)
    expect(lines[3]).toMatch(/,17500\.00$/)
    expect(periodLabel(1, 'yearly')).toBe('Year 1 (1 mo)')
  })

  it.each(['monthly', 'yearly'] as const)(
    'exports complete %s reports including all rows beyond page one',
    (mode) => {
      const projection = calculate({
        ...defaultPlan,
        years: 100,
        rate: 2,
        fee: 0.8,
        inflation: 2.5,
      })
      const rows = projection[mode]
      const lines = breakdownCsv(rows, 'USD', mode).trimEnd().split('\r\n')
      expect(lines).toHaveLength((mode === 'monthly' ? 1200 : 100) + 2)
      expect(lines[0]).toContain('"Closing balance (USD)","Inflation-adjusted balance (USD)"')
      const columns = columnsFor(rows)
      rows.forEach((row, i) => {
        const fields = lines[i + 1].split(',')
        expect(fields).toHaveLength(columns.length + 2)
        expect(fields[1]).toBe(String(row.month))
        columns.forEach(({ key }, j) => {
          expect(fields[j + 2]).toMatch(/^-?\d+\.\d{2}$/)
          expect(Number(fields[j + 2])).toBeCloseTo(row[key]!, 2)
        })
      })
      expect(Number(lines.at(-1)!.split(',').at(-2))).toBeCloseTo(projection.final.closing, 2)
    },
  )

  it('distinguishes requested and paid amounts when a withdrawal exhausts the account', () => {
    const { monthly } = calculate({
      ...defaultPlan,
      initial: 100,
      rate: 0,
      years: 0,
      months: 1,
      deposit: null,
      withdrawal: defaultPlan.deposit,
    })
    const lines = breakdownCsv(monthly, 'EUR', 'monthly').trimEnd().split('\r\n')
    expect(lines[0]).toContain(
      '"Requested withdrawals (EUR)","Fulfilled withdrawals (EUR)","Withdrawal shortfall (EUR)"',
    )
    expect(lines[2]).toMatch(/^Month 1,1,100\.00,0\.00,500\.00,100\.00,400\.00,/)
  })

  it('respects JPY precision and preserves negative earnings as numeric cells', () => {
    const { yearly } = calculate({
      ...defaultPlan,
      initial: 1000,
      rate: -10,
      compound: 1,
      years: 1,
      deposit: null,
    })
    const lines = breakdownCsv(yearly, 'JPY', 'yearly').trimEnd().split('\r\n')
    expect(lines[2]).toBe('Year 1,12,1000,0,0,-100,0,-100,1000,-100,900')
  })
})
