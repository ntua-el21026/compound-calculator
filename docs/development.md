# Development and deployment

[Project overview](../README.md) · [Architecture](architecture.md)

Compound uses React, TypeScript, Vite, Vitest, and Playwright. The repository contains the application source, dependency lockfile, tests, and Vercel configuration. Financial calculations and application state remain in the browser after deployment.

## Prerequisites

Use Node.js 24 or 26 and npm. The supported versions are declared in [`package.json`](../package.json). Run the following commands from the repository root in Bash, including WSL2/Ubuntu:

```bash
node --version
npm --version
npm ci
npm run dev
```

Open the local address reported by Vite. No database, environment file, API key, or external service is required for development.

On a system that manages Node with nvm, load the installed nvm environment before running npm if the shell has not already done so:

```bash
source "$HOME/.nvm/nvm.sh"
nvm use 26
```

Use `npm ci` to install the versions recorded in `package-lock.json`. Dependency changes should update both the manifest and lockfile.

## Commands

| Command             | Purpose                                                          |
| ------------------- | ---------------------------------------------------------------- |
| `npm run dev`       | Start the development server                                     |
| `npm run lint`      | Run ESLint with zero allowed warnings                            |
| `npm run typecheck` | Check application, test, and configuration TypeScript            |
| `npm test`          | Run the Vitest suite                                             |
| `npm run build`     | Generate the static production build in `dist/`                  |
| `npm run check`     | Run lint, type checking, Vitest, and the production build        |
| `npm run preview`   | Serve the built application locally                              |
| `npm run e2e`       | Run Playwright against the production preview or a specified URL |

For the complete local quality gate:

```bash
npm run check
```

TypeScript uses strict checking, unused-variable checks, and switch fallthrough checks. ESLint includes the recommended TypeScript and React Hooks rules. The production build targets ES2022 and Safari 16.4 output.

## Automated tests

### Financial and integration tests

Vitest discovers `tests/**/*.test.ts`. The suites cover the financial engine, chart data, breakdown generation, spreadsheet serialization, settings validation, and shared links. The property tests use fast-check to generate schedules and model inputs. A failure reports the seed and shrinking path needed for reproduction.

