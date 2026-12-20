import type { Plan } from '../finance'
import { riskPath } from './risk'

// Read only the annual table in the unmodified US three-factor CSV. The
// decimal percentages are rounded by the publisher before we reconstruct Rm.
export function readMarket(raw: string) {
  const block = raw.split(/Annual Factors:\s*January-December/i)
  if (block.length !== 2) throw new RangeError()
  const [header, ...lines] = block[1].trim().split(/\r?\n/)
  if (header.replaceAll(/\s/g, '') !== ',Mkt-RF,SMB,HML,RF') throw new RangeError()
  const series: number[] = []
  let start = 0
  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith('Copyright')) break
    const values = line.split(',').map((s) => s.trim())
    if (
      values.length !== 5 ||
      !/^\d{4}$/.test(values[0]) ||
      !values.slice(1).every((s) => /^[+-]?\d+(?:\.\d+)?$/.test(s))
    )
      throw new RangeError()
    const [year, premium, , , rf] = values.map(Number)
    if (!start) start = year
    const total = premium + rf
    if (
      year !== start + series.length ||
      start < 1800 ||
      year > 2200 ||
      total <= -100 ||
      total > 1000 ||
      premium === -99.99 ||
      rf === -99.99 ||
      Math.abs(premium) >= 999 ||
      Math.abs(rf) >= 999
    )
      throw new RangeError()
    series.push(total)
  }
  if (!series.length) throw new RangeError()
  return { start, series }
}

export function replay(plan: Plan, market: ReturnType<typeof readMarket>, first: number) {
  const count = plan.years + Number(plan.months > 0)
  const offset = first - market.start
  if (!Number.isInteger(offset) || offset < 0 || !count || offset + count > market.series.length)
    throw new RangeError()
  const rates = market.series.slice(offset, offset + count)
  return { ...riskPath(plan, rates), rates }
}
