import { Calculator, Target, Milestone, Sunrise, ChartNoAxesCombined } from 'lucide-react'
import { t } from '../locale'
import type { Tab } from '../library'
const tabs = [
  ['calculator', 'Calculator', 'Quick calculator', Calculator],
  ['goals', 'Goal Planner', 'Goal', Target],
  ['timeline', 'Investment Timeline', 'Timeline', Milestone],
  ['retirement', 'Retirement', 'Retirement overview', Sunrise],
  ['risk', 'Risk Analysis', 'Risk', ChartNoAxesCombined],
] as const
export function tabLabel(tab: Tab) {
  return t(tabs.find((item) => item[0] === tab)![1])
}
export function Navigation({ current, onTab }: { current: Tab; onTab: (next: Tab) => void }) {
  return (
    <nav aria-label={t('Workspaces')} className="worknav shell">
      {tabs.map(([key, title, short, Icon]) => (
        <button
          key={key}
          aria-label={
            t(title).toLowerCase().split(' ').includes(t(short).toLowerCase())
              ? t(title)
              : t(title) + ' · ' + t(short)
          }
          aria-pressed={key === current}
          onClick={() => onTab(key)}
        >
          <Icon aria-hidden="true" size={18} />
          <span>{t(title)}</span>
          <span className="nav-short">{t(short)}</span>
        </button>
      ))}
    </nav>
  )
}
