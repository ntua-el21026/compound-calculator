# Investment Timeline

[Project overview](../README.md) · [Calculator model](mathematical-model.md) · [Timeline controls](user-guide.md#investment-timeline)

The [timeline model](../src/planning/timeline.ts) uses the initial capital of the active Calculator scenario. Each phase sets its own duration, effective annual return, annual management fee, inflation rate, and recurring cash flows.

## Example of a phase transition

The default timeline covers 30 years. Both phases settle recurring payments at month-end and adjust them for inflation on each phase anniversary.

| Months | Gross annual return | Annual fee | Inflation | Initial monthly payment |
| --- | ---: | ---: | ---: | --- |
| 1–240 | 7% | 0.3% | 2% | Deposit €500 |
| 241–360 | 4% | 0.2% | 2% | Withdraw €2,000 |

With EUR selected, the example also includes a €5,000 deposit in month 96 and a €12,000 withdrawal in month 180. The monthly deposit rises to €510 in month 13. After the last contribution in month 240, the second phase starts with a €2,000 withdrawal request in month 241. The first increase to €2,040 takes effect in month 253. Inflation continues to affect the purchasing power of the portfolio across the transition.

## Phases and transactions

A timeline contains one to 12 consecutive phases and up to 60 one-time transactions. Each phase lasts a positive whole number of months. The combined horizon cannot exceed 1,200 months. Adding a phase copies the selected phase’s assumptions and appends up to 60 months within that limit.

The starting balance is observed at month zero. Month one ends one month later. A phase boundary records the preceding phase’s closing balance before any beginning payments in the next phase. Only one observation is recorded for the boundary.

Each phase defines a monthly contribution and withdrawal request in nominal currency. Both recur at the start or end of each month. Either flow can have its own annual percentage change or track the phase’s inflation rate. For a starting monthly payment $A$, annual change $c$, and one-based month $j$ within the phase, the payment is

$$
A_j=A(1+c)^{\lfloor(j-1)/12\rfloor}.
$$

An inflation-linked amount uses the same formula with $c$ equal to the phase’s annual inflation rate. Indexing is annual. Each new phase starts with its specified nominal amounts and a new anniversary schedule. Purchasing power continues to use the original price level throughout.

One-time transactions use absolute month numbers and settle at month-end. At a shared close, the engine sums each transaction type from smallest to largest with compensated summation. Reordering transactions cannot change a balance through a difference in floating-point addition order. Changing phase lengths leaves transaction dates fixed. Shortening a timeline past an existing transaction requires editing or removing that transaction. The application pauses results until all transactions fall within the horizon.

## Balance and purchasing power

The equations use decimal rates. Inputs use percentage points. For a phase with effective annual gross return $r$ and annual management fee $f$, the monthly net accumulation factor is

$$
q=\big[(1+r)(1-f)\big]^{1/12}.
$$

Let $D$ denote deposits and $W$ requested withdrawals at a given settlement. Define $S(B,D,W)=\max(0,B+D-W)$ for an available balance $B$. Subscripts $b$ and $e$ denote beginning and ending flows. The monthly recurrence is

$$
B_m=S\big(q\,S(B_{m-1},D_b,W_b),D_e,W_e\big).
$$

All deposits at a settlement fund its withdrawals, including one-time amounts. A deposit at month-end cannot cover an earlier beginning request. The funded amount is $\min(W,B+D)$ and the shortfall is $\max(0,W-B-D)$. Unfunded requests expire. The first positive request that exhausts the balance records depletion, even with exact funding. A beginning withdrawal in month one can therefore deplete the account at elapsed month zero. Later deposits may restore a positive balance.

The implementation obtains one month of gross earnings, fees, and net growth on a unit balance from the calculator engine for each phase. Since the rates are proportional, multiplying each coefficient by the balance after beginning flows yields the corresponding amount for that month. This preserves the calculator’s fee attribution when growth is negative or exactly offsets fees. The engine’s recurring schedule, withdrawal tolerance, monetary bounds, and compensated summation are shared.

For the annual inflation rate $\pi_k$ in effect during month $k$, the month-$m$ balance in initial purchasing power is

$$
B_m^{\mathrm{real}}=B_m\exp\left(-\sum_{k=1}^{m}\frac{\ln(1+\pi_k)}{12}\right).
$$

Timeline inflation ranges from −99% to 1,000% per year, keeping the cumulative deflator representable over the full horizon. Effective annual returns must exceed −100% and cannot exceed 1,000%. Annual fees range from zero to less than 100%. Annual flow adjustments range from −100% to 1,000%. Starting capital, base payment amounts, and individual transactions are capped at $10^{12}$. One-time amounts must be positive. Computed monetary magnitudes are capped at $10^{13}$.

## Inspection and reporting

The chart plots monthly nominal balances and purchasing power on a common scale. Vertical lines mark phase boundaries. Each diamond identifies a month with one or more one-time transactions. Tap the chart, use the arrow keys to move one month, or use Page Up and Page Down to move a year. Home and End select the endpoints. The transaction controls cycle through marked months. The selected month shows the phase, balances, deposits, funded withdrawals, and any one-time amounts or shortfall.

The monthly report includes the initial observation. Deposit and request columns include one-time amounts. The two one-time columns show the portions of those totals attributable to one-time transactions. Adding these columns to the totals would count the same payments twice. The withdrawals column records only fulfilled requests. Before display rounding, each row reconciles as

$$
\text{Closing}=\text{Opening}+\text{Deposits}-\text{Withdrawals}+\text{Gross earnings}-\text{Fees}.
$$

Annual reports sum activity over each 12-month interval and retain the closing balance at its end. If a reporting interval crosses a phase boundary, the report lists the range of phases. The [risk model](risk.md) preserves these payment dates and the phase-specific fees when simulating returns.

## Verification

The [numerical tests](../tests/timeline.test.ts) cover partial years, a closed-form annuity with a lump sum, anniversary resets, transaction order, replenishment after depletion, severe deflation, and input bounds. Seeded property tests compare single-phase trajectories with the calculator and check monthly reconciliation across generated phases. [Browser tests](../e2e/timeline.spec.ts) exercise phase edits, transaction markers, keyboard inspection, persistence, CSV reconciliation, and responsive Greek labels.
