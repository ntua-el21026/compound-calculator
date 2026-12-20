import { metTarget } from './finance'
import { language, t, localeTag, type Language } from './locale'
import { minorScale, thresholdValue, type Currency } from './finance/currency'
export { currencies, minorScale, thresholdValue, type Currency } from './finance/currency'
const formatters = new Map<string, Intl.NumberFormat>()

function formatter(currency: Currency, lang: Language) {
  const key = currency + lang
  let fmt = formatters.get(key)
  if (!fmt) {
    fmt = new Intl.NumberFormat(localeTag(lang), { style: 'currency', currency })
    formatters.set(key, fmt)
  }
  return fmt
}
export function money(value: number, currency: Currency, lang = language()) {
  const fmt = formatter(currency, lang)
  const threshold = 0.5 / minorScale(currency)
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
  const unit = (amount: number, unit: string) =>
    amount.toLocaleString(localeTag(lang), { style: 'unit', unit, unitDisplay: 'long' })
  return [y ? unit(y, 'year') : '', m || !y ? unit(m, 'month') : ''].filter(Boolean).join(' ')
}
// Apply the locale's unit and spacing to an already formatted rate. Scaling
// inputs by 1/100 here would add noise to full-precision report assumptions.
export function percentLabel(formatted: string, lang = language()) {
  return new Intl.NumberFormat(localeTag(lang), { style: 'percent' })
    .formatToParts(1)
    .map((p) => (p.type === 'integer' ? formatted : p.value))
    .join('')
}
export function percent(n: number, lang = language()) {
  return (n / 100).toLocaleString(localeTag(lang), {
    style: 'percent',
    notation: Math.abs(n) > 0 && Math.abs(n) < 0.005 ? 'scientific' : 'standard',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}
export const planName = (n: number) => t('Plan') + ' ' + ['A', 'B', 'C'][n]
export type Mode = 'yearly' | 'monthly'
export function thresholdMoney(
  value: number,
  currency: Currency,
  direction: 'up' | 'down' = 'up',
  lang = language(),
) {
  return money(thresholdValue(value, direction, minorScale(currency)), currency, lang)
}

// Check the lower neighbor against the original amounts. Subtraction alone
// can turn an exact cent into a slightly larger value (e.g. 1.01 - 1).
export function goalGap(target: number, closing: number, currency: Currency, month = 0) {
  const scale = minorScale(currency)
  const gap = target - closing
  const low = thresholdValue(gap, 'down', scale)
  return money(
    low > 0 && metTarget(closing + low, target, month) ? low : thresholdValue(gap, 'up', scale),
    currency,
  )
}
