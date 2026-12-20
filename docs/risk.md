# Risk Analysis

[Project overview](../README.md) · [Risk controls](user-guide.md#risk-analysis) · [Historical market replay](#historical-market-replay)

Risk Analysis holds the plan’s payment rules fixed and changes how returns are generated. A Monte Carlo simulation estimates frequencies across many paths. A stress scenario specifies a particular change in returns. Historical replay applies a sequence of observed annual returns. The sensitivity table evaluates changes to two inputs at a time under fixed returns.

## Projection sources

Choose **Projection source** to select a model from the current plan. **Edit source** opens its inputs. Switching sources leaves the underlying plan unchanged.

| Source | Starting balance and cash flows | Return assumptions |
| --- | --- | --- |
| [Calculator](mathematical-model.md) | The active scenario’s capital, payment schedules, timing, and annual adjustments | Gross effective annual return or a manual override, less the effect of the management fee |
| [Investment Timeline](timeline.md) | The active scenario’s capital, each phase’s indexed payments, and one-time transactions | Each phase’s gross return, management fee, and inflation rate |
| [Retirement](solvers.md#retirement) | Existing investments, indexed savings, pension income, expenses, and withdrawal tax | Separate returns after fees for accumulation and retirement |

For Calculator, the nominal target defaults to the active scenario’s goal if one is set. All other cases default to 400,000 units of the selected currency. A manually entered target applies across sources. **Use calculator assumptions** clears both overrides. Switching away from Calculator discards an invalid return entry and preserves a valid one for later use. Timeline and Retirement always use their own rates.

The [source adapter](../src/planning/riskSource.ts) compiles the chosen deterministic schedule once. It preserves requested withdrawals, so simulated paths can fund payments that the deterministic balance could not cover. Retirement draws the positive difference between indexed expenses and pension income divided by one minus the withdrawal tax rate. A missed gross payment becomes a net spending shortfall after applying that same tax rate. Pension income above expenses does not enter the portfolio.

The simulation reports nominal balances and the final median in today’s money. Inflation changes cash flows only where the source indexes payments. In Calculator it affects purchasing power alone. If a real value cannot be represented reliably, the interface retains the nominal results.

![A retirement projection showing the nominal median and the distribution of possible outcomes.](images/compound-risk.png)

## Return model

The [simulation](../src/planning/riskSimulation.ts) uses independent monthly lognormal growth factors. Let $r_m$ be the annual simple return expected before fees under month $m$’s assumptions, $\sigma$ the annual standard deviation of log returns, and $f$ the annual effective management fee for that month. Rates in the equations are decimals. For each month $m$, draw $Z_m$ from a standard normal distribution and set

$$
X_m = \frac{\ln(1+r_m)-\sigma^2/2}{12} + \frac{\sigma}{\sqrt{12}}Z_m.
$$

For a constant annual return assumption $r$, the expected product of 12 monthly factors $e^{X_m}$ is $1+r$ before fees. Across phase boundaries, the expectation is the product of the applicable monthly factors $(1+r_m)^{1/12}$. The variance adjustment follows the lognormal expectation derived in Karl Sigman’s [*Geometric Brownian Motion*](https://www.columbia.edu/~ks20/FE-Notes/4700-07-Notes-GBM.pdf) (equation 2). A cash-free interval of $\Delta t$ years within month $m$ multiplies the balance by

$$
\exp\left[\left(12X_m+\ln(1-f)\right)\Delta t\right].
$$

The [path evaluator](../src/planning/risk.ts) distributes the sampled log return uniformly within each month. A weekly deposit therefore earns the fraction of that month’s return applicable after settlement. The model generates no additional shocks between monthly draws. It retains the calculator’s integer payment clock, annual payment adjustments, ordering at shared boundaries, withdrawal limits, and compensated summation. Zero volatility takes every monthly close and depletion outcome directly from the selected deterministic model.

The assumptions exclude serial correlation, changes in market regimes, and time-varying volatility. A larger sample reduces sampling error but cannot correct a misspecified return distribution. The probabilities describe the chosen model and inputs.

## Reproducibility and limits

The default run uses 2,000 paths, an annual log volatility of 15%, and seed 1729. To reproduce a run, retain the source inputs, return override if applicable, target, volatility, path count, and seed. A [JSON backup](user-guide.md#back-up-and-restore-plans) records these settings. The seed alone determines the random sequence, while the plan determines how those draws affect balances.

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

An exactly funded final withdrawal counts as depletion without a shortfall. In Retirement, **Withdrawal shortfall** measures the fraction of paths with uncovered spending. A plan with a low final balance can still pay every expense.

Each percentage divides the count by the full sample size. For an estimated proportion $\hat p$, the approximate Monte Carlo standard error is $\sqrt{\hat p(1-\hat p)/N}$. At a proportion of 0.5 and 2,000 paths this is about 1.12 percentage points. A zero count in a finite sample does not establish impossibility. This standard error measures variation from sampling alone. It excludes uncertainty about the return and volatility assumptions.

The percentile chart shows the initial balance, annual observations, and any final partial year. At each date, the algorithm sorts balances and interpolates between adjacent values at zero-based rank $(N-1)p$. P50 is the median. P10–P90 and P25–P75 show the central 80% and 50% of balances at that date. A line joining successive medians can combine observations from different paths. The bands describe balances at individual dates. They do not give the probability that a path stays inside a band for the entire horizon.

The CSV contains elapsed months and all five percentiles at annual closes, including the final partial year. The [report detail setting](user-guide.md#review-and-export-a-report) controls the observations in print and Excel reports.

The histogram groups final balances into ten equal-width intervals from the sample minimum to the maximum. Intervals include their lower endpoint. Only the last includes its upper endpoint. Identical final balances produce one interval. The horizontal axis uses the observed range, which can widen substantially when a few paths have high returns.

Tap a chart or focus it and use the arrow keys to inspect adjacent observations. Page Up and Page Down move five observations. Home and End select the endpoints.

## Sensitivity and sequence risk

The [sensitivity grid](../src/planning/riskGrid.ts) evaluates deterministic combinations of two distinct axes. Each axis includes the baseline and up to four alternatives. Spacing adapts to the baseline and the available input range. Color intensity varies linearly between the lowest and highest valid outcomes. Select a cell to inspect the full result. A dash identifies an unavailable result.

- **Calculator** varies duration, starting capital, effective annual return, management fee, inflation, or contribution per payment. An absent contribution schedule defaults to month-end when the grid introduces a payment.
- **Investment Timeline** varies initial capital or the selected phase’s duration, return, fee, inflation, or contribution. Changing a phase duration shifts later phases while keeping transaction months fixed. The grid excludes durations that would place transactions beyond the horizon.
- **Retirement** varies initial investments, monthly savings, retirement age, monthly expenses, accumulation return, retirement return, or inflation.

Outcomes include final nominal balance, purchasing power, nominal net earnings, and whether the terminal balance meets the nominal target. Retirement also reports the minimum required reserve and signed funding difference at retirement. A positive difference represents a surplus. A negative difference represents additional capital needed. Both use the currency’s minor unit. Inflation can produce a constant row or column for nominal outcomes without indexed payments.

### Timing of losses

The stress table compares the source projection with three alternatives. One reduces each annual return by two percentage points. The other two change the timing of a single shock. The early shock multiplies the gross growth factor by 0.70 over the first 12 months. The late shock applies the same multiplier over the last 12 months. For a shorter horizon of $m$ months, both use $0.70^{m/12}$. The resulting market growth is identical in the two shock scenarios. Differences in terminal balances arise from payment timing and withdrawal constraints.

For example, start with €10,000 and withdraw €1,000 at each year-end. Both sequences below have the same cumulative return before withdrawals.

| Order of returns | After the first withdrawal | After the second withdrawal |
| --- | ---: | ---: |
| −50%, then +100% | €4,000 | €7,000 |
| +100%, then −50% | €19,000 | €8,500 |

After an early loss, the first €1,000 withdrawal consumes a larger share of the remaining capital. Less money participates in the subsequent recovery.

## Historical market replay

Historical replay uses the annual U.S. three-factor CSV from the [Kenneth R. French Data Library](https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/data_library.html). Download the **Fama/French 3 Factors** CSV archive, extract it, and select the CSV under **Historical market replay**. The application reads the annual table locally. The source data is excluded from the application bundle, saved plans, backups, and shared links. The replay CSV contains the year and calculated closing balance only.

The [file selector](../src/workspaces/Replay.tsx) accepts files up to 500,000 bytes. The [reader](../src/planning/history.ts) looks for the section headed `Annual Factors: January-December`, followed by the year column and `Mkt-RF`, `SMB`, `HML`, and `RF`. It requires consecutive years and rejects missing market or risk-free observations. If the file is rejected, select the original extracted CSV without resaving it in a spreadsheet editor.

The reader reconstructs each calendar year’s gross U.S. equity market return by adding the published `Mkt-RF` and `RF` percentages, subject to source rounding. The [factor definitions](https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/Data_Library/f-f_factors.html) describe the market universe, weighting, and risk-free series. The other factors do not enter the calculation.

Choose a starting year with enough consecutive annual observations for the plan. Each year’s gross return replaces the selected source’s return and accrues geometrically between its cash events, with the same fee and withdrawal rules as the simulation. A partial final year uses a geometric fraction of that year’s full return. This approximation smooths within-year volatility and uses information from the entire last year. It cannot reconstruct actual intra-year prices or support a point-in-time trading backtest.

The selected currency sets the unit of account. The model applies no foreign exchange adjustment to the U.S. returns. To reproduce a replay, retain the original local CSV, the plan, and the starting year. The publisher may revise historical observations.

## Verification

The [numerical tests](../tests/risk.test.ts) compare simulated percentiles with a closed-form lognormal benchmark, check the zero-volatility limit, and compare generated cash-flow schedules against the calculator. Further tests cover sequence reversal, payment boundaries, target crossings, depletion, partial years, all heatmap cells, and overflow handling. The [source tests](../tests/riskSources.test.ts) compare all zero-volatility monthly closes against their deterministic sources, exercise generated multi-phase schedules, audit pension and tax treatment against an independent monthly recurrence, and verify purchasing-power limits. The [browser tests](../e2e/risk.spec.ts) exercise seeded replay, keyboard inspection, localized layouts, accessibility, CSV values against an independent annuity formula, and a synthetic sequence of annual market observations.
