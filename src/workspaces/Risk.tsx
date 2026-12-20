import { thresholdMoney } from '../format'
import { useEffect, useState, useRef } from 'react'
import { ChevronDown, Shuffle } from 'lucide-react'
import { duration, money, percent, percentLabel, minorScale, symbol } from '../format'
import {
  changeRiskSource,
  riskRange,
  sampleSizes,
  simulationInputs,
  validRisk,
  type RiskSettings,
  type RiskSource,
  type RiskSources,
} from '../planning/risk'
import type { RiskMessage, RiskResult } from '../planning/riskSimulation'
import { Field, type Report, type WorkspaceProps } from './shared'
import { RiskChart } from './RiskCharts'
import { SensitivityGrid } from './RiskSensitivity'
import { riskMonths } from '../planning/riskSource'
import { retirementAssumptions } from './Retirement'
import { precise } from '../reports'
import { localeTag, t } from '../locale'
import './risk.css'

type Props = WorkspaceProps<RiskSettings> &
  Required<Pick<RiskSources, 'timeline' | 'retirement'>> & { onViewSource: () => void }
function sourceName(source: RiskSource) {
  if (source === 'timeline') return t('Investment Timeline')
  if (source === 'retirement') return t('Retirement')
  return t('Calculator')
}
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

function stressNames() {
  return {
    steady: t('Steady return'),
    slow: t('2 pp lower each year'),
    early: t('Early shock'),
    late: t('Late shock'),
  }
}
function riskReport(
  {
    plan,
    currency,
    settings,
    lang,
    retirement,
  }: Pick<Props, 'plan' | 'currency' | 'settings' | 'lang' | 'retirement'>,
  result: RiskResult,
): Report {
  const cash = (v: number) => money(v, currency, lang)
  const chance = (n: number) => percent((n * 100) / settings.paths, lang)
  const { expectedReturn, target } = simulationInputs(plan, settings)
  const names = stressNames()
  const source = settings.source ?? 'calculator'
  const rows = (points: RiskResult['points']) =>
    points.map((p) => [p.month, p.p10, p.p25, p.p50, p.p75, p.p90])
  const annual = rows(result.points)
  return {
    title: t('Risk Analysis'),
    series: [3, 1, 5],
    rows: annual,
    annualRows: annual,
    monthlyRows: result.monthly ? rows(result.monthly) : undefined,
    columns: [t('Month'), 'P10', 'P25', 'P50', 'P75', 'P90'],
    summary: [
      [t('Median final balance'), cash(result.points.at(-1)!.p50)],
      [t('Real median at finish'), result.realMedian === null ? '—' : cash(result.realMedian)],
      [t('At or above target at end'), chance(result.endedAbove)],
      [t('Ever reached target'), chance(result.reached)],
      [t('Depleted by withdrawals'), chance(result.depleted)],
      [t('Missed any withdrawal'), chance(result.shortfalls)],
      ...Object.entries(result.cases).map(([id, value]): [string, string] => [
        names[id as keyof typeof names],
        value ? cash(value.final) : '—',
      ]),
    ],
    assumptions: [
      [t('Projection source'), sourceName(source)],
      ...(source === 'retirement' ? retirementAssumptions(retirement) : []),
      [t('Target balance'), precise(target)],
      [
        t('Expected annual return'),
        source === 'calculator' ? percentLabel(precise(expectedReturn)) : t('Source rates'),
      ],
      [t('Annual log volatility'), percentLabel(precise(settings.volatility))],
      [t('Paths'), settings.paths],
      [t('Random seed'), settings.seed],
      [
        t('Model'),
        t(
          'Independent monthly lognormal factors. Nominal balances by percentile. Shocks cut the gross factor by 30% for one year.',
        ),
      ],
    ],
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
  const names = stressNames()
  const { early, late } = cases
  const showWithdrawals = Object.values(cases).some((item) => item?.depleted)
  const difference = early && late ? early.final - late.final : null
  const cash = (v: number) => money(v, currency, lang)
  return (
    <section className="risk-section">
      <h2>{t('Sequence of returns')}</h2>
      <p className="p-sub">
        {t(
          'Compare a 30% cut to the gross growth factor in the first or last 12 months. Both shocks have the same total market return.',
        )}
      </p>
      <div className="p-table" role="region" aria-label={t('Stress scenarios')} tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th scope="col">{t('Scenario')}</th>
              <th scope="col">{t('Final balance')}</th>
              {showWithdrawals && <th scope="col">{t('Shortfall')}</th>}
              {showWithdrawals && <th scope="col">{t('Depleted')}</th>}
            </tr>
          </thead>
          <tbody>
            {Object.entries(cases).map(([id, c]) => (
              <tr key={id}>
                <th scope="row">{names[id as keyof typeof names]}</th>
                {c ? (
                  <>
                    <td>{cash(c.final)}</td>
                    {showWithdrawals && <td>{thresholdMoney(c.shortfall, currency)}</td>}
                    {showWithdrawals && <td>{c.depleted ? t('Yes') : t('No')}</td>}
                  </>
                ) : (
                  <td colSpan={showWithdrawals ? 3 : 1}>{t('Outside model limits')}</td>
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
          )}
        </p>
      ) : (
        difference !== null && (
          <p className="risk-difference">
            <span>{t('Early minus late, at the end')}</span>
            <strong>{cash(difference)}</strong>
          </p>
        )
      )}
    </section>
  )
}

export function Risk({
  plan,
  settings,
  lang,
  currency,
  onChange,
  onReport,
  timeline,
  retirement,
  onViewSource,
}: Props) {
  const { expectedReturn, target } = simulationInputs(plan, settings)
  const source = settings.source ?? 'calculator'
  const sources: RiskSources = {
    unit: minorScale(currency),
    ...(source === 'timeline' ? { timeline } : source === 'retirement' ? { retirement } : {}),
  }
  const months = riskMonths(plan, settings, sources)
  const valid = validRisk(settings) && riskRange.target(target)
  const job = valid
    ? JSON.stringify({ plan, settings: { ...settings, grids: undefined }, sources })
    : ''
  const [cancelled, setCancelled] = useState('')
  const paused = valid && cancelled === job
  const state = useSimulation(paused ? '' : job)
  const [histogram, setHistogram] = useState(false)
  const panel = useRef<HTMLElement>(null)
  const result = state && 'result' in state ? state.result : undefined
  const update = (patch: Partial<RiskSettings>) => onChange({ ...settings, ...patch })
  const chance = (n: number) => percent((n * 100) / settings.paths, lang)
  const count = (n: number) => n.toLocaleString(localeTag(lang))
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
    onReport(result ? riskReport({ plan, settings, lang, currency, retirement }, result) : null)
  }, [result, plan, settings, currency, lang, onReport, retirement])

  return (
    <div className="planner">
      <section
        className="planner-main risk-main"
        ref={panel}
        aria-busy={valid && !paused && (!state || 'progress' in state)}
      >
        <h2>{t('Median final balance')}</h2>
        {paused ? (
          <button className="p-action" onClick={() => setCancelled('')}>
            {t('Resume simulation')}
          </button>
        ) : !valid ? (
          <p className="p-error">{t('Correct the highlighted assumptions to resume.')}</p>
        ) : state && 'failed' in state ? (
          <p role="alert" className="p-error">
            {t(
              'A projection exceeded the model limits. Reduce the return, volatility, cash flows or duration. No paths were discarded.',
            )}
          </p>
        ) : state && 'unavailable' in state ? (
          <p role="alert" className="p-error">
            {t('The simulation worker could not start. Reload the page to retry.')}
          </p>
        ) : result ? (
          <>
            <div className="p-value" data-testid="risk-median" aria-live="polite">
              {money(result.points.at(-1)!.p50, currency, lang)}
            </div>
            <p className="p-sub">
              {duration(months, lang)} · {count(settings.paths)} {t('simulated paths')} ·{' '}
              {t('Nominal target')} {money(target, currency, lang)}
              {source !== 'calculator' || plan.inflation !== null ? (
                <>
                  <br />
                  {t('Real median at finish')} ·{' '}
                  {result.realMedian === null
                    ? t('Outside model limits')
                    : money(result.realMedian, currency, lang)}
                </>
              ) : null}
            </p>
            <dl className="p-kpis">
              <div>
                <dt>{t('Target at finish')}</dt>
                <dd>{chance(result.endedAbove)}</dd>
              </div>
              <div>
                <dt>{t('Ever reached target')}</dt>
                <dd>{chance(result.reached)}</dd>
              </div>
              <div>
                <dt>{t('Depletion risk')}</dt>
                <dd>{chance(result.depleted)}</dd>
              </div>
              <div>
                <dt>{t('Withdrawal shortfall')}</dt>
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
            {t('Simulating paths…')}
            <button className="p-action" onClick={() => setCancelled(job)}>
              {t('Cancel simulation')}
            </button>
            <progress
              aria-label={t('Simulation progress')}
              max={1}
              value={state && 'progress' in state ? state.progress : undefined}
            />
          </div>
        )}
      </section>
      <aside className="planner-controls" id="parameters">
        <h2>{t('Monte Carlo simulation')}</h2>
        <div className="risk-source">
          <label className="p-field">
            {t('Projection source')}
            <select
              value={source}
              onChange={(e) => onChange(changeRiskSource(settings, e.target.value as RiskSource))}
            >
              {(['calculator', 'timeline', 'retirement'] as const).map((item) => (
                <option key={item} value={item}>
                  {sourceName(item)}
                </option>
              ))}
            </select>
          </label>
          <button className="p-action" type="button" onClick={onViewSource}>
            {t('Edit source')}
          </button>
        </div>
        <p className="p-sub">
          {source === 'timeline'
            ? t(
                'Uses the timeline’s phase returns, fees, indexed payments and one-time transactions.',
              )
            : source === 'retirement'
              ? t(
                  'Uses retirement balances, savings, indexed expenses, pension income and withdrawal tax.',
                )
              : t('Uses the calculator’s term, cash flows and fees.')}
        </p>
        {source === 'calculator' && (
          <Field
            label={t('Expected annual return')}
            signed
            suffix="%"
            value={settings.expectedReturn ?? Number(expectedReturn.toFixed(5))}
            onChange={(expectedReturn) => update({ expectedReturn })}
            error={
              settings.expectedReturn === null || riskRange.expectedReturn(expectedReturn)
                ? undefined
                : t('Enter −95% to 100%.')
            }
          />
        )}
        <Field
          label={t('Annual log volatility')}
          suffix="%"
          value={settings.volatility}
          onChange={(volatility) => update({ volatility })}
          error={riskRange.volatility(settings.volatility) ? undefined : t('Enter 0% to 100%.')}
        />
        <Field
          label={t('Target balance')}
          prefix={symbol(currency)}
          value={target}
          onChange={(target) => update({ target })}
          error={
            riskRange.target(target) ? undefined : t('Enter a positive target up to 1 trillion.')
          }
        />
        {source === 'calculator' &&
          (settings.expectedReturn !== null || settings.target !== null) && (
            <button
              className="p-action"
              onClick={() => update({ expectedReturn: null, target: null })}
            >
              {t('Use calculator assumptions')}
            </button>
          )}
        <div className="p-row">
          <label className="p-field">
            {t('Paths')}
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
            label={t('Random seed')}
            integer
            value={settings.seed}
            onChange={(seed) => update({ seed })}
            error={
              riskRange.seed(settings.seed)
                ? undefined
                : t('Enter an integer from 1 to 2,147,483,646.')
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
          {t('Run with next seed')}
        </button>
        <p className="p-sub">{t('Each run with the same seed reproduces the same sample.')}</p>
        <details className="risk-model">
          <summary>
            {t('How to read the results')}
            <ChevronDown aria-hidden="true" size={17} />
          </summary>
          {source === 'calculator' && (
            <p className="p-sub">
              {t(
                'The starting return follows the plan’s gross APY. The target follows the plan goal or defaults to 400,000. Editing either field overrides that link until reset.',
              )}
            </p>
          )}
          <p className="p-sub">
            {t(
              'Independent normal monthly log returns produce lognormal growth factors. Volatility is the annual standard deviation of log returns. The expected return is the arithmetic mean annual return before fees.',
            )}
          </p>
          <p className="p-sub">
            {t(
              'The target is checked at the start and each month-end. Depletion includes a fully paid withdrawal that emptied the account. The model omits market regimes and extreme events beyond its assumed distribution.',
            )}
          </p>
        </details>
      </aside>
      {result && (
        <div className="planner-wide">
          <div className="risk-grid">
            <SensitivityGrid
              currency={currency}
              settings={settings}
              baseJob={job}
              sources={sources}
              change={update}
            />
            <StressTable cases={result.cases} currency={currency} lang={lang} months={months} />
          </div>
        </div>
      )}
    </div>
  )
}
