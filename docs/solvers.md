# Goal Planner and Retirement

[Project overview](../README.md) · [Calculator model](mathematical-model.md) · [Goal Planner controls](user-guide.md#goal-planner) · [Retirement controls](user-guide.md#retirement)

Goal Planner varies one input in the active Calculator scenario until the plan meets a target. Retirement starts with a spending budget and works backward to find the required capital. Both models use the [selected currency’s smallest payment increment](user-guide.md#currency-language-and-reset).

## Goal Planner

The [solver](../src/planning/goals.ts) evaluates candidates with the calculator’s event engine. It preserves payment timing, annual adjustments, compounding, management fees, and the independent schedule for the other cash flow. When solving for a payment that has no existing schedule, the solver assumes monthly payments at the end of the month with no annual adjustment.

A feasible solution must fund every requested withdrawal and finish at or above the selected target. A temporary shortfall disqualifies a candidate even if later deposits restore the account. The withdrawal calculation uses a separate ending reserve, initially zero. A fully funded last withdrawal may exhaust the balance.

A nominal target specifies the amount required at the end of the projection. A target in today’s money specifies the purchasing power required at month $m$. With effective annual inflation $\pi$, a real target $T$ corresponds to nominal capital

$$
T_m = T(1+\pi)^{m/12}.
$$

For a purchasing-power target, inflation defaults to the Calculator rate, or 2% if no rate is set. The user can override it. **Apply to Calculator** updates the active scenario with the solution and sets its goal to the nominal equivalent at the solved horizon. If that amount is zero or exceeds the $10^{12}$ target limit, the interface indicates that the solution will clear the Calculator goal.

The two workspaces can report different dates for reaching a goal. Calculator checks a single nominal amount at every month-end. A purchasing-power target in Goal Planner has a nominal equivalent that changes each month.

### Search method

| Input                  | Objective                                                     | Resolution                     |
| ---------------------- | ------------------------------------------------------------- | ------------------------------ |
| Initial capital        | Minimum starting balance                                      | Smallest display currency unit |
| Recurring contribution | Minimum starting payment under the selected schedule          | Smallest display currency unit |
| Return                 | Minimum stated rate in the selected convention                | $10^{-6}$ percentage point     |
| Sustainable withdrawal | Maximum starting withdrawal that preserves the reserve        | Smallest display currency unit |
| Duration               | First qualifying observation from month 0 through month 1,200 | One month                      |

For the four fixed-horizon problems, the solver performs binary search over integer multiples of the resolution. Starting capital and contributions round up to the first feasible increment. Withdrawals round down to the largest sustainable increment. Candidate rates must satisfy the [rate bounds](mathematical-model.md#numerical-method-and-input-limits) for the selected convention. If the lowest admissible rate already meets the goal, the solver returns that lower bound.

Feasibility is monotone over valid candidates. A positive accumulation factor preserves the order of balances between payments. Increasing capital, contributions, or the return cannot reduce the available funds at the next withdrawal. Raising withdrawals has the opposite effect.

A candidate that exceeds the numerical limits cannot qualify. The solver narrows the search toward a validated plan and recalculates the final candidate before returning it. A new inflation assumption can place the original purchasing-power result outside the reporting range while a smaller revised balance remains valid.

| Result | Meaning |
| --- | --- |
| `solved` | The final projection covers all withdrawals and meets the target |
| `invalid` | A plan or goal setting is outside its input domain |
| `no-period` | The selected horizon contains no applicable payment or return period |
| `infeasible` | The search establishes that no supported candidate meets the requirements |
| `limit` | A numerical bound prevents the solver from establishing a solution |

Duration requires a different approach. A portfolio can cross its goal and fall below it again. The solver examines actual monthly observations in order, including the opening balance. If a century-long projection overflows, it searches shorter prefixes to recover earlier observations. A shortfall in a prefix rules out any later solution.

A [Web Worker](../src/planning/goals.worker.ts) runs each search. Changing the inputs terminates the prior search. The application associates each response with its own inputs and enables transfer to the calculator only for the current solution.

### Contribution example

For the [default Calculator example](mathematical-model.md#worked-example), solve for the payment that gives a nominal balance of €500,000. With monthly rate $i=0.07/12$ and $N=300$ month-end deposits, the ordinary annuity formula gives

$$
C = \frac{[500{,}000-10{,}000(1+i)^N]i}{(1+i)^N-1}.
$$

The two adjacent cent amounts give different funding outcomes.

| Monthly contribution | Closing balance | Difference from €500,000 |
| ---: | ---: | ---: |
| €546.55 | €499,998.87 | −€1.13 |
| **€546.56** | **€500,006.97** | **+€6.97** |

The solver returns €546.56 because it is the smallest payment that reaches the target.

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

The unrounded capital requirement at retirement is $K_R$. The chart compares the nominal portfolio with the smallest sufficient currency amount derived from each $K_m$. When the planned retirement balance matches the reserve within floating-point tolerance, the subsequent balance follows this reserve sequence to avoid accumulated subtraction error. The tolerance scales with machine precision and the number of months, with an absolute ceiling of 0.0001 currency units both at retirement and after subsequent growth. If even one unit of floating-point precision would grow beyond that ceiling, the calculation uses the direct forward balance.

Financial independence is the earliest month $m<N$ in which the balance under continued employment and saving covers $K_m$. The pension eligibility age stays fixed. If the planned retirement date is underfunded, the independence calculation can extend employment beyond it. This alternative assumes contributions continue, pension payments are deferred until work stops, and the accumulation return remains in effect. The displayed portfolio trajectory still follows the selected retirement age. The algorithm excludes a trivial result at the last observation, when no spending remains.

Both passes take linear time in the number of months. The model accepts ages 1 through 119, retirement no earlier than the current age, and an endpoint after retirement through age 120. Annual rates range from −50% to 100%. The withdrawal tax ranges from 0% to 99.99%. Monetary inputs are nonnegative and capped at $10^{12}$. The model rejects monetary projections above $10^{13}$ or nonfinite values.

### Spendable thresholds

For each month, the model keeps the unrounded reserve and separately determines the smallest sufficient amount on the currency grid. The model first tests the currency amount immediately at or below the unrounded reserve. If it fails the same sufficiency test used for financial independence, the model takes the next increment. The chart, report, and required capital display use this actionable threshold. The funding gap rounds up to the smallest sufficient additional payment. The surplus rounds down to the amount that can be removed without jeopardizing the remaining budget. The spending status follows the actual sequence of withdrawals.

### Immediate retirement example

At age 65, consider immediate retirement through age 90, monthly expenses of €2,500, and a net pension of €1,000. Assume a 4% effective annual return, 2% inflation, and zero withdrawal tax. The portfolio must cover €1,500 per month in today’s money for 300 months.

Discounting the indexed payments to the retirement date gives

$$
K_0=1{,}500\sum_{m=1}^{300}\left(\frac{1.02}{1.04}\right)^{m/12}
\approx 356{,}207.143701.
$$

Rounding to the nearest cent would give €356,207.14, which leaves the last payment short by approximately €0.009867. The minimum sufficient amount is **€356,207.15**. At that balance, all 300 payments are funded and financial independence starts immediately.

## Verification

[Goal tests](../tests/goals.test.ts) compare solutions with independent accumulation, annuity, and real discount formulas. They cover mixed cash-flow timing, earlier goal crossings, exact depletion, rate conventions, rounding, overflow, and invalid input. [Retirement tests](../tests/retirement.test.ts) independently discount the spending stream, reconcile monthly cash flows, and check pension eligibility, tax, exhaustion, and unfunded expenses. Seeded property tests vary rates, inflation, ages, and taxes. [Browser tests](../e2e/solvers.spec.ts) exercise the worker, transfer and undo, mobile validation, keyboard chart inspection, persistence, localization, and accessibility.
