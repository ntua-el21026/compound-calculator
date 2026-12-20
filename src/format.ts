import { language, type Language } from './locale'
export const currencies = ['EUR', 'USD', 'GBP', 'CHF', 'CAD', 'AUD', 'JPY', 'INR'] as const
export type Currency = (typeof currencies)[number]
const formatters = new Map<string, Intl.NumberFormat>()

function formatter(currency: Currency, lang: Language) {
  const key = currency + lang
  let fmt = formatters.get(key)
  if (!fmt) {
    fmt = new Intl.NumberFormat(lang === 'el' ? 'el-GR' : 'en-US', { style: 'currency', currency })
    formatters.set(key, fmt)
  }
  return fmt
}
export function money(value: number, currency: Currency, lang = language()) {
  const fmt = formatter(currency, lang)
  const threshold = currency === 'JPY' ? 0.5 : 0.005
  return fmt.format(Math.abs(value) < threshold ? 0 : value)
}
export function symbol(currency: Currency) {
  return formatter(currency, language())
    .formatToParts(0)
    .find((p) => p.type === 'currency')!.value
}
export function duration(months: number, lang = language()) {
  const y = Math.floor(months / 12),
    m = months % 12
  const yrs = lang === 'el' ? (y === 1 ? '1 έτος' : `${y} έτη`) : y === 1 ? '1 year' : `${y} years`
  const mos =
    lang === 'el' ? (m === 1 ? '1 μήνα' : `${m} μήνες`) : m === 1 ? '1 month' : `${m} months`
  return y ? (m ? `${yrs} ${mos}` : yrs) : mos
}
export const percent = (n: number, lang = language()) =>
  Math.abs(n) > 0 && Math.abs(n) < 0.005
    ? n.toExponential(2).replace('.', lang === 'el' ? ',' : '.') + '%'
    : n.toLocaleString(lang === 'el' ? 'el-GR' : 'en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }) + '%'
export const planName = (n: number) =>
  (language() === 'el' ? 'Πλάνο ' : 'Plan ') + ['A', 'B', 'C'][n]
export type Mode = 'yearly' | 'monthly'
