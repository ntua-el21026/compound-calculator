import { calculate, type Plan } from '../finance'
import {
  compilePath,
  riskRange,
  simulationInputs,
  validRisk,
  type RiskSettings,
  type RiskPath,
} from './risk'

export interface Scenario {
  final: number
  depleted: boolean
  shortfall: number
}
export interface Sensitivity {
  months: number[]
  returns: number[]
  cells: (Scenario | null)[][]
}
export interface Percentiles {
  month: number
  p10: number
  p25: number
  p50: number
  p75: number
  p90: number
}
export interface RiskResult {
  points: Percentiles[]
  reached: number
  endedAbove: number
  depleted: number
  shortfalls: number
  distribution: { low: number; high: number; count: number }[]
  cases: { steady: Scenario; slow: Scenario | null; early: Scenario | null; late: Scenario | null }
  sensitivity: Sensitivity
}

export type RiskMessage = { progress: number } | { result: RiskResult } | { failed: true }

// MINSTD, modulus 2^31 - 1. The largest product is below 2^53.
// Both uniforms are strictly inside (0, 1), including for the smallest seed.
function normals(seed: number) {
  function uniform() {
    seed = (48271 * seed) % 2_147_483_647
    return seed / 2_147_483_647
  }
  let spare: number | undefined
  return () => {
    if (spare !== undefined) {
      const z = spare
      spare = undefined
      return z
    }
    const length = Math.sqrt(-2 * Math.log(uniform()))
    const angle = 2 * Math.PI * uniform()
    spare = length * Math.sin(angle)
    return length * Math.cos(angle)
  }
}

function percentile(sorted: Float64Array, probability: number) {
  const pos = (sorted.length - 1) * probability
  const i = Math.floor(pos)
  return sorted[i] + (sorted[Math.ceil(pos)] - sorted[i]) * (pos - i)
}

function distribution(sorted: Float64Array) {
  const low = sorted[0],
    high = sorted[sorted.length - 1]
  if (low === high) return [{ low, high, count: sorted.length }]
  const bins = 10
  // Use the very same boundaries for display and assignment. The last bin
  // includes its right endpoint. All other bins exclude that endpoint.
  let start = 0
  return Array.from({ length: bins }, (_, i) => {
    const from = low + (high - low) * (i / bins)
    const to = i === bins - 1 ? high : low + (high - low) * ((i + 1) / bins)
    let stop = start
    while (stop < sorted.length && (i === bins - 1 || sorted[stop] < to)) stop++
    const count = stop - start
    start = stop
    return { low: from, high: to, count }
  })
}

function constant(plan: Plan): RiskPath {
  const r = calculate(plan)
  return {
    final: r.final.closing,
    shortfall: r.final.totalShortfall,
    depleted: r.depletionYears !== null,
    reached: r.goalMonth !== null,
    closes: r.yearly.map((row) => row.closing),
  }
}

function scenario(run: () => RiskPath): Scenario | null {
  try {
    const { final, depleted, shortfall } = run()
    return { final, depleted, shortfall }
  } catch (e) {
    // An extreme stress or sensitivity cell need not invalidate the main run.
    if (e instanceof RangeError) return null
    throw e
  }
}

function heatmap(base: Plan, rate: number): Sensitivity {
  const term = base.years * 12 + base.months
  const step = term >= 120 ? 60 : term >= 48 ? 24 : term >= 12 ? 6 : 1
  const before = Math.min(4, Math.floor(term / step))
  const after = Math.min(4, Math.floor((1200 - term) / step))
  const first = Math.max(4 - after, Math.min(2, before))
  const months = Array.from({ length: 5 }, (_, i) => term + step * (i - first))
  const returns = [4, 2, 0, -2, -4].map((delta) => rate + delta)
  const cells = returns.map((rate) =>
    months.map((m) =>
      scenario(() =>
        constant({ ...base, convention: 'apy', rate, years: Math.floor(m / 12), months: m % 12 }),
      ),
    ),
  )
  return { months, returns, cells }
}

export function simulate(
  plan: Plan,
  settings: RiskSettings,
  progress?: (value: number) => void,
): RiskResult {
  if (!validRisk(settings)) throw new RangeError('Invalid simulation settings.')
  const { expectedReturn, target } = simulationInputs(plan, settings)
  if (!riskRange.expectedReturn(expectedReturn) || !riskRange.target(target))
    throw new RangeError('Invalid annual return or target.')
  const base: Plan = { ...plan, goal: target, convention: 'apy', rate: expectedReturn }
  const steady = constant(settings.expectedReturn === null ? { ...plan, goal: target } : base)
  const run = compilePath(base)
  const months = base.years * 12 + base.months
  const logRate = Math.log1p(expectedReturn / 100)
  const { paths, seed } = settings
  const sigma = settings.volatility / 100
  const drift = logRate - (sigma * sigma) / 2
  // Each call supplies an annualized log rate, integrated for one month.
  const scale = sigma * Math.sqrt(12)
  const normal = normals(seed)
  const draw = () => drift + scale * normal()
  const samples = steady.closes.map(() => new Float64Array(paths))
  let reached = 0,
    endedAbove = 0,
    depleted = 0,
    shortfalls = 0
  for (let i = 0; i < paths; i++) {
    const path = sigma ? run(draw) : steady
    for (let j = 0; j < samples.length; j++) samples[j][i] = path.closes[j]
    if (path.reached) reached++
    if (path.final + (months ? 2 * Number.EPSILON * path.final : 0) >= target) endedAbove++
    if (path.depleted) depleted++
    if (path.shortfall > 0) shortfalls++
    if ((i + 1) % (paths / 10) === 0) progress?.((i + 1) / paths)
  }
  const points = samples.map((sample, i) => {
    sample.sort()
    return {
      month: Math.min(i * 12, months),
      p10: percentile(sample, 0.1),
      p25: percentile(sample, 0.25),
      p50: percentile(sample, 0.5),
      p75: percentile(sample, 0.75),
      p90: percentile(sample, 0.9),
    }
  })
  // The shock multiplies the gross growth factor by 0.70 for one year.
  const shock = logRate + Math.log(0.7)
  const cases = {
    steady: { final: steady.final, depleted: steady.depleted, shortfall: steady.shortfall },
    slow: scenario(() => constant({ ...base, rate: expectedReturn - 2 })),
    early: scenario(() => run((i) => (i < 12 ? shock : logRate))),
    late: scenario(() => run((i) => (i >= months - 12 ? shock : logRate))),
  }
  return {
    points,
    reached,
    endedAbove,
    depleted,
    shortfalls,
    distribution: distribution(samples[samples.length - 1]),
    cases,
    sensitivity: heatmap(base, expectedReturn),
  }
}
