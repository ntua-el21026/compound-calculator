import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { defaultPlan, type Flow, type Plan } from '../finance'
import {
  duration,
  money,
  percent,
  percentLabel,
  symbol,
  minorScale,
  thresholdMoney,
  type Currency,
} from '../format'
import { localeTag, t, type Language } from '../locale'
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

const labels = () => {
  return {
    contribution: t('Recurring contribution'),
    initial: t('Initial capital'),
    duration: t('Investment duration'),
    rate: t('Required return'),
    withdrawal: t('Sustainable withdrawal'),
  }
}

function flowLabel(flow: Flow, currency: Currency, lang: Language) {
  const periods: Record<number, string> = {
    1: t('Annual'),
    2: t('Semiannual'),
    4: t('Quarterly'),
    12: t('Monthly'),
    26: t('Every two weeks'),
    52: t('Weekly'),
    365: t('Daily'),
  }
  const adjustment =
    flow.adjustment === 'percent' ? percent(flow.change, lang) : money(flow.change, currency, lang)
  return [
    periods[flow.frequency],
    flow.timing === 'begin' ? t('period start') : t('period end'),
    flow.change ? t('annual change') + ' ' + adjustment : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

function quotedRate(value: number, plan: Plan, lang: Language) {
  const format = value.toLocaleString(localeTag(lang), {
    maximumFractionDigits: 6,
  })
  return (
    percentLabel(format, lang) +
    ' ' +
    (plan.convention === 'monthly' ? t('monthly') : plan.convention.toUpperCase())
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
  const cash = (n: number) => money(n, currency, lang)
  const answer =
    mode === 'duration'
      ? duration(value, lang)
      : mode === 'rate'
        ? quotedRate(value, plan, lang)
        : thresholdMoney(value, currency, mode === 'withdrawal' ? 'down' : 'up', lang)
  const original = current ? cash(goalBalance(current.final, basis)) : t('Above limit')
  const plotted = solved.monthly.map((r) => goalBalance(r, basis))
  const lines = [
    { label: t('Revised plan'), values: plotted },
    ...(!current || mode === 'duration'
      ? []
      : [
          {
            label: t('Current plan'),
            values: current.monthly.map((r) => goalBalance(r, basis)),
          },
        ]),
    { label: t('Target'), values: plotted.map(() => target) },
  ]
  const basisLabel = basis === 'real' ? t('Today’s money') : t('Nominal')
  const report: Report = {
    title: t('Goal Planner'),
    series: [basis === 'real' ? 6 : 5, 7],
    summary: [
      [labels()[mode], answer],
      [t('Target'), thresholdMoney(target, currency, 'up', lang) + ' · ' + basisLabel],
      [t('Current closing value'), original],
      [t('Revised closing value'), cash(goalBalance(solved.final, basis))],
      [t('Revised horizon'), duration(solved.final.month, lang)],
    ],
    assumptions: [
      [t('Solve for'), labels()[mode]],
      [t('Target basis'), basisLabel],
      [t('Target'), target],
      [t('Annual inflation') + ' (%)', plan.inflation ?? '—'],
      [t('Revised horizon'), duration(solved.final.month, lang)],
      [t('Revised plan') + ' · ' + labels()[mode], mode === 'duration' ? answer : value],
      [t('Nominal target'), plan.goal ?? '—'],
      [t('Net APY') + ' (%)', solved.netApy],
      ...(mode === 'withdrawal' || mode === 'contribution'
        ? [
            [
              labels()[mode],
              flowLabel((mode === 'withdrawal' ? plan.withdrawal : plan.deposit)!, currency, lang),
            ] as [string, string],
          ]
        : []),
    ],
    columns: [
      t('Month'),
      t('Deposits'),
      t('Draws'),
      t('Fees'),
      t('Net earnings'),
      t('Nominal'),
      t('Real'),
      t('Target'),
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
  const { mode, basis, inflation } = settings
  const target = goalTarget(settings)
  const request = useMemo<GoalRequest>(
    () => ({ plan, settings, unit: minorScale(currency) }),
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
    invalid: t('Check the target, inflation, and calculator inputs.'),
    infeasible: t(
      'No solution within the model limits funds every withdrawal and meets this target. Try a smaller target or adjust the calculator inputs.',
    ),
    'no-period': t('Extend the calculator duration to include the first payment or return period.'),
    limit: t('The search reached a numerical limit. Reduce the amount, rate, or duration.'),
    failed: t('Calculation unavailable. Reload to try again.'),
    solved: '',
  }
  const cash = (value: number) => money(value, currency, lang)
  const copy = labels()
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
                ? t('First qualifying month within 100 years.')
                : mode === 'initial'
                  ? t('Minimum starting investment.')
                  : mode === 'rate'
                    ? result.value === minimumRate(plan)
                      ? t('The lowest supported rate already meets the target.')
                      : t('Minimum stated rate before management fees.')
                    : (withdrawal
                        ? t('Maximum first withdrawal')
                        : t('Minimum first contribution')) +
                      ' · ' +
                      flowLabel(flow, currency, lang)}
            </p>
            <dl className="p-kpis">
              <div>
                <dt>{t('Current outcome')}</dt>
                <dd>{detail.original}</dd>
              </div>
              <div>
                <dt>{t('Revised outcome')}</dt>
                <dd>{cash(goalBalance(result.solved.final, basis))}</dd>
              </div>
              <div>
                <dt>{t('Revised horizon')}</dt>
                <dd>{duration(result.solved.final.month, lang)}</dd>
              </div>
            </dl>
            <div className="p-section">
              <h3>
                {t('Balance path')} · {detail.basisLabel}
              </h3>
              <FundingChart lines={detail.lines} lang={lang} currency={currency} />
              {result.solved.final.totalRequested > 0 && (
                <p className="p-sub">
                  {t('Every scheduled withdrawal is covered through the revised horizon.')}
                </p>
              )}
            </div>
          </>
        ) : response ? (
          <p role="status" className="p-error">
            {errors[response === 'failed' ? response : response.status]}
          </p>
        ) : (
          <p role="status">{t('Solving…')}</p>
        )}
      </section>

      <aside className="planner-controls" onFocusCapture={holdResultHeight} id="parameters">
        <h2>{t('Goal settings')}</h2>
        <label className="p-field">
          {t('Solve for')}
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
          label={withdrawal ? t('Ending reserve') : t('Target amount')}
          value={target}
          onChange={(value) => adjust(withdrawal ? { reserve: value } : { target: value })}
          prefix={symbol(currency)}
          error={
            badTarget
              ? withdrawal
                ? t('Enter 0 to 1 trillion.')
                : t('Enter a positive amount up to 1 trillion.')
              : undefined
          }
        />
        {withdrawal && target !== 0 && (
          <button className="p-action" onClick={() => adjust({ reserve: 0 })}>
            {t('Allow a zero reserve')}
          </button>
        )}
        <label className="p-field">
          {t('Target basis')}
          <select
            value={basis}
            onChange={(e) =>
              adjust({
                basis: e.target.value as GoalSettings['basis'],
                inflation: badInflation ? null : inflation,
              })
            }
          >
            <option value="nominal">{t('Nominal value')}</option>
            <option value="real">{t('Today’s purchasing power')}</option>
          </select>
        </label>
        {basis === 'real' && (
          <Field
            label={t('Annual inflation')}
            signed
            suffix="%"
            value={inflation ?? plan.inflation ?? 2}
            error={badInflation ? t('Enter more than −100% and at most 1,000%.') : undefined}
            onChange={(value) => adjust({ inflation: value })}
          />
        )}
        <div className="p-section">
          <h3>{t('From Calculator')}</h3>
          <p className="p-sub">
            {cash(plan.initial)} · {duration(periodCount, lang)} ·{' '}
            {quotedRate(plan.rate, plan, lang)}
          </p>
          {plan.deposit && (
            <p className="p-sub">
              {t('Deposit') + ' '}
              {cash(plan.deposit.amount)} · {flowLabel(plan.deposit, currency, lang)}
            </p>
          )}
          {plan.withdrawal && (
            <p className="p-sub">
              {t('Withdrawal') + ' '}
              {cash(plan.withdrawal.amount)} · {flowLabel(plan.withdrawal, currency, lang)}
            </p>
          )}
          <p className="p-sub">
            {t(
              'The active plan supplies the rate, fees and payment schedules. Missing schedules default to month-end.',
            )}
          </p>
          <button
            className="p-primary"
            disabled={!result}
            onClick={() => result && onApplyPlan(result.plan)}
          >
            {t('Apply to Calculator')}
            <ArrowUpRight size={17} aria-hidden="true" />
          </button>
          <p className="p-sub">
            {!result
              ? t('A solution is required before updating the active plan.')
              : result.plan.goal === null
                ? t('Applies the solution without a calculator target.')
                : t('Updates the active plan and sets its nominal goal to') +
                  ' ' +
                  thresholdMoney(result.plan.goal, currency, 'up', lang) +
                  '.'}
          </p>
        </div>
      </aside>
    </div>
  )
}
