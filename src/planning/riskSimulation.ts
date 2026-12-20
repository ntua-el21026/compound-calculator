import { calculate, type Plan } from '../finance'
import {
  simulationInputs,
  metTarget,
  validRisk,
  type RiskSettings,
  type RiskSources,
  type RiskPath,
} from './risk'
import { compileSource, realBalance, riskPlan } from './riskSource'
import { sensitivity } from './riskGrid'
export interface Scenario {
  final: number
  depleted: boolean
  shortfall: number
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
  monthly?: Percentiles[]
  realMedian: number | null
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

function scenario(run: () => RiskPath): Scenario | null {
  try {
    const { final, depleted, shortfall } = run()
    return { final, depleted, shortfall }
  } catch (e) {
    if (e instanceof RangeError) return null
    throw e
  }
}

function quantiles(sample: Float64Array, month: number): Percentiles {
  sample.sort()
  return {
    month,
    p10: percentile(sample, 0.1),
    p25: percentile(sample, 0.25),
    p50: percentile(sample, 0.5),
    p75: percentile(sample, 0.75),
    p90: percentile(sample, 0.9),
  }
}

function samplePaths(
  plan: Plan,
  settings: RiskSettings,
  sources: RiskSources,
  mode: 'monthly' | 'annual' | 'final',
  progress?: (value: number) => void,
) {
  if (!validRisk(settings)) throw new RangeError('Invalid simulation settings.')
  const model = compileSource(plan, settings, sources)
  const { rates, steady, run } = model
  const { target } = simulationInputs(plan, settings)
  const { paths, seed } = settings
  const sigma = settings.volatility / 100
  const drift = rates.map((rate) => rate - (sigma * sigma) / 2)
  const scale = sigma * Math.sqrt(12)
  const normal = normals(seed)
  const draw = (month: number) => drift[month] + scale * normal()
  const months = rates.length
  const dates =
    mode === 'monthly' ? model.monthly : mode === 'final' ? [steady.final] : steady.closes
  // Identical paths need only one observation per date. Counts still refer to the full requested sample.
  const samples = dates.map(() => new Float64Array(sigma && months ? paths : 1))
  let reached = 0,
    endedAbove = 0,
    depleted = 0,
    shortfalls = 0
  if (!sigma || !months) {
    samples.forEach((s, i) => s.fill(dates[i]))
    if (steady.reached) reached = paths
    if (metTarget(steady.final, target, months)) endedAbove = paths
    if (steady.depleted) depleted = paths
    if (steady.shortfall > 0) shortfalls = paths
  } else {
    for (let i = 0; i < paths; i++) {
      const path = run(
        draw,
        mode === 'monthly'
          ? (m, v) => {
              samples[m][i] = v
            }
          : undefined,
      )
      if (mode === 'annual') for (let j = 0; j < samples.length; j++) samples[j][i] = path.closes[j]
      else if (mode === 'final') samples[0][i] = path.final
      if (path.reached) reached++
      if (metTarget(path.final, target, months)) endedAbove++
      if (path.depleted) depleted++
      if (path.shortfall > 0) shortfalls++
      if ((i + 1) % (paths / 10) === 0) progress?.((i + 1) / paths)
    }
  }
  return { model, samples, reached, endedAbove, depleted, shortfalls }
}

export function simulateSummary(plan: Plan, settings: RiskSettings, sources: RiskSources = {}) {
  const { samples, endedAbove, depleted } = samplePaths(plan, settings, sources, 'final')
  const { p10, p50, p90 } = quantiles(samples[0], 0)
  return {
    p10,
    median: p50,
    p90,
    target: endedAbove / settings.paths,
    depletion: depleted / settings.paths,
  }
}

// The workspace runs the sensitivity grid independently, so changing a metric
// never restarts the seeded simulation. Comparison jobs retain just one date.
export function simulatePaths(
  plan: Plan,
  settings: RiskSettings,
  progress?: (value: number) => void,
  sources: RiskSources = {},
  monthly = false,
): RiskResult {
  const { model, samples, reached, endedAbove, depleted, shortfalls } = samplePaths(
    plan,
    settings,
    sources,
    monthly ? 'monthly' : 'annual',
    progress,
  )
  const { rates, run, steady, logPrices } = model
  const months = rates.length
  const rows = samples.map((sample, i) => quantiles(sample, monthly ? i : Math.min(i * 12, months)))
  const points = monthly ? rows.filter((p) => p.month % 12 === 0 || p.month === months) : rows
  const shock = Math.log(0.7)
  const cases = {
    steady: { final: steady.final, depleted: steady.depleted, shortfall: steady.shortfall },
    slow: scenario(() =>
      run((i) => {
        const reduced = Math.expm1(rates[i]) - 0.02
        if (reduced <= -1) throw new RangeError('Invalid stress return.')
        return Math.log1p(reduced)
      }),
    ),
    early: scenario(() => run((i) => rates[i] + (i < 12 ? shock : 0))),
    late: scenario(() => run((i) => rates[i] + (i >= months - 12 ? shock : 0))),
  }
  let realMedian: number | null = null
  try {
    // For zero risk the calculator can recover purchasing power even when
    // both the nominal principal and price index underflow on their own.
    if (
      !settings.volatility &&
      (settings.source ?? 'calculator') === 'calculator' &&
      plan.inflation !== null
    ) {
      realMedian = calculate({ ...riskPlan(plan, settings), inflation: plan.inflation }).final.real
    } else realMedian = realBalance(points.at(-1)!.p50, logPrices)
  } catch (e) {
    if (!(e instanceof RangeError)) throw e
  }
  return {
    points,
    monthly: monthly ? rows : undefined,
    reached,
    endedAbove,
    depleted,
    shortfalls,
    realMedian,
    cases,
    distribution:
      !settings.volatility || !months
        ? [{ low: steady.final, high: steady.final, count: settings.paths }]
        : distribution(samples.at(-1)!),
  }
}

export function simulate(
  plan: Plan,
  settings: RiskSettings,
  progress?: (value: number) => void,
  sources: RiskSources = {},
  options: { monthly?: boolean } = {},
) {
  return {
    ...simulatePaths(plan, settings, progress, sources, options.monthly),
    sensitivity: sensitivity(plan, settings, sources),
  }
}
