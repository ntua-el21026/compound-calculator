# Risk Analysis

[Project overview](../README.md) · [Calculator model](mathematical-model.md)

**Projection source** links Risk Analysis to one of three models in the active plan. **Edit source** opens that workspace. Switching sources leaves the underlying inputs unchanged. Older plans without a source selection use Calculator.

| Source              | Assumptions used for every path                                                                                                                                                                                                                                 |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Calculator          | The active scenario supplies initial capital, duration, recurring contributions and withdrawals, annual payment adjustments, and management fees. The expected return follows its gross effective annual return until overridden.                               |
| Investment Timeline | The active scenario supplies initial capital. Each phase sets its own duration, gross return, fee, inflation, cash flows, indexing, and payment timing. One-time transactions remain at the specified month-end.                                                |
| Retirement          | Existing investments earn the accumulation rate through the retirement date and the retirement rate thereafter. Savings, expenses, and pension income follow the source’s price index. Monthly savings stop at retirement. There is no separate management fee. |

The default nominal target is the Calculator goal when that source is selected and a goal is set. Otherwise it is 400,000 units of the selected currency. A manually entered target applies across sources. **Use calculator assumptions** clears both the target and the Calculator return override. Timeline and Retirement always retain their own rates. Switching away from Calculator discards an invalid return entry and preserves a valid override for the next time you select Calculator.

The [source adapter](../src/planning/riskSource.ts) compiles the chosen deterministic schedule once. It preserves requested withdrawals, so simulated paths can fund payments that the deterministic balance could not cover. Retirement draws the positive difference between indexed expenses and pension income divided by one minus the withdrawal tax rate. A missed gross payment becomes a net spending shortfall after applying that same tax rate. Pension income above expenses does not enter the portfolio.

The simulation reports nominal balances and an inflation-adjusted final median. Deterministic inflation changes cash flows where the source indexes payments. Calculator inflation affects purchasing power only. An unrepresentable purchasing-power result leaves nominal outcomes intact. At zero volatility, the Calculator combines growth and price exponents directly, retaining real value even if both nominal balance and price level underflow. For stochastic paths, a severely underflowed balance and price index can make the real median unavailable.

![A retirement projection showing the nominal median and the distribution of possible outcomes.](images/compound-risk.png)

## Return model

The [simulation](../src/planning/riskSimulation.ts) uses independent monthly lognormal growth factors. Let $r_m$ be the annual simple return expected before fees under month $m$’s assumptions, $\sigma$ the annual standard deviation of log returns, and $f$ the annual effective management fee for that month. Rates in the equations are decimals. For each month $m$, draw $Z_m$ from a standard normal distribution and set

$$
X_m = \frac{\ln(1+r_m)-\sigma^2/2}{12} + \frac{\sigma}{\sqrt{12}}Z_m.
$$

