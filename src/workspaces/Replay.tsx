import { useState, useMemo } from 'react'
import { ChevronDown } from 'lucide-react'
import type { Plan } from '../finance'
import { t } from '../locale'
import { money, percent, type Currency } from '../format'
import { readMarket, replay } from '../planning/history'
import type { RiskSettings, RiskSources } from '../planning/risk'
import { compileSource, riskMonths } from '../planning/riskSource'
import { csvReport, download } from '../reports'

export default function Replay({
  plan,
  currency,
  settings,
  timeline,
  retirement,
}: { plan: Plan; currency: Currency; settings: RiskSettings } & RiskSources) {
  const [market, setMarket] = useState<ReturnType<typeof readMarket> | null>(null)
  const [first, choose] = useState(0)
  const [invalid, fail] = useState(false)
  const count = Math.ceil(riskMonths(plan, settings, { timeline, retirement }) / 12)
  const windows = market ? market.series.length - count + 1 : 0
  const result = useMemo(() => {
    if (!market || windows <= 0 || !count) return null
    const offset = first - market.start
    if (offset < 0 || offset >= windows) return null
    try {
      if ((settings.source ?? 'calculator') === 'calculator') return replay(plan, market, first)
      const rates = market.series.slice(offset, offset + count)
      const run = compileSource(plan, settings, { timeline, retirement }).run
      return { ...run((i) => Math.log1p(rates[Math.floor(i / 12)] / 100)), rates }
    } catch {
      return null
    }
  }, [market, windows, count, first, plan, settings, timeline, retirement])
  const columns = [t('Year'), t('Market return (%)'), t('Closing balance') + ' (' + currency + ')']
  const rows = result?.rates.map((rate, i) => [first + i, rate, result.closes[i + 1]]) ?? []
  return (
    <details className="replay">
      <summary>
        <ChevronDown size={18} />
        {t('Historical market replay')}
      </summary>
      <div className="p-section">
        <p>
          {t('Replay US equity returns with this plan’s cash flows and fees. Download the') + ' '}
          <a
            href="https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/ftp/F-F_Research_Data_Factors_CSV.zip"
            rel="noreferrer"
            target="_blank"
          >
            Fama/French 3 Factors (ZIP)
          </a>
          {' ' +
            t(
              'file, extract it, and select the CSV here. The data stays in this tab until you leave Risk Analysis.',
            )}
        </p>
        <label className="p-field">
          {t('Annual factors CSV')}
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              if (!file) return
              e.target.value = ''
              try {
                if (file.size > 500000) throw new RangeError()
                const sample = readMarket(await file.text())
                setMarket(sample)
                choose(sample.start)
                fail(false)
              } catch {
                setMarket(null)
                fail(true)
              }
            }}
          />
        </label>
        {invalid && (
          <p role="alert" className="p-error">
            {t('Use the original US three-factor CSV with consecutive annual observations.')}
          </p>
        )}
        {market &&
          (!count || windows <= 0 ? (
            <p className="p-error">{t('Choose a nonzero duration within the sample.')}</p>
          ) : (
            <>
              <label className="p-field">
                {t('Starting year')}
                <select value={first} onChange={(e) => choose(+e.target.value)}>
                  {!result && first >= market.start + windows && (
                    <option value={first} disabled>
                      {t('Outside model limits')}
                    </option>
                  )}
                  {Array.from({ length: windows }, (_, i) => (
                    <option key={i}>{i + market.start}</option>
                  ))}
                </select>
              </label>
              {result ? (
                <>
                  <dl className="p-kpis">
                    <div>
                      <dt>{t('Final balance')}</dt>
                      <dd>{money(result.final, currency)}</dd>
                    </div>
                    <div>
                      <dt>{t('Withdrawal shortfall')}</dt>
                      <dd>{money(result.shortfall, currency)}</dd>
                    </div>
                  </dl>
                  <div
                    className="p-table"
                    role="region"
                    tabIndex={0}
                    aria-label={t('Annual replay')}
                  >
                    <table>
                      <thead>
                        <tr>
                          {columns.map((c) => (
                            <th key={c}>{c}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map(([year, rate, value]) => (
                          <tr key={year}>
                            <th>{year}</th>
                            <td>{percent(rate)}</td>
                            <td>{money(value, currency)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <button
                    className="p-action"
                    onClick={() =>
                      download(
                        'compound-history.csv',
                        csvReport({
                          title: '',
                          columns: [columns[0], columns[2]],
                          rows: rows.map(([year, , balance]) => [year, balance]),
                          summary: [],
                        }),
                        'text/csv',
                      )
                    }
                  >
                    {t('Export replay CSV')}
                  </button>
                </>
              ) : (
                <p className="p-error">{t('This window exceeds the numerical limits.')}</p>
              )}
            </>
          ))}
        <p className="p-sub">
          {t(
            'Annual Mkt−RF plus RF, spread geometrically within each year. Partial years use a fraction of the full year’s return. No exchange rate adjustment.',
          )}
        </p>
      </div>
    </details>
  )
}
