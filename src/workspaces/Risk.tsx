import { useEffect, useState, useRef } from 'react'
import { ChevronDown, Shuffle } from 'lucide-react'
import { duration, money, percent, symbol } from '../format'
import {
  riskRange,
  sampleSizes,
  simulationInputs,
  validRisk,
  type RiskSettings,
} from '../planning/risk'
import type { RiskMessage, RiskResult } from '../planning/riskSimulation'
import { Field, type Report, type WorkspaceProps } from './shared'
import { RiskChart, SensitivityGrid } from './RiskCharts'
import './risk.css'

type Props = WorkspaceProps<RiskSettings>
type Locale = Props['lang']
const translate = (lang: Locale) => (en: string, el: string) => (lang === 'el' ? el : en)

// The key also guards the render before the previous worker is terminated.
// Never show or export an older result alongside newer assumptions.
function useSimulation(job: string) {
  const [response, setResponse] = useState<{
    job: string
    message: RiskMessage | { unavailable: true }
  }>()
  useEffect(() => {
    if (!job) return
    let worker: Worker | undefined
    const unavailable = () => setResponse({ job, message: { unavailable: true } })
    const timer = setTimeout(() => {
      try {
        const instance = new Worker(new URL('../planning/risk.worker.ts', import.meta.url), {
          type: 'module',
        })
        worker = instance
        instance.onmessage = (event: MessageEvent<RiskMessage>) => {
          setResponse({ job, message: event.data })
          if (!('progress' in event.data)) instance.terminate()
        }
        instance.onerror = unavailable
        instance.onmessageerror = unavailable
        instance.postMessage(JSON.parse(job))
      } catch {
        unavailable()
      }
    }, 120)
    return () => {
      clearTimeout(timer)
      worker?.terminate()
    }
  }, [job])
  return response?.job === job ? response.message : undefined
}

function stressNames(lang: Locale) {
  const t = translate(lang)
  return {
    steady: t('Steady return', 'Σταθερή απόδοση'),
    slow: t('2 pp lower each year', 'Μείωση 2 π.μ. ετησίως'),
    early: t('Early shock', 'Αρχικό σοκ'),
    late: t('Late shock', 'Τελικό σοκ'),
  }
}
function riskReport(
  { plan, currency, settings, lang }: Pick<Props, 'plan' | 'currency' | 'settings' | 'lang'>,
  result: RiskResult,
): Report {
  const t = translate(lang)
  const cash = (v: number) => money(v, currency, lang)
  const flow = (item: typeof plan.deposit) =>
    item
      ? [
          cash(item.amount) + ' × ' + item.frequency + t('/year', '/έτος'),
          item.timing === 'begin'
            ? t('period start', 'αρχή περιόδου')
            : t('period end', 'τέλος περιόδου'),
          t('annual change ', 'ετήσια μεταβολή ') +
            (item.adjustment === 'fixed' ? cash(item.change) : percent(item.change, lang)),
        ].join(' · ')
      : '—'
  const chance = (n: number) => percent((n * 100) / settings.paths, lang)
  const { expectedReturn, target } = simulationInputs(plan, settings)
  const names = stressNames(lang)
  return {
    title: t('Risk Analysis', 'Ανάλυση κινδύνου'),
    series: [3, 1, 5],
    summary: [
      [t('Median final balance', 'Διάμεσο τελικό υπόλοιπο'), cash(result.points.at(-1)!.p50)],
      [
        t('Start', 'Αρχικό κεφάλαιο'),
        cash(plan.initial) + ' · ' + duration(plan.years * 12 + plan.months, lang),
      ],
      [t('Deposits', 'Καταθέσεις'), flow(plan.deposit)],
      [t('Withdrawals', 'Αναλήψεις'), flow(plan.withdrawal)],
      [t('Target balance', 'Στόχος υπολοίπου'), cash(target)],
      [t('At or above target at end', 'Επίτευξη στόχου στη λήξη'), chance(result.endedAbove)],
      [t('Ever reached target', 'Επίτευξη στόχου οποτεδήποτε'), chance(result.reached)],
      [t('Depleted by withdrawals', 'Εξάντληση από αναλήψεις'), chance(result.depleted)],
      [t('Missed any withdrawal', 'Έλλειμμα ανάληψης'), chance(result.shortfalls)],
      [t('Expected annual return', 'Αναμενόμενη ετήσια απόδοση'), percent(expectedReturn, lang)],
      [
        t('Annual log volatility', 'Ετήσια λογαριθμική μεταβλητότητα'),
        percent(settings.volatility, lang),
      ],
      [t('Annual fee', 'Ετήσια χρέωση'), percent(plan.fee, lang)],
      [t('Paths', 'Διαδρομές'), settings.paths],
      [t('Random seed', 'Αρχική τιμή γεννήτριας'), settings.seed],
      ...Object.entries(result.cases).map(([id, value]): [string, string] => [
        names[id as keyof typeof names],
        value ? cash(value.final) : '—',
      ]),
      [
        t('Model', 'Μοντέλο'),
        t(
          'Independent monthly lognormal factors. Nominal balances by percentile. Shocks cut the gross factor by 30% for one year.',
          'Ανεξάρτητοι μηνιαίοι λογαριθμοκανονικοί συντελεστές. Ονομαστικά υπόλοιπα ανά εκατοστημόριο. Τα σοκ μειώνουν τον μικτό συντελεστή κατά 30% για ένα έτος.',
        ),
      ],
    ],
    columns: [t('Month', 'Μήνας'), 'P10', 'P25', 'P50', 'P75', 'P90'],
    rows: result.points.map((p) => [p.month, p.p10, p.p25, p.p50, p.p75, p.p90]),
  }
}

