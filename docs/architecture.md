# Architecture

[Project overview](../README.md) · [Development and deployment](development.md)

Compound is a static web application with a financial calculation engine written in TypeScript. React manages the interface and browser state. Vite compiles the application into files served by Vercel. Calculation, comparison, storage, and export run in the browser.

The architecture separates financial rules from the interface. A plan produces one projection containing the observations used by every result view. Charts and reports format those observations without recalculating investment growth.

## Source organization

| Module                                                  | Responsibility                                                                          |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| [`src/finance/model.ts`](../src/finance/model.ts)       | Plan, cash-flow, reporting, and projection types, together with the default plan        |
| [`src/finance/validate.ts`](../src/finance/validate.ts) | Input structure, supported domains, and numerical limits                                |
| [`src/finance/index.ts`](../src/finance/index.ts)       | Rate conversion, event scheduling, accrual, cash settlement, and projection records     |
| [`src/state.ts`](../src/state.ts)                       | Validated calculation boundary, settings serialization, storage, and shared-link import |
| [`src/App.tsx`](../src/App.tsx)                         | Active plan, comparison state, themes, notifications, and view composition              |
| [`src/chart.ts`](../src/chart.ts)                       | Chart series, common comparison dates, axes, inspection, and bar sampling               |
| [`src/breakdown.ts`](../src/breakdown.ts)               | Report columns, period labels, CSV serialization, and downloads                         |
| [`src/format.ts`](../src/format.ts)                     | Currency, duration, percentage, and plan-name formatting                                |
| [`src/components/`](../src/components)                  | Input controls, results, charts, comparison, and reports                                |
| [`src/usePrinting.ts`](../src/usePrinting.ts)           | Browser print lifecycle                                                                 |
| [`tests/`](../tests) and [`e2e/`](../e2e)               | Financial, integration, chart, report, and browser tests                                |

## Calculation boundary and state

The `project` function validates a plan before calling the engine. Invalid fields return structured errors. A numerical range error becomes a projection-level error that the interface can display. Unexpected exceptions remain exceptions.

Application settings contain up to three plans, an active-plan index, a currency, and a monthly or yearly reporting mode. Each plan is projected separately and memoized by object identity. Editing one plan creates a new object for that plan, preserving the cached results of unchanged plans.

During an incomplete or invalid edit, the interface pauses projection results and identifies the affected fields. It does not save that draft or display a previous balance as the result of the invalid inputs. Valid settings resume calculation and persistence.

Comparison starts by copying the active plan. Subsequent edits replace only the selected plan. Currency and reporting interval apply to the whole workspace, while rates, duration, cash flows, fees, inflation, and goals remain independent.

## Projection records and reconciliation

The financial engine has no React or network dependency. It processes cash-flow events on an integer timeline and produces monthly and annual records, including the initial state and final partial year. Reporting observations do not change the accrual timeline.

Each record includes the balance and accounting quantities needed by the interface. The closing balance reconciles to initial capital, deposits, fulfilled withdrawals, gross earnings, and fees. The headline, comparison summary, chart, table, and export all consume these records.

This boundary permits the calculation engine to be tested against analytical references without rendering the application. Integration tests then check that the presentation and export layers retain the engine's observations.

## Chart construction

The chart uses SVG, with separate data preparation and rendering. `chartData` builds series from projection records. A single plan shows portfolio value and net invested capital. Comparison shows each plan's balance using a distinct color and line pattern. Purchasing-power and goal overlays belong to the active plan.

Compared plans can have different durations. Their reporting months form a common elapsed-time axis. If a plan ends between annual observations, that endpoint appears on the axis and continuing plans use their actual monthly close at the same date. A completed plan has no extrapolated values beyond its horizon.

Stacked areas are used only when the displayed components support a nonnegative composition. Losses, signed net contributions, and comparisons use separate series. The vertical scale includes zero and any negative observations.

Dense bar charts reduce the number of visible marks according to the available width. Sampling retains the opening observation and every plan endpoint. The displayed sampling interval describes that choice, while pointer and keyboard inspection can still reach every reporting observation. Line data, tables, and exports remain complete.

## Reports and export

The interactive breakdown shows 12 rows per page and places closing balance beside the period label. CSV and print reports retain the accounting order. Both include all observations in the selected reporting interval, independent of the visible page or whether the breakdown is expanded.

Requested withdrawals and shortfalls appear when a withdrawal cannot be fully funded. Inflation-adjusted balances appear when inflation is enabled. The initial row and final partial period are retained.

CSV serialization uses fixed application labels and numeric values. It includes the currency code in column headers and applies the currency's fractional precision without thousands separators. Negative amounts remain numeric spreadsheet cells.

Printing uses the browser's print facility. The `beforeprint` handler updates React synchronously so that all report rows are available when the browser captures the document. Rows are grouped into narrower tables suitable for portrait pages. Print styling removes interactive controls and backdrop effects.

## Browser storage and sharing

Settings use schema version `1` and the storage key `compound:v1`. The theme is stored separately under `compound:theme:v1`. Saved settings contain calculation assumptions, currency, active plan, and reporting mode.

Import validates the complete settings structure and recalculates every plan before accepting it. It rejects unsupported fields, invalid indexes, unsupported currencies, excessive plan counts, and calculations outside the supported numerical range. Serialized input and shared-fragment lengths are bounded.

A shared link contains base64url-encoded JSON in a `#plan=` fragment. The fragment is not part of the HTTP request. Anyone with the link can read its assumptions. Theme preferences are not included. On a valid import, the application removes the fragment from the address bar, loads the plans, and provides an Undo action for the previous settings.

Invalid links leave local settings unchanged. If browser storage is unavailable, the current session continues and the interface offers sharing as a way to retain the plan. Compatibility tests preserve the original saved-settings and shared-link format.

## Presentation and delivery

The interface uses custom CSS, local DM Sans and Manrope font files, Lucide icons, and native form controls. Currency formatting uses `Intl.NumberFormat` with English conventions. Selecting another currency changes presentation without applying an exchange rate.

Charts provide keyboard inspection and text readouts. Reports use table headers, and input errors are associated with their fields. Responsive layouts retain the calculator controls and allow wide accounting tables to scroll inside their container.

Vite emits the application into `dist/`. There is no application server, database, authentication service, or external financial API. Fonts are served with the application. The Vercel Content Security Policy restricts resources to the configured origins and disallows outgoing application connections. The local production preview applies the same headers so browser tests exercise the deployed policy.
