import { useEffect, useMemo, useState } from 'react'
import { duration, money, percent, symbol, type Currency } from '../format'
import type { Language } from '../locale'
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

const translate = (lang: Language) => (en: string, el: string) => (lang === 'el' ? el : en)
type FieldName = keyof RetirementSettings

function dateLabel(start: Date, month: number, lang: Language) {
  const date = new Date(start.getFullYear(), start.getMonth() + month, 1)
  return date.toLocaleDateString(lang === 'el' ? 'el-GR' : 'en-US', {
    month: 'short',
    year: 'numeric',
  })
}

function labels(lang: Language) {
  const t = translate(lang)
  return {
    age: t('Current age', 'Τωρινή ηλικία'),
    retirementAge: t('Retirement age', 'Ηλικία συνταξιοδότησης'),
    lifeExpectancy: t('Life expectancy', 'Προσδόκιμο ζωής'),
    investments: t('Existing investments', 'Υπάρχουσες επενδύσεις'),
    saving: t('Monthly savings', 'Μηνιαία αποταμίευση'),
    expenses: t('Monthly expenses', 'Μηνιαίες δαπάνες'),
    pension: t('Net monthly pension', 'Καθαρή μηνιαία σύνταξη'),
    growth: t('Before retirement', 'Πριν τη σύνταξη'),
    returnAfter: t('In retirement', 'Στη σύνταξη'),
    inflation: t('Inflation', 'Πληθωρισμός'),
    tax: t('Withdrawal tax', 'Φόρος ανάληψης'),
  }
}

function forecast(settings: RetirementSettings, currency: Currency, lang: Language, start: Date) {
  const t = translate(lang)
  const cash = (v: number) => money(v, currency, lang)
  const s = settings
  const data = projectRetirement(s)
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
  const event = (n: number | null) =>
    n === null
      ? t('None', 'Καμία')
      : dateLabel(start, n, lang) + ' · ' + duration(s.age * 12 + n, lang)
  const independence = fiMonth === null ? t('Beyond the horizon', 'Εκτός ορίζοντα') : event(fiMonth)
  const lines = [
    { label: t('Portfolio', 'Χαρτοφυλάκιο'), values: monthly.map((row) => row.balance) },
    {
      label: t('Required capital', 'Απαιτούμενο κεφάλαιο'),
      values: monthly.map((row) => row.required),
    },
  ]
  const copy = labels(lang)
  const report: Report = {
    title: t('Retirement', 'Συνταξιοδότηση'),
    series: [8, 10],
    summary: [
      [t('Projected at retirement', 'Πρόβλεψη στη συνταξιοδότηση'), cash(atRetirement.balance)],
      [t('Required at retirement', 'Απαίτηση στη συνταξιοδότηση'), cash(atRetirement.required)],
      [t('Financial independence', 'Οικονομική ανεξαρτησία'), independence],
      [t('Portfolio depletion', 'Εξάντληση κεφαλαίου'), event(depletionMonth)],
      [t('First spending gap', 'Πρώτο έλλειμμα δαπανών'), event(firstShortfall)],
      [t('Total spending gap', 'Συνολικό έλλειμμα δαπανών'), cash(totalShortfall)],
      [t('Final balance', 'Τελικό υπόλοιπο'), cash(final.balance)],
      [
        t('Start · retirement · end', 'Αρχή · σύνταξη · τέλος'),
        [s.age, s.retirementAge, s.lifeExpectancy].join(' · '),
      ],
      [copy.investments + ' · ' + copy.saving, cash(s.investments) + ' · ' + cash(s.saving)],
      [copy.expenses + ' · ' + copy.pension, cash(s.expenses) + ' · ' + cash(s.pension)],
      [
        t('Annual returns before and after', 'Ετήσιες αποδόσεις πριν και μετά'),
        percent(s.growth, lang) + ' · ' + percent(s.returnAfter, lang),
      ],
      [
        copy.inflation + ' · ' + copy.tax,
        percent(s.inflation, lang) + ' · ' + percent(s.tax, lang),
      ],
      [
        t('Cash flows', 'Ταμειακές ροές'),
        t(
          'Indexed monthly. Pension begins after retirement.',
          'Μηνιαία τιμαριθμική αναπροσαρμογή. Η σύνταξη αρχίζει μετά τη συνταξιοδότηση.',
        ),
      ],
    ],
    columns: [
      t('Month', 'Μήνας'),
      t('Saved', 'Αποταμίευση'),
      t('Pension', 'Σύνταξη'),
      t('Expenses', 'Δαπάνες'),
      t('Requested', 'Απαιτήσεις'),
      t('Drawn', 'Ανάληψη'),
      t('Tax', 'Φόρος'),
      t('Gap', 'Έλλειμμα'),
      t('Balance', 'Υπόλοιπο'),
      t('Real balance', 'Πραγματική αξία'),
      t('Required', 'Απαίτηση'),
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
      r.required,
    ]),
  }
  return {
    atRetirement,
    final,
    fiDate: fiMonth === null ? independence : dateLabel(start, fiMonth, lang),
    fiAge: fiMonth === null ? null : duration(s.age * 12 + fiMonth, lang),
    lines,
    report,
    firstShortfall,
    depletionMonth,
    taxesPaid,
    totalShortfall,
    event,
  }
}

