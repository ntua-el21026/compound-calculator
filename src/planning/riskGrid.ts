import { calculate, checked, type Plan } from '../finance'
import { projectRetirement } from './retirement'
import { timeline } from './timeline'
import {
  metTarget,
  riskGrid,
  simulationInputs,
  validRisk,
  type RiskSettings,
  type GridAxis,
  type GridMetric,
  type RiskSources,
} from './risk'
import { riskPlan } from './riskSource'

type Values = Partial<Record<GridAxis, number>>
interface Outcome {
  final: number
  value: number
}

export interface Sensitivity {
  x: number[]
  y: number[]
  origin: [number, number]
  cells: (Outcome | null)[][]
}

function domain(axis: GridAxis, center: number, [lower, upper]: number[]) {
  let step: number
  switch (axis) {
    case 'duration':
      step = center >= 120 ? 60 : center >= 48 ? 24 : center >= 12 ? 6 : 1
      break
    case 'return':
    case 'returnAfter':
    case 'retirementAge':
      step = 2
      break
    case 'inflation':
      step = 1
      break
    case 'fee':
      step = 0.25
      break
    default:
      step = center > 0 ? center / 5 : axis === 'initial' ? 5000 : 100
  }
  if (step === 0) step = Number.MIN_VALUE
  if (axis === 'duration' || axis === 'retirementAge') {
    step = Math.max(1, Math.min(step, Math.floor((upper - lower) / 4)))
  }
  const before = Math.min(4, Math.floor((center - lower) / step))
  const after = Math.min(4, Math.floor((upper - center) / step))
  const count = Math.min(5, 1 + before + after)
  const first = Math.max(count - 1 - after, Math.min(2, before))
  return Array.from({ length: count }, (_, i) => center + step * (i - first))
}

function result(
  metric: GridMetric,
  target: number,
  final: number,
  months: number,
  real: number,
  earnings: number,
  required?: number,
  funding?: number,
): Outcome {
  let value: number
  switch (metric) {
    case 'real':
      value = real
      break
    case 'earnings':
      value = earnings
      break
    case 'required':
      value = required!
      break
    case 'funding':
      value = funding!
      break
    case 'goal':
      value = Number(metTarget(final, target, months))
      break
    default:
      value = final
  }
  return { final, value: checked(value) }
}

// Evaluate one copy per cell. Source settings stay untouched. Inflation affects
// indexed cash flows even when the requested output is nominal.
export function sensitivity(
  plan: Plan,
  settings: RiskSettings,
  sources: RiskSources = {},
): Sensitivity {
  if (!validRisk(settings)) throw new RangeError('Invalid risk settings.')
  const grid = riskGrid(settings),
    { target, expectedReturn } = simulationInputs(plan, settings)
  const nominalOnly = grid.metric !== 'real'
  const axisBounds: Partial<Record<GridAxis, number[]>> = {
    duration: [0, 1200],
    initial: [0, 1e12],
    contribution: [0, 1e12],
    fee: [0, 99.99999999999999],
    inflation: [-99.99999999999999, 1000],
    return: [-99.99999999999999, 1000],
    expenses: [0, 1e12],
  }
  let base: Values
  let calculateCell: (input: Values) => Outcome
  if (settings.source === 'retirement') {
    const source = sources.retirement
    if (!source) throw new RangeError('Missing retirement model.')
    base = {
      retirementAge: source.retirementAge,
      expenses: source.expenses,
      contribution: source.saving,
      initial: source.investments,
      return: source.growth,
      returnAfter: source.returnAfter,
      inflation: source.inflation,
    }
    axisBounds.retirementAge = [source.age, source.lifeExpectancy - 1]
    axisBounds.return = axisBounds.returnAfter = axisBounds.inflation = [-50, 100]
    calculateCell = (v) => {
      const s = {
        ...source,
        retirementAge: v.retirementAge!,
        expenses: v.expenses!,
        saving: v.contribution!,
        investments: v.initial!,
        growth: v.return!,
        returnAfter: v.returnAfter!,
        inflation: v.inflation!,
      }
      const p = projectRetirement(s, { nominalOnly, unit: sources.unit })
      const earnings = p.monthly.reduce(
        (total, row) => total + row.drawn - row.saving,
        p.final.balance - s.investments,
      )
      return result(
        grid.metric,
        target,
        p.final.balance,
        p.monthly.length - 1,
        p.final.real,
        earnings,
        p.atRetirement.minimum,
        p.surplus - p.fundingGap,
      )
    }
  } else if (settings.source === 'timeline') {
    const source = sources.timeline
    if (!source) throw new RangeError('Missing timeline.')
    const index = Math.min(grid.phase, source.phases.length - 1)
    const phase = source.phases[index]
    const rest = source.phases.reduce((v, p) => v + p.months, -phase.months)
    axisBounds.duration = [
      Math.max(1, ...source.transactions.map((tx) => tx.month - rest)),
      1200 - rest,
    ]
    axisBounds.inflation = [-99, 1000]
    base = {
      duration: phase.months,
      initial: plan.initial,
      contribution: phase.deposit,
      return: phase.rate,
      fee: phase.fee,
      inflation: phase.inflation,
    }
    calculateCell = (v) => {
      const phases = source.phases.map((p, i) =>
        i === index
          ? {
              ...p,
              months: v.duration!,
              deposit: v.contribution!,
              rate: v.return!,
              fee: v.fee!,
              inflation: v.inflation!,
            }
          : p,
      )
      const p = timeline(v.initial!, { ...source, phases }, { nominalOnly })
      return result(
        grid.metric,
        target,
        p.final.closing,
        p.rows.length - 1,
        p.final.real,
        p.totals.net,
      )
    }
  } else {
    base = {
      duration: plan.years * 12 + plan.months,
      initial: plan.initial,
      contribution: plan.deposit?.amount ?? 0,
      return: expectedReturn,
      fee: plan.fee,
      inflation: plan.inflation ?? 0,
    }
    const riskBase = riskPlan(plan, settings)
    calculateCell = (v) => {
      const deposit = plan.deposit
        ? { ...plan.deposit, amount: v.contribution! }
        : v.contribution
          ? {
              amount: v.contribution,
              frequency: 12,
              timing: 'end' as const,
              adjustment: 'percent' as const,
              change: 0,
            }
          : null
      const p = calculate({
        ...riskBase,
        initial: v.initial!,
        years: Math.floor(v.duration! / 12),
        months: v.duration! % 12,
        ...(v.return === expectedReturn ? {} : { rate: v.return!, convention: 'apy' }),
        deposit,
        fee: v.fee!,
        inflation: nominalOnly ? null : v.inflation!,
      })
      return result(
        grid.metric,
        target,
        p.final.closing,
        p.final.month,
        p.final.real ?? p.final.closing,
        p.final.earnings,
      )
    }
  }
  const values = (axis: GridAxis) => {
    const center = base[axis]!,
      bounds = axisBounds[axis]!
    // A valid nominal APR can have an APY outside the direct input range.
    // Preserve the center and mark only unsupported alternatives unavailable.
    return domain(axis, center, [Math.min(bounds[0], center), Math.max(bounds[1], center)])
  }
  const x = values(grid.x),
    y = values(grid.y).reverse()
  const cells = y.map((row) =>
    x.map((column) => {
      try {
        return calculateCell({ ...base, [grid.x]: column, [grid.y]: row })
      } catch (e) {
        if (e instanceof RangeError) return null
        throw e
      }
    }),
  )
  return { x, y, cells, origin: [y.indexOf(base[grid.y]!), x.indexOf(base[grid.x]!)] }
}
