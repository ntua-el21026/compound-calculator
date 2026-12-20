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
  metTarget,
  grossLogRate,
} from '../finance'

import type { RetirementSettings } from './retirement'
import type { TimelineSettings } from './timeline'

export type RiskSource = 'calculator' | 'timeline' | 'retirement'
export interface RiskSources {
  unit?: 1 | 100 | 1000
  timeline?: TimelineSettings
  retirement?: RetirementSettings
}
export type GridAxis =
  | 'duration'
  | 'contribution'
  | 'initial'
  | 'return'
  | 'fee'
  | 'inflation'
  | 'retirementAge'
  | 'expenses'
  | 'returnAfter'
export type GridMetric = 'nominal' | 'real' | 'earnings' | 'required' | 'funding' | 'goal'
export interface GridSettings {
  x: GridAxis
  y: GridAxis
  metric: GridMetric
  phase: number
}
export const axes: Record<RiskSource, GridAxis[]> = {
  calculator: ['duration', 'contribution', 'initial', 'return', 'fee', 'inflation'],
  timeline: ['duration', 'contribution', 'initial', 'return', 'fee', 'inflation'],
  retirement: [
    'retirementAge',
    'expenses',
    'contribution',
    'initial',
    'return',
    'returnAfter',
    'inflation',
  ],
}
export const metrics: Record<RiskSource, GridMetric[]> = {
  calculator: ['nominal', 'real', 'earnings', 'goal'],
  timeline: ['nominal', 'real', 'earnings', 'goal'],
  retirement: ['nominal', 'real', 'earnings', 'goal', 'required', 'funding'],
}
export function riskGrid(settings: RiskSettings): GridSettings {
  const source = settings.source ?? 'calculator'
  return (
    settings.grids?.[source] ??
    (source === 'retirement'
      ? { x: 'retirementAge', y: 'expenses', metric: 'funding', phase: 0 }
      : { x: 'duration', y: 'return', metric: 'nominal', phase: 0 })
  )
}
function validGrid(source: RiskSource, value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const g = value as GridSettings
  return (
    Object.keys(value).length === 4 &&
    axes[source].includes(g.x) &&
    axes[source].includes(g.y) &&
    g.x !== g.y &&
    metrics[source].includes(g.metric) &&
    Number.isInteger(g.phase) &&
    g.phase >= 0 &&
    g.phase < (source === 'timeline' ? 12 : 1)
  )
}
export interface RiskSettings {
  source?: RiskSource
  grids?: Partial<Record<RiskSource, GridSettings>>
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
  target:
    settings.target ??
    ((settings.source ?? 'calculator') === 'calculator' ? plan.goal : null) ??
    400_000,
})

export const riskRange = {
  expectedReturn: (v: number) => Number.isFinite(v) && v >= -95 && v <= 100,
  target: (v: number) => Number.isFinite(v) && v > 0 && v <= 1e12,
  volatility: (v: number) => Number.isFinite(v) && v >= 0 && v <= 100,
  seed: (v: number) => Number.isInteger(v) && v >= 1 && v <= 2_147_483_646,
}

export function changeRiskSource(settings: RiskSettings, source: RiskSource): RiskSettings {
  // Discard an unfinished edit before hiding its field. Keep valid overrides for a return to Calculator.
  const rate = settings.expectedReturn
  if (source !== 'calculator' && rate !== null && !riskRange.expectedReturn(rate))
    return { ...settings, source, expectedReturn: null }
  return { ...settings, source }
}

export function validRisk(value: unknown): value is RiskSettings {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).some(
      (key) => !Object.hasOwn(defaultRisk, key) && key !== 'source' && key !== 'grids',
    )
  )
    return false
  const s = value as RiskSettings
  if (s.source !== undefined && (typeof s.source !== 'string' || !Object.hasOwn(axes, s.source)))
    return false
  if (
    s.grids !== undefined &&
    (!s.grids ||
      typeof s.grids !== 'object' ||
      Array.isArray(s.grids) ||
      Object.entries(s.grids).some(
        ([source, g]) => !Object.hasOwn(axes, source) || !validGrid(source as RiskSource, g),
      ))
  )
    return false
  return (
    (s.expectedReturn === null || riskRange.expectedReturn(s.expectedReturn)) &&
    (s.target === null || riskRange.target(s.target)) &&
    riskRange.volatility(s.volatility) &&
    sampleSizes.includes(s.paths) &&
    riskRange.seed(s.seed)
  )
}

export { metTarget } from '../finance'

export interface RiskPath {
  final: number
  depleted: boolean
  shortfall: number
  reached: boolean
  closes: number[]
}

export interface RiskEvent {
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
  const events: RiskEvent[][] = Array.from({ length: months }, () => [])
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
  return eventPath(
    plan.initial,
    plan.goal,
    events,
    Array(months).fill(-Math.log1p(-plan.fee / 100)),
  )
}

export function eventPath(
  initial: number,
  goal: number | null,
  events: RiskEvent[][],
  fees: readonly number[],
  keep = 1,
) {
  const months = events.length
  return (
    annualLogRate: (monthIndex: number) => number,
    observe?: (i: number, v: number) => void,
  ): RiskPath => {
    const balance = new Sum(initial)
    const deposits = new Sum(),
      withdrawals = new Sum(),
      shortfall = new Sum()
    let depleted = false,
      reached = goal !== null && initial >= goal
    const closes = [initial]
    observe?.(0, initial)
    let last = 0
    function accrue(tick: number, rate: number) {
      if (tick === last) return
      const exponent = rate * ((tick - last) / year)
      if (exponent < -0.5) balance.set(balance.value * Math.exp(exponent))
      else balance.add(balance.value * Math.expm1(exponent))
      last = tick
    }

    for (let i = 0; i < months; i++) {
      const rate = netLogRate(annualLogRate(i), fees[i])
      for (const e of events[i]) {
        accrue(e.tick, rate)
        if (e.deposit) {
          balance.add(e.amount)
          deposits.add(e.amount)
        } else {
          const available = balance.value
          withdrawals.add(Math.min(available, e.amount))
          const roundoff = withdrawalTolerance(
            initial,
            deposits.value,
            withdrawals.value,
            available,
            e.amount,
          )
          if (e.amount >= available - roundoff) {
            if (e.amount > available + roundoff) shortfall.add((e.amount - available) * keep)
            balance.set(0)
            depleted = true
          } else balance.add(-e.amount)
        }
      }
      accrue((i + 1) * month, rate)
      observe?.(i + 1, balance.value)
      reached ||= goal !== null && metTarget(balance.value, goal, i + 1)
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
