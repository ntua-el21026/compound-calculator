import { ChevronDown } from 'lucide-react'
export function Method() {
  return (
    <details className="method">
      <summary>
        <ChevronDown size={18} />
        Calculation method
      </summary>
      <div className="method-text">
        <div>
          <h3>Interest and time</h3>
          <p>
            For a nominal annual rate r compounded n times a year, the annual growth factor is (1 +
            r/n)ⁿ. Continuous compounding uses exp(r). For APY a, the factor is 1 + a. For an
            effective monthly return m, it is (1 + m)¹². Rates in these formulas are decimals.
          </p>
          <p>
            We raise the annual factor to the elapsed fraction of a year between payments. Actual
            bank crediting rules may differ. The time to double assumes no cash flows and a positive
            net return.
          </p>
        </div>
        <div>
          <h3>Deposits and withdrawals</h3>
          <p>
            A year has 365 daily, 52 weekly, 26 biweekly or 12 monthly periods. Beginning payments
            occur at each period start before the horizon. End payments require a completed period.
            We never prorate payments.
          </p>
          <p>
            At a boundary we accrue growth, settle end payments, record the closing balance and then
            apply beginning payments for the next period. Deposits precede withdrawals within each
            group. Unfunded withdrawals become shortfalls. We never borrow or carry unpaid amounts
            forward.
          </p>
          <p>
            Each anniversary changes amounts for periods starting from then on. Percent changes
            compound. Fixed changes add up. Both stop at zero.
          </p>
        </div>
        <div>
          <h3>Fees, inflation and goals</h3>
          <p>
            Multiply the gross growth factor by (1 − annual fee) for net growth. Gross earnings and
            fees accrue on the same balance using their logarithmic rates. Net invested is initial
            capital plus deposits less paid withdrawals. Add gross earnings and subtract fees to get
            the final balance.
          </p>
          <p>
            Purchasing power divides the balance by (1 + inflation) raised to elapsed years. We
            check the nominal goal at the start and each month-end. Reaching it once does not
            guarantee staying above it.
          </p>
        </div>
        <div>
          <h3>Limits and privacy</h3>
          <p>
            Use a decimal point for precision. A comma followed by one or two digits also works. Use
            up to 100 years and 1 trillion per monetary input. Projected amounts are limited to 10
            trillion. Rates are capped at 1,000% in magnitude. Effective rates and inflation must
            exceed −100%. Each APR period must have a positive growth factor. Fees range from 0% to
            below 100%.
          </p>
          <p>
            Values are rounded only for display and export. Currency changes the units shown without
            converting amounts. Settings stay in this browser. Anyone with a shared link can read
            the included assumptions.
          </p>
        </div>
      </div>
    </details>
  )
}
