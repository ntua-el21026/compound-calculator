# Goal Planner and Retirement

[Project overview](../README.md) · [Calculator model](mathematical-model.md)

The Goal Planner varies one input in the active calculator scenario. Retirement uses a separate monthly model with two return assumptions, an indexed spending budget, and a pension. Both workspaces report amounts in the selected display currency. Neither model converts currencies.

## Goal Planner

The [solver](../src/planning/goals.ts) evaluates candidates with the calculator’s event engine. It preserves payment timing, annual adjustments, compounding, management fees, and the independent schedule for the other cash flow. A missing schedule defaults to monthly payments in arrears with no annual adjustment.

A feasible solution must fund every requested withdrawal and finish at or above the selected target. A temporary shortfall disqualifies a candidate even if later deposits restore the account. The withdrawal calculation uses a separate ending reserve, initially zero. A fully funded last withdrawal may exhaust the balance.

For a nominal target, the solver compares the closing balance with the requested amount. For a target in today's money, it compares purchasing power at month $m$ with that amount. With effective annual inflation $\pi$, a real target $T$ corresponds to nominal capital

$$
T_m = T(1+\pi)^{m/12}.
$$

Inflation defaults to the calculator setting, or 2% if no setting is available. The user can override it. Applying a solution updates the active calculator scenario. The calculator receives the nominal equivalent at the solved horizon when that amount is positive and within its $10^{12}$ target limit. Otherwise the application clears the calculator target and indicates that choice before applying. An earlier crossing of the fixed nominal target in the calculator can differ from the first month of real attainment.

### Search method

| Input                  | Objective                                                     | Resolution                     |
| ---------------------- | ------------------------------------------------------------- | ------------------------------ |
| Initial capital        | Minimum starting balance                                      | Smallest display currency unit |
| Recurring contribution | Minimum starting payment under the selected schedule          | Smallest display currency unit |
| Return                 | Minimum stated rate in the selected convention                | $10^{-6}$ percentage point     |
| Sustainable withdrawal | Maximum starting withdrawal that preserves the reserve        | Smallest display currency unit |
| Duration               | First qualifying observation from month 0 through month 1,200 | One month                      |

The solver bisects integer units for the four fixed-horizon problems. Payment increments are one unit for CLP, JPY, and KRW, one thousandth for BHD and KWD, and one hundredth for the other supported currencies. Minimum contributions and starting capital round up to a feasible increment. Sustainable withdrawals round down. Candidate rates respect the calculator's rate bounds and the positive accumulation factor required by each convention. A rate at the search floor means every supported rate on this grid funds the plan.

The feasibility predicate is monotone over valid candidates. Between payments, a positive accumulation factor preserves balance order. Increasing capital, contributions, or the rate cannot reduce the available funds at the next withdrawal. Raising withdrawals has the opposite effect. An exhausted account never incurs debt. A numerical overflow narrows the search toward a validated base plan. If a new inflation assumption alone pushes purchasing power above the limit, the solver can still search smaller balances and marks the original comparison as unavailable. Only a successful final projection can produce an answer. The interface distinguishes an unsupported numerical range from infeasibility and from a horizon too short for a payment.

Duration requires a different approach. A portfolio can cross its goal and fall below it again. The solver examines actual monthly observations in order, including the opening balance. If a century-long projection overflows, it searches shorter prefixes to recover earlier observations. A shortfall in a prefix rules out any later solution.

A [Web Worker](../src/planning/goals.worker.ts) runs each search. Changing the inputs terminates the prior search. The application associates each response with its own inputs and enables transfer to the calculator only for the current solution.

For the default calculator assumptions and a €500,000 nominal goal, the required end-of-month contribution is €546.56. The independently derived payment before rounding follows from the ordinary annuity formula with $i=0.07/12$ and $N=300$.

$$
C = \frac{[500{,}000-10{,}000(1+i)^N]i}{(1+i)^N-1}.
$$

The rounded contribution yields €500,006.97. A payment one cent lower falls short.

## Retirement

The [retirement model](../src/planning/retirement.ts) treats the current month as the initial observation. Whole-year ages determine the retirement month $R$ and final month $N$. The life expectancy input specifies a fixed endpoint. Projected dates use the month in which the user opens the workspace, so the same ages opened later yield later calendar labels.

The annual effective returns before and after retirement are net of investment fees. Denote their monthly factors by $a=(1+r_a)^{1/12}$ and $b=(1+r_b)^{1/12}$. The monthly price index is $I_m=(1+\pi)^{m/12}$. Savings $S$, expenses $E$, and net pension income $P$ are expressed in today's money and indexed each month.

