# Compound

[Open Compound](https://compound-projection.vercel.app/)

Compound is a compound interest calculator built with React, TypeScript, and Vite. Model deposits and withdrawals, see how fees and inflation affect your balance, and compare up to three investment plans. Calculations run in your browser without an account or a backend.

## Using the calculator

- Type a value or drag a slider to recalculate. The ring shows the share of the final balance attributable to earnings when both components are nonnegative and the balance is positive.
- Open **Cash flows** to set deposit and withdrawal schedules. Open **Advanced settings** to adjust fees, inflation, and the target balance. Each section expands in place and retains your values when closed.
- Select **Compare** to copy the active plan, then edit each plan independently. The report below the comparison follows the selected plan.
- Choose **Monthly** for elapsed months or **Yearly** for years and the final partial year. Hover, touch, or use the arrow keys to inspect a point. Home and End jump to the first and last observations.
- Use **Share** to copy a plan link or a summary, export a CSV, or print a report. The table, CSV, and print view use the selected reporting interval.

The chart separates net invested capital from earnings when both are nonnegative throughout the displayed series. Signed results and comparisons use separate lines or grouped bars. For different horizons, the yearly chart includes each plan’s final month and the actual monthly closes of plans still running then. Narrow bar charts show their sampling interval and keep all endpoints. Chart inspection still includes every reporting point. The line view, CSV, and printed tables do not sample the data.

The default example starts with €10,000, deposits €500 at each month-end for 25 years, and earns 7% nominal interest compounded monthly. The closed-form annuity gives €462,290.03 including €160,000 of principal and deposits.

## Development

Use Node.js 24 or 26 with npm. From the project root in Bash, including WSL, run

```bash
npm ci
npm run dev
```

```bash
npm run check
npm run preview
```

`npm run check` runs `npm run lint`, `npm run typecheck`, `npm test` (Vitest), and `npm run build`. Vite produces `dist/`. Playwright uses the built site, so build it before running browser tests. Close any existing Vite preview first, or set `BASE_URL` to its URL.

```bash
npx playwright install --only-shell chromium webkit
npm run e2e
WEBKIT=1 npm run e2e
BASE_URL=https://compound-projection.vercel.app/ WEBKIT=1 npm run e2e
```

Browsers require compatible host libraries. On Linux, a custom WebKit launcher can be specified with `WEBKIT_BIN`. The suite uses clean contexts, six viewport widths, console and request checks, and axe scans. Chromium exercises the clipboard API. WebKit uses an in-memory clipboard substitute because it lacks the equivalent permission grant. WebKit emulation does not establish physical iPhone or screen reader compatibility.

## Structure and privacy

- `src/finance/` holds the domain model, validation rules, and event engine. It has no React or network dependencies.
- `src/state.ts` handles validation, versioned storage, and explicit sharing. `src/format.ts` uses English number formatting with eight selectable currencies. Changing currency never performs FX conversion.
- `src/components/` contains the workspace controls, results, accessible SVG chart, comparison, and print and export views. `src/chart.ts` and `src/breakdown.ts` derive every point and row from the same unrounded snapshots.
- `tests/` covers analytical references, invariants, validation, storage, and cross-view reconciliation. `e2e/` exercises the compiled application with Playwright.

No backend, account, analytics, financial API, or remote font is required. Only valid assumptions and preferences are saved in browser storage. Shared links contain plan data in the URL fragment. It is omitted from HTTP requests and removed after import. It is **not encrypted**. Anyone with the link can read the assumptions. Opening a valid link loads and saves those settings, with a temporary Undo option.

## Projection conventions

Formulas use decimal rates. Inputs use percentage points. For nominal APR `r` and `n` periods, the annual gross factor is `g = (1 + r/n)^n`. Continuous APR gives `exp(r)`, APY `a` gives `1 + a`, and effective monthly return `m` gives `(1 + m)^12`. Only nominal APR depends on the compounding selection. Gross annual yield equals `g − 1`.

- **Accrual.** For an annual fee `f`, the net factor is `g × (1 − f)`. Over `t` years a balance grows by this factor raised to `t`. The effective annual return after fees equals the net factor minus one. Time to double a positive starting balance through growth alone is `ln(2) / ln(net factor)` for positive net growth, even if it exceeds the horizon.
- **Attribution.** With `k = ln(g) + ln(1 − f)`, opening balance `B`, and interval `t`, integrated balance is `E = B × expm1(k × t) / k` or `B × t` at zero. Gross earnings equal `ln(g) × E` and fees equal `−ln(1 − f) × E`. Their difference is net earnings. The closing balance reconciles to initial capital plus deposits minus paid withdrawals plus gross earnings minus fees.
- **Schedules.** Each fixed year has 56,940 integer ticks. The schedules use 365, 52, 26, 12, 4, 2, or 1 periods per year. Beginning events include time zero and exclude the horizon. End events occur only for complete periods, including the horizon. Zero duration has no events. No payment is prorated.
- **Order.** Accrue from the preceding cash event, settle ending deposits then ending withdrawals, record monthly and annual closes, then process beginning deposits and beginning withdrawals. Opening rows precede time-zero flows. A beginning flow at a close belongs to the next reporting period. Yearly views retain the final partial year. Reports observe the balance without changing the accrual timeline.
- **Escalation.** Use the number of completed anniversaries at the start of the payment period. A payment ending at the first anniversary uses the original amount. Percentage changes compound and fixed changes add linearly. Amounts stop at zero. Withdrawals use available funds only. The first positive withdrawal exhausting the account marks depletion. Unfilled amounts are recorded separately and never deferred.
- **Goals and purchasing power.** The first qualifying initial or month-end nominal balance establishes attainment. An earlier attainment remains recorded after a later shortfall. Real value equals `nominal / (1 + inflation)^elapsedYears`.
- **Precision.** Binary floating point, compensated accumulation, and logarithmic rates avoid periodic rounding. Tiny floating-point residuals at withdrawal or goal boundaries are treated as equality. Individually rounded display and CSV amounts can differ by one minor unit when summed. Use a period as the decimal separator. A comma followed by one or two digits is accepted for decimal keyboards. Comma groups of three indicate thousands.

Limits are 100 years, 0–11 additional months within that horizon, 1 trillion per monetary input, and 10 trillion for projected monetary totals. Custom frequencies are whole numbers from 1 to 365. Rate magnitude is capped at 1,000%. The nominal periodic factor must be positive. Effective rates and inflation exceed −100%, annual fee is in [0%, 100%), and annual percentage changes are from −100% to 1,000%.

These are deterministic illustrations. The model omits taxes, market uncertainty, leap days, and bank-specific crediting rules. A drawn line connects observations and does not imply a known intraperiod balance.

## Releases

The [GitHub repository](https://github.com/ntua-el21026/compound-calculator) is linked to the Vercel project `compound-growth-lab`. Keep `main` as the production branch. Branch pushes and pull requests get preview deployments. The stable address is assigned to the project, independent of each build's generated URL. Keep the existing project and domain when updating.

GitHub Actions workflows are disabled. Vercel runs `npm ci` and `npm run check` before it can serve `dist/`. A failed gate stops the build. The Git workflow does not depend on the ignored local `.vercel/` directory.

From an authorized checkout, make a topic branch and review its preview before merging. For example, after committing on a branch named `update` and pushing it, run

```bash
git switch main
git pull --ff-only origin main
git merge --ff-only update
npm run check
git push origin main
gh api repos/{owner}/{repo}/commits/main/status --jq '.statuses[] | [.context, .state]'
```

After the matching deployment is Ready, run the `BASE_URL` suite above. To recover from a faulty release, revert the affected change in Git, run the same checks, and push the verified revert. No new Vercel project or domain is needed.
