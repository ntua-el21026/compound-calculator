# Compound

## Investment Growth Calculator

**Michail Athanasios Peppas**

[Live application](https://compound-projection.vercel.app/) · [User guide](docs/user-guide.md) · [Mathematical model](docs/mathematical-model.md) · [Architecture](docs/architecture.md) · [Development](docs/development.md)

Compound is a web application for examining how initial capital, recurring cash flows, investment returns, fees, and inflation affect an investment over time. It combines an event-based calculation engine with interactive charts, scenario comparison, and financial reports. All calculations run in the browser.

The project addresses a practical modeling problem: deposits, withdrawals, and compounding often follow different schedules. Compound represents these schedules explicitly and derives every chart, balance, and report from the same financial projection.

![Compound showing a 25-year investment projection, its growth chart, and editable investment assumptions.](docs/images/compound-desktop.png)

## Capabilities

| Area               | Functionality                                                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Interest           | Nominal annual rates, effective annual returns, effective monthly returns, continuous compounding, and custom compounding frequencies.     |
| Cash flows         | Independent deposit and withdrawal schedules, beginning or end timing, and annual percentage or fixed-amount adjustments.                  |
| Planning           | Management fees, inflation-adjusted purchasing power, target balances, withdrawal shortfalls, and up to three editable plans.              |
| Visualization      | Line and bar charts, monthly and yearly observations, keyboard and touch inspection, and comparisons across different investment horizons. |
| Reporting          | Account reconciliation, complete CSV exports, and print reports with the selected plan's assumptions and period balances.                  |
| Browser experience | Eight display currencies, light and dark themes, responsive layouts, locally saved settings, and shareable plan links.                     |

## Engineering approach

The financial engine is written in TypeScript and has no dependency on React or browser APIs. It converts each interest convention into a common annual accumulation rate and processes cash flows on an integer timeline with 56,940 ticks per year. This representation aligns daily, weekly, biweekly, monthly, quarterly, semiannual, and annual schedules without comparing approximate floating-point timestamps.

Monthly and yearly reports observe the investment trajectory without changing its accrual. Gross earnings and fees are attributed through integrated balance exposure, preserving the accounting identity between initial capital, deposits, withdrawals, earnings, fees, and the closing balance. Logarithmic rate conversion, compensated summation, and explicit numerical bounds support long horizons and difficult boundary cases.

The React interface consumes these projection records through separate chart and reporting modules. Comparison respects each plan's own horizon. Changing the selected plan, reporting interval, or chart style changes the presentation while retaining the underlying calculation. Invalid edits pause the displayed projection until the input becomes valid.

## Example

The initial configuration uses €10,000 of capital, €500 deposited at each month-end, a 7% nominal annual rate with monthly compounding, and a 25-year horizon.

| Result               |          Amount |
| -------------------- | --------------: |
| Initial capital      |      €10,000.00 |
| Additional deposits  |     €150,000.00 |
| Net invested capital |     €160,000.00 |
| Net earnings         |     €302,290.03 |
| Final balance        | **€462,290.03** |

The [mathematical model](docs/mathematical-model.md#worked-example) derives this result from the closed-form annuity equation and explains the treatment of fees, cash-flow boundaries, and reporting observations.

## Technology

- **Application:** React and TypeScript.
- **Interface:** Custom CSS, SVG charts, Lucide icons, and locally served DM Sans and Manrope fonts.
- **Build:** Vite with a committed npm lockfile.
- **Verification:** Vitest, Playwright, axe-core, ESLint, and TypeScript checks.
- **Hosting:** Static deployment on Vercel.

## Run locally

Use Node.js 24 or 26 and npm. Clone the repository and start the development server:

```bash
git clone https://github.com/ntua-el21026/compound-calculator.git
cd compound-calculator
npm ci
npm run dev
```

Run the project checks and preview the production build:

```bash
npm run check
npm run preview
```

The [development guide](docs/development.md) covers browser dependencies, test commands, configuration, and deployment. The source repository and live application are publicly accessible.

## Documentation

| Document                                         | Contents                                                                                 |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| [User guide](docs/user-guide.md)                 | Investment inputs, comparison, chart inspection, reports, sharing, and saved settings.   |
| [Mathematical model](docs/mathematical-model.md) | Equations, event ordering, cash-flow conventions, numerical methods, and input domains.  |
| [Architecture](docs/architecture.md)             | Module boundaries, data flow, state management, visualization, and browser storage.      |
| [Development](docs/development.md)               | Installation, project commands, automated checks, browser testing, and release workflow. |

[Mobile interface](docs/images/compound-mobile.png) · [Scenario comparison in dark mode](docs/images/compound-comparison-dark.png)

## Model scope and data

Compound projects balances under constant return, fee, and inflation assumptions. Cash flows use a normalized fixed-year timeline. Taxation, stochastic market returns, and institution-specific interest-crediting schedules are outside the model.

Plans and preferences are stored in the current browser. Share links contain the plan assumptions and allow a recipient to reproduce the calculation. Currency selection changes the display units without applying an exchange rate. The application requires no account, financial data API, or calculation backend.

## Author

**Michail Athanasios Peppas**

[GitHub](https://github.com/ntua-el21026)
