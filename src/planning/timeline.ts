import { calculate, checked, defaultPlan, schedule, Sum, withdrawalTolerance } from '../finance'

export interface Phase {
  months: number
  rate: number
  fee: number
  inflation: number
  deposit: number
  withdrawal: number
  depositChange: number | 'inflation'
  withdrawalChange: number | 'inflation'
  timing: 'begin' | 'end'
}

export interface Transaction {
  month: number
  kind: 'deposit' | 'withdrawal'
  amount: number
}

export interface TimelineSettings {
  phases: Phase[]
  transactions: Transaction[]
}

export const phaseLimit = 12
export const transactionLimit = 60
export const monthLimit = 1_200

export const defaultTimeline: TimelineSettings = {
  phases: [
    {
      months: 240,
      rate: 7,
      fee: 0.3,
      inflation: 2,
      deposit: 500,
      withdrawal: 0,
      depositChange: 'inflation',
      withdrawalChange: 0,
      timing: 'end',
    },
    {
      months: 120,
      rate: 4,
      fee: 0.2,
      inflation: 2,
      deposit: 0,
      withdrawal: 2000,
      depositChange: 0,
      withdrawalChange: 'inflation',
      timing: 'end',
    },
  ],
  transactions: [
    { month: 96, kind: 'deposit', amount: 5_000 },
    { month: 180, kind: 'withdrawal', amount: 12_000 },
  ],
}

function matches(value: unknown, pattern: object): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const keys = Object.keys(pattern)
  return Object.keys(value).length === keys.length && keys.every((k) => Object.hasOwn(value, k))
}

function within(n: unknown, low: number, high: number): n is number {
  return typeof n === 'number' && n >= low && n <= high
}

function adjustment(n: unknown) {
  return n === 'inflation' || within(n, -100, 1000)
}

export function validPhase(p: unknown): p is Phase {
  return (
    matches(p, defaultTimeline.phases[0]) &&
    within(p.months, 1, monthLimit) &&
    Number.isInteger(p.months) &&
    within(p.rate, -100, 1_000) &&
    p.rate > -100 &&
    within(p.fee, 0, 100) &&
    p.fee < 100 &&
    within(p.inflation, -99, 1_000) &&
    within(p.deposit, 0, 1e12) &&
    within(p.withdrawal, 0, 1e12) &&
    adjustment(p.depositChange) &&
    adjustment(p.withdrawalChange) &&
    (p.timing === 'begin' || p.timing === 'end')
  )
}

export function validTimeline(value: unknown): value is TimelineSettings {
  if (!matches(value, defaultTimeline)) return false
  const { phases, transactions } = value
  if (
    !Array.isArray(phases) ||
    phases.length < 1 ||
    phases.length > phaseLimit ||
    !Array.isArray(transactions) ||
    transactions.length > transactionLimit
  )
    return false
  let months = 0
  for (const phase of phases) {
    if (!validPhase(phase)) return false
    months += phase.months
  }
  if (months > monthLimit) return false
  for (const t of transactions) {
    if (
      !matches(t, defaultTimeline.transactions[0]) ||
      !within(t.month, 1, months) ||
      !Number.isInteger(t.month) ||
      !within(t.amount, 0, 1e12) ||
      t.amount <= 0 ||
      (t.kind !== 'deposit' && t.kind !== 'withdrawal')
    )
      return false
  }
  return true
}

function stream(phase: Phase, amount: number, change: Phase['depositChange']) {
  return schedule({
    amount,
    frequency: 12,
    timing: phase.timing,
    adjustment: 'percent',
    change: change === 'inflation' ? phase.inflation : change,
  })
}

