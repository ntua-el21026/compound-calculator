import { defaultPlan } from './finance'
import {
  decode,
  defaults,
  read,
  shareURL,
  sharedSettings,
  storageKey,
  themeKey,
  type Settings,
} from './state'
import { defaultGoals, validGoals, type GoalSettings } from './planning/goals'
import { defaultRetirement, validRetirement, type RetirementSettings } from './planning/retirement'
import { defaultRisk, validRisk, type RiskSettings } from './planning/risk'
import { defaultTimeline, validTimeline, type TimelineSettings } from './planning/timeline'
import { t } from './locale'

export interface Models {
  goals: GoalSettings
  timeline: TimelineSettings
  retirement: RetirementSettings
  risk: RiskSettings
}
export type Tab = 'calculator' | keyof Models
export interface Session {
  version: 2
  tab: Tab
  calculator: Settings
  models: Models
}
export interface SavedPlan {
  name: string
  data: Session
}

export const draftKey = 'compound:draft:v2'
export const libraryKey = 'compound:library:v2'
export const empty: Session = {
  version: 2,
  tab: 'calculator',
  calculator: defaults,
  models: {
    goals: defaultGoals,
    timeline: defaultTimeline,
    retirement: defaultRetirement,
    risk: defaultRisk,
  },
}
export const limit = 40
export const maxBackup = 1024 * 1024

function exact(value: unknown, keys: string[]): value is Record<string, unknown> {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((k) => Object.hasOwn(value, k))
  )
}

export function validModels(v: unknown): v is Models {
  return (
    exact(v, Object.keys(empty.models)) &&
    validGoals(v.goals) &&
    validTimeline(v.timeline) &&
    validRetirement(v.retirement) &&
    validRisk(v.risk)
  )
}
function isTab(tab: unknown): tab is Tab {
  return typeof tab === 'string' && (tab === 'calculator' || Object.hasOwn(empty.models, tab))
}
function session(data: unknown): Session | null {
  if (
    !exact(data, Object.keys(empty)) ||
    data.version !== 2 ||
    !isTab(data.tab) ||
    !validModels(data.models)
  )
    return null
  const calculator = decode(JSON.stringify(data.calculator))
  return calculator ? { version: 2, tab: data.tab, models: data.models, calculator } : null
}
export function normalizeName(value: string) {
  return value.trim().replace(/\s+/gu, ' ').normalize('NFC')
}
export function usableName(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 60 &&
    value.length > 0 &&
    normalizeName(value) === value &&
    !/[\p{Cc}\p{Cf}]/u.test(value)
  )
}
export function parseBackup(raw: string): SavedPlan[] | null {
  if (raw.length > maxBackup) return null
  try {
    const data: unknown = JSON.parse(raw)
    if (!exact(data, ['version', 'entries'])) {
      const legacy = decode(raw)
      const single = legacy ? { ...empty, calculator: legacy } : session(data)
      return single ? [{ name: t('Imported plan', 'Εισαγόμενο πλάνο'), data: single }] : null
    }
    const items = data.entries
    if (data.version !== 2 || !Array.isArray(items) || !items.length || items.length > limit)
      return null
    const list: SavedPlan[] = []
    for (const entry of items) {
      if (!exact(entry, ['name', 'data']) || !usableName(entry.name)) return null
      const value = session(entry.data)
      if (!value) return null
      list.push({ name: entry.name, data: value })
    }
    return list
  } catch {
    return null
  }
}
export function backup(entries: SavedPlan[]) {
  return JSON.stringify({ version: 2, entries })
}
export function uniqueName(name: string, entries: SavedPlan[]) {
  let result = name
  for (let n = 2; entries.some((e) => e.name.toLowerCase() === result.toLowerCase()); n++) {
    result =
      name
        .slice(0, 54)
        .replace(/[\uD800-\uDBFF]$/, '')
        .trimEnd() +
      ' (' +
      n +
      ')'
  }
  return result
}

