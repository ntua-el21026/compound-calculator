# Architecture

[Compound](../README.md) · [Development and deployment](development.md)

Compound 3.1.1 is a static React application written in strict TypeScript. The browser evaluates plans, validates imported data, and builds reports. The financial modules expose numerical results independently of React so the same models can serve the interactive views, background calculations, and tests.

## Calculation boundaries

| Module | Responsibility |
| --- | --- |
| [Model](../src/finance/model.ts) and [validation](../src/finance/validate.ts) | Calculator input domains, schedules, observations, and numerical limits |
| [Projection engine](../src/finance/index.ts) | Rate conversion, event ordering, accumulation, shortfalls, and financial reconciliation |
| [Goals](../src/planning/goals.ts) | Feasibility tests, searches over discrete amounts and rates, and the first qualifying month |
| [Timeline](../src/planning/timeline.ts) | Phase assumptions, transaction settlement, cumulative inflation, and monthly balances |
| [Retirement](../src/planning/retirement.ts) | Required reserves, independence date, spending, tax, and unfunded consumption |
| [Risk sources](../src/planning/riskSource.ts) | Source-specific payment events, rates, fees, price changes, and deterministic reference paths |
| [Path evaluation](../src/planning/risk.ts) and [sampling](../src/planning/riskSimulation.ts) | Event settlement, seeded return draws, quantiles, final distribution, and stress scenarios |
| [Sensitivity](../src/planning/riskGrid.ts) | Two-dimensional parameter ranges, independent projections, and outcome selection |
| [Historical input](../src/planning/history.ts) | Validation of consecutive annual observations from a user-selected file |
| [Comparison](../src/planning/compare.ts) | Evaluation of each saved plan across all five workspaces |

The calculator uses an integer clock so every supported payment boundary is exactly representable. It accrues between cash events and observes the balance at reporting dates. Monthly and yearly views share the same trajectory. The [model notes](mathematical-model.md) define the rate conventions, settlement order, fee attribution, and withdrawal tolerance.

[Application state](../src/state.ts) validates calculator inputs before invoking the engine. Invalid fields and numerical range errors suppress stale projections. In [App](../src/App.tsx), an edit replaces the affected scenario object. Memoized projections retain the results of unchanged scenarios. Goal Planner varies one input in the active scenario. Investment Timeline takes its starting balance from that scenario. Retirement has independent inputs.

### Monetary thresholds

Currency precision enters the model when a result represents an amount someone could contribute or withdraw. The [currency rules](../src/finance/currency.ts) use whole units for CLP, JPY, and KRW, thousandths for BHD and KWD, and hundredths for the other supported currencies. The goal solver searches integer multiples of the increment. Retirement keeps the unrounded reserve alongside the smallest sufficient amount, using the same reserve test for financial independence. Required additions round up and removable surpluses round down. The forward payment sequence determines whether the account funds all expenses. See [solver assumptions and examples](solvers.md).

### Risk sources

Risk Analysis accepts Calculator, Investment Timeline, or Retirement as its projection source. The compiler builds the event schedule once and reuses it across paths. Calculator retains submonthly payment timing. Timeline retains phase boundaries, annual adjustments, and dated transactions. Retirement preserves indexed savings, pension offsets, and gross withdrawal requests. Any unpaid retirement request is translated back to missed spending after tax.

The simulation uses the source projection at zero volatility. Otherwise it samples monthly log returns with a seeded generator and settles cash flows on the compiled schedule. The [risk model](risk.md) distinguishes final target attainment, attainment at any observation, exhaustion, and unpaid withdrawals. A path outside the supported numeric range stops the run, preserving the sample denominator. The sensitivity grid evaluates deterministic alternatives independently. A failed cell can be unavailable while the other cells remain valid.

## Scheduling and rendering

The four planning views load on demand. Four dedicated Web Workers keep the most expensive operations off the rendering thread.

| Worker | Work performed |
| --- | --- |
| [Goal search](../src/planning/goals.worker.ts) | Evaluate candidate plans and return the feasible solution or a reason for failure |
| [Simulation](../src/planning/risk.worker.ts) | Report progress, calculate monthly percentile observations, and evaluate stress scenarios |
| [Sensitivity](../src/planning/riskGrid.worker.ts) | Recompute the selected axes, outcome, and timeline phase without rerunning the simulation |
| [Saved comparison](../src/planning/compare.worker.ts) | Evaluate selected snapshots and retain only terminal risk samples for comparison |

Changed inputs supersede prior jobs. The interface associates responses with the request or selected plans that produced them. Reports must match both the current session and language. This prevents a previous numerical result from appearing in an export during an edit.

[Chart preparation](../src/chart.ts) aligns calculator scenarios on a common time axis. Each ends at its own horizon. Where a partial final year introduces a date, continuing scenarios use actual monthly observations. Negative earnings and net withdrawals use signed series. The [workspace components](../src/workspaces/) render SVG charts, keyboard inspection controls, and a sensitivity table with selectable cells.

[Saved plan comparison](../src/components/PlanComparison.tsx) uses the first of two or three selected snapshots as the baseline. The interface identifies differing assumptions and suppresses monetary differences across currencies. Goal solutions also require compatible modes and, where applicable, rate conventions or payment frequencies. A range error in one planning model leaves the other results available.

