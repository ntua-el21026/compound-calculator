export const currencies = ['EUR', 'USD', 'GBP', 'CHF', 'CAD', 'AUD', 'JPY', 'INR'] as const
export type Currency = (typeof currencies)[number]
const formatters = new Map<Currency, Intl.NumberFormat>()

function formatter(currency: Currency) {
  let fmt = formatters.get(currency)
  if (!fmt) {
    fmt = new Intl.NumberFormat('en-US', { style: 'currency', currency })
    formatters.set(currency, fmt)
  }
  return fmt
}
export function money(value: number, currency: Currency) {
  const fmt = formatter(currency)
  const threshold = currency === 'JPY' ? 0.5 : 0.005
  return fmt.format(Math.abs(value) < threshold ? 0 : value)
}
export function symbol(currency: Currency) {
  return formatter(currency)
    .formatToParts(0)
    .find((p) => p.type === 'currency')!.value
}
export function duration(months: number) {
  const y = Math.floor(months / 12),
    m = months % 12
  const yrs = y === 1 ? '1 year' : `${y} years`
  const mos = m === 1 ? '1 month' : `${m} months`
  return y ? (m ? `${yrs} ${mos}` : yrs) : mos
}
export const percent = (n: number) =>
  Math.abs(n) > 0 && Math.abs(n) < 0.005
    ? n.toExponential(2) + '%'
    : n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'
export const planName = (n: number) => ['Plan A', 'Plan B', 'Plan C'][n]
export type Mode = 'yearly' | 'monthly'
