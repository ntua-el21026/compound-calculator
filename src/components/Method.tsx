import { t } from '../locale'
import { ChevronDown } from 'lucide-react'

export function Method() {
  return (
    <details className="method">
      <summary>
        <ChevronDown size={18} />
        {t('Calculation method')}
      </summary>
      <div className="method-text">
        <div>
          <h3>{t('Interest and time')}</h3>
          <p>
            {t(
              'For a nominal annual rate r compounded n times a year, the annual growth factor is (1 + r/n)ⁿ. Continuous compounding uses exp(r). For an effective annual return a, the factor is 1 + a. For an effective monthly return m, it is (1 + m)¹². Rates in these equations are decimals.',
            )}
          </p>
          <p>
            {t(
              'Between cash flows, the annual factor is raised to the elapsed fraction of a year. The model uses a fixed year with 365 daily, 52 weekly, 26 biweekly, or 12 monthly periods. Monthly and yearly reports observe the same investment trajectory.',
            )}
          </p>
        </div>
        <div>
          <h3>{t('Deposits and withdrawals')}</h3>
          <p>
            {t(
              'Beginning payments occur at period starts before the investment horizon. End payments require a complete period. Payments are not prorated.',
            )}
          </p>
          <p>
            {t(
              'At a shared boundary, growth accrues first, followed by ending deposits and withdrawals. The closing balance is then recorded before beginning payments for the next period. Deposits precede withdrawals within each group. Withdrawals use available funds, with unfunded amounts recorded as shortfalls.',
            )}
          </p>
          <p>
            {t(
              'Annual adjustments apply to payment periods starting on or after each anniversary. Percentage adjustments compound. Fixed adjustments add the specified amount each year. Payment amounts stop at zero.',
            )}
          </p>
        </div>
        <div>
          <h3>{t('Fees, inflation, and goals')}</h3>
          <p>
            {t(
              'The annual net growth factor is the gross factor multiplied by (1 − annual fee). Gross earnings and fees accrue on the same balance using their logarithmic rates. Initial capital plus deposits, less fulfilled withdrawals, plus gross earnings, less fees equals the closing balance.',
            )}
          </p>
          <p>
            {t(
              'Purchasing power divides the nominal balance by (1 + inflation) raised to elapsed years. Goals are assessed at the initial balance and each month-end. Earlier attainment remains recorded if the final balance later falls below the target. Doubling time uses positive net growth alone, excluding cash flows.',
            )}
          </p>
        </div>
        <div>
          <h3>{t('Inputs and saved plans')}</h3>
          <p>
            {t(
              'The horizon is at most 100 years. Monetary inputs are limited to 1 trillion and projected monetary totals to 10 trillion. Interest rates are capped at 1,000% in magnitude, subject to a positive accumulation factor. Effective rates and inflation exceed −100%. Annual fees range from 0% to below 100%.',
            )}
          </p>
          <p>
            {t(
              'Rounding applies to display and export. Currency selection changes units without converting amounts. Settings are saved in this browser. Shared links include the assumptions needed to reproduce a plan.',
            )}
          </p>
          <p>
            {t(
              'Projections use constant return, fee, and inflation assumptions. Taxes, variable market returns, and institution-specific crediting schedules are outside the model.',
            )}
          </p>
        </div>
      </div>
    </details>
  )
}
