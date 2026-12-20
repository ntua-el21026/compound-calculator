import { calculate } from '../finance'
import { thresholdValue, minorScale } from '../finance/currency'
import type { Session } from '../library'
import { solveGoal, goalTarget } from './goals'
import { timeline } from './timeline'
import { projectRetirement } from './retirement'
import { simulateSummary } from './riskSimulation'

function evaluate<T>(run: () => T) {
  try {
    return run()
  } catch (error) {
    if (error instanceof RangeError) return null
    throw error
  }
}
// A numerical limit in one model must not hide valid results in another.
export function compareSession({ calculator: c, models: m }: Session) {
  const plan = c.plans[c.active]
  const unit = minorScale(c.currency)
  const { closing, earnings, month } = calculate({ ...plan, inflation: null }).final
  const solution = evaluate(() => solveGoal({ plan, unit, settings: m.goals }))
  const retirement = evaluate(() => {
    const r = projectRetirement(m.retirement, { unit })
    return {
      portfolio: r.atRetirement.balance,
      minimum: r.atRetirement.minimum,
      fi: r.fiMonth,
      funded: r.firstShortfall === null,
      shortfall: thresholdValue(r.totalShortfall, 'up', unit),
      final: r.final.balance,
    }
  })
  return {
    month,
    closing,
    earnings,
    target: goalTarget(m.goals),
    solution: solution?.status === 'solved' ? solution.value : null,
    timeline: evaluate(() => timeline(plan.initial, m.timeline).final.closing),
    retirement,
    risk: evaluate(() => simulateSummary(plan, m.risk, { ...m, unit })),
  }
}
export type Comparison = ReturnType<typeof compareSession>