export function timeline(
  initial: number,
  settings: TimelineSettings,
  { nominalOnly = false }: { nominalOnly?: boolean } = {},
) {
  if (!within(initial, 0, 1e12) || !validTimeline(settings))
    throw new RangeError('Invalid timeline.')

  // Aggregate at a common close. Input order cannot give one request priority
  // over another or prevent a deposit from funding a simultaneous withdrawal.
  const extras = new Map<number, { deposit: Sum; withdrawal: Sum }>()
  // Sum smaller amounts first in a fixed order so reordering same-month
  // entries cannot move a close across a fractional currency threshold.
  for (const event of settings.transactions.toSorted((a, b) => a.amount - b.amount)) {
    const group = extras.get(event.month) ?? { deposit: new Sum(), withdrawal: new Sum() }
    group[event.kind].add(event.amount)
    extras.set(event.month, group)
  }

  const balance = new Sum(initial)
  const deposits = new Sum()
  const withdrawals = new Sum()
  const requested = new Sum()
  const shortfall = new Sum()
  const fees = new Sum()
  const earnings = new Sum()
  const gross = new Sum()
  const logPrices = new Sum()
  let depletionMonth: number | null = null
  const rows = [
    {
      month: 0,
      phase: 1,
      opening: initial,
      closing: initial,
      real: initial,
      deposits: 0,
      requested: 0,
      withdrawals: 0,
      shortfall: 0,
      gross: 0,
      fees: 0,
      net: 0,
      recurringDeposit: 0,
      recurringWithdrawal: 0,
      oneDeposit: 0,
      oneWithdrawal: 0,
    },
  ]
  type Entry = (typeof rows)[number]

  function settle(row: Entry, tick: number, received: number, wanted: number) {
    if (received) {
      deposits.add(received)
      balance.add(received)
      row.deposits += received
    }
    if (!wanted) return
    requested.add(wanted)
    row.requested += wanted
    const available = balance.value
    const paid = Math.min(wanted, available)
    withdrawals.add(paid)
    row.withdrawals += paid
    const tolerance = withdrawalTolerance(
      initial,
      deposits.value,
      withdrawals.value,
      available,
      wanted,
    )
    if (wanted >= available - tolerance) {
      if (wanted > available + tolerance) {
        shortfall.add(wanted - available)
        row.shortfall += wanted - available
      }
      balance.set(0)
      depletionMonth ??= tick
    } else {
      balance.add(-paid)
    }
  }

  const periods = settings.phases.map((phase, index) => {
    const start = rows.length - 1
    const deposit = stream(phase, phase.deposit, phase.depositChange)
    const withdrawal = stream(phase, phase.withdrawal, phase.withdrawalChange)
    // Growth and fee attribution are linear in the balance exposed for the
    // month. Obtain each coefficient once from the same engine as Calculator.
    const unit = calculate({
      ...defaultPlan,
      initial: 1,
      years: 0,
      months: 1,
      convention: 'apy',
      rate: phase.rate,
      fee: phase.fee,
      deposit: null,
    }).final
    const inflation = Math.log1p(phase.inflation / 100) / 12
    for (let i = 0; i < phase.months; i++) {
      const month = rows.length
      const extra = extras.get(month)
      const row = {
        ...rows[0],
        month,
        phase: index + 1,
        opening: balance.value,
        oneDeposit: extra?.deposit.value ?? 0,
        oneWithdrawal: extra?.withdrawal.value ?? 0,
      }
      const begin = phase.timing === 'begin'
      const incoming = deposit.tick === Infinity ? 0 : deposit.payment()
      const outgoing = withdrawal.tick === Infinity ? 0 : withdrawal.payment()
      row.recurringDeposit = incoming
      row.recurringWithdrawal = outgoing
      if (begin) settle(row, month - 1, incoming, outgoing)
      row.gross = balance.value * unit.gross
      row.fees = balance.value * unit.fees
      row.net = balance.value * unit.net
      gross.add(row.gross)
      fees.add(row.fees)
      earnings.add(row.net)
      if (unit.closing < 0.5) balance.set(balance.value * unit.closing)
      else balance.add(row.net)
      settle(
        row,
        month,
        row.oneDeposit + (begin ? 0 : incoming),
        row.oneWithdrawal + (begin ? 0 : outgoing),
      )
      logPrices.add(inflation)
      row.closing = balance.value
      const purchasingPower = balance.value * Math.exp(-logPrices.value)
      row.real = nominalOnly ? purchasingPower : checked(purchasingPower)
      rows.push(row)
    }
    return { start, end: rows.length - 1 }
  })
  return {
    rows,
    periods,
    final: rows.at(-1)!,
    depletionMonth,
    totals: {
      deposits: deposits.value,
      withdrawals: withdrawals.value,
      requested: requested.value,
      shortfall: shortfall.value,
      fees: fees.value,
      gross: gross.value,
      net: earnings.value,
    },
  }
}

export type TimelineResult = ReturnType<typeof timeline>
