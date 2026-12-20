# Architecture

[Compound](../README.md) · [Development and deployment](development.md)

Compound is a static React application written in strict TypeScript. The browser validates inputs, evaluates projections, and generates reports. The financial modules are independent of React. Interactive views, background workers, and tests call the same model functions.

## How a change reaches the screen

1. [Startup](../src/main.tsx) selects a language and loads a local draft or an isolated preview from a shared link.
2. [App](../src/App.tsx) holds the current session. Each edit replaces the affected scenario or workspace settings. Unchanged Calculator scenarios retain their memoized projections.
3. [Calculator validation](../src/state.ts) checks the scenario before calling the projection engine. Invalid inputs suppress the previous result. If only purchasing power falls outside the numerical range, the application retries the nominal calculation without inflation.
4. Goal Planner uses the active Calculator scenario. Investment Timeline reads only its initial capital. Retirement has independent inputs. Risk Analysis builds an event schedule from the selected source.
5. The interface renders the resulting observations and prepares [reports](#reporting) for the active workspace and language. The [persistence layer](#persistence-and-migration) saves valid edits unless the session is a shared preview.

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

The [Calculator model](mathematical-model.md) divides each year into 56,940 integer ticks. This places daily, weekly, and monthly events on the same clock. A reporting date can fall between payments. The engine computes the balance at that date without resetting the accrual interval, so monthly and annual views describe the same trajectory.

### Monetary thresholds

The models retain full precision between payments. When a result specifies a contribution, withdrawal, or funding requirement, the solver uses the smallest increment of the selected currency. The [currency rules](../src/finance/currency.ts) use whole units for CLP, JPY, and KRW, thousandths for BHD and KWD, and hundredths for the other supported currencies. The goal solver searches integer multiples of the increment. Retirement keeps the unrounded reserve alongside the smallest sufficient amount, using the same reserve test for financial independence. Required additions round up and removable surpluses round down. The forward payment sequence determines whether the account funds all expenses. See [solver assumptions and examples](solvers.md).

### Risk sources

Risk Analysis accepts Calculator, Investment Timeline, or Retirement as its projection source. The [source adapter](../src/planning/riskSource.ts) builds the event schedule once per simulation and reuses it across paths. Calculator retains submonthly payment timing. Timeline retains phase boundaries, annual adjustments, and dated transactions. Retirement preserves indexed savings, pension offsets, and gross withdrawal requests. Any unpaid retirement request is translated back to missed spending after tax.

The simulation uses the source projection at zero volatility. Otherwise it samples monthly log returns with a seeded generator and settles cash flows on the compiled schedule. The [risk model](risk.md) distinguishes final target attainment, attainment at any observation, exhaustion, and unpaid withdrawals. If a path exceeds the supported range, the run stops. This avoids bias from silently discarding extreme outcomes. The sensitivity grid evaluates each deterministic alternative independently, so one unavailable cell leaves the remaining cells intact.

## Scheduling and rendering

React loads Goal Planner, Investment Timeline, Retirement, and Risk Analysis on demand. The application delegates four kinds of work to dedicated Web Workers.

| Worker | Work performed |
| --- | --- |
| [Goal search](../src/planning/goals.worker.ts) | Evaluate candidate plans and return the feasible solution or a reason for failure |
| [Simulation](../src/planning/risk.worker.ts) | Report progress, calculate monthly percentile observations, and evaluate stress scenarios |
| [Sensitivity](../src/planning/riskGrid.worker.ts) | Recompute the selected axes, outcome, and timeline phase without rerunning the simulation |
| [Saved comparison](../src/planning/compare.worker.ts) | Evaluate selected snapshots and retain only terminal risk samples for comparison |

When inputs change, the interface discards results from superseded requests. The [report selection logic](../src/App.tsx) also checks the session and language before enabling exports. Changing a sensitivity axis replaces the grid job while leaving the Monte Carlo sample intact.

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

When only version 1 settings exist, Compound opens Calculator and initializes the other workspaces with their defaults.

### Concurrent edits

The two draft keys remain separate for compatibility. [Draft storage](../src/library.ts) records the serialized values last read or saved by the tab. Before writing, it compares both stored records with the proposed and expected values.

- If both records already match the proposed values, the save succeeds without a write.
- If either record has changed since the tab last read it, the save stops and the interface prompts the user to reload.
- Otherwise, the application writes the Calculator settings followed by the planning settings.

Where available, Web Locks serialize ordinary saves and preview actions across cooperating tabs. Browsers without Web Locks and pending saves during `pagehide` use the version check alone. The two storage writes are separate operations. The lock cannot roll back the first write if the second fails.

The [named library](../src/components/Library.tsx) has a separate conflict check. An intervening edit to the stored collection requires reopening **My plans** before saving further changes.

### Backup format

A JSON backup contains a `version` of `2` and an `entries` array. Each entry contains a `name` and a `data` object representing the entire session. A single-plan backup uses the same structure with one entry. Names are unique within the library and limited to 60 characters.

JSON import accepts a legacy calculator payload, a session, or a named collection. Validators reject unexpected keys, out-of-domain settings, invalid calculator projections, and excessive counts before merging any entries. Input files are limited to 1 MiB and the library to 40 entries. Imports resolve name collisions without overwriting existing copies. Structural validity cannot guarantee a feasible goal or a simulation within numerical bounds.

### Share links

Link versions are independent of storage versions. The application reads base64url-encoded JSON from the URL fragment.

| Format | Contents |
| --- | --- |
| `#plan=` | Version 1 calculator settings, including all scenarios in the comparison |
| `#plan=2.` | Legacy calculator settings plus a single planning model |
| `#plan=3.` | Selected workspace, currency, and only the inputs needed for that analysis |

[Version 3 links](../src/library.ts) carry the active scenario and solver settings for Goal Planner, starting capital and the phase and transaction schedules for Timeline, or the retirement inputs for Retirement. Risk links carry the selected source, its required inputs, the simulation parameters, and the sensitivity settings for that source. The application fills omitted workspaces from defaults. Named copies, theme, language, and historical files stay outside the link.

On load, the application removes the fragment from the address bar. A valid link opens an editable preview with automatic draft writes suspended. Returning reads and validates the current draft without writing to storage. Explicit replacement captures that draft for undo. The recipient can also save a named copy independently. An invalid link leaves the draft in place. URL fragments stay out of HTTP requests, but anyone with a link can decode its inputs.

## Reporting

The [Calculator breakdown](../src/breakdown.ts) shows 12 rows per page. Its CSV includes every observation at the selected display interval and uses a decimal point with the currency’s precision. [Planning CSV exports](../src/reports.ts) serialize numeric cells directly. Goal Planner, Timeline, and Retirement export monthly observations. Risk Analysis exports annual percentiles and includes any partial final year.

[Report preparation](../src/reports.ts) combines assumptions, results, chart series, and observations for print and XLSX. Annual detail is the default. Calculator supplies its own annual accounting rows. Other models sum period activity and preserve closing balances or quantiles at the end of each period. A partial final period remains visible. Assumptions retain the original rate convention and payment timing.

The [XLSX writer](../src/workbook.ts) creates separate sheets for assumptions, results, and detailed data. Numeric cells preserve the underlying values. Text uses inline strings. The writer freezes headers, adds a filter to the detail sheet, and compresses the package locally with `fflate`. When the print detail is set to summary, the workbook still includes monthly observations.

The [print lifecycle](../src/usePrinting.ts) updates React synchronously before browser capture. The [print view](../src/components/PrintReport.tsx) draws charts from monthly observations and splits wide tables into groups that repeat the period column. Summary mode omits the detailed tables. Print CSS removes interactive controls and backdrop effects.

## Static delivery and offline access

Vite emits local assets, language bundles, code chunks, and workers. A [build step](../scripts/offline.mjs) hashes their paths and contents with the service worker source. The [service worker](../scripts/worker.js) caches the manifest as a unit, including modules the user has not opened. Navigation tries the network first and falls back to the cached shell on connection failure. Only listed same-origin assets use the static cache. No financial inputs enter the asset manifest.

A new service worker waits for earlier clients to close before clearing obsolete application caches. Deleting the cache removes the offline application files. The working draft and named plans use local storage independently of that cache.

The [deployment policy](../vercel.json) restricts scripts, workers, and connections to the application origin and disables framing. Local preview uses the same headers. See [static deployment](development.md#static-deployment) for hosting requirements.
