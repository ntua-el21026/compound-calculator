# Compound

**Investment and retirement planning** · [Open the application](https://compound-projection.vercel.app/) · [User guide](docs/user-guide.md)

Compound projects how contributions, withdrawals, investment returns, and fees change a portfolio over time. You can work backward from a savings goal, model a change in income, or estimate how long a portfolio can support retirement spending. The same cash flows can be evaluated under fixed returns, simulated returns, and historical U.S. equity returns.

The application runs in the browser. It requires no account and works offline after the first successful download and service worker installation.

![Calculator showing a 25-year projection with monthly contributions of €500](docs/images/compound-desktop.png)

## From a projection to a savings goal

With the default assumptions, an initial investment of €10,000 and monthly deposits of €500 grow to **€462,290.03** in 25 years. Deposits arrive at month-end, and the nominal annual rate is 7% compounded monthly. The example assumes no fees or withdrawals.

| Component | Amount |
| --- | ---: |
| Initial investment | €10,000.00 |
| 300 monthly deposits | €150,000.00 |
| Net earnings | €302,290.03 |
| **Closing balance** | **€462,290.03** |

To reach **€500,000** on the same schedule, open **Goal Planner** and solve for **Recurring contribution** with a nominal target. The minimum payment is **€546.56** per month. A payment of €546.55 falls short. The [worked calculation](docs/mathematical-model.md#worked-example) and [contribution formula](docs/solvers.md#contribution-example) show how these results follow from the same annuity equation.

Choose **Apply to Calculator**, then **Analyze risk**. With the Calculator return and target unchanged, zero volatility reproduces the revised projection. With positive volatility, compare the probability of reaching the goal at least once with the probability of finishing at or above it. The difference is the share of paths that reach the goal and subsequently finish below it.

## Workspaces and methods

| Workspace | What it calculates | Method |
| --- | --- | --- |
| Calculator | Balances, earnings, fees, and withdrawal shortfalls for up to three scenarios | [Cash-flow events and compound growth](docs/mathematical-model.md) |
| Goal Planner | Required capital, contribution, rate, duration, or sustainable withdrawal | [Numerical search with payment constraints](docs/solvers.md#goal-planner) |
| Investment Timeline | Growth across consecutive phases with changing assumptions and one-time transactions | [Monthly settlement and annual payment adjustments](docs/timeline.md) |
| Retirement | Capital required at retirement, earliest financial independence, and spending gaps | [Discounted spending and monthly withdrawals](docs/solvers.md#retirement) |
| Risk Analysis | Target probabilities, percentile bands, depletion, and the effect of early or late losses | [Seeded Monte Carlo simulation, sensitivity analysis, and historical replay](docs/risk.md) |

## Working with plans

- Use **Compare** to edit two or three Calculator scenarios and plot them together. **My plans** compares saved copies across all five workspaces.
- The globe menu offers **12 languages and 29 currencies**. Currency determines formatting and the smallest payment increment. Changing currency leaves the numerical amounts unchanged.
- The working draft and named plans stay in the current browser. Use [JSON backups](docs/user-guide.md#back-up-and-restore-plans) to move plans between devices. Anyone with a [shared link](docs/user-guide.md#share-a-plan) can read the assumptions it contains.
- [Reports](docs/user-guide.md#review-and-export-a-report) include CSV tables, three-sheet Excel workbooks, and printable summaries or detailed statements. The browser can save the print view as a PDF.

## Local development

Use Node.js 24 or 26 and npm.

```bash
git clone https://github.com/ntua-el21026/compound-calculator.git
cd compound-calculator
npm ci
npm run dev
```

Open the address printed by Vite. No database, API key, or environment file is required.

The [architecture guide](docs/architecture.md) describes the TypeScript models, React interface, Web Workers, and browser storage. The [development guide](docs/development.md) covers the test suites, production build, and static deployment.

## Author

Michail Athanasios Peppas
