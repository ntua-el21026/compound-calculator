# Risk Analysis

[Project overview](../README.md) · [Calculator model](mathematical-model.md)

Risk Analysis uses the active calculator scenario’s initial capital, horizon, recurring deposits, withdrawal requests, and management fee. All balances and targets are nominal. The expected return initially follows the calculator’s gross effective annual return. The target follows its goal or defaults to 400,000 units of the selected currency. Editing either field overrides that link until the workspace is reset.

## Return model

The [simulation](../src/planning/riskSimulation.ts) uses independent monthly lognormal growth factors. Let $r$ be the arithmetic mean annual simple return before fees, $\sigma$ the annual standard deviation of log returns, and $f$ the annual effective management fee. Rates in the equations are decimals. For each month $m$, draw $Z_m$ from a standard normal distribution and set

$$
X_m = \frac{\ln(1+r)-\sigma^2/2}{12} + \frac{\sigma}{\sqrt{12}}Z_m.
$$

Before fees, the expected product of 12 monthly factors $e^{X_m}$ is $1+r$. The variance adjustment follows the [lognormal moment formula](https://www.columbia.edu/~ks20/FE-Notes/4700-07-Notes-GBM.pdf). A cash-free interval of $\Delta t$ years within month $m$ multiplies the balance by

$$
\exp\left[\left(12X_m+\ln(1-f)\right)\Delta t\right].
$$

The [path evaluator](../src/planning/risk.ts) distributes the sampled log return uniformly within each month. A weekly deposit therefore earns the fraction of that month’s return applicable after settlement. The model generates no additional shocks between monthly draws. It retains the calculator’s integer payment clock, annual payment adjustments, ordering at shared boundaries, withdrawal limits, and compensated summation. Zero volatility delegates directly to the deterministic calculator.

The assumptions exclude serial correlation, changes in market regimes, and time-varying volatility. A larger sample reduces sampling error but cannot correct a misspecified return distribution. The probabilities describe the chosen model and inputs.

## Reproducibility and limits

A positive integer seed initializes the MINSTD recurrence

$$
s_{i+1}=48271s_i\bmod(2^{31}-1).
$$

Successive state values divided by the modulus produce pairs of open-interval uniforms. The Box–Muller transform produces two normal draws per pair, in cosine then sine order. The generator advances by month within each path, then continues with the next path. Identical assumptions and seed reproduce the sequence. **Run with next seed** advances the starting seed by one and wraps from 2,147,483,646 to 1.

| Input                        | Range or choices             |
| ---------------------------- | ---------------------------- |
| Expected gross annual return | −95% to 100%                 |
| Annual log volatility        | 0% to 100%                   |
| Nominal target               | Positive, up to $10^{12}$    |
| Paths                        | 500, 2,000, 5,000, or 10,000 |
| Seed                         | 1 through 2,147,483,646      |

A [Web Worker](../src/planning/risk.worker.ts) prepares each payment schedule once and performs the simulation, deterministic stresses, and sensitivity calculations. Editing an input cancels the previous job. The application withholds reports until a matching result is available. If a simulated path breaches the monetary bounds, the run stops. Dropping extreme paths would bias the sample. An isolated invalid stress or sensitivity result instead appears as unavailable.

For $N$ paths, $M$ months, $E$ payment events per path, and $Y$ reported dates, path evaluation takes $O(N(M+E))$ operations. Computing the percentiles by sorting costs $O(YN\log N)$. The worker retains annual balances and the final partial year, using $O(YN+M+E)$ storage. Daily cash flows and long durations increase runtime.

## Reading the results

- **Target at finish** counts final balances at or above the target.
- **Ever reached target** includes the initial observation and each month-end. Subsequent withdrawals or losses can take a path back below its target.
- **Depletion risk** counts paths on which at least one positive withdrawal exhausts the available balance, including exact payment. A later deposit can replenish the account.
- **Withdrawal shortfall** counts paths on which at least one request goes partly or fully unpaid.

Each percentage divides the count by the full sample size. For an estimated proportion $\hat p$, the approximate Monte Carlo standard error is $\sqrt{\hat p(1-\hat p)/N}$. At a proportion of 0.5 and 2,000 paths this is about 1.12 percentage points. A zero count in a finite sample does not establish impossibility.

The percentile chart shows the initial balance, annual observations, and any final partial year. At each date, the algorithm sorts balances and interpolates between adjacent values at zero-based rank $(N-1)p$. P50 is the median. P10–P90 and P25–P75 show the central 80% and 50% of balances at that date. A line joining successive medians can combine observations from different paths. The export contains all five percentiles and elapsed months.

The histogram groups final balances into ten equal-width intervals from the sample minimum to the maximum. Intervals include their lower endpoint. Only the last includes its upper endpoint. Identical final balances produce one interval. The horizontal axis uses the observed range, which can widen substantially when a few paths have high returns.

Tap a chart or focus it and use the arrow keys to inspect adjacent observations. Page Up and Page Down move five observations. Home and End select the endpoints.

## Sensitivity and sequence risk

The sensitivity grid evaluates 25 deterministic combinations of annual return and term. Its five rows span four percentage points on either side of the expected return in two-point steps. The term spacing adapts to the horizon. Near zero or 100 years, the columns shift to preserve the original term and stay within bounds. Color intensity is linear between the lowest and highest valid cell values. Select a cell to read its balance at currency precision.

The stress table compares the steady return with a return two percentage points lower and with two shocks. The early shock multiplies the gross growth factor by 0.70 over the first 12 months. The late shock applies the same multiplier over the last 12 months. For a shorter horizon of $m$ months, both use $0.70^{m/12}$. The resulting market growth is identical in the two shock scenarios. Differences in terminal balances arise from payment timing and withdrawal constraints.

For example, consider 10,000 of starting capital and withdrawals of 1,000 at each year-end. A 50% loss followed by a 100% gain leaves 7,000. Reversing those returns leaves 8,500. Both return sequences would have preserved the original capital without withdrawals.

## Historical market replay

Historical replay uses the annual U.S. three-factor CSV from the [Kenneth R. French Data Library](https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/data_library.html). Download the **Fama/French 3 Factors** CSV archive, extract it, and select the CSV under **Historical market replay**. The application reads the annual table locally. The source data is excluded from the application bundle, saved plans, backups, and shared links. The replay CSV contains the year and calculated closing balance only.

The [reader](../src/planning/history.ts) reconstructs each calendar year’s gross U.S. equity market return by adding the published `Mkt-RF` and `RF` percentages, subject to source rounding. The [factor definitions](https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/Data_Library/f-f_factors.html) describe the market universe, weighting, and risk-free series. The other factors do not enter the calculation.

Choose a starting year with enough consecutive annual observations for the plan. Each year’s gross return accrues geometrically between the plan’s cash events, with the same fee and withdrawal rules as the simulation. A partial final year uses a geometric fraction of that year’s full return. This approximation smooths within-year volatility and uses information from the entire last year. It cannot reconstruct actual intra-year prices or support a point-in-time trading backtest.

Display currency does not perform exchange-rate conversion. Record the source file vintage, plan parameters, and starting year to reproduce a result. The publisher may revise historical observations.

## Verification

The [numerical tests](../tests/risk.test.ts) compare simulated percentiles with a closed-form lognormal benchmark, check the zero-volatility limit, and compare generated cash-flow schedules against the calculator. Further tests cover sequence reversal, payment boundaries, target crossings, depletion, partial years, all heatmap cells, and overflow handling. The [browser tests](../e2e/risk.spec.ts) exercise seeded replay, keyboard inspection, localized layouts, accessibility, CSV values against an independent annuity formula, and a synthetic sequence of annual market observations.
