# Calculator Mathematical Model

[Project overview](../README.md)

The calculator represents an investment plan as recurring deposits and withdrawals separated by intervals of proportional growth. A normalized time axis supports independent payment frequencies and deterministic ordering at shared boundaries. Monthly and annual observations describe the same investment trajectory.

The implementation is defined in [the projection engine](../src/finance/index.ts), with [domain types](../src/finance/model.ts) and [input validation](../src/finance/validate.ts) maintained separately. [Financial tests](../tests/finance.test.ts) compare results with analytical references and check accounting identities across payment schedules.

Rates entered in the application use percentage points. The equations below use decimal rates and elapsed time in years.

## Plan Representation

A plan specifies initial capital, duration, an interest rate and its convention, a compounding frequency, and optional deposit and withdrawal schedules. Each payment schedule has its own amount, frequency, beginning or end timing, and annual adjustment. Fees, inflation, and a target balance are independent parameters.

Duration consists of whole years and whole months. The initial observation precedes any recurring payments. A zero-duration plan therefore returns its initial capital with no deposits, withdrawals, earnings, or fees.

The calculation uses a fixed year of **56,940 integer ticks**, the least common multiple of 365, 52, and 12. Every supported payment date and monthly reporting date lies on this grid.

| Schedule   | Periods per year | Ticks per period |
| ---------- | ---------------: | ---------------: |
| Annual     |                1 |           56,940 |
| Semiannual |                2 |           28,470 |
| Quarterly  |                4 |           14,235 |
| Monthly    |               12 |            4,745 |
| Biweekly   |               26 |            2,190 |
| Weekly     |               52 |            1,095 |
| Daily      |              365 |              156 |

The clock represents elapsed investment time, not calendar dates. Payment frequency is independent of compounding frequency. Custom compounding changes rate conversion and does not introduce additional payment schedules.

## Interest Rate Conventions

Let $g$ denote the annual gross accumulation factor. For nominal annual interest $r$ compounded $n$ times per year,

$$
g=\left(1+\frac{r}{n}\right)^n.
$$

Continuous nominal compounding uses $g=e^r$. An effective annual return $a$ gives $g=1+a$, while an effective monthly return $m$ gives $g=(1+m)^{12}$.

The engine calculates the annual logarithmic rate $\ell_g=\ln g$ directly:

$$
\ell_g=
\begin{cases}
n\ln(1+r/n), & \text{nominal annual rate},\\
r, & \text{continuous nominal rate},\\
\ln(1+a), & \text{effective annual return},\\
12\ln(1+m), & \text{effective monthly return}.
\end{cases}
$$

Only the nominal annual convention depends on the selected compounding frequency. An effective return already specifies the accumulation factor. Changing its compounding representation leaves the projection unchanged.

Without fees or cash flows, an initial balance $P$ becomes

$$
B(t)=Pg^t.
$$

The same equivalent-rate relationship governs fractional intervals between payments. This convention permits, for example, weekly deposits under a monthly nominal rate.

## Growth and Management Fees

The annual fee $f$ is an effective proportional reduction. It modifies the annual accumulation factor to $g(1-f)$. Fees accrue through an equivalent logarithmic rate rather than a discrete debit on the final day of each year.

Define

$$
\ell_f=-\ln(1-f),
\qquad
k=\ell_g-\ell_f.
$$

For an opening balance $B_0$ and an interval $\Delta t$ without cash flows,

$$
B_1=B_0e^{k\Delta t},
\qquad
\Delta B=B_0\operatorname{expm1}(k\Delta t).
$$

The annual gross and net effective returns are $e^{\ell_g}-1$ and $e^k-1$, respectively. The application displays them as percentages.

### Earnings and Fee Attribution

Gross earnings and fees are calculated against the same evolving balance. The integrated balance exposure over an interval is

$$
E=
\begin{cases}
B_0\dfrac{\operatorname{expm1}(k\Delta t)}{k}, & k\ne0,\\
B_0\Delta t, & k=0.
\end{cases}
$$

Gross earnings $G$, management fees $F$, and net earnings $N$ are then

