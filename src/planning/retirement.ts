import { checked } from '../finance'
import { thresholdValue } from '../finance/currency'

export interface RetirementSettings {
  age: number
  retirementAge: number
  lifeExpectancy: number
  investments: number
  saving: number
  expenses: number
  pension: number
  growth: number
  returnAfter: number
  inflation: number
  tax: number
}

export const defaultRetirement: RetirementSettings = {
  age: 35,
  retirementAge: 65,
  lifeExpectancy: 90,
  investments: 50_000,
  saving: 600,
  expenses: 2_500,
  pension: 1_000,
  growth: 6,
  returnAfter: 4,
  inflation: 2,
  tax: 0,
}

export const retirementBounds: Record<keyof RetirementSettings, readonly [number, number]> = {
  age: [1, 119],
  retirementAge: [1, 119],
  lifeExpectancy: [2, 120],
  investments: [0, 1e12],
  saving: [0, 1e12],
  expenses: [0, 1e12],
  pension: [0, 1e12],
  growth: [-50, 100],
  returnAfter: [-50, 100],
  inflation: [-50, 100],
  tax: [0, 99.99],
}

export function ageField(field: keyof RetirementSettings) {
  return field === 'age' || field === 'retirementAge' || field === 'lifeExpectancy'
}

export function validField(field: keyof RetirementSettings, value: number) {
  const [min, max] = retirementBounds[field]
  return (
    Number.isFinite(value) &&
    value >= min &&
    value <= max &&
    (!ageField(field) || Number.isInteger(value))
  )
}

export function validRetirement(value: unknown): value is RetirementSettings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const s = value as RetirementSettings
  const keys = Object.keys(defaultRetirement) as (keyof RetirementSettings)[]
  return (
    Object.keys(s).every((key) => Object.hasOwn(defaultRetirement, key)) &&
    keys.every((key) => validField(key, s[key])) &&
    s.age <= s.retirementAge &&
    s.retirementAge < s.lifeExpectancy
  )
}

export interface RetirementMonth {
  month: number
  saving: number
  pension: number
  expenses: number
  requested: number
  drawn: number
  taxes: number
  shortfall: number
  balance: number
  real: number
  required: number
  /** Smallest sufficient amount in the selected currency. */
  minimum: number
}

// Nominal, month-end cash flows. Today's budgets follow the monthly price index.
// The pension begins after the selected retirement age, including in the
// counterfactual where savings stop before pension eligibility.
export function projectRetirement(
  s: RetirementSettings,
  { unit = 100, nominalOnly = false }: { unit?: 1 | 100 | 1000; nominalOnly?: boolean } = {},
) {
  if (!validRetirement(s) || ![1, 100, 1000].includes(unit)) throw new RangeError('invalid')
  const retirement = (s.retirementAge - s.age) * 12
  const months = (s.lifeExpectancy - s.age) * 12
  const logPrices = Math.log1p(s.inflation / 100) / 12
  const before = Math.exp(Math.log1p(s.growth / 100) / 12)
  const after = Math.exp(Math.log1p(s.returnAfter / 100) / 12)
  const keep = 1 - s.tax / 100
  const index = (month: number) => Math.exp(month * logPrices)
  const gross = (month: number) =>
    checked((Math.max(0, s.expenses - (month > retirement ? s.pension : 0)) * index(month)) / keep)

  // One backward pass prices retirement from every possible stopping date.
  const required = new Array<number>(months + 1)
  required[months] = 0
  for (let month = months; month > 0; month--) {
    required[month - 1] = checked((required[month] + gross(month)) / after)
  }

  // Matching a calculated reserve should consume it exactly, even after
  // hundreds of forward steps undo the backward recurrence.
  // Bound the *terminal* effect too. A tiny difference in today's
  // discounted capital may compound into a material ending balance.
  function tolerance(value: number, month: number) {
    const terminalFactor = Math.max(1, after ** (months - month))
    if (Number.EPSILON * value * terminalFactor > 1e-4) return 0
    return Math.min(1e-4 / terminalFactor, 4 * months * Number.EPSILON * value)
  }
  function sufficient(available: number, month: number) {
    return (
      available >= required[month] || required[month] - available <= tolerance(available, month)
    )
  }

  // Smallest signed adjustment on the currency lattice. Test the lower
  // neighbor against the very same reserve predicate used for independence.
  function adjustment(available: number, month: number) {
    const difference = required[month] - available
    const down = thresholdValue(difference, 'down', unit)
    return sufficient(available + down, month) ? down : thresholdValue(difference, 'up', unit)
  }
  let exactReserve = false
  let balance = s.investments
  let working = balance
  let fiMonth: number | null = null
  let depletionMonth: number | null = null
  let firstShortfall: number | null = null
  let totalShortfall = 0
  let taxesPaid = 0
  const monthly: RetirementMonth[] = []

  for (let month = 0; month <= months; month++) {
    const retired = month > retirement
    const prices = index(month)
    const saving = month && !retired ? checked(s.saving * prices) : 0
    const requested = retired ? gross(month) : 0
    const expenses = retired ? checked(s.expenses * prices) : 0
    const pension = retired ? checked(s.pension * prices) : 0
    const accrued = month ? checked(balance * (retired ? after : before)) : balance
    const drawn = exactReserve ? requested : Math.min(requested, accrued)
    const taxes = (drawn * s.tax) / 100
    const margin = Math.min(4 * Number.EPSILON * Math.max(accrued, requested), 1e-4)
    const shortfall = requested - accrued > margin ? (requested - drawn) * keep : 0
    balance = exactReserve ? required[month] : checked(accrued - drawn + saving)
    if (month === retirement) {
      const bound = tolerance(balance, month)
      exactReserve = bound > 0 && Math.abs(balance - required[month]) <= bound
    }
    if (requested > 0 && balance <= margin) {
      balance = 0
      depletionMonth ??= month
    }
    if (shortfall > 0) firstShortfall ??= month
    totalShortfall = checked(totalShortfall + shortfall)
    taxesPaid = checked(taxesPaid + taxes)

    if (fiMonth === null && month < months) {
      // If the selected retirement is underfunded, also test the alternative
      // of continuing to work and save without drawing the pension early.
      working = retired ? checked(working * before + s.saving * prices) : balance
      if (sufficient(working, month)) fiMonth = month
    }
    monthly.push({
      month,
      saving,
      expenses,
      pension,
      requested,
      drawn,
      taxes,
      shortfall,
      balance,
      real: nominalOnly ? balance / prices : checked(balance / prices),
      required: required[month],
      minimum: adjustment(0, month),
    })
  }
  const atRetirement = monthly[retirement]
  const delta = adjustment(atRetirement.balance, retirement)
  return {
    monthly,
    atRetirement,
    fundingGap: Math.max(0, delta),
    surplus: Math.max(0, -delta),
    final: monthly[months],
    fiMonth,
    depletionMonth,
    firstShortfall,
    totalShortfall,
    taxesPaid,
  }
}
