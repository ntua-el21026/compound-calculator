import { t } from '../locale'
import { thresholdMoney } from '../format'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { duration, money, symbol, type Currency } from '../format'
import { TimelineChart, phaseLabel } from './TimelineChart'
import {
  timeline,
  validPhase,
  validTimeline,
  monthLimit,
  phaseLimit,
  transactionLimit,
  type Phase,
  type Transaction,
  type TimelineSettings,
  type TimelineResult,
} from '../planning/timeline'
import { Field, type Report, type WorkspaceProps } from './shared'
import './timeline.css'

type Props = WorkspaceProps<TimelineSettings>
type Language = Props['lang']
function reportFor(data: TimelineResult, currency: Currency, lang: Language): Report {
  const cash = (n: number) => money(n, currency, lang)
  const { final, totals, depletionMonth } = data
  return {
    title: t('Investment Timeline'),
    series: [9, 10],
    summary: [
      [t('Final balance'), cash(final.closing)],
      [t('Purchasing power'), cash(final.real)],
      [t('Deposits'), cash(totals.deposits)],
      [t('Withdrawals'), cash(totals.withdrawals)],
      [t('Net earnings'), cash(totals.net)],
      [t('Total fees'), cash(totals.fees)],
      [t('Withdrawal shortfall'), thresholdMoney(totals.shortfall, currency)],
      [
        t('First depletion'),
        depletionMonth === null ? t('Not depleted') : duration(depletionMonth, lang),
      ],
    ],
    columns: [
      t('Month'),
      t('Phase'),
      t('Opening'),
      t('Deposits'),
      t('Requested'),
      t('Withdrawals'),
      t('Shortfall'),
      t('Gross earnings'),
      t('Fees'),
      t('Closing'),
      t('Real value'),
      t('One-time deposits'),
      t('One-time requests'),
    ].map((column, i) => (i < 2 ? column : column + ' (' + currency + ')')),
    rows: data.rows.map((r) => [
      r.month,
      r.phase,
      r.opening,
      r.deposits,
      r.requested,
      r.withdrawals,
      r.shortfall,
      r.gross,
      r.fees,
      r.closing,
      r.real,
      r.oneDeposit,
      r.oneWithdrawal,
    ]),
  }
}

type Controls = Pick<Props, 'settings' | 'onChange' | 'currency' | 'lang'>

function Adjustment({
  value,
  label,
  onChange,
}: {
  value: Phase['depositChange']
  label: string
  onChange: (value: Phase['depositChange']) => void
}) {
  return (
    <div className="tl-adjustment">
      {value === 'inflation' ? (
        <div className="p-field">
          <span>{label}</span>
          <span className="tl-linked">{t('Inflation')}</span>
        </div>
      ) : (
        <Field
          label={label}
          value={value}
          onChange={onChange}
          suffix="%"
          signed
          error={value >= -100 && value <= 1000 ? undefined : '−100 ≤ % ≤ 1000'}
        />
      )}
      <label>
        <input
          type="checkbox"
          checked={value === 'inflation'}
          aria-label={label + ' · ' + t('Track inflation')}
          onChange={(e) => onChange(e.target.checked ? 'inflation' : 0)}
        />
        {t('Track inflation')}
      </label>
    </div>
  )
}

function paymentError(amount: number, nonzero = false) {
  return amount <= 1e12 && (nonzero ? amount > 0 : amount >= 0)
    ? undefined
    : nonzero
      ? t('Enter a positive amount up to 1 trillion.')
      : t('Enter 0 to 1 trillion.')
}