// A link carries only the visible model. Saved names, unrelated workspaces,
// language and theme stay local. Keep calculator links readable by version 1.
export function makeLink({ calculator, tab, models }: Session, base: string) {
  if (tab === 'calculator') return shareURL(calculator, base)
  const url = new URL(base)
  url.search = ''
  const raw = JSON.stringify({ version: 2, tab, calculator, model: models[tab] })
  url.hash = 'plan=2.' + btoa(raw).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
  return url.href
}
export function loadLink(hash: string, local: Session): Session | null {
  if (!hash.startsWith('#plan=2.')) {
    const calculator = sharedSettings(hash)
    return calculator ? { ...local, calculator, tab: 'calculator' } : null
  }
  if (hash.length > 32000) return null
  try {
    const data: unknown = JSON.parse(atob(hash.slice(8).replaceAll('-', '+').replaceAll('_', '/')))
    if (
      !exact(data, ['version', 'tab', 'calculator', 'model']) ||
      data.version !== 2 ||
      !isTab(data.tab) ||
      data.tab === 'calculator'
    )
      return null
    return session({
      version: 2,
      tab: data.tab,
      calculator: data.calculator,
      models: { ...local.models, [data.tab]: data.model },
    })
  } catch {
    return null
  }
}
export function initialState() {
  const calculator = decode(read(storageKey) ?? '') ?? defaults
  let local: Session = { ...empty, calculator }
  try {
    const raw = read(draftKey)
    if (raw && raw.length < 32000) {
      const d = JSON.parse(raw)
      if (d?.version === 2 && isTab(d.tab) && validModels(d.models))
        local = { ...local, models: d.models, tab: d.tab }
    }
  } catch {
    /* An unreadable draft does not invalidate saved snapshots. */
  }
  const link = location.hash.startsWith('#plan=')
  const shared = link ? loadLink(location.hash, local) : null
  if (link) history.replaceState(null, '', location.pathname + location.search)
  return {
    data: shared ?? local,
    theme: read(themeKey) === 'dark' ? 'dark' : 'light',
    message: shared
      ? t('Shared plan loaded.', 'Το κοινόχρηστο πλάνο φορτώθηκε.')
      : link
        ? t(
            'This link is invalid. Your settings are unchanged.',
            'Μη έγκυρος σύνδεσμος. Οι ρυθμίσεις διατηρήθηκαν.',
          )
        : '',
    previous: shared ? local : null,
  }
}
export function templates() {
  const saving = {
    ...defaultPlan,
    years: 5,
    initial: 2000,
    rate: 3,
    goal: 25000,
    deposit: { ...defaultPlan.deposit!, amount: 350 },
  }
  const drawdown = {
    ...defaultPlan,
    initial: 450000,
    years: 30,
    rate: 5,
    inflation: 2,
    fee: 0.25,
    deposit: null,
    withdrawal: { ...defaultPlan.deposit!, amount: 1500, change: 2 },
  }
  return [
    { name: t('Long-term investing', 'Μακροχρόνια επένδυση'), data: empty },
    {
      name: t('Home deposit', 'Προκαταβολή κατοικίας'),
      data: {
        ...empty,
        tab: 'goals',
        calculator: { ...defaults, plans: [saving] },
        models: { ...empty.models, goals: { ...defaultGoals, target: 25000 } },
      },
    },
    {
      name: t('Save, then draw income', 'Αποταμίευση και αναλήψεις'),
      data: { ...empty, tab: 'timeline' },
    },
    {
      name: t('Retirement income', 'Σύνταξη με αναλήψεις'),
      data: {
        ...empty,
        tab: 'retirement',
        calculator: { ...defaults, plans: [drawdown] },
        models: {
          ...empty.models,
          retirement: {
            ...defaultRetirement,
            age: 55,
            retirementAge: 65,
            lifeExpectancy: 95,
            investments: 450000,
            saving: 500,
            pension: 1200,
            expenses: 2700,
          },
        },
      },
    },
  ] satisfies SavedPlan[]
}
