import english from './messages/en.json' with { type: 'json' }

export const languages = {
  en: ['English', 'en-US'],
  el: ['Ελληνικά', 'el-GR'],
  es: ['Español', 'es-ES'],
  fr: ['Français', 'fr-FR'],
  de: ['Deutsch', 'de-DE'],
  it: ['Italiano', 'it-IT'],
  pt: ['Português', 'pt-BR'],
  zh: ['中文（简体）', 'zh-CN'],
  ja: ['日本語', 'ja-JP'],
  ko: ['한국어', 'ko-KR'],
  ar: ['العربية', 'ar-EG'],
  hi: ['हिन्दी', 'hi-IN'],
} as const
export type Language = keyof typeof languages
export type Message = keyof typeof english
export const languageKey = 'compound:language'
export const supported = Object.keys(languages) as Language[]
export function detectLanguage(saved: string | null, preferred: readonly string[]): Language {
  if (saved && Object.hasOwn(languages, saved)) return saved as Language
  for (const tag of preferred) {
    const lang = tag.split('-')[0].toLowerCase()
    if (Object.hasOwn(languages, lang)) return lang as Language
  }
  return 'en'
}
const loadCatalog = {
  el: () => import('./messages/el.json').then((m) => m.default),
  es: () => import('./messages/es.json').then((m) => m.default),
  fr: () => import('./messages/fr.json').then((m) => m.default),
  de: () => import('./messages/de.json').then((m) => m.default),
  it: () => import('./messages/it.json').then((m) => m.default),
  pt: () => import('./messages/pt.json').then((m) => m.default),
  zh: () => import('./messages/zh.json').then((m) => m.default),
  ja: () => import('./messages/ja.json').then((m) => m.default),
  ko: () => import('./messages/ko.json').then((m) => m.default),
  ar: () => import('./messages/ar.json').then((m) => m.default),
  hi: () => import('./messages/hi.json').then((m) => m.default),
} satisfies Record<Exclude<Language, 'en'>, () => Promise<typeof english>>
let active: Language = 'en'
let dictionary: typeof english = english
let request = 0
export function language() {
  return active
}
export function localeTag(lang = language()) {
  return languages[lang][1]
}
export async function activate(lang: Language) {
  const job = ++request
  const bundle: typeof english = lang === 'en' ? english : await loadCatalog[lang]()
  if (job !== request) return false
  active = lang
  dictionary = bundle
  if (typeof document !== 'undefined') {
    const root = document.documentElement
    root.lang = lang
    root.dir = lang === 'ar' ? 'rtl' : 'ltr'
    document.title = 'Compound | ' + t('Investment and Retirement Planner')
  }
  return true
}
export function t(key: Message, values?: Record<string, string>): string {
  const text = dictionary[key] ?? key
  if (!values) return text
  return text.replace(/\{(\w+)\}/g, (_, name) => values[name])
}
export function errorText(error: string) {
  const apr = error.match(/^APR must exceed −(\d+)% at this frequency\.$/)
  if (apr)
    return t('APR must exceed {rate} at this frequency.', {
      rate: (-Number(apr[1]) / 100).toLocaleString(localeTag(), { style: 'percent' }),
    })
  return Object.hasOwn(dictionary, error) ? dictionary[error as Message] : error
}