function StressTable({
  cases,
  lang,
  currency,
  months,
}: Pick<Props, 'lang' | 'currency'> & {
  cases: RiskResult['cases']
  months: number
}) {
  const t = translate(lang)
  const names = stressNames(lang)
  const { early, late } = cases
  const showWithdrawals = Object.values(cases).some((item) => item?.depleted)
  const difference = early && late ? early.final - late.final : null
  const cash = (v: number) => money(v, currency, lang)
  return (
    <section className="risk-section">
      <h2>{t('Sequence of returns', 'Σειρά αποδόσεων')}</h2>
      <p className="p-sub">
        {t(
          'Compare a 30% cut to the gross growth factor in the first or last 12 months. Both shocks have the same total market return.',
          'Συγκρίνετε μείωση του μικτού συντελεστή αύξησης κατά 30% στους πρώτους ή τους τελευταίους 12 μήνες. Η συνολική απόδοση της αγοράς παραμένει ίδια.',
        )}
      </p>
      <div
        className="p-table"
        role="region"
        aria-label={t('Stress scenarios', 'Σενάρια πίεσης')}
        tabIndex={0}
      >
        <table>
          <thead>
            <tr>
              <th scope="col">{t('Scenario', 'Σενάριο')}</th>
              <th scope="col">{t('Final balance', 'Τελικό υπόλοιπο')}</th>
              {showWithdrawals && <th scope="col">{t('Shortfall', 'Έλλειμμα')}</th>}
              {showWithdrawals && <th scope="col">{t('Depleted', 'Εξάντληση')}</th>}
            </tr>
          </thead>
          <tbody>
            {Object.entries(cases).map(([id, c]) => (
              <tr key={id}>
                <th scope="row">{names[id as keyof typeof names]}</th>
                {c ? (
                  <>
                    <td>{cash(c.final)}</td>
                    {showWithdrawals && <td>{cash(c.shortfall)}</td>}
                    {showWithdrawals && <td>{c.depleted ? t('Yes', 'Ναι') : t('No', 'Όχι')}</td>}
                  </>
                ) : (
                  <td colSpan={showWithdrawals ? 3 : 1}>
                    {t('Outside model limits', 'Εκτός ορίων')}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {months <= 12 ? (
        <p className="p-sub">
          {t(
            'At one year or less, both shocks cover the same period. Partial years use a proportional log return.',
            'Για διάστημα έως ένα έτος, τα σοκ καλύπτουν την ίδια περίοδο. Για μέρος έτους η λογαριθμική απόδοση υπολογίζεται αναλογικά.',
          )}
        </p>
      ) : (
        difference !== null && (
          <p className="risk-difference">
            <span>
              {t('Early minus late, at the end', 'Διαφορά αρχικού και τελικού σοκ στη λήξη')}
            </span>
            <strong>{cash(difference)}</strong>
          </p>
        )
      )}
    </section>
  )
}

export function Risk({ plan, settings, lang, currency, onChange, onReport }: Props) {
  const t = translate(lang)
  const { expectedReturn, target } = simulationInputs(plan, settings)
  const months = plan.years * 12 + plan.months
  const valid =
    validRisk(settings) && riskRange.expectedReturn(expectedReturn) && riskRange.target(target)
  const job = valid ? JSON.stringify({ plan, settings }) : ''
  const state = useSimulation(job)
  const [histogram, setHistogram] = useState(false)
  const panel = useRef<HTMLElement>(null)
  const result = state && 'result' in state ? state.result : undefined
  const update = (patch: Partial<RiskSettings>) => onChange({ ...settings, ...patch })
  const chance = (n: number) => percent((n * 100) / settings.paths, lang)
  const count = (n: number) => n.toLocaleString(lang === 'el' ? 'el-GR' : 'en-US')
  // Keep the controls below the chart stationary when a new job replaces it.
  useEffect(() => {
    const section = panel.current
    if (!section || !result) return
    const resize = new ResizeObserver(([entry]) => {
      section.style.setProperty('--ready-height', entry.borderBoxSize[0].blockSize + 'px')
    })
    resize.observe(section)
    return () => resize.disconnect()
  }, [result])
  useEffect(() => {
    onReport(result ? riskReport({ plan, settings, lang, currency }, result) : null)
  }, [result, plan, settings, currency, lang, onReport])

  return (
    <div className="planner">
      <section
        className="planner-main risk-main"
        ref={panel}
        aria-busy={valid && (!state || 'progress' in state)}
      >
        <h2>{t('Median final balance', 'Διάμεσο τελικό υπόλοιπο')}</h2>
        {!valid ? (
          <p className="p-error">
            {t(
              'Correct the highlighted assumptions to resume.',
              'Διορθώστε τις επισημασμένες παραδοχές για να συνεχίσετε.',
            )}
          </p>
        ) : state && 'failed' in state ? (
          <p role="alert" className="p-error">
            {t(
              'A projection exceeded the model limits. Reduce the return, volatility, cash flows or duration. No paths were discarded.',
              'Η προβολή ξεπέρασε τα όρια του μοντέλου. Μειώστε την απόδοση, τη μεταβλητότητα, τις ροές ή τη διάρκεια. Δεν απορρίφθηκαν διαδρομές.',
            )}
          </p>
        ) : state && 'unavailable' in state ? (
          <p role="alert" className="p-error">
            {t(
              'The simulation worker could not start. Reload the page to retry.',
              'Δεν ήταν δυνατή η εκκίνηση της προσομοίωσης. Φορτώστε ξανά τη σελίδα.',
            )}
          </p>
        ) : result ? (
          <>
            <div className="p-value" data-testid="risk-median" aria-live="polite">
              {money(result.points.at(-1)!.p50, currency, lang)}
            </div>
            <p className="p-sub">
              {duration(months, lang)} · {count(settings.paths)}{' '}
              {t('simulated paths', 'προσομοιώσεις')} · {t('Nominal target', 'Ονομαστικός στόχος')}{' '}
              {money(target, currency, lang)}
            </p>
            <dl className="p-kpis">
              <div>
                <dt>{t('Target at finish', 'Στόχος στη λήξη')}</dt>
                <dd>{chance(result.endedAbove)}</dd>
              </div>
              <div>
                <dt>{t('Ever reached target', 'Στόχος οποτεδήποτε')}</dt>
                <dd>{chance(result.reached)}</dd>
              </div>
              <div>
                <dt>{t('Depletion risk', 'Κίνδυνος εξάντλησης')}</dt>
                <dd>{chance(result.depleted)}</dd>
              </div>
              <div>
                <dt>{t('Withdrawal shortfall', 'Έλλειμμα ανάληψης')}</dt>
                <dd>{chance(result.shortfalls)}</dd>
              </div>
            </dl>
            <RiskChart
              histogram={histogram}
              setHistogram={setHistogram}
              lang={lang}
              data={result}
              currency={currency}
              paths={settings.paths}
              target={target}
            />
          </>
        ) : (
          <div role="status" className="risk-wait">
            {t('Simulating paths…', 'Προσομοίωση διαδρομών…')}
            <progress
              aria-label={t('Simulation progress', 'Πρόοδος προσομοίωσης')}
              max={1}
              value={state && 'progress' in state ? state.progress : undefined}
            />
          </div>
        )}
      </section>
      <aside className="planner-controls" id="parameters">
        <h2>{t('Monte Carlo simulation', 'Προσομοίωση Monte Carlo')}</h2>
        <p className="p-sub">
          {t(
            'Uses the calculator’s term, cash flows and fees.',
            'Χρησιμοποιεί τη διάρκεια, τις ροές και τις χρεώσεις του υπολογιστή.',
          )}
        </p>
        <Field
          label={t('Expected annual return', 'Αναμενόμενη ετήσια απόδοση')}
          signed
          suffix="%"
          value={settings.expectedReturn ?? Number(expectedReturn.toFixed(5))}
          onChange={(expectedReturn) => update({ expectedReturn })}
          error={
            riskRange.expectedReturn(expectedReturn)
              ? undefined
              : t('Enter −95% to 100%.', 'Εισαγάγετε −95% έως 100%.')
          }
        />
        <Field
          label={t('Annual log volatility', 'Ετήσια λογαριθμική μεταβλητότητα')}
          suffix="%"
          value={settings.volatility}
          onChange={(volatility) => update({ volatility })}
          error={
            riskRange.volatility(settings.volatility)
              ? undefined
              : t('Enter 0% to 100%.', 'Εισαγάγετε 0% έως 100%.')
          }
        />
        <Field
          label={t('Target balance', 'Στόχος υπολοίπου')}
          prefix={symbol(currency)}
          value={target}
          onChange={(target) => update({ target })}
          error={
            riskRange.target(target)
              ? undefined
              : t(
                  'Enter a positive target up to 1 trillion.',
                  'Εισαγάγετε θετικό στόχο έως 1 τρισ.',
                )
          }
        />
        <div className="p-row">
          <label className="p-field">
            {t('Paths', 'Διαδρομές')}
            <select
              value={settings.paths}
              onChange={(e) => update({ paths: Number(e.target.value) })}
            >
              {sampleSizes.map((n) => (
                <option key={n} value={n}>
                  {count(n)}
                </option>
              ))}
            </select>
          </label>
          <Field
            label={t('Random seed', 'Αρχική τιμή γεννήτριας')}
            integer
            value={settings.seed}
            onChange={(seed) => update({ seed })}
            error={
              riskRange.seed(settings.seed)
                ? undefined
                : t(
                    'Enter an integer from 1 to 2,147,483,646.',
                    'Εισαγάγετε ακέραιο από 1 έως 2.147.483.646.',
                  )
            }
          />
        </div>
        <button
          className="p-primary"
          onClick={() =>
            update({
              seed: riskRange.seed(settings.seed) ? (settings.seed % 2_147_483_646) + 1 : 1,
            })
          }
        >
          <Shuffle aria-hidden="true" size={16} />
          {t('Run with next seed', 'Εκτέλεση με επόμενη τιμή')}
        </button>
        <p className="p-sub">
          {t(
            'Each run with the same seed reproduces the same sample.',
            'Η ίδια αρχική τιμή αναπαράγει το ίδιο δείγμα σε κάθε εκτέλεση.',
          )}
        </p>
        <details className="risk-model">
          <summary>
            {t('How to read the results', 'Ερμηνεία αποτελεσμάτων')}
            <ChevronDown aria-hidden="true" size={17} />
          </summary>
          <p className="p-sub">
            {t(
              'The starting return follows the plan’s gross APY. The target follows the plan goal or defaults to 400,000. Editing either field overrides that link until reset.',
              'Η αρχική απόδοση ακολουθεί την ετήσια απόδοση (APY) πριν από χρεώσεις. Ο στόχος ακολουθεί το πλάνο ή ορίζεται σε 400.000. Η επεξεργασία αποσυνδέει το πεδίο έως την επαναφορά.',
            )}
          </p>
          <p className="p-sub">
            {t(
              'Independent normal monthly log returns produce lognormal growth factors. Volatility is the annual standard deviation of log returns. The expected return is the arithmetic mean annual return before fees.',
              'Οι ανεξάρτητες κανονικές μηνιαίες λογαριθμικές αποδόσεις δίνουν λογαριθμοκανονικούς συντελεστές αύξησης. Η μεταβλητότητα είναι η ετήσια τυπική απόκλιση των λογαριθμικών αποδόσεων. Η αναμενόμενη απόδοση είναι ο αριθμητικός μέσος της ετήσιας απόδοσης πριν από χρεώσεις.',
            )}
          </p>
          <p className="p-sub">
            {t(
              'The target is checked at the start and each month-end. Depletion includes a fully paid withdrawal that emptied the account. The model omits market regimes and extreme events beyond its assumed distribution.',
              'Ο στόχος ελέγχεται στην αρχή και στο τέλος κάθε μήνα. Η εξάντληση περιλαμβάνει και πλήρη ανάληψη που μηδένισε τον λογαριασμό. Το μοντέλο παραλείπει αλλαγές καθεστώτος αγοράς και ακραία γεγονότα πέρα από την κατανομή του.',
            )}
          </p>
        </details>
      </aside>
      {result && (
        <div className="planner-wide">
          <div className="risk-grid">
            <SensitivityGrid
              grid={result.sensitivity}
              currency={currency}
              lang={lang}
              months={months}
            />
            <StressTable cases={result.cases} currency={currency} lang={lang} months={months} />
          </div>
        </div>
      )}
    </div>
  )
}
