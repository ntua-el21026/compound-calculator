import { useEffect, useMemo, useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { duration, money, percent, symbol, type Currency } from '../format'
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
const translate = (lang: Language) => (en: string, el: string) => (lang === 'el' ? el : en)
function reportFor(
  data: TimelineResult,
  phases: Phase[],
  currency: Currency,
  lang: Language,
): Report {
  const t = translate(lang)
  const cash = (n: number) => money(n, currency, lang)
  const change = (value: Phase['depositChange']) =>
    value === 'inflation' ? t('inflation', 'πληθωρισμός') : percent(value, lang)
  const { final, totals, depletionMonth } = data
  return {
    title: t('Investment Timeline', 'Χρονοδιάγραμμα επένδυσης'),
    series: [9, 10],
    summary: [
      [t('Starting balance', 'Αρχικό υπόλοιπο'), cash(data.rows[0].closing)],
      [t('Final balance', 'Τελικό υπόλοιπο'), cash(final.closing)],
      [t('Purchasing power', 'Αγοραστική δύναμη'), cash(final.real)],
      [t('Total fees', 'Συνολικές χρεώσεις'), cash(totals.fees)],
      [t('Withdrawal shortfall', 'Έλλειμμα αναλήψεων'), cash(totals.shortfall)],
      [
        t('First depletion', 'Πρώτη εξάντληση'),
        depletionMonth === null ? t('None', 'Καμία') : duration(depletionMonth, lang),
      ],
      ...phases.map((p, i): [string, string] => [
        phaseLabel(i, lang) + ' · ' + duration(p.months, lang),
        [
          percent(p.rate, lang) + ' APY',
          t('fee ', 'χρέωση ') + percent(p.fee, lang),
          t('inflation ', 'πληθωρισμός ') + percent(p.inflation, lang),
          p.timing === 'begin' ? t('month start', 'αρχή μήνα') : t('month end', 'τέλος μήνα'),
          t('deposit ', 'κατάθεση ') + cash(p.deposit) + ' (' + change(p.depositChange) + ')',
          t('withdrawal ', 'ανάληψη ') +
            cash(p.withdrawal) +
            ' (' +
            change(p.withdrawalChange) +
            ')',
        ].join(' · '),
      ]),
    ],
    columns: [
      t('Month', 'Μήνας'),
      t('Phase', 'Φάση'),
      t('Opening', 'Αρχή'),
      t('Deposits', 'Καταθέσεις'),
      t('Requested', 'Αιτήσεις'),
      t('Withdrawals', 'Αναλήψεις'),
      t('Shortfall', 'Έλλειμμα'),
      t('Gross earnings', 'Μικτά κέρδη'),
      t('Fees', 'Χρεώσεις'),
      t('Closing', 'Τέλος'),
      t('Real value', 'Πραγματική αξία'),
      t('One-time deposits', 'Έκτακτες καταθέσεις'),
      t('One-time requests', 'Έκτακτες αιτήσεις'),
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
  lang,
  onChange,
}: {
  value: Phase['depositChange']
  label: string
  lang: Language
  onChange: (value: Phase['depositChange']) => void
}) {
  const t = translate(lang)
  return (
    <div className="tl-adjustment">
      {value === 'inflation' ? (
        <div className="p-field">
          <span>{label}</span>
          <span className="tl-linked">{t('Inflation', 'Πληθωρισμός')}</span>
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
          aria-label={label + ' · ' + t('Track inflation', 'Σύνδεση με πληθωρισμό')}
          onChange={(e) => onChange(e.target.checked ? 'inflation' : 0)}
        />
        {t('Track inflation', 'Σύνδεση με πληθωρισμό')}
      </label>
    </div>
  )
}

function paymentError(amount: number, lang: Language, nonzero = false) {
  return amount <= 1e12 && (nonzero ? amount > 0 : amount >= 0)
    ? undefined
    : translate(lang)(
        nonzero ? 'Above 0 to 1 trillion' : '0 to 1 trillion',
        nonzero ? 'Θετικό ποσό έως 1 τρισ.' : '0 έως 1 τρισ.',
      )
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
  const t = translate(lang)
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
        <h2>{t('Phases', 'Φάσεις')}</h2>
        <button
          className="p-action"
          onClick={add}
          disabled={phases.length >= phaseLimit || !(remaining > 0) || !validPhase(p)}
        >
          <Plus size={17} aria-hidden="true" />
          {t('Add phase', 'Νέα φάση')}
        </button>
      </div>
      <div className="tl-choice">
        <label className="p-field">
          {t('Edit phase', 'Επεξεργασία φάσης')}
          <select value={active} onChange={(e) => select(Number(e.target.value))}>
            {phases.map((f, i) => (
              <option value={i} key={i}>
                {phaseLabel(i, lang)}
                {validPhase(f)
                  ? ' · ' + duration(f.months, lang)
                  : ' · ' + t('Check inputs', 'Έλεγχος τιμών')}
              </option>
            ))}
          </select>
        </label>
        <button
          className="p-action"
          aria-label={t('Remove phase', 'Διαγραφή φάσης')}
          onClick={remove}
          disabled={phases.length === 1}
        >
          <Trash2 size={17} aria-hidden="true" />
        </button>
      </div>
      <div key={active} className="tl-fields">
        <div className="p-row">
          <Field
            label={t('Duration (months)', 'Διάρκεια (μήνες)')}
            value={p.months}
            onChange={(months) => update({ months })}
            integer
            error={
              Number.isInteger(p.months) && p.months > 0 && p.months <= monthLimit
                ? undefined
                : t('1 to 1,200 whole months', '1 έως 1.200 ακέραιοι μήνες')
            }
          />
          <Field
            label={t('Annual return (APY)', 'Ετήσια απόδοση (APY)')}
            value={p.rate}
            onChange={(rate) => update({ rate })}
            signed
            suffix="%"
            error={p.rate > -100 && p.rate <= 1000 ? undefined : '−100 < % ≤ 1000'}
          />
        </div>
        <div className="p-row">
          <Field
            label={t('Annual fee', 'Ετήσια χρέωση')}
            value={p.fee}
            onChange={(fee) => update({ fee })}
            suffix="%"
            error={p.fee >= 0 && p.fee < 100 ? undefined : '0 ≤ % < 100'}
          />
          <Field
            label={t('Inflation', 'Πληθωρισμός')}
            value={p.inflation}
            onChange={(inflation) => update({ inflation })}
            signed
            suffix="%"
            error={p.inflation >= -99 && p.inflation <= 1000 ? undefined : '−99 ≤ % ≤ 1000'}
          />
        </div>
        <div className="p-section">
          <h3>{t('Monthly cash flows', 'Μηνιαίες ροές')}</h3>
          <div className="p-row">
            <Field
              label={t('Contribution', 'Κατάθεση')}
              value={p.deposit}
              onChange={(deposit) => update({ deposit })}
              prefix={prefix}
              error={paymentError(p.deposit, lang)}
            />
            <Field
              label={t('Withdrawal', 'Ανάληψη')}
              value={p.withdrawal}
              onChange={(withdrawal) => update({ withdrawal })}
              prefix={prefix}
              error={paymentError(p.withdrawal, lang)}
            />
          </div>
          <div className="p-row">
            <Adjustment
              label={t('Annual deposit change', 'Ετήσια μεταβολή καταθέσεων')}
              value={p.depositChange}
              lang={lang}
              onChange={(depositChange) => update({ depositChange })}
            />
            <Adjustment
              label={t('Annual withdrawal change', 'Ετήσια μεταβολή αναλήψεων')}
              value={p.withdrawalChange}
              lang={lang}
              onChange={(withdrawalChange) => update({ withdrawalChange })}
            />
          </div>
          <label className="p-field">
            {t('Recurring payments', 'Επαναλαμβανόμενες πληρωμές')}
            <select
              value={p.timing}
              onChange={(e) => update({ timing: e.target.value === 'begin' ? 'begin' : 'end' })}
            >
              <option value="begin">{t('Start of month', 'Αρχή του μήνα')}</option>
              <option value="end">{t('End of month', 'Τέλος του μήνα')}</option>
            </select>
          </label>
          <p className="p-sub">
            {t(
              'Changes apply on each phase anniversary. A new phase starts with its own amounts.',
              'Οι μεταβολές ισχύουν σε κάθε επέτειο της φάσης. Κάθε νέα φάση ξεκινά με τα δικά της ποσά.',
            )}
          </p>
        </div>
      </div>
    </aside>
  )
}

function Transactions({ settings, lang, currency, onChange, end }: Controls & { end: number }) {
  const { transactions } = settings
  const t = translate(lang)
  const replace = (next: Transaction[]) => onChange({ ...settings, transactions: next })
  const update = (i: number, patch: Partial<Transaction>) =>
    replace(transactions.with(i, { ...transactions[i], ...patch }))
  const horizon = Number.isInteger(end) && end > 0 && end <= monthLimit ? end : monthLimit
  return (
    <section className="planner-wide" id="transactions">
      <div className="tl-heading">
        <h2>{t('One-time transactions', 'Έκτακτες συναλλαγές')}</h2>
        <button
          className="p-action"
          disabled={transactions.length >= transactionLimit}
          onClick={() =>
            replace([...transactions, { month: horizon, kind: 'deposit', amount: 1000 }])
          }
        >
          <Plus size={17} aria-hidden="true" />
          {t('Add transaction', 'Νέα συναλλαγή')}
        </button>
      </div>
      <p className="p-sub">
        {t(
          'Months count from the start of the timeline. Deposits settle before withdrawals at month-end.',
          'Οι μήνες μετρούν από την αρχή του χρονοδιαγράμματος. Στο τέλος του μήνα οι καταθέσεις προηγούνται των αναλήψεων.',
        )}
      </p>
      {transactions.map((r, i) => (
        <div
          className="tl-event"
          key={i}
          role="group"
          aria-label={t('Transaction ', 'Συναλλαγή ') + (i + 1)}
        >
          <Field
            label={t('Month', 'Μήνας')}
            value={r.month}
            onChange={(month) => update(i, { month })}
            integer
            error={
              Number.isInteger(r.month) && r.month > 0 && r.month <= horizon
                ? undefined
                : t('Whole month 1–', 'Ακέραιος μήνας 1–') + horizon
            }
          />
          <label className="p-field">
            {t('Type', 'Τύπος')}
            <select
              value={r.kind}
              onChange={(e) =>
                update(i, { kind: e.target.value === 'deposit' ? 'deposit' : 'withdrawal' })
              }
            >
              <option value="deposit">{t('Deposit', 'Κατάθεση')}</option>
              <option value="withdrawal">{t('Withdrawal', 'Ανάληψη')}</option>
            </select>
          </label>
          <Field
            label={t('Amount', 'Ποσό')}
            value={r.amount}
            onChange={(amount) => update(i, { amount })}
            prefix={symbol(currency)}
            error={paymentError(r.amount, lang, true)}
          />
          <button
            className="p-action"
            aria-label={t('Remove transaction ', 'Διαγραφή συναλλαγής ') + (i + 1)}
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
  const t = translate(lang)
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
    onReport(data ? reportFor(data, phases, currency, lang) : null)
  }, [data, phases, currency, lang, onReport])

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
    if (paymentError(initial, lang))
      return t(
        'Fix the starting balance in Calculator.',
        'Διορθώστε το αρχικό κεφάλαιο στον Υπολογιστή.',
      )
    const invalid = phases.findIndex((p) => !validPhase(p))
    if (invalid >= 0)
      return t('Check the values in ', 'Ελέγξτε τις τιμές στη ') + phaseLabel(invalid, lang) + '.'
    if (end > monthLimit)
      return t(
        'Shorten the phases to a total of 1,200 months or less.',
        'Μειώστε τη συνολική διάρκεια των φάσεων σε 1.200 μήνες ή λιγότερο.',
      )
    if (!validTimeline(settings))
      return t(
        'Check the one-time transactions. All months must fall within the timeline.',
        'Ελέγξτε τις έκτακτες συναλλαγές. Όλοι οι μήνες πρέπει να βρίσκονται εντός του χρονοδιαγράμματος.',
      )
    return t(
      'The projection exceeds 10 trillion. Reduce the amounts, rates or duration.',
      'Η προβολή υπερβαίνει τα 10 τρισ. Μειώστε τα ποσά, τα επιτόκια ή τη διάρκεια.',
    )
  }
  const controls = { settings, lang, currency, onChange }
  return (
    <div className="planner tl-workspace">
      <section className="planner-main tl-results" ref={panel} data-paused={!data || undefined}>
        {data ? (
          <>
            <div>
              <h2>{t('Balance after ', 'Υπόλοιπο μετά από ') + duration(end, lang)}</h2>
              <p
                className="p-value"
                data-wide={cash(data.final.closing).length > 17 || undefined}
                data-testid="timeline-balance"
              >
                {cash(data.final.closing)}
              </p>
              <p className="p-sub">
                {t('Starting with ', 'Αφετηρία ') +
                  cash(initial) +
                  t(
                    ' from Calculator. Phases set all other assumptions.',
                    ' από τον Υπολογιστή. Οι φάσεις ορίζουν τις υπόλοιπες παραδοχές.',
                  )}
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
                <dt>{t('Purchasing power', 'Αγοραστική δύναμη')}</dt>
                <dd>{cash(data.final.real)}</dd>
              </div>
              <div>
                <dt>{t('Net earnings', 'Καθαρά κέρδη')}</dt>
                <dd>{cash(data.totals.net)}</dd>
              </div>
              <div>
                <dt>{t('Total fees', 'Συνολικές χρεώσεις')}</dt>
                <dd>{cash(data.totals.fees)}</dd>
              </div>
            </dl>
            {data.depletionMonth !== null && (
              <p className="p-error" role="status">
                {t('First depletion at month ', 'Πρώτη εξάντληση στον μήνα ') +
                  data.depletionMonth +
                  t('. Unfunded withdrawals total ', '. Οι ακάλυπτες αναλήψεις ανέρχονται σε ') +
                  cash(data.totals.shortfall) +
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
