# Architecture

[Compound](../README.md) · [Development and deployment](development.md)

Compound is a static React application written in strict TypeScript. It separates financial calculations, validated state, and presentation. The browser performs every projection, simulation, import, and export.

## Calculation boundaries

| Module | Responsibility |
| --- | --- |
| [Model](../src/finance/model.ts) and [validation](../src/finance/validate.ts) | Calculator input domains, schedules, observations, and numerical limits |
| [Projection engine](../src/finance/index.ts) | Rate conversion, event ordering, accumulation, shortfalls, and financial reconciliation |
| [Goals](../src/planning/goals.ts) | Feasibility predicates, searches on discrete amounts and rates, and the first qualifying month |
| [Timeline](../src/planning/timeline.ts) | Phase-specific assumptions, one-time transactions, price levels, and monthly balances |
| [Retirement](../src/planning/retirement.ts) | Required reserves, independence date, spending, tax, and unfunded consumption |
| [Path evaluation](../src/planning/risk.ts) and [sampling](../src/planning/riskSimulation.ts) | Compiled schedules, stochastic paths, quantiles, distribution, stress cases, and sensitivity |
| [Historical input](../src/planning/history.ts) | Parsing and replay of consecutive annual observations from a user-selected file |

These modules have no React dependency. The calculator uses a fixed-year integer clock so every supported payment boundary is exactly representable. It accrues between cash events and observes the balance at reporting dates. Monthly and yearly views share the same trajectory. The path evaluator reuses the clock, payment schedules, logarithmic fee convention, compensated summation, and withdrawal tolerance. The [model notes](mathematical-model.md) define these quantities.

[Application state](../src/state.ts) validates calculator inputs before invoking the engine. Invalid fields and numerical range errors suppress stale results. In [App](../src/App.tsx), an edit replaces the affected scenario object. Memoized projections retain the results of unchanged scenarios. The active scenario supplies the Goal Planner and Risk Analysis baseline and the timeline’s starting capital. Retirement has independent inputs.

## Scheduling and rendering

The four planning views load on demand. The [goal worker](../src/planning/goals.worker.ts) evaluates candidate calculator plans. The [risk worker](../src/planning/risk.worker.ts) generates paths, sorts samples, and evaluates stresses and sensitivity. A changed request supersedes the old worker. Results apply only to matching inputs. The risk view reports progress and rejects invalid runs instead of excluding extreme samples.

[Chart preparation](../src/chart.ts) aligns scenarios on a common time axis. Each ends at its own horizon. Where a partial final year introduces a date, continuing scenarios use actual monthly observations. Negative earnings and net withdrawals require separate signed series. The [workspace components](../src/workspaces/) render SVG charts, direct values, keyboard inspection controls, and an interactive HTML sensitivity table. The chart and report read the same model output.

[Locale selection](../src/locale.ts) controls the document language, descriptions, labels, and input conventions. [Formatting](../src/format.ts) uses locale-aware currency and percentage rules. Both themes use self-hosted fonts, CSS variables, and reduced-motion and transparency fallbacks.

## Persistence and migration

The [library](../src/library.ts) distinguishes the editable session from named snapshots. Version 2 sessions contain the active workspace, the original version 1 calculator payload, and four independently validated model configurations.

| Browser key | Stored content |
| --- | --- |
| `compound:v1` | Original calculator settings, up to three scenarios, active index, currency, and report interval |
| `compound:draft:v2` | Active workspace and planning models |
| `compound:library:v2` | Named version 2 snapshots |
| `compound:theme:v1` and `compound:language` | Local display preferences |

A browser with only version 1 data starts in Calculator and receives default settings for the new models. The calculator payload retains its original shape. The application writes only valid drafts. A failed storage write is reported. Named copies change only through library operations. An intervening library change in another tab prevents a stale write.

A version 1 share link still uses `#plan=` followed by base64url JSON. A version 2 link uses `#plan=2.` and includes the calculator plus one model. It preserves unrelated models on the receiving device. Name, language, theme, historical input, and the rest of the library are excluded. The browser removes the fragment on load and offers to restore the previous session. URL fragments stay out of HTTP requests but are readable by anyone who receives the link.

JSON import accepts a legacy calculator payload, a session, or a named collection. Validators reject unexpected keys, out-of-domain settings, invalid calculator projections, and excessive counts before merging any entries. Input files are limited to 1 MiB and the library to 40 entries. Imports resolve name collisions without overwriting existing copies. A structural check does not guarantee that every future goal or simulation is feasible.

## Reporting

The [calculator breakdown](../src/breakdown.ts) paginates 12 rows on screen. Exports retain every selected observation. Conditional columns include purchasing power and unmet withdrawals. CSV uses a decimal point and the calculator’s currency precision. [Planning reports](../src/reports.ts) contain a summary and data table. Spreadsheet text is encoded separately from numeric data. The [XLSX writer](../src/workbook.ts) emits an Office Open XML package with inline strings and numeric cells, compressed locally with `fflate`.

The [print lifecycle](../src/usePrinting.ts) updates React synchronously before browser capture. The calculator prints its chart and full accounting tables. [Planning reports](../src/components/PrintReport.tsx) plot selected numeric columns against elapsed months and can include a detailed appendix. Wide tables repeat the month column when split. Print CSS removes interactive controls and backdrop effects.

## Static delivery and offline access

Vite emits local assets, code chunks, and workers. A [build step](../scripts/offline.mjs) hashes their paths and contents with the service worker source. The [service worker](../scripts/worker.js) precaches the manifest as a unit, including modules the user has not opened. Navigation tries the network first and falls back to the cached shell on connection failure. Only listed same-origin assets use the static cache. No financial inputs enter the asset manifest.

The [deployment policy](../vercel.json) restricts scripts, workers, and connections to the application origin and disables framing. Local preview uses the same headers. New workers wait for earlier clients to close before clearing obsolete application caches. The optional market dataset is supplied through a file picker and is never fetched by the application.
