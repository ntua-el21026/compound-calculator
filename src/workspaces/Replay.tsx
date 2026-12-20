import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { Plan } from '../finance'
import { t } from '../locale'
import { money, percent, type Currency } from '../format'
import { readMarket, replay } from '../planning/history'
import { csvReport, download } from '../reports'

export default function Replay({ plan, currency }: { plan: Plan; currency: Currency }) {
  const [market, setMarket] = useState<ReturnType<typeof readMarket> | null>(null)
  const [first, choose] = useState(0)
  const [invalid, fail] = useState(false)
  const count = plan.years + Number(plan.months > 0)
  const windows = market ? market.series.length - count + 1 : 0
  let result
  if (market && windows > 0 && count) {
    try {
      result = replay(plan, market, first)
    } catch {
      result = null
    }
  }
  const columns = [
    t('Year', 'Έτος'),
    t('Market return (%)', 'Απόδοση αγοράς (%)'),
    t('Closing balance', 'Υπόλοιπο') + ' (' + currency + ')',
  ]
  const rows = result?.rates.map((rate, i) => [first + i, rate, result.closes[i + 1]]) ?? []
  return (
    <details className="replay">
      <summary>
        <ChevronDown size={18} />
        {t('Historical market replay', 'Ιστορική προσομοίωση αγοράς')}
      </summary>
      <div className="p-section">
        <p>
          {t(
            'Replay US equity returns with this plan’s cash flows and fees. Download the ',
            'Δοκιμάστε τις ροές και τις χρεώσεις με ιστορικές αποδόσεις αμερικανικών μετοχών. Κατεβάστε το ',
          )}
          <a
            href="https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/ftp/F-F_Research_Data_Factors_CSV.zip"
            rel="noreferrer"
            target="_blank"
          >
            Fama/French 3 Factors (ZIP)
          </a>
          {t(
            ' file, extract it, and select the CSV here. The data stays in this tab until you leave Risk Analysis.',
            ' και επιλέξτε το αποσυμπιεσμένο CSV. Τα δεδομένα παραμένουν τοπικά έως την έξοδο από την ανάλυση κινδύνου.',
          )}
        </p>
        <label className="p-field">
          {t('Annual factors CSV', 'Ετήσιοι παράγοντες CSV')}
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
            {t(
              'Use the original US three-factor CSV with consecutive annual observations.',
              'Χρησιμοποιήστε το αρχικό CSV με συνεχόμενες ετήσιες παρατηρήσεις.',
            )}
          </p>
        )}
        {market &&
          (!count || windows <= 0 ? (
            <p className="p-error">
              {t(
                'Choose a nonzero duration within the sample.',
                'Ορίστε θετική διάρκεια εντός του δείγματος.',
              )}
            </p>
          ) : (
            <>
              <label className="p-field">
                {t('Starting year', 'Έτος έναρξης')}
                <select value={first} onChange={(e) => choose(+e.target.value)}>
                  {Array.from({ length: windows }, (_, i) => (
                    <option key={i}>{i + market.start}</option>
                  ))}
                </select>
              </label>
              {result ? (
                <>
                  <dl className="p-kpis">
                    <div>
                      <dt>{t('Final balance', 'Τελικό υπόλοιπο')}</dt>
                      <dd>{money(result.final, currency)}</dd>
                    </div>
                    <div>
                      <dt>{t('Withdrawal shortfall', 'Έλλειμμα αναλήψεων')}</dt>
                      <dd>{money(result.shortfall, currency)}</dd>
                    </div>
                  </dl>
                  <div
                    className="p-table"
                    role="region"
                    tabIndex={0}
                    aria-label={t('Annual replay', 'Ετήσια προσομοίωση')}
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
                    {t('Export replay CSV', 'Εξαγωγή προσομοίωσης CSV')}
                  </button>
                </>
              ) : (
                <p className="p-error">
                  {t(
                    'This window exceeds the numerical limits.',
                    'Η περίοδος υπερβαίνει τα αριθμητικά όρια.',
                  )}
                </p>
              )}
            </>
          ))}
        <p className="p-sub">
          {t(
            'Annual Mkt−RF plus RF, spread geometrically within each year. Partial years use a fraction of the full year’s return. No exchange rate adjustment.',
            'Ετήσια απόδοση Mkt−RF συν RF με γεωμετρική κατανομή εντός του έτους. Για μέρος του έτους εφαρμόζεται αντίστοιχο κλάσμα της απόδοσης. Χωρίς μετατροπή νομίσματος.',
          )}
        </p>
      </div>
    </details>
  )
}
