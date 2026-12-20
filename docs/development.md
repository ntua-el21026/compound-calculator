# Development and deployment

[Project overview](../README.md) · [Architecture](architecture.md)

Compound 3.1.1 uses React, TypeScript, Vite, Vitest, and Playwright. The repository contains the application source, dependency lockfile, tests, and Vercel configuration. Financial calculations and application state remain in the browser after deployment.

## Prerequisites

Use Node.js 24 or 26 and npm, as declared in [`package.json`](../package.json). Run commands in Bash from the repository root, including under WSL 2. If the shell uses nvm, load the installed environment first.

```bash
source "$HOME/.nvm/nvm.sh"
nvm use 26
```

Install the versions recorded in `package-lock.json` and start the development server.

```bash
node --version
npm --version
npm ci
npm run dev
```

Open the local address reported by Vite. Development requires no database, environment file, API key, or external financial service.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run lint` | Run ESLint with zero allowed warnings |
| `npm run typecheck` | Check application, test, and configuration TypeScript |
| `npm test` | Run the Vitest suite |
| `npm run build` | Generate the static production build and service worker in `dist/` |
| `npm run check` | Run lint, type checking, Vitest, and the production build |
| `npm run preview` | Serve the built application locally |
| `npm run e2e` | Run Playwright against the production preview or a specified URL |

TypeScript uses strict checking, unused-variable checks, and switch fallthrough checks. ESLint includes the recommended TypeScript and React Hooks rules. The production build targets ES2022 and Safari 16.4 output. Run `npm run check` before the browser suite so Playwright tests the current build.

## Automated tests

### Financial and integration tests

Vitest discovers `tests/**/*.test.ts`. For a focused run, pass one or more test paths.

```bash
npm test -- tests/chart.test.ts
npm test -- tests/goals.test.ts tests/retirement.test.ts tests/riskSources.test.ts
```

The suites use independent mathematical references, regression cases, and generated inputs. For a failed fast-check property, retain the seed and shrinking path with the failing input.

| Area | Verification |
| --- | --- |
| Calculator | Closed-form growth and annuity values, mixed schedules, partial periods, withdrawal funding, fee attribution, inflation, and reconciliation |
| [Goal Planner and Retirement](solvers.md#verification) | Feasible solutions and adjacent currency increments, discounted spending streams, pension eligibility, tax, and depletion |
| [Timeline](../tests/timeline.test.ts) | Phase boundaries, cash-flow ordering, price continuity, and dated transactions |
| [Risk Analysis](../tests/risk.test.ts) | Zero volatility, repeatable seeds, analytical lognormal quantiles, early and late shocks, and numerical limits |
| [Projection sources](../tests/riskSources.test.ts) | Monthly agreement with the source model, tax and indexing, selected-phase sensitivity, and retirement funding |
| [Internationalization](../tests/international.test.ts) | Catalog keys and placeholders, localized input round trips, directional rounding, and source-specific links |
| [Platform](../tests/platform.test.ts) | Legacy settings, share links, validation of backups, workbook structure, and historical observations |

Historical tests use synthetic annual observations so the suite runs without network access or redistribution of third-party data. Chart and export tests check the relationship between displayed values and projection records. Preserve those numerical assertions when changing the presentation.

### Browser tests

Install the Playwright browser binaries before the first run. On Linux, use `npx playwright install-deps chromium webkit` if the host lacks required libraries. A custom WebKit launcher can be supplied through `WEBKIT_BIN`.

```bash
npx playwright install --only-shell chromium webkit
npm run check
WEBKIT=1 npm run e2e
```

The default project uses Chromium. Setting `WEBKIT=1` adds WebKit. Without `BASE_URL`, Playwright starts a production preview at `http://127.0.0.1:4173` using a strict port. It does not reuse an existing server. To exercise a running preview, specify its address explicitly.

```bash
BASE_URL=http://127.0.0.1:4173 WEBKIT=1 npm run e2e
```

The suite exercises editing, validation, comparison, storage, sharing, chart inspection, export, and printing. Responsive cases use widths of 320, 390, 768, 1024, 1440, and 1920 pixels. Automated axe scans cover light and dark views, the planning workspaces, and the localized plan library. These scans supplement keyboard and layout checks. Browser tests also check page errors, console errors, failed requests, and asset loading.

[International browser tests](../e2e/international.spec.ts) exercise offline navigation across the five workspaces in each supported language, preference controls, isolated previews, and saved comparisons. Compatibility fixtures retain the original local-settings and share-link formats independently of the current serializer. Chromium tests clipboard access directly. WebKit uses an in-memory clipboard substitute.

## Static build and HTTP policy

[`vercel.json`](../vercel.json) selects Vite, installs dependencies with `npm ci`, runs `npm run check`, and serves `dist/`. No serverless function or runtime environment variable is required.

