import { useEffect, useState } from 'react'
import { t, localeTag, type Message } from '../locale'
import { money, percent, percentLabel, duration } from '../format'
import type { SavedPlan, Session } from '../library'
import type { Comparison } from '../planning/compare'
import { precise } from '../reports'
import { tabLabel } from './Navigation'

const modes = {
  contribution: 'Recurring contribution',
  initial: 'Initial capital',
  duration: 'Investment duration',
  rate: 'Required return',
  withdrawal: 'Sustainable withdrawal',
} as const
const labels: Record<string, Message> = {
  initial: 'Initial capital',
  rate: 'Interest rate',
  convention: 'Rate convention',
  compound: 'Compounding',
  fee: 'Annual fee',
  inflation: 'Inflation',
  goal: 'Goal',
  years: 'Years',
  months: 'Months',
  deposit: 'Deposit',
  withdrawal: 'Withdrawal',
  frequency: 'Periods per year',
  amount: 'Amount',
  change: 'annual change',
  timing: 'Recurring payments',
  adjustment: 'Type',
  mode: 'Solve for',
  basis: 'Target basis',
  reserve: 'Ending reserve',
  target: 'Target',
  age: 'Current age',
  retirementAge: 'Retirement age',
  lifeExpectancy: 'Life expectancy',
  investments: 'Existing investments',
  saving: 'Monthly savings',
  pension: 'Net monthly pension',
  expenses: 'Monthly expenses',
  growth: 'Before retirement',
  returnAfter: 'In retirement',
  tax: 'Withdrawal tax',
  expectedReturn: 'Expected annual return',
  volatility: 'Annual log volatility',
  seed: 'Random seed',
  paths: 'Paths',
  source: 'Projection source',
  depositChange: 'Annual deposit change',
  withdrawalChange: 'Annual withdrawal change',
  month: 'Month',
  kind: 'Type',
}
const choices: Record<string, Message> = {
  ...modes,
  deposit: 'Deposit',
  withdrawal: 'Withdrawal',
  fixed: 'Fixed',
  percent: 'Percent',
  monthly: 'Monthly',
  begin: 'Beginning of period',
  end: 'End of period',
  inflation: 'Track inflation',
  nominal: 'Nominal',
  real: 'Real',
  continuous: 'Continuous',
  calculator: 'Calculator',
  retirement: 'Retirement',
  timeline: 'Timeline',
}
function assumptions({ calculator: c, models }: Session) {
  const map = new Map<string, string>()
  function add(path: string, record: object) {
    for (const [k, v] of Object.entries(record)) {
      if (k === 'grids' || !labels[k]) continue
      const name =
        path + ' · ' + t(k === 'rate' && path.startsWith(t('Phase')) ? 'Annual return' : labels[k])
      if (v && typeof v === 'object') {
        add(name, v)
        continue
      }
      const rate =
        [
          'rate',
          'fee',
          'inflation',
          'growth',
          'returnAfter',
          'tax',
          'expectedReturn',
          'volatility',
          'depositChange',
          'withdrawalChange',
        ].includes(k) ||
        (k === 'change' && 'adjustment' in record && record.adjustment === 'percent')
      map.set(
        name,
        v === null
          ? '—'
          : typeof v === 'number'
            ? rate
              ? percentLabel(precise(v))
              : precise(v)
            : k === 'mode'
              ? t(modes[v as keyof typeof modes])
              : choices[v]
                ? t(choices[v])
                : String(v).toUpperCase(),
      )
    }
  }
  map.set(t('Currency'), c.currency)
  add(t('Calculator'), c.plans[c.active])
  add(t('Goal Planner'), models.goals)
  add(t('Retirement'), models.retirement)
  add(t('Risk Analysis'), { source: 'calculator', ...models.risk })
  models.timeline.phases.forEach((v, i) => add(t('Phase') + ' ' + precise(i + 1), v))
  models.timeline.transactions.forEach((v, i) => add(t('Transaction') + ' ' + precise(i + 1), v))
  return map
}
export function PlanComparison({ selected }: { selected: SavedPlan[] }) {
  const [response, set] = useState<{ selected: SavedPlan[]; rows: Comparison[] | null }>()
  useEffect(() => {
    const worker = new Worker(new URL('../planning/compare.worker.ts', import.meta.url), {
      type: 'module',
    })
    worker.onmessage = (e) => set({ selected, rows: e.data })
    worker.onerror = () => set({ selected, rows: null })
    worker.postMessage(selected.map((e) => e.data))
    return () => worker.terminate()
  }, [selected])
  const [section, filter] = useState('')
  const tabs = ['calculator', 'goals', 'timeline', 'retirement', 'risk'] as const
  const rows = response?.selected === selected ? response.rows : undefined
  const inputs = selected.map((e) => assumptions(e.data))
  const differing = [...new Set(inputs.flatMap((map) => [...map.keys()]))].filter((k) =>
    inputs.some((map) => map.get(k) !== inputs[0].get(k)),
  )
  const oneCurrency = selected.every(
    (e) => e.data.calculator.currency === selected[0].data.calculator.currency,
  )
  const heading = (
    <thead>
      <tr>
        <th>{t('Name')}</th>
        {selected.map((e) => (
          <th key={e.name}>
            <bdi>{e.name}</bdi>
          </th>
        ))}
      </tr>
    </thead>
  )
  const goal = selected[0].data.models.goals
  const sameMode = selected.every((e) => e.data.models.goals.mode === goal.mode)
  function metric(
    label: string,
    read: (c: Comparison, i: number) => number | string | null | undefined,
    unit: 'cash' | 'months' | 'probability' | 'solution' | 'text' = 'cash',
  ) {
    const values = rows!.map(read)
    const base = values[0]
    const max = Math.max(...values.map((v) => (typeof v === 'number' ? v : 0)))
    const comparable =
      unit !== 'text' &&
      (unit !== 'cash' || oneCurrency) &&
      (unit !== 'solution' ||
        (sameMode &&
          oneCurrency &&
          selected.every((e) => {
            const c = e.data.calculator,
              first = selected[0].data.calculator
            const plan = c.plans[c.active],
              ref = first.plans[first.active]
            if (goal.mode === 'rate') return plan.convention === ref.convention
            if (goal.mode === 'contribution')
              return (plan.deposit?.frequency ?? 12) === (ref.deposit?.frequency ?? 12)
            if (goal.mode === 'withdrawal')
              return (plan.withdrawal?.frequency ?? 12) === (ref.withdrawal?.frequency ?? 12)
            return true
          })))
    return (
      <tr>
        <th scope="row">{label}</th>
        {values.map((v, i) => {
          const { calculator: c, models: m } = selected[i].data
          const mode = m.goals.mode
          const format = (n: number) =>
            unit === 'months' || (unit === 'solution' && mode === 'duration')
              ? duration(Math.abs(n))
              : unit === 'solution' && mode === 'rate'
                ? percentLabel(n.toLocaleString(localeTag(), { maximumFractionDigits: 6 }))
                : unit === 'probability'
                  ? percent(n * 100)
                  : money(n, c.currency)
          const delta =
            i && comparable && typeof v === 'number' && typeof base === 'number' ? v - base : 0
          return (
            <td key={i}>
              <bdi className="compared-name" aria-hidden="true">
                {selected[i].name}
              </bdi>
              <div>
                {unit === 'solution' && <small>{t(modes[mode])}</small>}
                {typeof v === 'number' ? format(v) : (v ?? t('Outside range'))}
                {typeof v === 'number' &&
                  comparable &&
                  max > 0 &&
                  values.some((v) => v !== base) &&
                  values.every((x) => typeof x === 'number' && x >= 0) && (
                    <span className="relative-bar" aria-hidden="true">
                      <i
                        style={{
                          width: (v / max) * 100 + '%',
                          background: 'var(--plan-' + i + ')',
                        }}
                      />
                    </span>
                  )}
                {!!delta && typeof base === 'number' && (
                  <small dir="auto">
                    {delta > 0 ? '+' : '−'}
                    {format(Math.abs(delta))}
                    {base !== 0 ? ' (' + percent((100 * delta) / Math.abs(base)) + ')' : ''}
                  </small>
                )}
              </div>
            </td>
          )
        })}
      </tr>
    )
  }
  function group(tab: Session['tab']) {
    return (
      <tr>
        <th colSpan={selected.length + 1} className="compare-section">
          {tabLabel(tab)}
        </th>
      </tr>
    )
  }
  return (
    <div className="compare-saved">
      <div className="compare-heading">
        <p className="p-sub">
          {t('Compared with')}{' '}
          <strong>
            <bdi>{selected[0].name}</bdi>
          </strong>
        </p>
        <label className="p-field">
          <select
            value={section}
            aria-label={t('Workspaces')}
            onChange={(event) => filter(event.target.value)}
          >
            <option value="">{t('Workspaces')}</option>
            {tabs.map((tab) => (
              <option key={tab} value={tab}>
                {tabLabel(tab)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {rows ? (
        <table>
          {heading}
          <tbody hidden={!!section && section !== 'calculator'}>
            {group('calculator')}
            {metric(t('Duration'), (c) => c.month, 'months')}
            {metric(t('Calculator balance'), (c) => c.closing)}
            {metric(t('Net earnings'), (c) => c.earnings)}
          </tbody>
          <tbody hidden={!!section && section !== 'goals'}>
            {group('goals')}
            {metric(t('Goal target'), (c) => c.target)}
            {metric(t('Goal solution'), (c) => c.solution ?? t('No solution'), 'solution')}
          </tbody>
          <tbody hidden={!!section && section !== 'timeline'}>
            {group('timeline')}
            {metric(t('Timeline balance'), (c) => c.timeline)}
          </tbody>
          <tbody hidden={!!section && section !== 'retirement'}>
            {group('retirement')}
            {metric(t('At retirement'), (c) => c.retirement?.portfolio)}
            {metric(t('Required capital'), (c) => c.retirement?.minimum)}
            {metric(
              t('Expenses'),
              (c) => (c.retirement ? (c.retirement.funded ? t('Funded') : t('Not funded')) : null),
              'text',
            )}
            {metric(t('Total spending gap'), (c) => c.retirement?.shortfall)}
            {metric(
              t('Financial independence'),
              (c) => (c.retirement ? (c.retirement.fi ?? t('Not reached')) : null),
              'months',
            )}
            {metric(t('Final balance'), (c) => c.retirement?.final)}
          </tbody>
          <tbody hidden={!!section && section !== 'risk'}>
            {group('risk')}
            {metric(
              t('Projection source'),
              (_, i) => tabLabel(selected[i].data.models.risk.source ?? 'calculator'),
              'text',
            )}
            {metric('P10', (c) => c.risk?.p10)}
            {metric(t('Median balance'), (c) => c.risk?.median)}
            {metric('P90', (c) => c.risk?.p90)}
            {metric(t('Target probability'), (c) => c.risk?.target, 'probability')}
            {metric(t('Depletion probability'), (c) => c.risk?.depletion, 'probability')}
          </tbody>
        </table>
      ) : (
        <p role="status">
          {rows === null ? t('Calculation unavailable. Reload to try again.') : t('Loading…')}
        </p>
      )}
      {differing.length > 0 && (
        <details>
          <summary>
            {t('Differences in assumptions')} · {precise(differing.length)}
          </summary>
          <table>
            {heading}
            <tbody>
              {differing.map((key) => (
                <tr key={key}>
                  <th>{key}</th>
                  {inputs.map((input, i) => (
                    <td
                      key={i}
                      className={input.get(key) !== inputs[0].get(key) ? 'different' : ''}
                    >
                      <bdi className="compared-name" aria-hidden="true">
                        {selected[i].name}
                      </bdi>
                      <div>{input.get(key) ?? '—'}</div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </div>
  )
}