For a constant annual return assumption $r$, the expected product of 12 monthly factors $e^{X_m}$ is $1+r$ before fees. Across phase boundaries, the expectation is the product of the applicable monthly factors $(1+r_m)^{1/12}$. The variance adjustment follows the [lognormal moment formula](https://www.columbia.edu/~ks20/FE-Notes/4700-07-Notes-GBM.pdf). A cash-free interval of $\Delta t$ years within month $m$ multiplies the balance by

$$
\exp\left[\left(12X_m+\ln(1-f)\right)\Delta t\right].
$$

The [path evaluator](../src/planning/risk.ts) distributes the sampled log return uniformly within each month. A weekly deposit therefore earns the fraction of that month’s return applicable after settlement. The model generates no additional shocks between monthly draws. It retains the calculator’s integer payment clock, annual payment adjustments, ordering at shared boundaries, withdrawal limits, and compensated summation. Zero volatility takes every monthly close and depletion outcome directly from the selected deterministic model.

The assumptions exclude serial correlation, changes in market regimes, and time-varying volatility. A larger sample reduces sampling error but cannot correct a misspecified return distribution. The probabilities describe the chosen model and inputs.

## Reproducibility and limits

A positive integer seed initializes the MINSTD recurrence

$$
s_{i+1}=48271s_i\bmod(2^{31}-1).
$$

Successive state values divided by the modulus produce pairs of open-interval uniforms. The Box–Muller transform produces two normal draws per pair, in cosine then sine order. The generator advances by month within each path, then continues with the next path. Identical assumptions and seed reproduce the sequence. **Run with next seed** advances the starting seed by one and wraps from 2,147,483,646 to 1.

| Input                      | Range or choices             |
| -------------------------- | ---------------------------- |
| Calculator return override | −95% to 100%                 |
| Annual log volatility      | 0% to 100%                   |
| Nominal target             | Positive, up to $10^{12}$    |
| Paths                      | 500, 2,000, 5,000, or 10,000 |
| Seed                       | 1 through 2,147,483,646      |

One [Web Worker](../src/planning/risk.worker.ts) computes the simulation and deterministic stresses. A [second worker](../src/planning/riskGrid.worker.ts) evaluates sensitivity cells. Changing a grid axis or metric replaces only the grid job. Changing a linked financial assumption cancels stale work. Users can also cancel a pending simulation and resume with the same seed. The application withholds reports until a matching result is available. If a simulated path breaches the monetary bounds, the run stops. Dropping extreme paths would bias the sample. An isolated invalid stress or sensitivity result instead appears as unavailable.

For $N$ paths, $M$ months, $E$ payment events per path, and $Y$ reported dates, path evaluation takes $O(N(M+E))$ operations. Computing the percentiles by sorting costs $O(YN\log N)$. The workspace retains monthly samples for report generation, using $O(YN+M+E)$ storage with $Y=M+1$. Plan comparisons retain only terminal balances, so $Y=1$. At zero volatility, identical paths share a single observation per date. Daily cash flows and long durations increase runtime.

## Reading the results

- **Target at finish** counts final balances at or above the target.
- **Ever reached target** includes the initial observation and each month-end. Subsequent withdrawals or losses can take a path back below its target.
- **Depletion risk** counts paths on which at least one positive withdrawal exhausts the available balance, including exact payment. A later deposit can replenish the account.
- **Withdrawal shortfall** counts paths on which at least one request goes partly or fully unpaid.

Each percentage divides the count by the full sample size. For an estimated proportion $\hat p$, the approximate Monte Carlo standard error is $\sqrt{\hat p(1-\hat p)/N}$. At a proportion of 0.5 and 2,000 paths this is about 1.12 percentage points. A zero count in a finite sample does not establish impossibility.

The percentile chart shows the initial balance, annual observations, and any final partial year. At each date, the algorithm sorts balances and interpolates between adjacent values at zero-based rank $(N-1)p$. P50 is the median. P10–P90 and P25–P75 show the central 80% and 50% of balances at that date. A line joining successive medians can combine observations from different paths. Exports contain all five percentiles and elapsed months at the selected monthly or annual frequency.

The histogram groups final balances into ten equal-width intervals from the sample minimum to the maximum. Intervals include their lower endpoint. Only the last includes its upper endpoint. Identical final balances produce one interval. The horizontal axis uses the observed range, which can widen substantially when a few paths have high returns.

Tap a chart or focus it and use the arrow keys to inspect adjacent observations. Page Up and Page Down move five observations. Home and End select the endpoints.

## Sensitivity and sequence risk

The [sensitivity grid](../src/planning/riskGrid.ts) evaluates deterministic combinations of two distinct axes. Each axis includes the baseline and up to four alternatives. Spacing adapts to the baseline and the available input range. Color intensity varies linearly between the lowest and highest valid outcomes. Select a cell to inspect the full result. A dash identifies an unavailable result.

- **Calculator** varies duration, starting capital, effective annual return, management fee, inflation, or contribution per payment. An absent contribution schedule defaults to month-end when the grid introduces a payment.
- **Investment Timeline** varies initial capital or the selected phase’s duration, return, fee, inflation, or contribution. Changing a phase duration shifts later phases while keeping transaction months fixed. The grid excludes durations that would place transactions beyond the horizon.
- **Retirement** varies initial investments, monthly savings, retirement age, monthly expenses, accumulation return, retirement return, or inflation.

Outcomes include final nominal balance, purchasing power, nominal net earnings, and whether the terminal balance meets the nominal target. Retirement also reports the minimum required reserve and signed funding difference at retirement. A positive difference represents a surplus. A negative difference represents additional capital needed. Both use the currency’s minor unit. Inflation can produce a constant row or column for nominal outcomes without indexed payments.

The stress table compares the steady return with a return two percentage points lower and with two shocks. The early shock multiplies the gross growth factor by 0.70 over the first 12 months. The late shock applies the same multiplier over the last 12 months. For a shorter horizon of $m$ months, both use $0.70^{m/12}$. The resulting market growth is identical in the two shock scenarios. Differences in terminal balances arise from payment timing and withdrawal constraints.

For example, consider 10,000 of starting capital and withdrawals of 1,000 at each year-end. A 50% loss followed by a 100% gain leaves 7,000. Reversing those returns leaves 8,500. Both return sequences would have preserved the original capital without withdrawals.

## Historical market replay

Historical replay uses the annual U.S. three-factor CSV from the [Kenneth R. French Data Library](https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/data_library.html). Download the **Fama/French 3 Factors** CSV archive, extract it, and select the CSV under **Historical market replay**. The application reads the annual table locally. The source data is excluded from the application bundle, saved plans, backups, and shared links. The replay CSV contains the year and calculated closing balance only.

The [reader](../src/planning/history.ts) reconstructs each calendar year’s gross U.S. equity market return by adding the published `Mkt-RF` and `RF` percentages, subject to source rounding. The [factor definitions](https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/Data_Library/f-f_factors.html) describe the market universe, weighting, and risk-free series. The other factors do not enter the calculation.

Choose a starting year with enough consecutive annual observations for the plan. Each year’s gross return replaces the selected source’s return and accrues geometrically between its cash events, with the same fee and withdrawal rules as the simulation. A partial final year uses a geometric fraction of that year’s full return. This approximation smooths within-year volatility and uses information from the entire last year. It cannot reconstruct actual intra-year prices or support a point-in-time trading backtest.

Display currency does not perform exchange-rate conversion. Record the source file vintage, plan parameters, and starting year to reproduce a result. The publisher may revise historical observations.

## Verification

The [numerical tests](../tests/risk.test.ts) compare simulated percentiles with a closed-form lognormal benchmark, check the zero-volatility limit, and compare generated cash-flow schedules against the calculator. Further tests cover sequence reversal, payment boundaries, target crossings, depletion, partial years, all heatmap cells, and overflow handling. The [source tests](../tests/riskSources.test.ts) compare all zero-volatility monthly closes against their deterministic sources, exercise generated multi-phase schedules, audit pension and tax treatment against an independent monthly recurrence, and verify purchasing-power limits. The [browser tests](../e2e/risk.spec.ts) exercise seeded replay, keyboard inspection, localized layouts, accessibility, CSV values against an independent annuity formula, and a synthetic sequence of annual market observations.
