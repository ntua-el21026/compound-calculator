import { calculate, defaultPlan, validate, type Plan, type Projection, type Row } from '../finance'

export const goalModes = ['contribution', 'initial', 'duration', 'rate', 'withdrawal'] as const
export interface GoalSettings {
  mode: (typeof goalModes)[number]
  target: number
  reserve: number
  basis: 'nominal' | 'real'
  inflation: number | null
}

export const defaultGoals: GoalSettings = {
  mode: 'contribution',
  target: 500_000,
  reserve: 0,
  basis: 'nominal',
  inflation: null,
}

export const goalTarget = (s: GoalSettings) => (s.mode === 'withdrawal' ? s.reserve : s.target)

export function validGoals(value: unknown): value is GoalSettings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const s = value as GoalSettings
  return (
    Object.keys(s).every((key) => Object.hasOwn(defaultGoals, key)) &&
    goalModes.includes(s.mode) &&
    (s.basis === 'nominal' || s.basis === 'real') &&
    Number.isFinite(s.target) &&
    s.target <= 1e12 &&
    s.target > 0 &&
    Number.isFinite(s.reserve) &&
    s.reserve >= 0 &&
    s.reserve <= 1e12 &&
    (s.inflation === null ||
      (Number.isFinite(s.inflation) && s.inflation > -100 && s.inflation <= 1000))
  )
}

export type GoalResult =
  | { status: 'invalid' | 'infeasible' | 'no-period' | 'limit' }
  | { status: 'solved'; value: number; plan: Plan; current: Projection | null; solved: Projection }

export interface GoalRequest {
  plan: Plan
  settings: GoalSettings
  unit: 1 | 100 | 1000
}

function tryCalculate(plan: Plan) {
  try {
    return calculate(plan)
  } catch (error) {
    if (error instanceof RangeError) return null
    throw error
  }
}

function horizon(plan: Plan, months: number): Plan {
  return { ...plan, years: Math.floor(months / 12), months: months % 12 }
}

export function goalBalance(row: Row, basis: GoalSettings['basis']) {
  return basis === 'real' ? row.real! : row.closing
}

// The first qualifying month can precede a later decline. Search the actual
// observations, shortening the series only when the arithmetic limit intervenes.
function firstHit(plan: Plan, meets: (row: Row) => boolean) {
  let low = 0,
    high = 1200
  while (low <= high) {
    const months = high === 1200 ? high : Math.floor((low + high) / 2)
    const projection = tryCalculate(horizon(plan, months))
    if (!projection) {
      high = months - 1
      continue
    }
    const hit = projection.monthly.find(meets)
    if (hit) return { status: 'found', months: hit.month } as const
    if (projection.final.totalShortfall || months === 1200) return { status: 'infeasible' } as const
    low = months + 1
  }
  return { status: 'limit' } as const
}

const rateScale = 1_000_000

export function minimumRate(plan: Plan) {
  if (plan.convention !== 'apr') return -100 + 1 / rateScale
  if (plan.compound === 'continuous') return -1000
  return Math.max(-1000, -100 * plan.compound + 1 / rateScale)
}

// Search an integer lattice so the displayed payment or rate also works
// when entered into the calculator. All predicates use the event engine.
export function solveGoal({ plan, settings, unit }: GoalRequest): GoalResult {
  if (
    !validGoals(settings) ||
    Object.keys(validate(plan)).length ||
    ![1, 100, 1000].includes(unit)
  ) {
    return { status: 'invalid' }
  }
  const { basis, mode } = settings
  const target = goalTarget(settings)
  const base = {
    ...plan,
    inflation: basis === 'real' ? (settings.inflation ?? plan.inflation ?? 2) : plan.inflation,
    goal: null,
  }
  const current = tryCalculate(base)

  function meets(row: Row) {
    const value = goalBalance(row, basis)
    const residue = row.month ? 2 * Number.EPSILON * value : 0
    return row.totalShortfall === 0 && value + residue >= target
  }

  function result(candidate: Plan, value: number): GoalResult {
    const months = candidate.years * 12 + candidate.months
    const equivalent =
      basis === 'nominal'
        ? target
        : target * Math.exp(Math.log1p(candidate.inflation! / 100) * (months / 12))
    const plan = { ...candidate, goal: equivalent > 0 && equivalent <= 1e12 ? equivalent : null }
    const solved = tryCalculate(plan)
    if (!solved || !meets(solved.final)) return { status: 'limit' }
    return { status: 'solved', plan, value, current, solved }
  }

  if (mode === 'duration') {
    const hit = firstHit(base, meets)
    if (hit.status !== 'found') return hit
    return result(horizon(base, hit.months), hit.months)
  }

  // A new inflation assumption can overflow the comparison without
  // ruling out a smaller revised balance. Keep a nominal search anchor.
  const baseline = current ?? tryCalculate(plan)
  if (!baseline) return { status: 'limit' }
  const withdrawal = mode === 'withdrawal'
  const flow = (withdrawal ? plan.withdrawal : plan.deposit) ?? defaultPlan.deposit!
  if (
    mode !== 'initial' &&
    (!baseline.final.month ||
      (mode !== 'rate' && flow.timing === 'end' && baseline.final.month * flow.frequency < 12))
  ) {
    return { status: 'no-period' }
  }

  function change(value: number): Plan {
    switch (mode) {
      case 'initial':
        return { ...base, initial: value }
      case 'rate':
        return { ...base, rate: value }
      case 'withdrawal':
        return { ...base, withdrawal: { ...flow, amount: value } }
      default:
        return { ...base, deposit: { ...flow, amount: value } }
    }
  }

  const scale = mode === 'rate' ? rateScale : unit
  let low = mode === 'rate' ? Math.round(minimumRate(plan) * scale) : 0
  let high = (mode === 'rate' ? 1000 : 1e12) * scale
  const anchor =
    mode === 'rate'
      ? plan.rate
      : mode === 'initial'
        ? plan.initial
        : ((withdrawal ? plan.withdrawal : plan.deposit)?.amount ?? 0)

  const mostFavorable = tryCalculate(change(withdrawal ? 0 : high / scale))
  if (mostFavorable && !meets(mostFavorable.final)) return { status: 'infeasible' }
  let best: number | null = null
  let overflow = false
  while (low <= high) {
    const middle = Math.floor((low + high) / 2)
    const value = middle / scale
    const trial = tryCalculate(change(value))
    if (!trial) {
      // Narrow toward the known valid plan. An overflow never counts as success.
      overflow = true
      const onlyRealOverflow =
        !current && tryCalculate({ ...change(value), inflation: null }) !== null
      if (onlyRealOverflow ? !withdrawal : value > anchor) high = middle - 1
      else low = middle + 1
      continue
    }
    const ok = meets(trial.final)
    if (ok) best = value
    if (ok === withdrawal) low = middle + 1
    else high = middle - 1
  }
  if (best === null) return { status: overflow ? 'limit' : 'infeasible' }
  return result(change(best), best)
}