function PhaseEditor({
  settings,
  currency,
  lang,
  onChange,
  active,
  select,
}: Controls & {
  active: number
  select: (n: number) => void
}) {
  const { phases } = settings
  const p = phases[active]
  const update = (patch: Partial<Phase>) =>
    onChange({ ...settings, phases: phases.with(active, { ...p, ...patch }) })
  const remaining = monthLimit - phases.reduce((sum, f) => sum + f.months, 0)
  function add() {
    onChange({ ...settings, phases: [...phases, { ...p, months: Math.min(60, remaining) }] })
    select(phases.length)
  }
  function remove() {
    onChange({ ...settings, phases: phases.filter((_, i) => i !== active) })
    select(Math.min(active, phases.length - 2))
  }
  const prefix = symbol(currency)
  return (
    <aside className="planner-controls" id="parameters">
      <div className="tl-heading">
        <h2>{t('Phases')}</h2>
        <button
          className="p-action"
          onClick={add}
          disabled={phases.length >= phaseLimit || !(remaining > 0) || !validPhase(p)}
        >
          <Plus size={17} aria-hidden="true" />
          {t('Add phase')}
        </button>
      </div>
      <div className="tl-choice">
        <label className="p-field">
          {t('Edit phase')}
          <select value={active} onChange={(e) => select(Number(e.target.value))}>
            {phases.map((f, i) => (
              <option value={i} key={i}>
                {phaseLabel(i, lang)}
                {validPhase(f) ? ' · ' + duration(f.months, lang) : ' · ' + t('Check inputs')}
              </option>
            ))}
          </select>
        </label>
        <button
          className="p-action"
          aria-label={t('Remove phase')}
          onClick={remove}
          disabled={phases.length === 1}
        >
          <Trash2 size={17} aria-hidden="true" />
        </button>
      </div>
      <div key={active} className="tl-fields">
        <div className="p-row">
          <Field
            label={t('Duration (months)')}
            value={p.months}
            onChange={(months) => update({ months })}
            integer
            error={
              Number.isInteger(p.months) && p.months > 0 && p.months <= monthLimit
                ? undefined
                : t('1 to 1,200 whole months')
            }
          />
          <Field
            label={t('Annual return (APY)')}
            value={p.rate}
            onChange={(rate) => update({ rate })}
            signed
            suffix="%"
            error={p.rate > -100 && p.rate <= 1000 ? undefined : '−100 < % ≤ 1000'}
          />
        </div>
        <div className="p-row">
          <Field
            label={t('Annual fee')}
            value={p.fee}
            onChange={(fee) => update({ fee })}
            suffix="%"
            error={p.fee >= 0 && p.fee < 100 ? undefined : '0 ≤ % < 100'}
          />
          <Field
            label={t('Inflation')}
            value={p.inflation}
            onChange={(inflation) => update({ inflation })}
            signed
            suffix="%"
            error={p.inflation >= -99 && p.inflation <= 1000 ? undefined : '−99 ≤ % ≤ 1000'}
          />
        </div>
        <div className="p-section">
          <h3>{t('Monthly cash flows')}</h3>
          <div className="p-row">
            <Field
              label={t('Contribution')}
              value={p.deposit}
              onChange={(deposit) => update({ deposit })}
              prefix={prefix}
              error={paymentError(p.deposit)}
            />
            <Field
              label={t('Withdrawal')}
              value={p.withdrawal}
              onChange={(withdrawal) => update({ withdrawal })}
              prefix={prefix}
              error={paymentError(p.withdrawal)}
            />
          </div>
          <div className="p-row">
            <Adjustment
              label={t('Annual deposit change')}
              value={p.depositChange}
              onChange={(depositChange) => update({ depositChange })}
            />
            <Adjustment
              label={t('Annual withdrawal change')}
              value={p.withdrawalChange}
              onChange={(withdrawalChange) => update({ withdrawalChange })}
            />
          </div>
          <label className="p-field">
            {t('Recurring payments')}
            <select
              value={p.timing}
              onChange={(e) => update({ timing: e.target.value === 'begin' ? 'begin' : 'end' })}
            >
              <option value="begin">{t('Start of month')}</option>
              <option value="end">{t('End of month')}</option>
            </select>
          </label>
          <p className="p-sub">
            {t('Changes apply on each phase anniversary. A new phase starts with its own amounts.')}
          </p>
        </div>
      </div>
    </aside>
  )
}

function Transactions({ settings, currency, onChange, end }: Controls & { end: number }) {
  const { transactions } = settings
  const replace = (next: Transaction[]) => onChange({ ...settings, transactions: next })
  const update = (i: number, patch: Partial<Transaction>) =>
    replace(transactions.with(i, { ...transactions[i], ...patch }))
  const horizon = Number.isInteger(end) && end > 0 && end <= monthLimit ? end : monthLimit
  return (
    <section className="planner-wide" id="transactions">
      <div className="tl-heading">
        <h2>{t('One-time transactions')}</h2>
        <button
          className="p-action"
          disabled={transactions.length >= transactionLimit}
          onClick={() =>
            replace([...transactions, { month: horizon, kind: 'deposit', amount: 1000 }])
          }
        >
          <Plus size={17} aria-hidden="true" />
          {t('Add transaction')}
        </button>
      </div>
      <p className="p-sub">
        {t(
          'Months count from the start of the timeline. Deposits settle before withdrawals at month-end.',
        )}
      </p>
      {transactions.map((r, i) => (
        <div
          className="tl-event"
          key={i}
          role="group"
          aria-label={t('Transaction') + ' ' + (i + 1)}
        >
          <Field
            label={t('Month')}
            value={r.month}
            onChange={(month) => update(i, { month })}
            integer
            error={
              Number.isInteger(r.month) && r.month > 0 && r.month <= horizon
                ? undefined
                : t('Whole month 1–') + horizon
            }
          />
          <label className="p-field">
            {t('Type')}
            <select
              value={r.kind}
              onChange={(e) =>
                update(i, { kind: e.target.value === 'deposit' ? 'deposit' : 'withdrawal' })
              }
            >
              <option value="deposit">{t('Deposit')}</option>
              <option value="withdrawal">{t('Withdrawal')}</option>
            </select>
          </label>
          <Field
            label={t('Amount')}
            value={r.amount}
            onChange={(amount) => update(i, { amount })}
            prefix={symbol(currency)}
            error={paymentError(r.amount, true)}
          />
          <button
            className="p-action"
            aria-label={t('Remove transaction') + ' ' + (i + 1)}
            onClick={() => replace(transactions.filter((_, j) => j !== i))}
          >
            <Trash2 size={17} aria-hidden="true" />
          </button>
        </div>
      ))}
    </section>
  )
}

