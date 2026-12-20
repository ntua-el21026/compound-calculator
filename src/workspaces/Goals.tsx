import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { defaultPlan, type Flow, type Plan } from '../finance'
import { duration, money, percent, symbol, type Currency } from '../format'
import type { Language } from '../locale'
import {
  goalModes,
  goalTarget,
  defaultGoals,
  goalBalance,
  minimumRate,
  validGoals,
  type GoalRequest,
  type GoalResult,
  type GoalSettings,
} from '../planning/goals'
import { Field, type Report, type WorkspaceProps } from './shared'
import { FundingChart, holdResultHeight } from './FundingChart'

const translate = (lang: Language) => (en: string, el: string) => (lang === 'el' ? el : en)
const labels = (lang: Language) => {
  const t = translate(lang)
  return {
    contribution: t('Recurring contribution', 'Περιοδική εισφορά'),
    initial: t('Initial capital', 'Αρχικό κεφάλαιο'),
    duration: t('Investment duration', 'Διάρκεια επένδυσης'),
    rate: t('Required return', 'Απαιτούμενη απόδοση'),
    withdrawal: t('Sustainable withdrawal', 'Βιώσιμη ανάληψη'),
  }
}

function flowLabel(flow: Flow, currency: Currency, lang: Language) {
  const t = translate(lang)
  const periods: Record<number, string> = {
    1: t('Annual', 'Ετήσια'),
    2: t('Semiannual', 'Εξαμηνιαία'),
    4: t('Quarterly', 'Τριμηνιαία'),
    12: t('Monthly', 'Μηνιαία'),
    26: t('Every two weeks', 'Ανά δύο εβδομάδες'),
    52: t('Weekly', 'Εβδομαδιαία'),
    365: t('Daily', 'Ημερήσια'),
  }
  const adjustment =
    flow.adjustment === 'percent' ? percent(flow.change, lang) : money(flow.change, currency, lang)
  return [
    periods[flow.frequency],
    flow.timing === 'begin'
      ? t('period start', 'αρχή περιόδου')
      : t('period end', 'τέλος περιόδου'),
    flow.change ? t('annual change ', 'ετήσια μεταβολή ') + adjustment : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

function quotedRate(value: number, plan: Plan, lang: Language) {
  const format = value.toLocaleString(lang === 'el' ? 'el-GR' : 'en-US', {
    maximumFractionDigits: 6,
  })
  return (
    format +
    '% ' +
    (plan.convention === 'monthly'
      ? translate(lang)('monthly', 'τον μήνα')
      : plan.convention.toUpperCase())
  )
}

function solution(
  result: Extract<GoalResult, { status: 'solved' }>,
  settings: GoalSettings,
  currency: Currency,
  lang: Language,
) {
  const { mode, basis } = settings
  const target = goalTarget(settings)
  const { solved, current, value, plan } = result
  const t = translate(lang)
  const cash = (n: number) => money(n, currency, lang)
  const answer =
    mode === 'duration'
      ? duration(value, lang)
      : mode === 'rate'
        ? quotedRate(value, plan, lang)
        : cash(value)
  const original = current
    ? cash(goalBalance(current.final, basis))
    : t('Above limit', 'Άνω του ορίου')
  const plotted = solved.monthly.map((r) => goalBalance(r, basis))
  const lines = [
    { label: t('Revised plan', 'Νέο πλάνο'), values: plotted },
    ...(!current || mode === 'duration'
      ? []
      : [
          {
            label: t('Current plan', 'Τρέχον πλάνο'),
            values: current.monthly.map((r) => goalBalance(r, basis)),
          },
        ]),
    { label: t('Target', 'Στόχος'), values: plotted.map(() => target) },
  ]
  const basisLabel =
    basis === 'real' ? t('Today’s money', 'Σημερινές τιμές') : t('Nominal', 'Ονομαστική αξία')
  const payment = (flow: Flow | null) =>
    flow ? cash(flow.amount) + ' · ' + flowLabel(flow, currency, lang) : '—'
  const report: Report = {
    title: t('Goal Planner', 'Σχεδιασμός στόχου'),
    series: [basis === 'real' ? 6 : 5, 7],
    summary: [
      [labels(lang)[mode], answer],
      [t('Target', 'Στόχος'), cash(target) + ' · ' + basisLabel],
      [t('Current closing value', 'Τρέχουσα τελική αξία'), original],
      [t('Revised closing value', 'Νέα τελική αξία'), cash(goalBalance(solved.final, basis))],
      [
        t('Initial capital and duration', 'Αρχικό κεφάλαιο και διάρκεια'),
        cash(plan.initial) + ' · ' + duration(solved.final.month, lang),
      ],
      [
        t('Return and net APY', 'Απόδοση και καθαρή ετήσια απόδοση'),
        quotedRate(plan.rate, plan, lang) + ' · ' + percent(solved.netApy, lang),
      ],
      [t('Contributions', 'Εισφορές'), payment(plan.deposit)],
      [t('Withdrawals', 'Αναλήψεις'), payment(plan.withdrawal)],
      [
        t('Fee and inflation', 'Χρέωση και πληθωρισμός'),
        percent(plan.fee, lang) +
          ' · ' +
          (plan.inflation === null ? '—' : percent(plan.inflation, lang)),
      ],
    ],
    columns: [
      t('Month', 'Μήνας'),
      t('Deposits', 'Καταθέσεις'),
      t('Draws', 'Αναλήψεις'),
      t('Fees', 'Χρεώσεις'),
      t('Net earnings', 'Καθαρά κέρδη'),
      t('Nominal', 'Ονομαστική'),
      t('Real', 'Πραγματική'),
      t('Target', 'Στόχος'),
    ],
    rows: solved.monthly.map((r) => [
      r.month,
      r.deposits,
      r.withdrawals,
      r.fees,
      r.net,
      r.closing,
      r.real ?? '',
      target,
    ]),
  }
  return { answer, lines, basisLabel, report, original }
}

function useGoal(request: GoalRequest) {
  const [response, setResponse] = useState<{
    request: GoalRequest
    result: GoalResult | 'failed'
  }>()
  const valid = validGoals(request.settings)
  useEffect(() => {
    if (!valid) return
    let worker: Worker | undefined
    const id = window.setTimeout(() => {
      const failed = () => setResponse({ request, result: 'failed' })
      try {
        worker = new Worker(new URL('../planning/goals.worker.ts', import.meta.url), {
          type: 'module',
        })
        worker.onmessage = ({ data }: MessageEvent<GoalResult>) =>
          setResponse({ request, result: data })
        worker.onerror = failed
        worker.postMessage(request)
      } catch {
        failed()
      }
    }, 40)
    return () => {
      clearTimeout(id)
      worker?.terminate()
    }
  }, [request, valid])
  return valid
    ? request === response?.request
      ? response.result
      : null
    : ({ status: 'invalid' } as const)
}

export function Goals({
  plan,
  currency,
  settings,
  onChange,
  lang,
  onApplyPlan,
  onReport,
}: WorkspaceProps<GoalSettings>) {
  const t = translate(lang)
  const { mode, basis, inflation } = settings
  const target = goalTarget(settings)
  const request = useMemo<GoalRequest>(
    () => ({ plan, settings, unit: currency === 'JPY' ? 1 : 100 }),
    [plan, settings, currency],
  )
  const response = useGoal(request)
  const result = response && response !== 'failed' && response.status === 'solved' ? response : null
  const detail = useMemo(
    () => (result ? solution(result, settings, currency, lang) : null),
    [result, settings, currency, lang],
  )
  useEffect(() => onReport(detail?.report ?? null), [detail, onReport])

  const errors = {
    invalid: t(
      'Check the target, inflation, and calculator inputs.',
      'Ελέγξτε τον στόχο, τον πληθωρισμό και τα δεδομένα του υπολογιστή.',
    ),
    infeasible: t(
      'No solution within the model limits funds every withdrawal and meets this target. Try a smaller target or adjust the calculator inputs.',
      'Δεν υπάρχει λύση εντός των ορίων του μοντέλου που να καλύπτει όλες τις αναλήψεις και τον στόχο. Μειώστε τον στόχο ή αλλάξτε τις παραμέτρους του υπολογιστή.',
    ),
    'no-period': t(
      'Extend the calculator duration to include the first payment or return period.',
      'Αυξήστε τη διάρκεια στον υπολογιστή ώστε να περιλαμβάνει τουλάχιστον μία περίοδο πληρωμής ή απόδοσης.',
    ),
    limit: t(
      'The search reached a numerical limit. Reduce the amount, rate, or duration.',
      'Ο υπολογισμός έφτασε σε αριθμητικό όριο. Μειώστε το ποσό, το επιτόκιο ή τη διάρκεια.',
    ),
    failed: t(
      'Calculation unavailable. Reload to try again.',
      'Ο υπολογισμός δεν είναι διαθέσιμος. Ανανεώστε τη σελίδα.',
    ),
    solved: '',
  }
  const cash = (value: number) => money(value, currency, lang)
  const copy = labels(lang)
  const periodCount = plan.years * 12 + plan.months
  const flow = (mode === 'withdrawal' ? plan.withdrawal : plan.deposit) ?? defaultPlan.deposit!
  const withdrawal = mode === 'withdrawal'
  const adjust = (patch: Partial<GoalSettings>) => onChange({ ...settings, ...patch })
  const badTarget = !(
    Number.isFinite(target) &&
    target <= 1e12 &&
    (target > 0 || (withdrawal && target === 0))
  )
  const badInflation =
    inflation !== null && !(Number.isFinite(inflation) && inflation > -100 && inflation <= 1000)

  return (
    <div className="planner funding">
      <section className="planner-main">
        <h2>{copy[mode]}</h2>
        {detail && result ? (
          <>
            <p className="p-value" data-testid="goal-answer" aria-live="polite">
              {detail.answer}
            </p>
            <p className="p-sub">
              {mode === 'duration'
                ? t(
                    'First qualifying month within 100 years.',
                    'Πρώτος μήνας επίτευξης εντός 100 ετών.',
                  )
                : mode === 'initial'
                  ? t('Minimum starting investment.', 'Ελάχιστο αρχικό κεφάλαιο.')
                  : mode === 'rate'
                    ? result.value === minimumRate(plan)
                      ? t(
                          'The lowest supported rate already meets the target.',
                          'Ο στόχος επιτυγχάνεται ήδη με την ελάχιστη επιτρεπτή απόδοση.',
                        )
                      : t(
                          'Minimum stated rate before management fees.',
                          'Ελάχιστη απόδοση πριν από τις χρεώσεις διαχείρισης.',
                        )
                    : (withdrawal
                        ? t('Maximum first withdrawal', 'Μέγιστη αρχική ανάληψη')
                        : t('Minimum first contribution', 'Ελάχιστη αρχική εισφορά')) +
                      ' · ' +
                      flowLabel(flow, currency, lang)}
            </p>
            <dl className="p-kpis">
              <div>
                <dt>{t('Current outcome', 'Τρέχουσα πρόβλεψη')}</dt>
                <dd>{detail.original}</dd>
              </div>
              <div>
                <dt>{t('Revised outcome', 'Νέα πρόβλεψη')}</dt>
                <dd>{cash(goalBalance(result.solved.final, basis))}</dd>
              </div>
              <div>
                <dt>{t('Revised horizon', 'Νέα διάρκεια')}</dt>
                <dd>{duration(result.solved.final.month, lang)}</dd>
              </div>
            </dl>
            <div className="p-section">
              <h3>
                {t('Balance path', 'Πορεία υπολοίπου')} · {detail.basisLabel}
              </h3>
              <FundingChart lines={detail.lines} lang={lang} currency={currency} />
              {result.solved.final.totalRequested > 0 && (
                <p className="p-sub">
                  {t(
                    'Every scheduled withdrawal is covered through the revised horizon.',
                    'Όλες οι προγραμματισμένες αναλήψεις καλύπτονται μέχρι το τέλος της νέας περιόδου.',
                  )}
                </p>
              )}
            </div>
          </>
        ) : response ? (
          <p role="status" className="p-error">
            {errors[response === 'failed' ? response : response.status]}
          </p>
        ) : (
          <p role="status">{t('Solving…', 'Υπολογισμός…')}</p>
        )}
      </section>

      <aside className="planner-controls" onFocusCapture={holdResultHeight} id="parameters">
        <h2>{t('Goal settings', 'Ρυθμίσεις στόχου')}</h2>
        <label className="p-field">
          {t('Solve for', 'Υπολογισμός')}
          <select
            value={mode}
            onChange={(e) =>
              adjust({
                mode: e.target.value as GoalSettings['mode'],
                ...(badTarget
                  ? withdrawal
                    ? { reserve: 0 }
                    : { target: defaultGoals.target }
                  : {}),
              })
            }
          >
            {goalModes.map((m) => (
              <option key={m} value={m}>
                {copy[m]}
              </option>
            ))}
          </select>
        </label>
        <Field
          label={
            withdrawal
              ? t('Ending reserve', 'Τελικό αποθεματικό')
              : t('Target amount', 'Ποσό στόχου')
          }
          value={target}
          onChange={(value) => adjust(withdrawal ? { reserve: value } : { target: value })}
          prefix={symbol(currency)}
          error={
            badTarget
              ? withdrawal
                ? t('Enter 0 to 1 trillion.', 'Εισαγάγετε 0 έως 1 τρισ.')
                : t(
                    'Enter a positive amount up to 1 trillion.',
                    'Εισαγάγετε θετικό ποσό έως 1 τρισ.',
                  )
              : undefined
          }
        />
        {withdrawal && target !== 0 && (
          <button className="p-action" onClick={() => adjust({ reserve: 0 })}>
            {t('Allow a zero reserve', 'Μηδενικό τελικό αποθεματικό')}
          </button>
        )}
        <label className="p-field">
          {t('Target basis', 'Βάση στόχου')}
          <select
            value={basis}
            onChange={(e) =>
              adjust({
                basis: e.target.value as GoalSettings['basis'],
                inflation: badInflation ? null : inflation,
              })
            }
          >
            <option value="nominal">{t('Nominal value', 'Ονομαστική αξία')}</option>
            <option value="real">
              {t('Today’s purchasing power', 'Σημερινή αγοραστική δύναμη')}
            </option>
          </select>
        </label>
        {basis === 'real' && (
          <Field
            label={t('Annual inflation', 'Ετήσιος πληθωρισμός')}
            signed
            suffix="%"
            value={inflation ?? plan.inflation ?? 2}
            error={
              badInflation
                ? t('Enter more than −100% and at most 1,000%.', 'Πάνω από −100% και έως 1.000%.')
                : undefined
            }
            onChange={(value) => adjust({ inflation: value })}
          />
        )}
        <div className="p-section">
          <h3>{t('From Calculator', 'Από τον υπολογιστή')}</h3>
          <p className="p-sub">
            {cash(plan.initial)} · {duration(periodCount, lang)} ·{' '}
            {quotedRate(plan.rate, plan, lang)}
          </p>
          {plan.deposit && (
            <p className="p-sub">
              {t('Deposit ', 'Εισφορά ')}
              {cash(plan.deposit.amount)} · {flowLabel(plan.deposit, currency, lang)}
            </p>
          )}
          {plan.withdrawal && (
            <p className="p-sub">
              {t('Withdrawal ', 'Ανάληψη ')}
              {cash(plan.withdrawal.amount)} · {flowLabel(plan.withdrawal, currency, lang)}
            </p>
          )}
          <p className="p-sub">
            {t(
              'The active plan supplies the rate, fees and payment schedules. Missing schedules default to month-end.',
              'Το ενεργό πλάνο καθορίζει την απόδοση, τις χρεώσεις και τις πληρωμές. Νέες πληρωμές γίνονται στο τέλος κάθε μήνα.',
            )}
          </p>
          <button
            className="p-primary"
            disabled={!result}
            onClick={() => result && onApplyPlan(result.plan)}
          >
            {t('Apply to Calculator', 'Εφαρμογή στον υπολογιστή')}
            <ArrowUpRight size={17} aria-hidden="true" />
          </button>
          <p className="p-sub">
            {!result
              ? t(
                  'A solution is required before updating the active plan.',
                  'Απαιτείται λύση για την ενημέρωση του ενεργού πλάνου.',
                )
              : result.plan.goal === null
                ? t(
                    'Applies the solution without a calculator target.',
                    'Εφαρμογή χωρίς στόχο στον υπολογιστή.',
                  )
                : t(
                    'Updates the active plan and sets its nominal goal to ',
                    'Ενημέρωση ενεργού πλάνου με ονομαστικό στόχο ',
                  ) +
                  cash(result.plan.goal) +
                  '.'}
          </p>
        </div>
      </aside>
    </div>
  )
}
