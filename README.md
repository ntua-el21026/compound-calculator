# Compound

**Investment and retirement planning by Michail Athanasios Peppas**

[Open Compound](https://compound-projection.vercel.app/) · [User guide](docs/user-guide.md) · [Architecture](docs/architecture.md) · [Development and deployment](docs/development.md)

Compound models how savings, spending, investment returns, and fees interact over time. It runs in English or Greek, keeps plans in the browser, and works offline after the application files have been cached. No account, application server, or external pricing feed is required.

![Calculator showing projected growth, invested capital, earnings, and editable assumptions](docs/images/compound-desktop.png)

## Five ways to examine a plan

| Workspace | Question | Method |
| --- | --- | --- |
| Calculator | How much will I accumulate under a particular payment schedule? | [Event-based projection](docs/mathematical-model.md) with independent deposit and withdrawal dates |
| Goal Planner | What must change to reach a target or sustain withdrawals? | [Bounded numerical search](docs/solvers.md#goal-planner) over initial capital, payments, return, or duration |
| Investment Timeline | What happens when income or investment policy changes? | [Monthly phases](docs/timeline.md) with distinct growth and inflation assumptions, indexed payments, and dated transactions |
| Retirement | When could savings fund future spending? | [Backward valuation and forward simulation](docs/solvers.md#retirement) with pension income and optional withdrawal taxation |
| Risk Analysis | How sensitive are outcomes to the timing and size of returns? | [Seeded simulations](docs/risk.md), percentile paths, a sensitivity matrix, deterministic shocks, and local historical replay |

## A reproducible example

The default calculation starts with €10,000 and adds €500 at each month-end for 25 years. At a nominal annual rate of 7% compounded monthly, net invested capital is €160,000.00 and net earnings are €302,290.03. The final balance is **€462,290.03**.

Open **Goal Planner** with the same assumptions and a €500,000 nominal target. The minimum recurring contribution at cent precision is **€546.56**. Apply the result to the calculator to inspect its monthly path. The mathematical notes derive the [original projection](docs/mathematical-model.md#worked-example) and explain the [solver’s resolution and feasibility checks](docs/solvers.md#search-method).

## Data and reports

The calculator can compare three independent scenarios. The plan library saves named snapshots of all five workspaces and supports templates, duplication, comparison, and JSON backup. Share links carry calculator assumptions and the selected analysis. Anyone with a link can read its inputs. Historical files and saved names stay on the device.

CSV and XLSX exports contain the selected report’s observations. Print layouts include assumptions, charts, and financial tables and can be saved as PDF. The [user guide](docs/user-guide.md) covers scope, currency conventions, and data recovery.

## Run locally

Use Node.js 24 or 26 and npm.

```bash
npm ci
npm run dev
```

Run the quality gate and the browser suite with the corresponding Playwright browser binaries installed.

```bash
npm run check
WEBKIT=1 npm run e2e
```

The [development guide](docs/development.md) covers browser dependencies, production headers, offline checks, and deployment. The [architecture notes](docs/architecture.md) describe the TypeScript domain modules, React rendering, Web Workers, versioned storage, and static build.

## Interpretation

All results depend on the entered assumptions. A constant return, a sampled path, and a replay of a historical period answer different questions. Modeled probabilities describe the chosen distribution and time horizon. The retirement model assumes a fixed spending rule, pension start date, and life horizon. Currency selection performs no foreign exchange conversion.
