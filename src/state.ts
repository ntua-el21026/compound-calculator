import { calculate, defaultPlan, validate, type Plan, type Projection } from './finance'
import { currencies, type Currency, type Mode } from './format'

export interface Settings {
  version: 1
  currency: Currency
  plans: Plan[]
  active: number
  mode: Mode
}
export const defaults: Settings = {
  version: 1,
  currency: 'EUR',
  plans: [defaultPlan],
  active: 0,
  mode: 'yearly',
}
export const storageKey = 'compound:v1'
export const themeKey = 'compound:theme:v1'

export type Result =
  | { projection: Projection; errors: Record<string, string> }
  | { projection: null; errors: Record<string, string> }

export function project(plan: Plan): Result {
  const errors = validate(plan)
  if (Object.keys(errors).length) return { projection: null, errors }
  try {
    return { projection: calculate(plan), errors }
  } catch (e) {
    if (!(e instanceof RangeError)) throw e
    return { projection: null, errors: { plan: e.message } }
  }
}

export function decode(raw: string): Settings | null {
  if (!raw || raw.length > 6000) return null
  try {
    const data = JSON.parse(raw)
    if (
      data?.version !== 1 ||
      Object.keys(data).some((k) => !Object.hasOwn(defaults, k)) ||
      !currencies.includes(data.currency) ||
      !Array.isArray(data.plans) ||
      data.plans.length < 1 ||
      data.plans.length > 3 ||
      !Number.isInteger(data.active) ||
      data.active < 0 ||
      data.active >= data.plans.length ||
      !['monthly', 'yearly'].includes(data.mode) ||
      !data.plans.every((plan: Plan) => project(plan).projection !== null)
    )
      return null
    return data
  } catch {
    return null
  }
}

export function shareURL(settings: Settings, base: string) {
  // All fields are validated numbers, enumerations or null. No preferences or IDs.
  const url = new URL(base)
  url.search = ''
  url.hash =
    'plan=' +
    btoa(JSON.stringify(settings)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
  return url.href
}
export function sharedSettings(hash: string) {
  if (!hash.startsWith('#plan=') || hash.length > 8200) return null
  try {
    return decode(atob(hash.slice(6).replaceAll('-', '+').replaceAll('_', '/')))
  } catch {
    return null
  }
}
export function read(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
export function save(key: string, s: string) {
  try {
    localStorage.setItem(key, s)
    return true
  } catch {
    return false
  }
}
export function initialState() {
  const local = decode(read(storageKey) ?? '') ?? defaults
  const shared = sharedSettings(location.hash)
  const isLink = location.hash.startsWith('#plan=')
  if (isLink) history.replaceState(null, '', location.pathname + location.search)
  return {
    settings: shared ?? local,
    theme: read(themeKey) === 'dark' ? 'dark' : 'light',
    message: shared
      ? 'Shared plan loaded.'
      : isLink
        ? 'This link is invalid. Your settings are unchanged.'
        : '',
    previous: shared ? local : null,
  }
}