$$
G=\ell_gE,
\qquad
F=\ell_fE,
\qquad
N=G-F=\Delta B.
$$

This attribution preserves the accounting relationship when gross returns are negative or when earnings and fees exactly offset. For a positive balance and fee rate, fees accrue even when net growth is zero.

Across the full projection,

$$
\text{Closing balance}
=
\text{Initial capital}
+\text{Deposits}
-\text{Fulfilled withdrawals}
+\text{Gross earnings}
-\text{Fees}.
$$

Net invested capital is initial capital plus deposits less fulfilled withdrawals. Net earnings are gross earnings less fees. Withdrawing accumulated earnings can make net invested capital negative without creating a negative account balance.

## Recurring Payments

For frequency $q$ and horizon $T$, beginning payments occur at $j/q$ for nonnegative integers $j$ satisfying $j/q<T$. End payments occur at $j/q$ for positive integers $j$ satisfying $j/q\le T$.

A beginning payment can therefore occur at time zero. An end payment requires a completed period. No payment is prorated for an incomplete final period.

### Annual Adjustments

The annual adjustment applies according to the number of completed anniversaries at the start of the payment period. Let this anniversary index be $h$.

For initial amount $A_0$, percentage adjustment $c$, or fixed adjustment $d$,

$$
A_h=
\begin{cases}
A_0(1+c)^h, & \text{percentage adjustment},\\
\max(0,A_0+hd), & \text{fixed adjustment}.
\end{cases}
$$

An end payment at the first anniversary retains its original amount because its payment period began in the previous year. Periods beginning at that anniversary use the adjusted amount.

Percentage changes cannot fall below −100%. Fixed decreases stop at zero. An initially zero schedule with a positive fixed adjustment begins making payments in the second year. Schedules that remain at zero have no economic effect.

### Event Ordering

When events share a timestamp, the engine processes them in this order:

1. Accrue growth from the preceding cash event.
2. Apply ending deposits.
3. Apply ending withdrawals.
4. Record any monthly or annual closing observation.
5. Apply beginning deposits for the following period.
6. Apply beginning withdrawals for the following period.

At time zero, the initial observation precedes beginning payments. At the final horizon, no new beginning payments are accepted.

This ordering assigns payments consistently to reporting periods. An ending withdrawal cannot use a beginning deposit scheduled at the same timestamp because that deposit belongs to the following period.

## Withdrawals and Depletion

For requested withdrawal $W$ and available balance $B$, the fulfilled amount is $\min(W,B)$. Any remaining request is recorded as a shortfall. Unpaid amounts are not carried forward, and the model does not borrow funds.

The projection maintains separate cumulative totals for requested withdrawals, fulfilled withdrawals, and shortfalls.

Depletion records the first positive withdrawal that exhausts the balance, whether the request is exactly funded or only partly funded. A zero initial balance alone does not establish a withdrawal depletion event. Later deposits can replenish the account without changing the recorded first depletion time.

## Observations and Reports

The monthly series contains the initial observation and every month-end through the horizon. The annual series contains the initial observation, each completed year, and the final partial year when applicable.

Reporting is observational. A snapshot evaluates growth from the last cash event without updating the investment balance or splitting its accrual interval. Changing the reporting interval consequently does not change the underlying investment trajectory.

Period activity is calculated by subtracting consecutive cumulative observations. Each row contains opening and closing balances, deposits, withdrawals, requested amounts, shortfalls, gross earnings, fees, net earnings, and cumulative totals. The initial row contains no period activity.

The [chart and export integration tests](../tests/integration.test.ts) check that visualized observations and exported balances agree with these engine results.

## Inflation, Goals, and Doubling Time

### Purchasing Power

For annual inflation $\pi$, nominal balance $B(t)$ is expressed in initial purchasing power as

$$
B_{\mathrm{real}}(t)=\frac{B(t)}{(1+\pi)^t}.
$$

Inflation affects the purchasing-power result, not nominal cash flows or nominal balances. Negative inflation is supported. The implementation combines growth and inflation exponents before evaluation to retain a meaningful real value under severe nominal losses and deflation. If the real projection alone exceeds the reporting limit, the interface reports purchasing power as unavailable and retains the nominal projection. The underlying calculation still rejects the out-of-range value.