The configuration supplies a Content Security Policy, disables framing, restricts connections and workers to the same origin, and sets content-type, referrer, and browser-permission headers. Font subsets and other assets are emitted as files. [`vite.config.ts`](../vite.config.ts) applies the same headers to the local production preview. Use that preview for deployment checks because the development server has different requirements for hot reload.

### Offline and document verification

The production build generates a precache manifest and service worker. The development server omits registration. [Platform tests](../e2e/platform.spec.ts) wait for an active controller, disconnect the browser, reload, open previously unvisited workspaces, run calculations, and change language. Use a fresh browser context to prevent cached code from masking a missing asset.

For each workspace, inspect the assumptions, results, and detailed data sheets in an independent spreadsheet reader. Verify the starting and ending observations and an intermediate period against the model. Check that the selected rate convention, payment schedule, and source-specific inputs survive export. For annual reports, check a partial final year and a period spanning two phases. Cash flows sum over the period while balances and percentiles use closing observations.

Inspect a print-to-PDF sample in each detail mode. Check translated headers, page breaks, repeated period columns, and chart endpoints. Summary mode should omit the printed data appendix. The workbook still includes detailed observations. Verify historical replay separately against the published file if its format changes.

## Production workflow

The public [GitHub repository](https://github.com/ntua-el21026/compound-calculator) connects to the Vercel project `compound-growth-lab`. The production branch is `main` and its public address is [https://compound-projection.vercel.app/](https://compound-projection.vercel.app/). Keep repository visibility, the Vercel project, and the domain unchanged during release.

The repository retains [`.github/workflows/ci.yml`](../.github/workflows/ci.yml). Its GitHub Actions workflow is manually disabled. Vercel independently enforces `npm run check` for preview and production builds. A failed check prevents that build from being published. Playwright runs separately.

Start from an up-to-date branch.

```bash
git switch main
git pull --ff-only origin main
git switch -c update/description
```

After implementing the change, review and commit the intended files. Run the local checks before pushing the branch.

```bash
npm run check
WEBKIT=1 npm run e2e
git push -u origin HEAD
```

Confirm that the Vercel preview corresponds to the intended commit. Run the browser suite with `BASE_URL` set to the preview address and inspect the rendered application. Resolve any divergence before integration. For a reviewed branch that permits a fast-forward merge, run these commands.

```bash
git switch main
git pull --ff-only origin main
git merge --ff-only update/description
git push origin main
```

## Release verification

Confirm that Vercel reports a Ready deployment for the intended Git commit. Open the production URL without an authenticated Vercel session, then run the browser suite against that address.

```bash
BASE_URL=https://compound-projection.vercel.app/ WEBKIT=1 npm run e2e
```

Review these cases on the deployed build.

- **Projection.** Start with €10,000, deposit €500 at each month-end for 25 years, and use 7% nominal annual interest compounded monthly. The chart, CSV closing balance, and headline should agree at €462,290.03. A €500,000 nominal goal requires €546.56 per month.
- **Funding.** Set current and retirement ages to 65, life expectancy to 90, expenses to €2,500, pension to €1,000, retirement return to 4%, inflation to 2%, and tax to zero. At €356,207.14 the last payment falls short. At €356,207.15 spending is funded and financial independence starts immediately. Check the same boundary at the supported increments for JPY and KWD.
- **Risk.** At zero volatility, compare the closing path with each source under matching assumptions. Enter an invalid Calculator return, then switch to Timeline and Retirement. Verify that simulations and navigation work with each source. Change a heatmap axis and verify that the sampled outcome stays fixed. Replace a running simulation and check that its earlier result cannot appear in the report.
- **Sharing.** Load a legacy link and a current risk link over an existing draft. Save a named copy and edit the draft in another tab. Verify that returning and undoing a replacement both restore the latest draft. Check that a stale tab cannot overwrite it. Compare saved copies with different currencies and confirm that monetary differences are omitted.
- **Localization.** Exercise all 12 language choices and verify persistence after reload. Inspect right-to-left layout, decimal separators, Indian grouping, localized digits, and keyboard navigation. A language change should preserve numerical inputs. Check that the interface and reports distinguish missing cash flows from a portfolio that never runs out.

Record release checks against the tested commit. When reporting simulation performance, include the browser, source, horizon, cash-flow frequency, path count, and seed. Measure the worker separately from application startup and editing delay. For recovery, revert the affected change in Git, run the same checks, and publish the verified revert through the existing project.

## Repository maintenance

Keep source, tests, documentation, and dependency configuration in version control. Update both the manifest and lockfile when dependencies change. The existing ignore rules exclude dependencies, build output, local environment files, private keys, Vercel linkage, and generated test reports.

Preserve compatibility when changing stored settings or shared links. Introduce a versioned migration if the schema changes, and retain representative fixtures. Keep message keys and interpolation placeholders aligned across [translation catalogs](../src/messages/). Update methodology notes when calculation conventions change, and preserve third-party copyright and license notices when updating dependencies.
