# Development and deployment

[Project overview](../README.md) · [Architecture](architecture.md) · [User guide](user-guide.md)

Compound is a static React application. Vite builds the client, the calculation workers, and the language bundles. The production build also generates a service worker for offline access.

## Local setup

Use Node.js 24 or 26 and npm, as specified in [`package.json`](../package.json). The examples use Bash and work in Linux, macOS, and WSL 2.

```bash
git clone https://github.com/ntua-el21026/compound-calculator.git
cd compound-calculator
npm ci
npm run dev
```

Open the URL Vite prints in the terminal. The development server supports hot reload. Service worker registration is limited to production builds, so use a [local production preview](#production-preview) to inspect offline behavior.

## Commands

Run these commands from the repository root.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run lint` | Run ESLint with zero allowed warnings |
| `npm run typecheck` | Check application, test, and configuration types without emitting files |
| `npm test` | Run the Vitest suite once |
| `npm run build` | Build the application and generate `dist/sw.js` |
| `npm run check` | Run lint, type checking, Vitest, and the production build in sequence |
| `npm run preview` | Serve the existing `dist/` directory |
| `npm run e2e` | Run Playwright against the local production preview or a specified URL |

## Numerical and integration tests

[Vitest configuration](../vite.config.ts) selects `tests/**/*.test.ts`. For a focused run, pass one or more paths.

```bash
npm test -- tests/finance.test.ts
npm test -- tests/goals.test.ts tests/retirement.test.ts tests/riskSources.test.ts
```

The suite combines closed-form reference values, regression examples, and generated inputs. For a failing property, the fast-check seed and shrinking path identify the generated case.

| Area | Reference cases |
| --- | --- |
| [Calculator](../tests/finance.test.ts) | Compound growth, annuities, partial periods, mixed payment schedules, fees, and reconciliation |
| [Goals](../tests/goals.test.ts) and [retirement](../tests/retirement.test.ts) | Feasibility at adjacent currency increments, discounted spending, pension eligibility, and tax |
| [Timeline](../tests/timeline.test.ts) | Phase boundaries, cash-flow ordering, inflation, and one-time transactions |
| [Risk](../tests/risk.test.ts) and [projection sources](../tests/riskSources.test.ts) | Seed reproducibility, lognormal quantiles, early and late losses, and agreement with each source at zero volatility |
| [Charts](../tests/chart.test.ts), [tables](../tests/breakdown.test.ts), and [exports](../tests/integration.test.ts) | Alignment of observations, chart coordinates, accounting columns, and exported values |
| [Internationalization](../tests/international.test.ts) | Catalog keys and placeholders, localized numeric input, and currency precision |
| [Storage and interchange](../tests/platform.test.ts) | Legacy settings, links, backup validation, workbook structure, and historical data parsing |

Historical replay tests use synthetic observations. They run without downloading or redistributing the market data.

## Browser tests

Install the Playwright browsers once per environment. On Linux, `npx playwright install-deps chromium webkit` installs missing system libraries if needed.

```bash
npx playwright install chromium webkit
npm run check
WEBKIT=1 npm run e2e
```

The [Playwright configuration](../playwright.config.ts) starts a separate preview at `http://127.0.0.1:4173`. It requires a free port and an existing build. To use a server that is already running, set `BASE_URL`.

| Variable | Effect |
| --- | --- |
| `BASE_URL` | Use the supplied origin and skip local server startup |
| `WEBKIT=1` | Run WebKit in addition to the default Chromium project |
| `WEBKIT_BIN` | Override the WebKit executable path when that project is enabled |

```bash
BASE_URL=http://127.0.0.1:4173 WEBKIT=1 npm run e2e
```

The [browser suite](../e2e/) covers input validation, chart navigation, localization, saved comparisons, sharing, exports, and offline navigation. It includes viewport widths from 320 to 1920 pixels and automated accessibility checks with axe. Chromium exercises clipboard access directly. The WebKit project uses an in-memory clipboard substitute.

## Production preview

```bash
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

The preview serves files from `dist/` with the response headers in [`vercel.json`](../vercel.json). The build targets ES2022 and Safari 16.4. The preview serves the most recent build, so changes to source files require a new build.

To inspect offline access, load the preview online in a fresh browser profile. Once the service worker controls the page, disconnect, reload, and open a workspace or language that was not previously selected. The [offline build script](../scripts/offline.mjs) includes those assets in the cache manifest. Closing tabs that still use a previous version allows a waiting worker to activate.

## Static deployment

The [hosted application](https://compound-projection.vercel.app/) uses Vercel. The repository configuration installs dependencies with `npm ci`, runs `npm run check`, and publishes `dist/`. The Playwright suite runs separately. The [GitHub Actions workflow](../.github/workflows/ci.yml) defines the same checks for repositories that enable it.

For another static host, serve the contents of `dist/` at the origin root over HTTPS. The manifest, worker registration, and asset paths assume a root deployment. Serve `/sw.js` as JavaScript and allow browsers to revalidate it. The application requires no server-side functions, environment variables, or financial data service.

The [response headers](../vercel.json) restrict scripts, workers, and network connections to the same origin, block framing, and disable camera, microphone, and geolocation access. The [architecture guide](architecture.md#static-delivery-and-offline-access) describes how the service worker handles navigation and cached assets.
