import { Calculator, Target, Milestone, Sunrise, ChartNoAxesCombined } from 'lucide-react'

import { t } from '../locale'
import type { Tab } from '../library'

const tabs = [
  ['calculator', 'Calculator', 'Υπολογιστής', Calculator],
  ['goals', 'Goal Planner', 'Στόχοι', Target],
  ['timeline', 'Investment Timeline', 'Χρονοδιάγραμμα', Milestone],
  ['retirement', 'Retirement', 'Σύνταξη', Sunrise],
  ['risk', 'Risk Analysis', 'Ανάλυση κινδύνου', ChartNoAxesCombined],
] as const
const short = {
  calculator: tLabel('Calculator', 'Πράξεις'),
  goals: tLabel('Goal', 'Στόχοι'),
  timeline: tLabel('Timeline', 'Φάσεις'),
  retirement: tLabel('Retirement', 'Σύνταξη'),
  risk: tLabel('Risk', 'Κίνδυνος'),
}
function tLabel(en: string, el: string) {
  return { en, el }
}
export function tabLabel(tab: Tab) {
  const [, en, el] = tabs.find((item) => item[0] === tab)!
  return t(en, el)
}

export function Navigation({ current, onTab }: { current: Tab; onTab: (next: Tab) => void }) {
  return (
    <nav aria-label={t('Workspaces', 'Χώροι εργασίας')} className="worknav shell">
      {tabs.map(([key, en, el, Icon]) => (
        <button
          key={key}
          aria-label={t(en, el === short[key].el ? el : el + ' · ' + short[key].el)}
          aria-pressed={key === current}
          onClick={() => onTab(key)}
        >
          <Icon aria-hidden="true" size={18} />
          <span>{t(en, el)}</span>
          <span className="nav-short">{t(short[key].en, short[key].el)}</span>
        </button>
      ))}
    </nav>
  )
}