The [goal and retirement tests](solvers.md#verification) compare searches and backward reserves with independent annuity calculations. [Timeline tests](../tests/timeline.test.ts) exercise phase boundaries, cash-flow ordering, and price-level continuity. [Risk tests](../tests/risk.test.ts) cover the zero-volatility limit, seeded results, analytic lognormal quantiles, and differences between early and late shocks. Historical tests use synthetic annual observations so the suite runs without network access or redistribution of third-party data.

Financial references include closed-form compound growth and annuity calculations. Other checks address event ordering, mixed schedules, partial periods, withdrawal funding, fee attribution, inflation, and reconciliation. Presentation tests verify that chart points and exported balances correspond to the same projection records.

To run one suite while working on a specific module:

```bash
npm test -- tests/chart.test.ts
```

Use the complete suite before a release. A changed visual representation should retain its underlying financial assertions.

### Browser tests

Build the application and install the browser binaries before the first browser run:

```bash
npm run build
npx playwright install --only-shell chromium webkit
npm run e2e
```

The default project uses Chromium. To include WebKit:

```bash
WEBKIT=1 npm run e2e
```

Compatible host libraries are also required. On Linux, Playwright can report and install these prerequisites:

```bash
npx playwright install-deps chromium webkit
```

A custom WebKit launcher can be supplied through `WEBKIT_BIN` when the environment requires one.

Without `BASE_URL`, Playwright starts a production preview at `http://127.0.0.1:4173` using a strict port. It does not reuse an existing server. Close another preview on that port or explicitly select its address:

```bash
BASE_URL=http://127.0.0.1:4173 WEBKIT=1 npm run e2e
```

The suite exercises editing, validation, comparison, storage, sharing, chart inspection, export, and printing. Responsive cases use widths of 320, 390, 768, 1024, 1440, and 1920 pixels. Automated axe scans cover light and dark views, the planning workspaces, and the localized plan library. These scans supplement keyboard and layout checks. Browser tests also check page errors, console errors, failed requests, and asset loading.

Compatibility fixtures retain the original local-settings and share-link formats independently of the current serializer. Chromium tests the clipboard API directly. WebKit uses an in-memory clipboard substitute.

## Static build and HTTP policy

[`vercel.json`](../vercel.json) selects Vite, installs dependencies with `npm ci`, runs `npm run check`, and serves `dist/`. No serverless function or runtime environment variable is required.

The configuration supplies a Content Security Policy, disables framing, restricts connections and workers to the same origin, and sets content-type, referrer, and browser-permission headers. Font subsets and other assets are emitted as files. [`vite.config.ts`](../vite.config.ts) applies the same headers to the local production preview.

The development server has different requirements for hot reload. Use the production preview and browser suite when checking behavior under the deployment policy.

### Offline and document verification

The production build generates a precache manifest and service worker. The development server omits registration. [Platform tests](../e2e/platform.spec.ts) wait for an active controller, disconnect the browser, reload, open previously unvisited workspaces, run both workers, and change language. Use an isolated browser context so cached code cannot mask a missing asset.

For a release, open downloaded XLSX files with an independent spreadsheet reader and compare the final numeric row with an analytical reference. Inspect a print-to-PDF sample for each workspace. Check the first and last observations, split tables, page breaks, and the summary-only option. Test the actual market source separately from the synthetic fixtures if the file format changes.

For simulation timing, record the browser, horizon, cash-flow frequency, path count, and seed. Measure the worker separately from application startup and editing delay. Check that controls remain responsive and that replacing an in-progress request cannot publish its stale result.

## Production workflow

The [GitHub repository](https://github.com/ntua-el21026/compound-calculator) is connected to the Vercel project `compound-growth-lab`. The `main` branch publishes to:

[https://compound-projection.vercel.app/](https://compound-projection.vercel.app/)

Branch updates receive preview deployments. Review a change on its preview before integrating it into `main`. Retain the existing project and domain so later releases continue at the same address.

The repository retains [`.github/workflows/ci.yml`](../.github/workflows/ci.yml), but that GitHub Actions workflow is currently manually disabled. Vercel independently enforces the `npm run check` build gate. A failed gate prevents that build from being published. Playwright runs separately and is not included in the Vercel build command.

A typical change begins on a topic branch:

```bash
git switch main
git pull --ff-only origin main
git switch -c update/description
```

After implementing and reviewing the change, run the relevant checks, commit the intended files, and push the branch:

```bash
npm run check
WEBKIT=1 npm run e2e
git push -u origin HEAD
```

Inspect the Vercel preview and confirm that it represents the intended commit. Merge through the repository's normal workflow. For a reviewed branch that can be integrated by fast-forward:

```bash
git switch main
git pull --ff-only origin main
git merge --ff-only update/description
git push origin main
```

Resolve any branch divergence before integration.

## Release verification

Confirm that the Vercel deployment is Ready and corresponds to the intended Git commit. Open the production URL without an authenticated Vercel session, then run the browser suite against that address:

```bash
BASE_URL=https://compound-projection.vercel.app/ WEBKIT=1 npm run e2e
```

The default case should display €462,290.03 for €10,000 initially, 300 month-end deposits of €500, and 7% nominal annual interest compounded monthly over 25 years. Check that the selected report interval, CSV closing balance, and chart endpoint agree.

Record release checks against the tested commit. For recovery, revert the affected change in Git, run the same quality gate, and publish the verified revert through the existing project.

## Repository maintenance

Keep source, tests, documentation, and dependency configuration in version control. The existing ignore rules exclude dependencies, build output, local environment files, private keys, Vercel linkage, and generated test reports.

Preserve compatibility when changing stored settings or shared links. Introduce a versioned migration if the schema changes, and retain representative fixtures. Update methodology documentation when calculation conventions change, and preserve third-party copyright and license notices when updating dependencies.