## Languages and numeric input

[Startup](../src/main.tsx) checks the saved language, then the browser’s preferred languages, with English as the fallback. The [locale module](../src/locale.ts) loads the selected message catalog, changes the document language and title, and sets right-to-left layout for Arabic. The English catalog defines the TypeScript message keys. The interface supports 12 locales and 29 currencies independently.

[Numeric input](../src/numbers.ts) derives separators from the active locale, recognizes Indian digit grouping, and normalizes Arabic, Persian, and Devanagari digits before conversion. Stored settings remain numeric when the display language changes. [Formatting](../src/format.ts) uses locale-aware currency and percentage rules. The [preference controls](../src/components/Preferences.tsx) use localized currency names. Both themes use self-hosted fonts, system fallbacks, and CSS variables.

## Persistence and migration

The [library](../src/library.ts) distinguishes the editable session from named snapshots. Version 2 sessions contain the active workspace, the original version 1 calculator payload, and four validated model configurations. Older risk settings without a source or a saved sensitivity grid use Calculator and the default axes.

| Browser key | Stored content |
| --- | --- |
| `compound:v1` | Calculator settings, up to three scenarios, active index, currency, and display interval |
| `compound:draft:v2` | Active workspace and planning models |
| `compound:library:v2` | Named version 2 snapshots |
| `compound:theme:v1` and `compound:language` | Local display preferences |

A browser with only version 1 data starts in Calculator and receives default settings for the planning models. Automatic saves require valid inputs and compare both stored draft records with the versions last read or saved by the tab. A conflict leaves the newer draft intact and prompts the user to reload. Where supported, Web Locks serialize these checks and writes across tabs. Browsers without Web Locks and pending saves at page exit use the same version check without a lock. Named copies change through explicit library operations. An intervening library change in another tab prevents a stale write.

JSON import accepts a legacy calculator payload, a session, or a named collection. Validators reject unexpected keys, out-of-domain settings, invalid calculator projections, and excessive counts before merging any entries. Input files are limited to 1 MiB and the library to 40 entries. Imports resolve name collisions without overwriting existing copies. Structural validity cannot guarantee a feasible goal or a simulation within numerical bounds.

### Share links

Link versions are independent of storage versions. The application reads base64url-encoded JSON from the URL fragment.

| Format | Contents |
| --- | --- |
| `#plan=` | Version 1 calculator settings, including all scenarios in the comparison |
| `#plan=2.` | Legacy calculator settings plus a single planning model |
| `#plan=3.` | Selected workspace, currency, and only the inputs needed for that analysis |

For version 3, Goal Planner includes the active scenario, Timeline includes starting capital and phases with transactions, and Retirement includes its own inputs. Risk links include the selected source and its sensitivity configuration. Names, unrelated plans, theme, language, and historical files stay outside these links.

On load, the application removes the fragment from the address bar. A valid link opens an editable preview with automatic draft writes suspended. Returning reads and validates the current draft without writing to storage. Explicit replacement captures that draft for undo. The recipient can also save a named copy independently. An invalid link leaves the draft in place. URL fragments stay out of HTTP requests, but anyone with a link can decode its inputs.

## Reporting

The [calculator breakdown](../src/breakdown.ts) paginates 12 rows on screen. Its CSV includes every observation at the selected display interval, with a decimal point and the currency’s precision. Planning CSV exports use the workspace’s source rows. Risk CSV reports annual percentiles and includes any partial final year.

[Report preparation](../src/reports.ts) combines assumptions, results, chart series, and observations for print and XLSX. Annual detail is the default. Calculator supplies its own annual accounting rows. Other models sum period activity and preserve closing balances or quantiles at the end of each period. A partial final period remains visible. Assumptions retain the original rate convention and payment timing.

The [XLSX writer](../src/workbook.ts) creates separate sheets for assumptions, results, and detailed data. Numeric cells preserve the underlying values. Text uses inline strings. The writer freezes headers, adds a filter to the detail sheet, and compresses the package locally with `fflate`. When the print detail is set to summary, the workbook still includes monthly observations.

The [print lifecycle](../src/usePrinting.ts) updates React synchronously before browser capture. The [print view](../src/components/PrintReport.tsx) draws charts from monthly observations and splits wide tables into groups that repeat the period column. Summary mode omits the detailed tables. Print CSS removes interactive controls and backdrop effects.

## Static delivery and offline access

Vite emits local assets, language bundles, code chunks, and workers. A [build step](../scripts/offline.mjs) hashes their paths and contents with the service worker source. The [service worker](../scripts/worker.js) caches the manifest as a unit, including modules the user has not opened. Navigation tries the network first and falls back to the cached shell on connection failure. Only listed same-origin assets use the static cache. No financial inputs enter the asset manifest.

The [deployment policy](../vercel.json) restricts scripts, workers, and connections to the application origin and disables framing. Local preview uses the same headers. New workers wait for earlier clients to close before clearing obsolete application caches. Historical replay accepts a local file through the browser’s file picker.
