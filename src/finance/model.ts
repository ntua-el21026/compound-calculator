// Inputs and reported rates use percentage points, e.g. 7 means 7%.
export interface Flow {
  amount: number
  frequency: number
  timing: 'begin' | 'end'
  adjustment: 'percent' | 'fixed'
  change: number
}

export interface Plan {
  initial: number
  years: number
  months: number
  rate: number
  convention: 'apr' | 'apy' | 'monthly'
  compound: number | 'continuous'
  deposit: Flow | null
  withdrawal: Flow | null
  fee: number
  inflation: number | null
  goal: number | null
}

export const defaultPlan: Plan = {
  initial: 10_000,
  years: 25,
  months: 0,
  rate: 7,
  convention: 'apr',
  compound: 12,
  deposit: { amount: 500, frequency: 12, timing: 'end', adjustment: 'percent', change: 0 },
  withdrawal: null,
  fee: 0,
  inflation: null,
  goal: null,
}

export interface Row {
  month: number
  opening: number
  deposits: number
  withdrawals: number
  requested: number
  shortfall: number
  gross: number
  fees: number
  net: number
  // The remaining fields are cumulative through this close.
  invested: number
  earnings: number
  closing: number
  real: number | null
  totalDeposits: number
  totalWithdrawals: number
  totalRequested: number
  totalShortfall: number
  totalGross: number
  totalFees: number
}

export interface Projection {
  monthly: Row[]
  yearly: Row[]
  final: Row
  apy: number
  netApy: number
  doublingYears: number | null
  goalMonth: number | null
  goalShortfall: number | null
  depletionYears: number | null
}
