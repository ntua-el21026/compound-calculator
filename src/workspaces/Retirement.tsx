import { useEffect, useMemo, useState } from 'react'
import { duration, money, minorScale, thresholdMoney, symbol, type Currency } from '../format'
import { localeTag, t, type Language } from '../locale'
import {
  ageField,
  projectRetirement,
  retirementBounds,
  validField,
  validRetirement,
  type RetirementSettings,
} from '../planning/retirement'
import { Field, type Report, type WorkspaceProps } from './shared'
import { FundingChart, holdResultHeight } from './FundingChart'

type FieldName = keyof RetirementSettings

function dateLabel(start: Date, month: number, lang: Language) {
  const date = new Date(start.getFullYear(), start.getMonth() + month, 1)
  return date.toLocaleDateString(localeTag(lang), {
    month: 'short',
    year: 'numeric',
  })
}

function labels() {
  return {
    age: t('Current age'),
    retirementAge: t('Retirement age'),
    lifeExpectancy: t('Life expectancy'),
    investments: t('Existing investments'),
    saving: t('Monthly savings'),
    expenses: t('Monthly expenses'),
    pension: t('Net monthly pension'),
    growth: t('Before retirement'),
    returnAfter: t('In retirement'),
    inflation: t('Inflation'),
    tax: t('Withdrawal tax'),
  }
}

export function retirementAssumptions(s: RetirementSettings): [string, string | number][] {
  const copy = labels()
  return [
    ...Object.keys(copy).map((key) => {
      const k = key as FieldName
      return [
        copy[k] +
          (['growth', 'returnAfter'].includes(k)
            ? ' (APY %)'
            : ['inflation', 'tax'].includes(k)
              ? ' (%)'
              : ''),
        s[k],
      ] as [string, number]
    }),
    [t('Cash flows'), t('Indexed monthly. Pension begins after retirement.')],
    [
      t('Timing'),
      t('Month-end savings and withdrawals. Returns after fees. Tax applies only to withdrawals.'),
    ],
    [
      t('Financial independence'),
      t(
        'Continue saving until fully funded. Pension eligibility stays fixed. No terminal reserve.',
      ),
    ],
  ]
}

function forecast(settings: RetirementSettings, currency: Currency, lang: Language, start: Date) {
  const cash = (v: number) => money(v, currency, lang)
  const s = settings
  const data = projectRetirement(s, { unit: minorScale(currency) })
  const {
    monthly,
    atRetirement,
    final,
    fiMonth,
    firstShortfall,
    depletionMonth,
    taxesPaid,
    totalShortfall,
  } = data
  const event = (n: number) => dateLabel(start, n, lang) + ' · ' + duration(s.age * 12 + n, lang)
  const depletion = depletionMonth === null ? t('Not depleted') : event(depletionMonth)
  const firstGap = firstShortfall === null ? null : event(firstShortfall)
  const independence = fiMonth === null ? t('Beyond the horizon') : event(fiMonth)
  const lines = [
    { label: t('Portfolio'), values: monthly.map((row) => row.balance) },
    {
      label: t('Required capital'),
      values: monthly.map((row) => row.minimum),
    },
  ]
  const requirement = thresholdMoney(atRetirement.minimum, currency, 'up', lang)
  const funded = firstShortfall === null
  const difference = thresholdMoney(
    funded ? data.surplus : data.fundingGap,
    currency,
    funded ? 'down' : 'up',
    lang,
  )
  const gap = thresholdMoney(totalShortfall, currency, 'up', lang)
  const report: Report = {
    title: t('Retirement'),
    series: [8, 10],
    assumptions: [[t('Start date'), dateLabel(start, 0, lang)], ...retirementAssumptions(s)],
    summary: [
      [t('Projected at retirement'), cash(atRetirement.balance)],
      [t('Required at retirement'), requirement],
      [t('Financial independence'), independence],
      [t('Portfolio depletion'), depletion],
      [t('First spending gap'), firstGap ?? t('No spending gap')],
      [t('Total spending gap'), gap],
      [t('Final balance'), cash(final.balance)],
      [funded ? t('Surplus') : t('Funding gap'), difference],
    ],
    columns: [
      t('Month'),
      t('Saved'),
      t('Pension'),
      t('Expenses'),
      t('Requested'),
      t('Drawn'),
      t('Tax'),
      t('Gap'),
      t('Balance'),
      t('Real balance'),
      t('Required'),
    ],
    rows: monthly.map((r) => [
      r.month,
      r.saving,
      r.pension,
      r.expenses,
      r.requested,
      r.drawn,
      r.taxes,
      r.shortfall,
      r.balance,
      r.real,
      r.minimum,
    ]),
  }
  return {
    atRetirement,
    final,
    fiDate: fiMonth === null ? independence : dateLabel(start, fiMonth, lang),
    fiAge: fiMonth === null ? null : duration(s.age * 12 + fiMonth, lang),
    lines,
    report,
    firstGap,
    depletion,
    taxesPaid,
    funded,
    difference,
    requirement,
    gap,
  }
}

