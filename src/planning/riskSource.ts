import { calculate, checked, grossLogRate, month, type Plan } from '../finance'
import { projectRetirement, type RetirementSettings } from './retirement'
import { timeline, type TimelineSettings } from './timeline'
import {
  compilePath,
  metTarget,
  eventPath,
  riskRange,
  simulationInputs,
  type RiskEvent,
  type RiskPath,
  type RiskSettings,
  type RiskSources,
} from './risk'

export type RiskModel = {
  rates: number[]
  run: ReturnType<typeof eventPath>
  steady: RiskPath
  monthly: number[]
  logPrices: number
}

export function riskMonths(plan: Plan, settings: RiskSettings, sources: RiskSources) {
  if (settings.source === 'timeline')
    return sources.timeline?.phases.reduce((n, p) => n + p.months, 0) ?? 0
  if (settings.source === 'retirement') {
    const s = sources.retirement
    return s ? (s.lifeExpectancy - s.age) * 12 : 0
  }
  return plan.years * 12 + plan.months
}

// Calculator cash events do not depend on inflation. Large deflators can
// invalidate a purchasing-power report without affecting any nominal outcome.
export function riskPlan(plan: Plan, settings: RiskSettings): Plan {
  const { target } = simulationInputs(plan, settings)
  return {
    ...plan,
    inflation: null,
    goal: target,
    ...(settings.expectedReturn === null
      ? {}
      : { rate: settings.expectedReturn, convention: 'apy' as const }),
  }
}

function steady(monthly: number[], target: number, depleted: boolean, shortfall: number): RiskPath {
  return {
    final: monthly.at(-1)!,
    shortfall,
    depleted,
    reached: monthly.some((v, i) => metTarget(v, target, i)),
    closes: monthly.filter((_, i) => i % 12 === 0 || i === monthly.length - 1),
  }
}

function settle(events: RiskEvent[], i: number, begin: boolean, incoming: number, wanted: number) {
  const tick = (i + Number(!begin)) * month
  if (incoming) events.push({ tick, begin, deposit: true, amount: incoming })
  if (wanted) events.push({ tick, begin, deposit: false, amount: wanted })
}

function timelineSource(initial: number, s: TimelineSettings, target: number): RiskModel {
  const projection = timeline(initial, s, { nominalOnly: true })
  const monthly = projection.rows.map((row) => row.closing)
  const rates: number[] = [],
    fees: number[] = []
  let logPrices = 0
  const events = projection.rows.slice(1).map((row, i) => {
    const phase = s.phases[row.phase - 1]
    rates.push(Math.log1p(phase.rate / 100))
    fees.push(-Math.log1p(-phase.fee / 100))
    logPrices += Math.log1p(phase.inflation / 100) / 12
    const items: RiskEvent[] = []
    if (phase.timing === 'begin') {
      settle(items, i, true, row.recurringDeposit, row.recurringWithdrawal)
      settle(items, i, false, row.oneDeposit, row.oneWithdrawal)
    } else settle(items, i, false, row.deposits, row.requested)
    return items
  })
  return {
    rates,
    monthly,
    logPrices,
    run: eventPath(initial, target, events, fees),
    steady: steady(
      monthly,
      target,
      projection.depletionMonth !== null,
      projection.totals.shortfall,
    ),
  }
}

function retirementSource(s: RetirementSettings, target: number, unit?: 1 | 100 | 1000): RiskModel {
  const projection = projectRetirement(s, { nominalOnly: true, unit })
  const monthly = projection.monthly.map((row) => row.balance)
  const start = (s.retirementAge - s.age) * 12
  const rates: number[] = []
  const events = projection.monthly.slice(1).map((row, i) => {
    rates.push(Math.log1p((i < start ? s.growth : s.returnAfter) / 100))
    const items: RiskEvent[] = []
    // Requests are already grossed up for tax, after indexing pension and
    // expenses. Convert an unfunded gross request back to missed net spending.
    settle(items, i, false, row.saving, row.requested)
    return items
  })
  return {
    rates,
    monthly,
    logPrices: (Math.log1p(s.inflation / 100) * events.length) / 12,
    run: eventPath(s.investments, target, events, Array(events.length).fill(0), 1 - s.tax / 100),
    steady: steady(monthly, target, projection.depletionMonth !== null, projection.totalShortfall),
  }
}

export function compileSource(plan: Plan, settings: RiskSettings, sources: RiskSources): RiskModel {
  const { expectedReturn, target } = simulationInputs(plan, settings)
  if (!riskRange.target(target)) throw new RangeError('Invalid risk target.')
  if (settings.source === 'timeline') {
    if (!sources.timeline) throw new RangeError('Missing timeline.')
    return timelineSource(plan.initial, sources.timeline, target)
  }
  if (settings.source === 'retirement') {
    if (!sources.retirement) throw new RangeError('Missing retirement model.')
    return retirementSource(sources.retirement, target, sources.unit)
  }
  if (settings.expectedReturn !== null && !riskRange.expectedReturn(expectedReturn))
    throw new RangeError('Invalid rate.')
  const base = riskPlan(plan, settings)
  const projection = calculate(base)
  const monthly = projection.monthly.map((row) => row.closing)
  return {
    rates: Array(projection.final.month).fill(grossLogRate(base)),
    monthly,
    run: compilePath(base),
    steady: steady(
      monthly,
      target,
      projection.depletionYears !== null,
      projection.final.totalShortfall,
    ),
    logPrices: (Math.log1p((plan.inflation ?? 0) / 100) * projection.final.month) / 12,
  }
}

export function realBalance(value: number, logPrices: number) {
  // A subnormal nominal balance has lost precision. Severe deflation
  // could amplify it into a material amount that cannot be reconstructed.
  if (
    logPrices < Math.log(Number.MIN_VALUE) - Math.log(Number.EPSILON) &&
    value < Number.MIN_VALUE / Number.EPSILON
  )
    return null
  if (!value || !logPrices) return value
  // Combine in log space before exponentiation to avoid an overflowing deflator.
  return checked(Math.exp(Math.log(value) - logPrices))
}
