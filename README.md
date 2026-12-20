# Compound

**Investment and retirement planning by Michail Athanasios Peppas** · Version 3.1.1

[Open Compound](https://compound-projection.vercel.app/) · [User guide](docs/user-guide.md) · [Architecture](docs/architecture.md) · [Development and deployment](docs/development.md)

Compound projects how savings, spending, fees, and investment returns affect a portfolio. A plan can start with a single monthly contribution, grow into a sequence of investment phases, and extend through retirement. The application runs in the browser, requires no account, and works offline once its files are cached.

![Calculator showing projected growth, invested capital, earnings, and editable assumptions](docs/images/compound-desktop.png)

## Five ways to examine a plan

| Workspace | Question | Method |
| --- | --- | --- |
| Calculator | How much will I accumulate? | [Event-based projection](docs/mathematical-model.md) with independent deposit and withdrawal schedules, fees, and inflation |
| Goal Planner | What would it take to reach a target or sustain withdrawals? | [Bounded numerical search](docs/solvers.md#goal-planner) over initial capital, payments, return, or duration |
| Investment Timeline | What happens when income or investment policy changes? | [Monthly phases](docs/timeline.md) with distinct rates, indexed cash flows, and dated transactions |
| Retirement | When could savings fund future spending? | [Backward valuation and forward simulation](docs/solvers.md#retirement) with pension income and optional withdrawal taxation |
| Risk Analysis | How would uncertain returns affect this plan? | [Seeded simulations](docs/risk.md), percentile paths, sensitivity heatmaps, stress scenarios, and historical replay |

## A reproducible example

Start with €10,000 and add €500 at each month-end for 25 years. At a nominal annual rate of 7% compounded monthly, the [default projection](docs/mathematical-model.md#worked-example) ends at **€462,290.03**. Net invested capital accounts for €160,000.00 and net earnings for €302,290.03.

Open **Goal Planner** with the same assumptions and a €500,000 nominal target. The minimum recurring contribution is **€546.56**. [The solver](docs/solvers.md#search-method) checks feasibility at the currency’s smallest increment. One cent less misses the target.

Apply the solution to Calculator and select **Analyze risk**. Set volatility to zero to reproduce the revised balance. Then increase volatility and inspect how often the account finishes at or above the target. The probability of reaching the goal at any point can be higher because the balance may subsequently fall.

## Comparing outcomes

Risk Analysis can also use an Investment Timeline or Retirement plan. Each source supplies its own cash flows, return assumptions, and horizon. Choose two inputs and an outcome for the sensitivity heatmap. For example, vary retirement age and monthly expenses to see how much capital would be missing or available at retirement. Each cell represents one fixed projection. The simulated probabilities come from a separate sample of return paths.

Calculator compares up to three editable scenarios. **My plans** saves named copies of all five workspaces and compares two or three copies against the first selection. Inspect differences in assumptions alongside balances, goal solutions, retirement funding, and risk estimates.

## Language, data, and reports

Choose from 12 languages and regional formats including Arabic, Brazilian Portuguese, English, French, German, Greek, Hindi, Italian, Japanese, Korean, Simplified Chinese, and Spanish. Arabic uses right-to-left layout. The 29 currency choices set display and payment precision independently of language. Changing currency does not convert balances.

- A **share link** opens an editable preview while preserving the recipient’s draft. Calculator links include all its scenarios. Other links carry the selected analysis and the inputs it needs. Anyone with the link can read those inputs.
- Export a plan or the named library as a **JSON backup** for recovery or transfer. Imported historical market data stays in the current Risk Analysis view.
- Download observations as **CSV** or an **XLSX workbook** with separate assumptions, results, and data sheets. Print a summary, annual report, or detailed monthly report, or save it as a PDF through the browser. The [user guide](docs/user-guide.md) explains what each format includes.

## Run locally

Use Node.js 24 or 26 and npm.

```bash
npm ci
npm run dev
```

With the Playwright browser binaries installed, run the build checks and browser suite.

```bash
npm run check
WEBKIT=1 npm run e2e
```

The [development guide](docs/development.md) covers browser dependencies, production headers, offline checks, and deployment. The [architecture notes](docs/architecture.md) describe the TypeScript domain modules, React rendering, Web Workers, versioned storage, and static build.

## Interpretation

All results depend on the entered assumptions. Retirement uses a fixed spending rule, pension eligibility age, and life horizon. Simulated probabilities depend on the chosen return distribution, sample size, and horizon. Historical replay applies a selected sequence of annual U.S. market returns to a plan’s cash flows. It cannot reconstruct price changes within each year.