### Target Balance

The engine compares the nominal balance with the target at the initial observation and at each month-end. The first qualifying observation determines attainment.

Attainment and the final shortfall are separate results. A plan may reach its target and subsequently fall below it. The model retains the earlier attainment and reports the remaining gap at the horizon.

The attainment time is a monthly observation, not an interpolated crossing between observations.

### Doubling Time

For positive net growth, the time required to double an initial balance through growth alone is

$$
t_2=\frac{\ln2}{k}.
$$

This measure excludes deposits and withdrawals. It is returned only for positive initial capital and positive net growth. It can extend beyond the selected horizon.

## Numerical Method and Input Limits

Calculations use JavaScript binary floating-point numbers without intermediate currency rounding. The implementation uses logarithmic rates, $\operatorname{log1p}$, $\operatorname{expm1}$, and Kahan compensated summation to retain small changes across long payment sequences.

For large negative exponents, the closing balance is evaluated directly with the exponential function. Small floating-point tolerances resolve numerical residue at exact withdrawal and goal boundaries. The withdrawal tolerance is also capped at 0.0001 currency units to preserve a shortfall of one thousandth even after several trillion units of cumulative payments.

Currency formatting and CSV formatting occur after calculation. Summing individually rounded entries can differ from a displayed total by a minor currency unit.

| Parameter                                     | Accepted range                                               |
| --------------------------------------------- | ------------------------------------------------------------ |
| Initial capital and recurring payment amounts | 0 to $10^{12}$                                               |
| Target balance                                | Greater than 0 through $10^{12}$                             |
| Duration                                      | Whole years and months, totaling at most 100 years           |
| Compounding frequency                         | Integer 1–365, or continuous                                 |
| Payment frequency                             | 1, 2, 4, 12, 26, 52, or 365 per year                         |
| Stated interest rate                          | −1,000% to 1,000%, subject to a positive accumulation factor |
| Effective annual or monthly rate              | Greater than −100%                                           |
| Discrete nominal APR                          | Greater than $-100n$% for $n$ compounding periods            |
| Annual management fee                         | 0% up to, but excluding, 100%                                |
| Annual inflation                              | Greater than −100%, at most 1,000%                           |
| Annual percentage payment adjustment          | −100% to 1,000%                                              |
| Annual fixed payment adjustment               | $-10^{12}$ to $10^{12}$                                      |

Projected monetary magnitudes are limited to $10^{13}$. The limit applies to cumulative quantities as well as closing balances. Nonfinite values and projections exceeding this bound produce a calculation error.

The validator also rejects invalid object shapes and unsupported fields. The same financial rules apply to form values, saved plans, and imported links.

## Worked Example

The default plan starts with €10,000 and deposits €500 at each month-end for 25 years. Nominal APR is 7%, compounded monthly, with no withdrawals, fees, or inflation adjustment.

With monthly rate $i=0.07/12$ and $N=300$ payments, the ordinary-annuity formula gives

$$
B_N=10{,}000(1+i)^{300}
+500\frac{(1+i)^{300}-1}{i}.
$$

| Result                  |          Amount |
| ----------------------- | --------------: |
| Initial capital         |      €10,000.00 |
| Additional deposits     |     €150,000.00 |
| Net invested capital    |     €160,000.00 |
| Net earnings            |     €302,290.03 |
| Final balance           | **€462,290.03** |
| Effective annual return |   7.2290080856% |

This example is checked directly against the event-based calculation in the financial test suite.

## Relationship to the planning models

The calculator assumes constant returns, fees, and inflation on a normalized year. It excludes leap days, taxes, and institution-specific crediting schedules. Its independent event schedules and reconciliation rules also underpin the [goal searches](solvers.md#goal-planner).

[Investment Timeline](timeline.md) varies assumptions by phase and settles one-time transactions. [Retirement](solvers.md#retirement) uses monthly indexed amounts, two effective returns, and an optional flat tax on withdrawals. [Risk Analysis](risk.md) applies stochastic growth or a historical sequence to the calculator's cash events. These models expose their own observation dates and feasibility conditions.