export function Timeline({ plan, settings, lang, currency, onChange, onReport }: Props) {
  const [selected, select] = useState(0)
  const { phases } = settings
  const active = Math.min(selected, phases.length - 1)
  const end = phases.reduce((total, p) => total + p.months, 0)
  const cash = (n: number) => money(n, currency, lang)
  const initial = plan.initial
  const data = useMemo(() => {
    try {
      return timeline(initial, settings)
    } catch (e) {
      if (e instanceof RangeError) return null
      throw e
    }
  }, [initial, settings])
  useEffect(() => {
    onReport(data ? reportFor(data, currency, lang) : null)
  }, [data, currency, lang, onReport])

  // Editing often passes through a blank input. Keep the results space on
  // narrow screens so the keyboard and focused field stay in place.
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    const observation = new ResizeObserver(([entry]) => {
      if (!panel.current || panel.current.hasAttribute('data-paused')) return
      panel.current.style.setProperty('--tl-height', entry.borderBoxSize[0].blockSize + 'px')
    })
    observation.observe(panel.current!)
    return () => observation.disconnect()
  }, [])

  function warning() {
    if (paymentError(initial)) return t('Fix the starting balance in Calculator.')
    const invalid = phases.findIndex((p) => !validPhase(p))
    if (invalid >= 0) return t('Check the values in') + ' ' + phaseLabel(invalid, lang) + '.'
    if (end > monthLimit) return t('Shorten the phases to a total of 1,200 months or less.')
    if (!validTimeline(settings))
      return t('Check the one-time transactions. All months must fall within the timeline.')
    return t('The projection exceeds 10 trillion. Reduce the amounts, rates or duration.')
  }
  const controls = { settings, lang, currency, onChange }
  return (
    <div className="planner tl-workspace">
      <section className="planner-main tl-results" ref={panel} data-paused={!data || undefined}>
        {data ? (
          <>
            <div>
              <h2>{t('Balance after') + ' ' + duration(end, lang)}</h2>
              <p
                className="p-value"
                data-wide={cash(data.final.closing).length > 17 || undefined}
                data-testid="timeline-balance"
              >
                {cash(data.final.closing)}
              </p>
              <p className="p-sub">
                {t('Starting with') +
                  ' ' +
                  cash(initial) +
                  ' ' +
                  t('from Calculator. Phases set all other assumptions.')}
              </p>
            </div>
            <dl
              className="p-kpis"
              data-wide={
                [data.final.real, data.totals.net, data.totals.fees].some(
                  (n) => cash(n).length > 13,
                ) || undefined
              }
            >
              <div>
                <dt>{t('Purchasing power')}</dt>
                <dd>{cash(data.final.real)}</dd>
              </div>
              <div>
                <dt>{t('Net earnings')}</dt>
                <dd>{cash(data.totals.net)}</dd>
              </div>
              <div>
                <dt>{t('Total fees')}</dt>
                <dd>{cash(data.totals.fees)}</dd>
              </div>
            </dl>
            {data.depletionMonth !== null && (
              <p className="p-error" role="status">
                {t('First depletion at month') +
                  ' ' +
                  data.depletionMonth +
                  t('. Unfunded withdrawals total') +
                  ' ' +
                  thresholdMoney(data.totals.shortfall, currency) +
                  '.'}
              </p>
            )}
            <TimelineChart {...{ data, currency, lang, active }} />
          </>
        ) : (
          <div role="alert" className="p-error">
            {warning()}
          </div>
        )}
      </section>
      <PhaseEditor {...controls} active={active} select={select} />
      <Transactions {...controls} end={end} />
    </div>
  )
}