### Accumulation and spending

The balance starts at existing investments $B_0$. Contributions arrive at month-end through the retirement boundary.

$$
B_m = a B_{m-1} + S I_m,\quad 1\le m\le R.
$$

From month $R+1$, contributions cease and pension income offsets expenses. A configurable flat tax fraction $\tau$ applies only to actual gross portfolio withdrawals. It defaults to zero. The model assumes no jurisdiction, tax brackets, cost basis, or separate pension taxation. Pension income above expenses is unspent and remains outside the portfolio.

For any hypothetical retirement date, the gross payment needed in month $m$ is

$$
D_m =
\frac{I_m}{1-\tau}
\begin{cases}
E, & m\le R,\\
\max(E-P,0), & m>R.
\end{cases}
$$

The first branch funds the interval before pension eligibility if work ends early. The selected retirement path draws only after $R$. Each month the model withdraws $W_m=\min(D_m,b B_{m-1})$. The closing balance is $b B_{m-1}-W_m$. Tax paid is $\tau W_m$, and the uncovered spending amount is $(1-\tau)(D_m-W_m)$. Unpaid expenses remain a reported gap. The portfolio never borrows to fund them.

Depletion records the first positive request that consumes the available balance. Sustainability requires zero spending shortfall through $N$. Exact exhaustion at the final payment therefore counts as fully funded.

### Required capital and financial independence

The model assumes no required terminal bequest. A backward recurrence prices the remaining expenses at each potential stopping date.

$$
K_N=0,\qquad K_{m-1}=\frac{K_m+D_m}{b}.
$$

The required retirement capital is $K_R$. The chart compares nominal portfolio balances with $K_m$ across time. When the planned retirement balance matches the reserve within floating-point tolerance, the subsequent balance follows this reserve sequence to avoid accumulated subtraction error. The tolerance scales with machine precision and the number of months, with an absolute ceiling of 0.0001 currency units both at retirement and after subsequent growth. If even one unit of floating-point precision would grow beyond that ceiling, the calculation uses the direct forward balance.

Financial independence is the earliest month $m<N$ in which the balance under continued employment and saving covers $K_m$. The pension eligibility age stays fixed. If the planned retirement date is underfunded, the independence calculation can extend employment beyond it. This alternative assumes contributions continue, pension payments are deferred until work stops, and the accumulation return remains in effect. The displayed portfolio trajectory still follows the selected retirement age. The algorithm excludes a trivial result at the last observation, when no spending remains.

Both passes take linear time in the number of months. The model accepts ages 1 through 119, retirement no earlier than the current age, and an endpoint after retirement through age 120. Annual rates range from −50% to 100%. The withdrawal tax ranges from 0% to 99.99%. Monetary inputs are nonnegative and capped at $10^{12}$. The model rejects monetary projections above $10^{13}$ or nonfinite values.

### Spendable thresholds

For each month, the model keeps the unrounded reserve and separately determines the smallest sufficient amount on the currency grid. The lower neighbor qualifies only if it meets the same reserve test used for financial independence. Otherwise the next increment is required. The chart, report, and required capital display use this actionable threshold. The funding gap rounds up to the smallest sufficient additional payment. The surplus rounds down to the amount that can be removed without jeopardizing the remaining budget. The spending status follows the actual sequence of withdrawals.

For example, consider immediate retirement at age 65 with a horizon of 90, monthly expenses of €2,500, pension income of €1,000, a 4% effective return, 2% inflation, and zero tax. The unrounded reserve is approximately €356,207.143701. At €356,207.14, the last payment is short by about €0.009867. At **€356,207.15**, all 300 payments are funded and the first financial independence month is zero.

## Verification

[Goal tests](../tests/goals.test.ts) compare solutions with independent accumulation, annuity, and real discount formulas. They cover mixed cash-flow timing, earlier goal crossings, exact depletion, rate conventions, rounding, overflow, and invalid input. [Retirement tests](../tests/retirement.test.ts) independently discount the spending stream, reconcile monthly cash flows, and check pension eligibility, tax, exhaustion, and unfunded expenses. Seeded property tests vary rates, inflation, ages, and taxes. [Browser tests](../e2e/solvers.spec.ts) exercise the worker, transfer and undo, mobile validation, keyboard chart inspection, persistence, localization, and accessibility.
