import type { Flow, Plan, Projection, Row } from './model'
import { validate } from './validate'

export { defaultPlan, type Flow, type Plan, type Projection, type Row } from './model'
export { validate } from './validate'

// LCM of 365, 52 and 12. Every supported payment and report date is integral.
export const year = 56_940
export const month = year / 12

// The opening balance is an input. Only subsequent observations accumulate
// arithmetic roundoff, as in the deterministic calculator.
export function metTarget(balance: number, target: number, month: number) {
  return balance + (month ? 2 * Number.EPSILON * balance : 0) >= target
}

export function checked(amount: number) {
  if (!Number.isFinite(amount) || Math.abs(amount) > 1e13) {
    throw new RangeError(
      'Projected amounts exceed 10 trillion. Reduce the horizon, rate or payments.',
    )
  }
  return amount
}

// Kahan summation retains small changes over tens of thousands of daily payments.
export class Sum {
  private error = 0
  value: number

  constructor(initial = 0) {
    this.value = initial
  }

  add(amount: number) {
    const increment = amount - this.error
    const next = checked(this.value + increment)
    this.error = next - this.value - increment
    this.value = next
  }

  set(amount: number) {
    this.value = checked(amount)
    this.error = 0
  }
}

export function grossLogRate({ rate, convention, compound }: Plan) {
  if (convention === 'apy') return Math.log1p(rate / 100)
  if (convention === 'monthly') return 12 * Math.log1p(rate / 100)
  return compound === 'continuous' ? rate / 100 : compound * Math.log1p(rate / (100 * compound))
}

export function schedule(flow: Flow | null) {
  const step = flow ? year / flow.frequency : Infinity
  const atStart = flow?.timing === 'begin'
  // Zero flows have no economic effect. A positive fixed change can turn a
  // zero starting amount into the first actual payment in year two.
  const firstYear = flow?.amount
    ? 0
    : flow?.adjustment === 'fixed' && flow.change > 0
      ? year
      : Infinity
  return {
    atStart,
    tick: firstYear + (atStart ? 0 : step),
    payment() {
      if (!flow) return 0
      // An end payment exactly on the anniversary still belongs to the prior year.
      const periodYear = Math.floor((this.tick - (atStart ? 0 : step)) / year)
      const amount =
        flow.adjustment === 'fixed'
          ? Math.max(0, flow.amount + periodYear * flow.change)
          : flow.amount * (1 + flow.change / 100) ** periodYear
      // An exhausted declining schedule stays at zero.
      this.tick = amount > 0 ? this.tick + step : Infinity
      return amount
    },
  }
}

type Snapshot = Pick<
  Row,
  | 'month'
  | 'closing'
  | 'real'
  | 'invested'
  | 'earnings'
  | 'totalDeposits'
  | 'totalWithdrawals'
  | 'totalRequested'
  | 'totalShortfall'
  | 'totalGross'
  | 'totalFees'
>

function report(current: Snapshot, previous: Snapshot = current): Row {
  return {
    ...current,
    opening: previous.closing,
    deposits: current.totalDeposits - previous.totalDeposits,
    withdrawals: current.totalWithdrawals - previous.totalWithdrawals,
    requested: current.totalRequested - previous.totalRequested,
    shortfall: current.totalShortfall - previous.totalShortfall,
    gross: current.totalGross - previous.totalGross,
    fees: current.totalFees - previous.totalFees,
    net: current.earnings - previous.earnings,
  }
}

// Cancellation of previous payments can leave a few ULPs of the original
// principal. Limit the tolerance to a tiny fraction of this payment too.
export function withdrawalTolerance(
  initial: number,
  deposits: number,
  withdrawals: number,
  available: number,
  amount: number,
) {
  return Math.min(
    // A long history of large deposits must not hide a 0.001 shortfall.
    0.0001,
    2 * Number.EPSILON * Math.max(initial, deposits, withdrawals, available),
    Math.min(amount, available) * 1e-10,
  )
}

export function netLogRate(grossRate: number, feeRate: number) {
  // An exactly offsetting fee can differ by one or two ULPs after rate conversion.
  return Math.abs(grossRate - feeRate) <= 2 * Number.EPSILON * feeRate ? 0 : grossRate - feeRate
}

