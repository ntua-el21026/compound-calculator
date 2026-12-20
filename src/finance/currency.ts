export const currencies = [
  'EUR',
  'USD',
  'GBP',
  'CHF',
  'CAD',
  'AUD',
  'JPY',
  'INR',
  'CNY',
  'HKD',
  'SGD',
  'KRW',
  'TWD',
  'THB',
  'BRL',
  'MXN',
  'CLP',
  'NZD',
  'ZAR',
  'NOK',
  'SEK',
  'DKK',
  'PLN',
  'CZK',
  'TRY',
  'AED',
  'SAR',
  'KWD',
  'BHD',
] as const
export type Currency = (typeof currencies)[number]
export function minorScale(currency: Currency): 1 | 100 | 1000 {
  if (['JPY', 'KRW', 'CLP'].includes(currency)) return 1
  if (['BHD', 'KWD'].includes(currency)) return 1000
  return 100
}
export function thresholdValue(value: number, direction: 'up' | 'down', scale: number) {
  const grid = Math.round(value * scale)
  // Above the safe range a float spans at least one minor unit. Multiplying
  // and dividing back can move the input in the wrong direction.
  if (!Number.isSafeInteger(grid)) return value
  const candidate = grid / scale
  if (direction === 'up' && candidate < value) return (grid + 1) / scale
  if (direction === 'down' && candidate > value) return (grid - 1) / scale
  return candidate
}