export function Retirement({
  settings: s,
  currency,
  lang,
  onChange,
  onReport,
}: WorkspaceProps<RetirementSettings>) {
  const cash = (n: number) => money(n, currency, lang)
  const copy = labels()
  const [start] = useState(() => new Date())
  const valid = validRetirement(s)
  const data = useMemo(() => {
    if (!valid) return null
    try {
      return forecast(s, currency, lang, start)
    } catch (error) {
      if (error instanceof RangeError) return null
      throw error
    }
  }, [s, currency, lang, start, valid])
  useEffect(() => onReport(data?.report ?? null), [data, onReport])

  function field(key: FieldName) {
    const value = s[key]
    const age = ageField(key)
    const [min, max] = retirementBounds[key]
    const rate = ['inflation', 'growth', 'returnAfter', 'tax'].includes(key)
    const format = (n: number) => n.toLocaleString(localeTag(lang))
    let error
    if (!validField(key, value)) {
      error = (age ? t('Whole years') : t('Range')) + ' · ' + format(min) + ' – ' + format(max)
    } else if (key === 'retirementAge' && value < s.age) {
      error = t('Use the current age or later.')
    } else if (key === 'lifeExpectancy' && value <= s.retirementAge) {
      error = t('Enter an age after retirement.')
    }
    return (
      <Field
        label={copy[key]}
        value={value}
        suffix={rate ? '%' : undefined}
        prefix={age || rate ? undefined : symbol(currency)}
        integer={age}
        signed={min < 0}
        error={error}
        onChange={(value) => onChange({ ...s, [key]: value })}
      />
    )
  }

  return (
    <div className="planner funding">
      <section className="planner-main">
        <h2>{t('Portfolio at retirement')}</h2>
        {data ? (
          <>
            <p className="p-value" aria-live="polite" data-testid="retirement-balance">
              {cash(data.atRetirement.balance)}
            </p>
            <p className="p-sub">
              {dateLabel(start, data.atRetirement.month, lang)} · {cash(data.atRetirement.real)}{' '}
              {t('in today’s money')}
            </p>
            <dl className="p-kpis">
              <div>
                <dt>{t('Capital required')}</dt>
                <dd data-testid="retirement-required">{data.requirement}</dd>
              </div>
              <div>
                <dt>{data.funded ? t('Surplus') : t('Funding gap')}</dt>
                <dd>{data.difference}</dd>
              </div>
              <div>
                <dt>{t('Financial independence')}</dt>
                <dd>{data.fiDate}</dd>
                {data.fiAge && <dd className="age-note">{data.fiAge}</dd>}
              </div>
            </dl>
            <div className="p-section">
              <h3>
                {t('Retirement at age') + ' '}
                {s.retirementAge.toLocaleString(localeTag(lang))}
              </h3>
              <FundingChart
                lines={data.lines}
                retirement={data.atRetirement.month}
                age={s.age}
                lang={lang}
                currency={currency}
              />
              <p className="p-sub">
                {t(
                  'The dashed line shows the nominal capital needed to stop working each month. Independence assumes continued saving until the first funded month. Pension eligibility stays fixed.',
                )}
              </p>
            </div>
            <div className="p-section">
              <h3 data-testid="retirement-status">
                {data.firstGap === null
                  ? t('Spending covered through age') +
                    ' ' +
                    s.lifeExpectancy.toLocaleString(localeTag(lang))
                  : t('First spending gap in') + ' ' + data.firstGap}
              </h3>
              <dl className="p-kpis">
                <div>
                  <dt>{t('Portfolio depletion')}</dt>
                  <dd>{data.depletion}</dd>
                </div>
                <div>
                  <dt>{t('Unfunded expenses')}</dt>
                  <dd>{data.gap}</dd>
                </div>
                <div>
                  <dt>{t('Final balance')}</dt>
                  <dd>{cash(data.final.balance)}</dd>
                </div>
                {s.tax > 0 && (
                  <div>
                    <dt>{t('Tax paid')}</dt>
                    <dd>{cash(data.taxesPaid)}</dd>
                  </div>
                )}
              </dl>
            </div>
          </>
        ) : (
          <p className="p-error" role="status">
            {valid
              ? t('A projection exceeds 10 trillion. Reduce the horizon, amounts, or rates.')
              : t('Correct the highlighted settings to resume.')}
          </p>
        )}
      </section>
      <aside className="planner-controls" onFocusCapture={holdResultHeight} id="parameters">
        <h2>{t('Retirement plan')}</h2>
        <div className="p-row">
          {field('age')}
          {field('retirementAge')}
        </div>
        {field('lifeExpectancy')}
        <div className="p-section">
          <h3>{t('Today’s money')}</h3>
          {field('investments')}
          {field('saving')}
          <div className="p-row">
            {field('expenses')}
            {field('pension')}
          </div>
          <p className="p-sub">
            {t(
              'Savings, expenses and pensions track inflation monthly. Savings stop when retirement begins.',
            )}
          </p>
        </div>
        <div className="p-section">
          <h3>{t('Annual returns after fees')}</h3>
          <div className="p-row">
            {field('growth')}
            {field('returnAfter')}
          </div>
          <div className="p-row">
            {field('inflation')}
            {field('tax')}
          </div>
          <p className="p-sub">
            {t('Optional flat tax on gross portfolio withdrawals. Enter zero to exclude tax.')}
          </p>
        </div>
      </aside>
    </div>
  )
}
