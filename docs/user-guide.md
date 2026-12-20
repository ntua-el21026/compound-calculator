# User Guide

[Compound](../README.md) · [Open the application](https://compound-projection.vercel.app/)

The calculator is the starting point for a new session. The five workspace controls remain available across desktop and mobile layouts. On a small screen, use **Edit inputs** to jump from a planning result to its assumptions. The selected workspace reopens on the next visit.

## Choose a workspace

**Calculator** projects one to three scenarios. The active scenario supplies the baseline for Goal Planner and the starting capital for Investment Timeline. Retirement uses its own budget. Select **Analyze risk** in Calculator, Investment Timeline, or Retirement to simulate that workspace without changing its inputs. A named copy saves all five workspaces together.

**Goal Planner** solves for starting capital, a recurring contribution, a duration, a rate, or a sustainable withdrawal. Choose a nominal target or a target in today's money. The withdrawal calculation uses a separate reserve. A reserve of zero allows exhaustion at the end of the plan. A request that cannot be paid in full fails the feasibility test. **Apply to Calculator** changes the active scenario after a solution is available. See [solver assumptions and precision](solvers.md).

**Investment Timeline** lets you add phases and select one to edit. Each phase specifies an investment return, fee, inflation rate, payment timing, and monthly amounts. Choose an annual change or link a flow to inflation. Add one-time deposits and withdrawals by month. Inspect the chart at a phase boundary or jump between transaction markers. The [timeline model](timeline.md) explains how scheduled and one-time payments interact.

**Retirement** uses your current age, retirement age, life expectancy, investments, monthly saving, spending, net pension, and returns before and after retirement. Enter amounts in today's money. Optional tax applies to gross portfolio withdrawals. Read the projected portfolio alongside the required reserve. The estimated financial independence date is the first modeled month when the reserve can fund remaining spending, with pension eligibility held fixed. The [retirement model](solvers.md#retirement) explains what happens when the budget is underfunded.

**Risk Analysis** simulates the model selected under **Projection source**. Choose **Edit source** to inspect its assumptions. Calculator uses the active scenario’s gross effective annual return unless you override it. Investment Timeline and Retirement retain their own rates and payment schedules. Set the annual log volatility, nominal target, number of paths, and seed. Zero volatility reproduces the selected deterministic projection when no return override is active.

Compare the chance of finishing at or above target with the chance of reaching it at any month-end or at the start. Inspect the distribution and the effects of earlier and later losses. The [risk model](risk.md) explains sample uncertainty, stress tests, and historical replay.

Use **Horizontal axis**, **Vertical axis**, and **Outcome** to explore deterministic sensitivity. For example, choose retirement age and expenses to examine required capital. For a timeline, choose the phase to vary. Select a cell to inspect the result without applying it to the plan. Unavailable combinations display a dash. Each source retains its own grid settings.

Under **Historical market replay**, follow the data link, extract the US three-factor CSV, and select it locally. Choose a starting year. The plan must fit within consecutive annual observations. The file stays in memory while this workspace is open. Its source observations are excluded from shared links and backups.

## Start a calculator projection

Set four values in **Investment plan**:

1. **Initial investment:** the balance at the start of the projection.
2. **Contributions:** the recurring deposit amount and its payment frequency.
3. **Interest rate:** the assumed return and its rate convention.
4. **Duration:** whole years and additional months.

Enter exact values in the numeric fields or use the sliders. The numeric fields permit amounts beyond the initial slider range, within the model's input limits. The selected currency supplies the display units.

The initial example contains €10,000, €500 deposited at each month-end, 7% nominal annual interest compounded monthly, and 25 years. It produces a final balance of €462,290.03.

A temporarily incomplete or invalid field pauses the projection and displays an explanation. The calculator resumes when all inputs are valid. Invalid drafts do not replace the last valid settings saved in the browser.

Use the separators of the selected language. For example, enter `12,345.67` in English, `12.345,67` in Greek, and `١٢٬٣٤٥٫٦٧` in Arabic. The fields also accept ungrouped amounts and Arabic, Persian, and Devanagari digits. To avoid ambiguity, use the local decimal mark when entering an amount with three decimal places.

## Choose an interest convention

The selector beside **Interest rate** offers three conventions.

| Convention     | Meaning                                                                         | Effect of the compounding selector     |
| -------------- | ------------------------------------------------------------------------------- | -------------------------------------- |
| **Annual APR** | A nominal annual rate divided among the selected number of compounding periods. | Changes the effective annual return.   |
| **Annual APY** | An effective annual return that already includes compounding.                   | Leaves the projected return unchanged. |
| **Monthly**    | An effective monthly return converted into an annual accumulation factor.       | Leaves the projected return unchanged. |

**Compounding** supports daily, weekly, biweekly, monthly, quarterly, semiannual, annual, continuous, and custom frequencies. A custom frequency is an integer from 1 to 365 periods per year. It applies to rate conversion rather than payment scheduling.

Negative returns are supported within the domains described in the [mathematical model](mathematical-model.md). The displayed **Effective APY** includes compounding. When a management fee is enabled, **Net APY** shows the effective return after fees.

## Configure cash flows

Open **Cash flows** and choose **No cash flows**, **Deposits**, **Withdrawals**, or **Both** under **Flow type**. Deposits and withdrawals have their own amounts, frequencies, timing, and annual adjustments.

### Frequency and timing

Choose daily, weekly, biweekly, monthly, quarterly, semiannual, or annual payments. The payment frequency is independent of the compounding frequency.

- **Beginning of period** applies a payment at the start of each eligible period, including time zero and excluding the final horizon.
- **End of period** applies a payment after a complete period, including a payment exactly at the final horizon.

Partial periods do not receive prorated payments. At a shared boundary, the calculator settles ending deposits and withdrawals, records the closing balance, and then applies beginning deposits and withdrawals for the following period. Deposits precede withdrawals within each group.

### Annual adjustments

**Annual deposit change** and **Annual withdrawal change** accept either a percentage or a fixed amount. Positive values increase subsequent payments. Negative values reduce them.

Adjustments apply to periods starting on or after each investment anniversary. An end-of-period payment at the first anniversary still uses the original amount. Percentage adjustments compound each year. Fixed adjustments add the specified amount each year. Payment amounts stop at zero.

### Withdrawals and depletion

A withdrawal can use only the available balance. If a requested payment exceeds that balance, Compound records the funded amount and the shortfall separately. Unfunded amounts are not carried forward.

The depletion message identifies the first positive withdrawal that exhausts the account. Later deposits can replenish it. The message also shows total requested withdrawals, fulfilled withdrawals, and the remaining unfulfilled amount over the projection.

## Add fees, inflation, and a goal

Open **Advanced settings** to configure these assumptions. Closing the section retains its values.

### Annual management fee

The fee reduces the effective annual accumulation factor. For example, a 1% fee multiplies the gross annual factor by 0.99. The equivalent reduction accrues between cash flows. The report separates gross earnings, fees, and net earnings.

### Inflation adjustment

Enable **Adjust for inflation** and enter an annual inflation rate. **Purchasing power today** expresses the nominal final balance in start-of-projection monetary units. The chart and detailed report also include purchasing power. A negative inflation assumption represents deflation. If a purchasing-power calculation exceeds the numerical range, the calculator marks it as unavailable and retains the nominal projection.

### Target balance

Enable **Set a goal** and enter a positive target value. Compound checks the initial balance and each month-end balance. It reports the first qualifying month or the shortfall at the final observation.

A plan may reach its target and subsequently fall below it. In that case, the application retains the earlier attainment and shows the final shortfall. The reported attainment month follows the monthly observation convention.

## Read the results

| Metric                        | Interpretation                                                                                                                           |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **Projected balance**         | The account balance at the end of the selected horizon.                                                                                  |
| **Net invested**              | Initial capital plus deposits, less fulfilled withdrawals.                                                                               |
| **Net earnings**              | Gross investment earnings less management fees.                                                                                          |
| **Effective APY / Net APY**   | The effective annual return after any fees.                                                                                              |
| **Earnings ring**             | Net earnings as a share of the final balance, shown when the balance and its components support that proportion.                         |
| **Purchasing power today**    | The inflation-adjusted final balance, when enabled.                                                                                      |
| **Time to double after fees** | Time for positive initial capital to double through positive net growth alone, excluding cash flows. It may exceed the selected horizon. |

**Portfolio composition** separates the components of a positive balance. For signed outcomes, the application presents **Balance reconciliation**. Net invested capital may become negative if fulfilled withdrawals exceed initial capital and deposits. The account itself does not borrow.

The reconciliation is:

> Closing balance = initial investment + deposits − fulfilled withdrawals + gross earnings − management fees.

## Inspect the growth chart

Choose **Yearly** or **Monthly** to control the observation interval. Use the line or bar control to change the chart style. The chart and breakdown share the selected reporting interval.

Hover or touch the chart to inspect an observation. Keyboard controls provide the same access:

| Key        | Action                           |
| ---------- | -------------------------------- |
| Arrow keys | Move between observations.       |
| Home       | Inspect the opening observation. |
| End        | Inspect the final observation.   |
| Escape     | Clear the selection.             |

A single-plan chart distinguishes portfolio value and net invested capital. Inflation and goal overlays use the active plan. The chart uses stacked composition only when the displayed components are nonnegative. Signed results use separate series.

At narrow widths, bar charts may draw fewer bars and state their display interval. Inspection still includes every reporting observation. The opening point and each plan's endpoint remain visible. Line data, tables, and CSV files retain the full selected series. The print interval is selected separately in **Share**.

## Compare plans

Select **Compare** to copy the active plan into a second plan. Use **Add plan** for a third. The plans initially have the same assumptions and can then be edited separately.

Select **Plan A**, **Plan B**, or **Plan C** to edit it. The chart displays the plans together, while the headline, goal and inflation overlays, detailed report, and CSV export follow the active plan. The comparison summary lists the final balance, duration, annual return, invested capital, and earnings for each plan.

Each plan retains its own horizon. A shorter plan ends at its final observation. When a plan ends between annual observations, continuing plans are compared using their actual monthly balance at that date.

Use **Remove plan** to delete the active plan. A temporary **Undo** action restores the previous settings.

![Three investment plans compared in Compound's dark theme.](images/compound-comparison-dark.png)

## Review and export a report

In Calculator, expand **Breakdown** to inspect the active scenario. The on-screen table shows 12 rows per page. The opening observation and any final partial year are included.

For print and spreadsheet exports, open **Share** and choose **Report detail**. This setting is independent of the chart interval.

| Detail | PDF | XLSX detailed data |
| --- | --- | --- |
| Summary | Results, chart, and assumptions | Monthly observations for reference |
| Annual (default) | Summary plus annual tables | Annual observations |
| Detailed monthly report | Summary plus monthly tables | Monthly observations |

Annual observations cover successive 12-month intervals from the start of the projection. A shorter final interval ends at the selected horizon. Each row totals activity, such as contributions and withdrawals, during that interval. Closing balances, capital requirements, and risk percentiles are measured at the interval's end. If a year spans multiple timeline phases, the phase column shows the range.

Choose **Share → Print / PDF** and select a printer or the browser's PDF destination. Wide ledgers are split into groups of columns. Use the repeated period column to match rows across groups. Long monthly ledgers can span many pages.

**Share → Download XLSX** creates a workbook with separate **Assumptions**, **Results**, and **Detailed data** sheets. Check the assumptions to identify the source scenario, rate convention, cash-flow timing, and any one-time timeline transactions. Risk reports include the source model, target, volatility, path count, and random seed. The detailed sheet stores numeric observations before display rounding. Keep a JSON backup to reload the original settings.

**Share → Download CSV** exports the active workspace's data table. In Calculator, this is equivalent to **Export CSV** beside the breakdown. It includes all observations for the selected chart interval, regardless of pagination or whether the breakdown is open. Amounts are rounded to the currency's precision, so sums can differ slightly from workbook totals. Goal Planner, Investment Timeline, and Retirement export monthly rows. Risk Analysis exports annual percentile observations and any final partial year. Historical replay offers a separate CSV of annual closing balances.

## Manage and share plans

**My plans** opens the local library. A working plan saves automatically after valid edits. **Save a copy** stores a named snapshot. **New plan** opens a template in the working area. Save the previous version first if you need to keep it. Open an existing copy to edit it. Use its save icon to replace it with the current working plan after confirmation. Other actions duplicate, rename, export, or delete an entry.

Select two or three named plans for a side-by-side comparison across all five workspaces. Use **Compare** at the top of the library to jump to the results. Select a workspace to focus on its outcomes. The first selection is the baseline. Bars compare magnitudes, and the figures below each comparable outcome show the absolute change and the relative change when the baseline is nonzero. Expand **Differences in assumptions** to see which inputs changed. Monetary differences are omitted for different currencies. When currencies match, **Compare in calculator** copies the selected scenarios into a comparison using the first plan’s other workspace settings. The saved copies remain unchanged.

**Export all** saves the named library as JSON. **Share → Back up plan (JSON)** saves the current working plan, including all workspaces. **Import JSON** adds valid entries without overwriting existing names. Duplicate names receive a suffix. The library holds up to 40 entries. Keep a backup before clearing site data or changing devices. Backups contain readable financial information.

**Copy link** shares the current workspace and currency. Calculator links include its comparison scenarios. Goal Planner links use the active scenario. Investment Timeline includes its starting balance, phases, and transactions. Retirement shares its own inputs. Risk Analysis includes the selected source and simulation settings. The link excludes unrelated workspaces, saved names, theme, language, and historical files. Anyone with the link can read its assumptions.

A link opens an isolated **Shared preview**. Compound removes the fragment from the address bar and keeps your working draft intact. **Save a copy** stores the preview under a new name. **Return to draft** discards preview edits and loads the latest valid draft, including changes saved in another tab. **Replace current plan** makes the preview your working plan, including default settings for workspaces missing from the link. **Undo** restores the draft as it stood immediately before replacement. Reloading an unaccepted preview returns to your working draft.

If another tab has saved a newer draft, automatic saving stops in the older tab. To keep your edits there, save a named copy in **My plans** before reloading.

**Copy summary** copies the current results. A manual copy field appears if clipboard access is unavailable.

If browser storage is unavailable, the application continues in memory. Use a link or download a backup before leaving the page.

## Currency, language, and reset

Open the globe in the header to choose **Language** or **Currency**. On a first visit, Compound checks browser language preferences and falls back to English. Choose among 12 languages and 29 currencies independently. Currency selection changes the display unit and the smallest increment for actionable amounts. It does not convert the values you entered. Required amounts round up to the nearest sufficient unit and sustainable withdrawals round down. Use the theme control to switch between light and dark appearances. The [mobile layout](images/compound-mobile.png) places results above the editor.

Press the up and down arrow keys to browse a list. Home and End move to the first and last entries. Press Enter to select or Escape to close the menu.

**Reset** in Calculator restores the calculator defaults and removes additional comparison scenarios while retaining the currency. In the four other workspaces it resets only the current model. A temporary **Undo** restores the previous state. Named copies remain unchanged.

## Installation and offline use

Open the [production application](https://compound-projection.vercel.app/) online. In a supported browser, use the install command or the system share menu's **Add to Home Screen** action. Allow the initial download to finish before disconnecting. Offline use requires a successful service worker installation and retained browser storage. The browser may evict cached files or local data. Historical replay requires the original file on the device.