export function Retirement({
  settings: s,
  currency,
  lang,
  onChange,
  onReport,
}: WorkspaceProps<RetirementSettings>) {
  const t = translate(lang)
  const cash = (n: number) => money(n, currency, lang)
  const copy = labels(lang)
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
    const format = (n: number) => n.toLocaleString(lang === 'el' ? 'el-GR' : 'en-US')
    let error
    if (!validField(key, value)) {
      error =
        (age ? t('Whole years', 'Ακέραια έτη') : t('Range', 'Εύρος')) +
        ' · ' +
        format(min) +
        ' – ' +
        format(max)
    } else if (key === 'retirementAge' && value < s.age) {
      error = t('Use the current age or later.', 'Επιλέξτε την τωρινή ηλικία ή μεγαλύτερη.')
    } else if (key === 'lifeExpectancy' && value <= s.retirementAge) {
      error = t('Enter an age after retirement.', 'Εισαγάγετε ηλικία μετά τη συνταξιοδότηση.')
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
        <h2>{t('Portfolio at retirement', 'Χαρτοφυλάκιο στη συνταξιοδότηση')}</h2>
        {data ? (
          <>
            <p className="p-value" aria-live="polite" data-testid="retirement-balance">
              {cash(data.atRetirement.balance)}
            </p>
            <p className="p-sub">
              {dateLabel(start, data.atRetirement.month, lang)} · {cash(data.atRetirement.real)}{' '}
              {t('in today’s money', 'σε σημερινές τιμές')}
            </p>
            <dl className="p-kpis">
              <div>
                <dt>{t('Capital required', 'Απαιτούμενο κεφάλαιο')}</dt>
                <dd data-testid="retirement-required">{cash(data.atRetirement.required)}</dd>
              </div>
              <div>
                <dt>
                  {data.atRetirement.balance >= data.atRetirement.required
                    ? t('Surplus', 'Πλεόνασμα')
                    : t('Funding gap', 'Έλλειμμα κεφαλαίου')}
                </dt>
                <dd>{cash(Math.abs(data.atRetirement.balance - data.atRetirement.required))}</dd>
              </div>
              <div>
                <dt>{t('Financial independence', 'Οικονομική ανεξαρτησία')}</dt>
                <dd>{data.fiDate}</dd>
                {data.fiAge && <dd className="age-note">{data.fiAge}</dd>}
              </div>
            </dl>
            <div className="p-section">
              <h3>
                {t('Retirement at age ', 'Συνταξιοδότηση στα ')}
                {s.retirementAge}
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
                  'Η διακεκομμένη γραμμή δείχνει το ονομαστικό κεφάλαιο που απαιτείται για διακοπή εργασίας κάθε μήνα. Η ανεξαρτησία προϋποθέτει αποταμίευση μέχρι την πρώτη πλήρη κάλυψη. Η ηλικία έναρξης σύνταξης παραμένει σταθερή.',
                )}
              </p>
            </div>
            <div className="p-section">
              <h3 data-testid="retirement-status">
                {data.firstShortfall === null
                  ? t('Spending covered through age ', 'Κάλυψη δαπανών έως την ηλικία των ') +
                    s.lifeExpectancy
                  : t('First spending gap in ', 'Πρώτο έλλειμμα δαπανών τον ') +
                    data.event(data.firstShortfall)}
              </h3>
              <dl className="p-kpis">
                <div>
                  <dt>{t('Portfolio depletion', 'Εξάντληση κεφαλαίου')}</dt>
                  <dd>{data.event(data.depletionMonth)}</dd>
                </div>
                <div>
                  <dt>{t('Unfunded expenses', 'Ακάλυπτες δαπάνες')}</dt>
                  <dd>{cash(data.totalShortfall)}</dd>
                </div>
                <div>
                  <dt>{t('Final balance', 'Τελικό υπόλοιπο')}</dt>
                  <dd>{cash(data.final.balance)}</dd>
                </div>
                {s.tax > 0 && (
                  <div>
                    <dt>{t('Tax paid', 'Καταβληθείς φόρος')}</dt>
                    <dd>{cash(data.taxesPaid)}</dd>
                  </div>
                )}
              </dl>
            </div>
          </>
        ) : (
          <p className="p-error" role="status">
            {valid
              ? t(
                  'A projection exceeds 10 trillion. Reduce the horizon, amounts, or rates.',
                  'Η προβολή υπερβαίνει τα 10 τρισ. Μειώστε τον ορίζοντα, τα ποσά ή τα ποσοστά.',
                )
              : t(
                  'Correct the highlighted settings to resume.',
                  'Διορθώστε τις επισημασμένες ρυθμίσεις για να συνεχίσετε.',
                )}
          </p>
        )}
      </section>
      <aside className="planner-controls" onFocusCapture={holdResultHeight} id="parameters">
        <h2>{t('Retirement plan', 'Πλάνο συνταξιοδότησης')}</h2>
        <div className="p-row">
          {field('age')}
          {field('retirementAge')}
        </div>
        {field('lifeExpectancy')}
        <div className="p-section">
          <h3>{t('Today’s money', 'Σημερινές τιμές')}</h3>
          {field('investments')}
          {field('saving')}
          <div className="p-row">
            {field('expenses')}
            {field('pension')}
          </div>
          <p className="p-sub">
            {t(
              'Savings, expenses and pensions track inflation monthly. Savings stop when retirement begins.',
              'Η αποταμίευση, οι δαπάνες και η σύνταξη ακολουθούν τον μηνιαίο πληθωρισμό. Η αποταμίευση σταματά στη συνταξιοδότηση.',
            )}
          </p>
        </div>
        <div className="p-section">
          <h3>{t('Annual returns after fees', 'Ετήσιες αποδόσεις μετά τις χρεώσεις')}</h3>
          <div className="p-row">
            {field('growth')}
            {field('returnAfter')}
          </div>
          <div className="p-row">
            {field('inflation')}
            {field('tax')}
          </div>
          <p className="p-sub">
            {t(
              'Optional flat tax on gross portfolio withdrawals. Enter zero to exclude tax.',
              'Προαιρετικός ενιαίος φόρος επί των μικτών αναλήψεων. Εισαγάγετε μηδέν για να εξαιρεθεί ο φόρος.',
            )}
          </p>
        </div>
      </aside>
    </div>
  )
}