export function calculate(plan: Plan): Projection {
  const errors = Object.values(validate(plan))
  if (errors.length) throw new RangeError(errors[0])

  const grossRate = grossLogRate(plan)
  const feeRate = -Math.log1p(-plan.fee / 100)
  const netRate = netLogRate(grossRate, feeRate)
  const inflationRate = plan.inflation === null ? null : Math.log1p(plan.inflation / 100)
  const horizon = plan.years * year + plan.months * month
  const deposit = schedule(plan.deposit)
  const withdrawal = schedule(plan.withdrawal)

  const balance = new Sum(plan.initial)
  const deposits = new Sum()
  const withdrawals = new Sum()
  const requested = new Sum()
  const shortfall = new Sum()
  const gross = new Sum()
  const fees = new Sum()
  const net = new Sum()
  let depletionYears: number | null = null
  let goalMonth: number | null = null
  let goalShortfall: number | null = null
  let lastPayment = 0
  const monthly: Row[] = []
  const yearly: Row[] = []

  function pay(tick: number, atStart: boolean) {
    if (deposit.tick === tick && deposit.atStart === atStart) {
      const amount = deposit.payment()
      deposits.add(amount)
      balance.add(amount)
    }
    if (withdrawal.tick === tick && withdrawal.atStart === atStart) {
      const amount = withdrawal.payment()
      if (!amount) return
      requested.add(amount)
      const available = balance.value
      const fulfilled = Math.min(available, amount)
      withdrawals.add(fulfilled)
      const roundoff = withdrawalTolerance(
        plan.initial,
        deposits.value,
        withdrawals.value,
        available,
        amount,
      )
      if (amount >= available - roundoff) {
        if (amount > available + roundoff) shortfall.add(amount - available)
        balance.set(0)
        depletionYears ??= tick / year
      } else {
        balance.add(-amount)
      }
    }
  }

  // Read-only accrual from the last cash event. Reports never split an interest interval.
  function accrue(tick: number) {
    if (!balance.value) return { change: 0, gross: 0, fees: 0, closing: 0 }
    const dt = (tick - lastPayment) / year
    const exponent = netRate * dt
    const change = balance.value * Math.expm1(exponent)
    // Integrate B(t) = B(0) exp(netRate * t) once, then attribute earnings and fees
    // using the two log rates. Their difference equals the net change, even at netRate=0.
    const exposure = netRate === 0 ? balance.value * dt : change / netRate
    return {
      change,
      gross: grossRate * exposure,
      fees: feeRate * exposure,
      // expm1 loses the remaining principal for very large negative exponents.
      closing: checked(
        exponent < -0.5 ? balance.value * Math.exp(exponent) : balance.value + change,
      ),
    }
  }

  function observe(tick: number) {
    const pending = accrue(tick)
    const closing = pending.closing
    // Combine exponents before evaluating to avoid 0/0 under severe deflation.
    const real =
      inflationRate === null
        ? null
        : inflationRate === 0 || !balance.value
          ? closing
          : checked(
              balance.value *
                Math.exp((netRate * (tick - lastPayment) - inflationRate * tick) / year),
            )
    const snapshot: Snapshot = {
      month: tick / month,
      closing,
      real,
      invested: checked(plan.initial + deposits.value - withdrawals.value),
      earnings: checked(net.value + pending.change),
      totalDeposits: deposits.value,
      totalWithdrawals: withdrawals.value,
      totalRequested: requested.value,
      totalShortfall: shortfall.value,
      totalGross: checked(gross.value + pending.gross),
      totalFees: checked(fees.value + pending.fees),
    }
    monthly.push(report(snapshot, monthly.at(-1)))
    if (tick % year === 0 || tick === horizon) yearly.push(report(snapshot, yearly.at(-1)))
    if (plan.goal !== null) {
      goalShortfall = metTarget(closing, plan.goal, tick) ? 0 : plan.goal - closing
      if (!goalShortfall) goalMonth ??= snapshot.month
    }
  }

  // End flows settle before the close. Beginning flows belong to the next period.
  // Stop at the horizon before taking any new beginning payments.
  let nextClose = 0
  while (nextClose <= horizon) {
    const tick = Math.min(deposit.tick, withdrawal.tick, nextClose)
    const hasPayment = tick === deposit.tick || tick === withdrawal.tick
    if (hasPayment) {
      const growth = accrue(tick)
      gross.add(growth.gross)
      fees.add(growth.fees)
      net.add(growth.change)
      if (growth.closing < balance.value / 2) balance.set(growth.closing)
      else balance.add(growth.change)
      lastPayment = tick
      pay(tick, false)
    }
    if (tick === nextClose) {
      observe(tick)
      nextClose += month
    }
    if (hasPayment && tick < horizon) pay(tick, true)
  }

  const doubling = Math.LN2 / netRate
  return {
    monthly,
    yearly,
    final: monthly[monthly.length - 1]!,
    apy: Math.expm1(grossRate) * 100,
    netApy: Math.expm1(netRate) * 100,
    doublingYears: plan.initial > 0 && netRate > 0 && Number.isFinite(doubling) ? doubling : null,
    goalMonth,
    goalShortfall,
    depletionYears,
  }
}
