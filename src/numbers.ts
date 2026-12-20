import { language, localeTag, type Language } from './locale'

function separators(lang: Language) {
  const fmt = new Intl.NumberFormat(localeTag(lang), { useGrouping: 'always' })
  const parts = fmt.formatToParts(12345.6)
  return {
    fmt,
    decimal: parts.find((p) => p.type === 'decimal')!.value,
    group: parts.find((p) => p.type === 'group')!.value.replace(/\s/u, ' '),
  }
}
const cache = new Map<Language, ReturnType<typeof separators>>()
function symbols(lang: Language) {
  let entry = cache.get(lang)
  if (!entry) cache.set(lang, (entry = separators(lang)))
  return entry
}
export const decimalMark = (lang = language()) => symbols(lang).decimal
function ascii(value: string) {
  return value
    .normalize('NFKC')
    .replace(/[٠-٩۰-۹०-९]/gu, (d) =>
      String(d.charCodeAt(0) - (d >= '०' ? 2406 : d >= '۰' ? 1776 : 1632)),
    )
    .replace(/[\u061c\u200e\u200f]/gu, '')
    .replace('−', '-')
    .trim()
}
// Accept keyboard decimal fallbacks only when they cannot be a valid thousands grouping.
export function parseNumber(raw: string, lang = language()) {
  const { decimal, group } = symbols(lang)
  const n = ascii(raw)
  if (!n || n.length > 360) return NaN
  const unsigned = n.replace(/^[+-]/, '')
  const sign = n.startsWith('-') ? -1 : 1
  const parts = unsigned.split(decimal)
  if (parts.length > 2) return NaN
  const [whole, fraction] = parts
  const groups = whole.split(group)
  const grouped = groups.length > 1
  const indian = lang === 'hi'
  if (grouped) {
    const valid = groups.every(
      (g, i) =>
        /^\d+$/.test(g) &&
        (i === 0
          ? g.length <= (indian ? 2 : 3)
          : g.length === (indian && i < groups.length - 1 ? 2 : 3)),
    )
    if (valid && (fraction === undefined || /^\d*$/.test(fraction)))
      return sign * Number(groups.join('') + '.' + (fraction ?? ''))
  }
  if (!grouped && /^\d*$/.test(whole) && /^\d*$/.test(fraction ?? '') && (whole || fraction))
    return sign * Number(whole + '.' + (fraction ?? ''))
  if (decimal !== '.' && /^(?:\d+\.\d*|\.\d+)$/.test(unsigned)) return sign * Number(unsigned)
  if (decimal !== ',' && /^\d+,\d{1,2}$/.test(unsigned))
    return sign * Number(unsigned.replace(',', '.'))
  if (lang === 'ar' && /^\d{1,3}(?:,\d{3})+(?:\.\d*)?$/.test(unsigned))
    return sign * Number(unsigned.replaceAll(',', ''))
  return NaN
}
export function inputNumber(value: number, grouped: boolean, lang = language()) {
  if (!Number.isFinite(value)) return ''
  let s = String(Math.abs(value))
  if (s.includes('e-')) {
    const [digits, power] = s.split('e-')
    s = '0.' + '0'.repeat(Number(power) - 1) + digits.replace('.', '')
  }
  const [whole, fraction] = s.split('.')
  const { decimal, fmt } = symbols(lang)
  const result =
    (value < 0 ? '-' : '') +
    (grouped ? fmt.format(Number(whole)) : whole) +
    (fraction ? decimal + fraction : '')
  return lang === 'ar' ? result.replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]) : result
}
