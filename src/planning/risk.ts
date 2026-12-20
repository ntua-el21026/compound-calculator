import {
  type Plan,
  type Flow,
  Sum,
  schedule,
  validate,
  month,
  year,
  netLogRate,
  withdrawalTolerance,
  grossLogRate,
} from '../finance'

export interface RiskSettings {
  // Null keeps these fields linked to the active calculator plan.
  expectedReturn: number | null
  target: number | null
  volatility: number
  paths: number
  seed: number
}

export const sampleSizes = [500, 2000, 5000, 10000]
export const defaultRisk: RiskSettings = {
  expectedReturn: null,
  target: null,
  volatility: 15,
  paths: 2000,
  seed: 1729,
}

export const simulationInputs = (plan: Plan, settings: RiskSettings) => ({
  expectedReturn: settings.expectedReturn ?? Math.expm1(grossLogRate(plan)) * 100,
  target: settings.target ?? plan.goal ?? 400_000,
})

export const riskRange = {
  expectedReturn: (v: number) => Number.isFinite(v) && v >= -95 && v <= 100,
  target: (v: number) => Number.isFinite(v) && v > 0 && v <= 1e12,
  volatility: (v: number) => Number.isFinite(v) && v >= 0 && v <= 100,
  seed: (v: number) => Number.isInteger(v) && v >= 1 && v <= 2_147_483_646,
}

export function validRisk(value: unknown): value is RiskSettings {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).some((key) => !Object.hasOwn(defaultRisk, key))
  )
    return false
  const s = value as RiskSettings
  return (
    (s.expectedReturn === null || riskRange.expectedReturn(s.expectedReturn)) &&
    (s.target === null || riskRange.target(s.target)) &&
    riskRange.volatility(s.volatility) &&
    sampleSizes.includes(s.paths) &&
    riskRange.seed(s.seed)
  )
}

export interface RiskPath {
  final: number
  depleted: boolean
  shortfall: number
  reached: boolean
  closes: number[]
}

interface Event {
  tick: number
  begin: boolean
  deposit: boolean
  amount: number
}

// Compile the two independent payment schedules once, then reuse the sorted events
// in every path. Each monthly return is uniform in log space between cash events.
export function compilePath(plan: Plan) {
  const errors = Object.values(validate(plan))
  if (errors.length) throw new RangeError(errors[0])
  const months = plan.years * 12 + plan.months
  const events: Event[][] = Array.from({ length: months }, () => [])
  function add(flow: Flow | null, deposit: boolean) {
    const source = schedule(flow)
    const total = new Sum()
    while (source.tick < months * month || (!source.atStart && source.tick === months * month)) {
      const tick = source.tick,
        amount = source.payment()
      if (!amount) break
      total.add(amount)
      // Payments exactly on a boundary settle in the month they belong to.
      const bucket = Math.floor((tick - (source.atStart ? 0 : 1)) / month)
      events[bucket].push({ tick, begin: source.atStart, deposit, amount })
    }
  }
  add(plan.deposit, true)
  add(plan.withdrawal, false)
  for (const window of events) {
    window.sort(
      (a, b) =>
        a.tick - b.tick ||
        Number(a.begin) - Number(b.begin) ||
        Number(b.deposit) - Number(a.deposit),
    )
  }
  const fee = -Math.log1p(-plan.fee / 100)
  return (annualLogRate: (monthIndex: number) => number): RiskPath => {
    const balance = new Sum(plan.initial)
    const deposits = new Sum(),
      withdrawals = new Sum(),
      shortfall = new Sum()
    let depleted = false,
      reached = plan.goal !== null && plan.initial >= plan.goal
    const closes = [plan.initial]
    let last = 0
    function accrue(tick: number, rate: number) {
      if (tick === last) return
      const exponent = rate * ((tick - last) / year)
      if (exponent < -0.5) balance.set(balance.value * Math.exp(exponent))
      else balance.add(balance.value * Math.expm1(exponent))
      last = tick
    }

    for (let i = 0; i < months; i++) {
      const rate = netLogRate(annualLogRate(i), fee)
      for (const e of events[i]) {
        accrue(e.tick, rate)
        if (e.deposit) {
          balance.add(e.amount)
          deposits.add(e.amount)
        } else {
          const available = balance.value
          withdrawals.add(Math.min(available, e.amount))
          const roundoff = withdrawalTolerance(
            plan.initial,
            deposits.value,
            withdrawals.value,
            available,
            e.amount,
          )
          if (e.amount >= available - roundoff) {
            if (e.amount > available + roundoff) shortfall.add(e.amount - available)
            balance.set(0)
            depleted = true
          } else balance.add(-e.amount)
        }
      }
      accrue((i + 1) * month, rate)
      reached ||=
        plan.goal !== null && balance.value + 2 * Number.EPSILON * balance.value >= plan.goal
      if ((i + 1) % 12 === 0 || i + 1 === months) closes.push(balance.value)
    }
    return { final: balance.value, shortfall: shortfall.value, depleted, reached, closes }
  }
}

// Annual effective returns in percentage points. The end of a partial year uses
// the corresponding geometric fraction of the last annual factor.
export function riskPath(plan: Plan, annualReturns: readonly number[]): RiskPath {
  if (annualReturns.length !== plan.years + Number(plan.months > 0))
    throw new RangeError('Provide one return for each full or partial year.')
  const rates = Array.from(annualReturns, (rate) => {
    if (!Number.isFinite(rate) || rate <= -100) throw new RangeError('Invalid annual return.')
    return Math.log1p(rate / 100)
  })
  return compilePath(plan)((i) => rates[Math.floor(i / 12)])
}
