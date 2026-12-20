# User guide

[Compound](../README.md) · [Open the application](https://compound-projection.vercel.app/)

[Calculator](#start-a-calculator-projection) · [Goal Planner](#goal-planner) · [Investment Timeline](#investment-timeline) · [Retirement](#retirement) · [Risk Analysis](#risk-analysis) · [Reports](#review-and-export-a-report) · [Saved plans](#manage-and-share-plans)

## Choose a workspace

A **plan** contains all five workspaces. Its Calculator can hold up to three **scenarios**, each with its own inputs. Selecting a different scenario changes the inputs available to the other workspaces.

| To answer this question | Open | Inputs carried over |
| --- | --- | --- |
| What will my savings be worth? | Calculator | The selected scenario |
| What would I need to change to meet a goal? | Goal Planner | The active Calculator scenario, with a separate target or reserve |
| How do changes in income or spending affect my balance? | Investment Timeline | Only the active scenario’s initial investment |
| Can my portfolio cover retirement spending? | Retirement | A separate budget, investment balance, and set of rates |
| How sensitive is the outcome to uncertain returns? | Risk Analysis | The selected Calculator, Investment Timeline, or Retirement projection |

Compound opens Calculator on the first visit and remembers your last saved workspace. On a small screen, use **Edit inputs** to jump from a planning result to its assumptions. To preserve your current inputs before trying an example, open **My plans** and choose **Save a copy**.

## Start a calculator projection

To reproduce the default example, use the globe menu to select EUR, then enter the following values in **Investment plan**.

| Setting | Value |
| --- | --- |
| Initial investment | €10,000 |
| Contributions | €500 monthly, paid at the end of the period |
| Interest rate | 7% Annual APR |
| Duration | 25 years, 0 additional months |
| Compounding | Monthly |

Leave withdrawals, annual payment changes, fees, and inflation off or at zero. The [calculation](mathematical-model.md#worked-example) gives a closing balance of **€462,290.03**, including €302,290.03 in net earnings.

Use the sliders to explore a range or type an exact amount. Numeric fields accept values beyond the initial slider range, subject to the [input limits](mathematical-model.md#numerical-method-and-input-limits). While a field is invalid, the projection pauses and the last valid draft remains saved.

Use the separators of the selected language. For example, enter `12,345.67` in English, `12.345,67` in Greek, and `١٢٬٣٤٥٫٦٧` in Arabic. The fields also accept ungrouped amounts and Arabic, Persian, and Devanagari digits. Use the local decimal mark for an amount with three decimal places.

## Choose an interest convention

The selector beside **Interest rate** offers three conventions.

| Convention     | Meaning                                                                         | Effect of the compounding selector     |
| -------------- | ------------------------------------------------------------------------------- | -------------------------------------- |
| **Annual APR** | A nominal annual rate divided among the selected number of compounding periods. | Changes the effective annual return.   |
| **Annual APY** | An effective annual return that already includes compounding.                   | Leaves the projected return unchanged. |
| **Monthly**    | An effective monthly return converted into an annual accumulation factor.       | Leaves the projected return unchanged. |

**Compounding** supports daily, weekly, biweekly, monthly, quarterly, semiannual, annual, continuous, and custom frequencies. A custom frequency is an integer from 1 to 365 periods per year. It determines how the nominal rate compounds. Payment dates follow the schedule in **Cash flows**.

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

> Closing balance = initial investment + deposits − fulfilled withdrawals + gross earnings − management fees.

## Inspect the growth chart

Choose **Yearly** or **Monthly** to control the observation interval. Use the line or bar control to change the chart style. The chart and breakdown share the selected reporting interval.

Hover or touch the chart to inspect an observation. Focus the chart to inspect it with the keyboard.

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

Use **Remove Plan A**, **Remove Plan B**, or **Remove Plan C** beside the scenario tabs to remove the active scenario. A temporary **Undo** action restores the previous settings.

![Three investment plans compared in Compound's dark theme.](images/compound-comparison-dark.png)

## Goal Planner

1. In Calculator, select the scenario whose rates, fees, and payment schedules you want to use.
2. Open **Goal Planner** and choose **Solve for**. Select **Recurring contribution**, **Initial capital**, **Investment duration**, **Required return**, or **Sustainable withdrawal**.
3. Enter a **Target amount**. For a sustainable withdrawal, enter an **Ending reserve** instead. A zero reserve permits the final payment to exhaust the account.
4. Choose **Nominal value** for a future amount or **Today’s purchasing power** for an amount expressed in current prices. For the latter, check **Annual inflation**. It defaults to the Calculator rate, or 2% if no rate is set.
5. Compare **Current outcome** with **Revised outcome**. **Apply to Calculator** updates the active scenario. **Undo** restores the previous inputs.

For the default example, a nominal target of €500,000 requires a monthly contribution of **€546.56**. The result specifies the first payment under the existing schedule. Annual adjustments still apply to later payments. If a payment schedule is missing, the solver uses month-end payments.

A solution must cover every scheduled withdrawal as well as the final target. If a withdrawal goes unpaid, a later deposit cannot make that candidate feasible. See [search method and precision](solvers.md#search-method).

## Investment Timeline

The starting balance comes from **Initial investment** in Calculator. Each phase has its own duration, annual return, management fee, inflation rate, and monthly payments.

1. Choose **Edit phase** to select a phase. **Add phase** appends a copy of the selected assumptions. Check the duration and payment amounts for the new phase.
2. Set **Contribution** and **Withdrawal** under **Monthly cash flows**. Choose the start or end of the month for both payments. Each amount can change by a fixed percentage each year or track inflation.
3. Under **One-time transactions**, choose **Add transaction**. Set the month, type, and amount. Month 1 is the end of the first month of the entire timeline.
4. Inspect the chart at a phase boundary or use the transaction controls to move between the months marked with diamonds.

A timeline supports up to 12 phases, 1,200 months, and 60 one-time transactions. Shortening a phase shifts later phases while one-time transactions keep their original month numbers. Move or remove any transactions that now fall beyond the last month.

The [timeline example](timeline.md#example-of-a-phase-transition) shows how the default plan moves from contributions to withdrawals.

## Retirement

Enter **Current age**, **Retirement age**, and **Life expectancy** as whole years. Set **Existing investments** separately from Calculator. Express monthly savings, expenses, and net pension income in today’s money. Compound adjusts them monthly for inflation.

Use effective annual returns after fees for **Before retirement** and **In retirement**. The optional **Withdrawal tax** applies to gross portfolio withdrawals. Enter the pension after any deductions.

| Result | How to read it |
| --- | --- |
| Capital required | The smallest amount in the selected currency that meets the modeled reserve requirement |
| Funding gap or surplus | The extra capital needed at retirement or the amount that could be removed while retaining sufficient funds |
| Financial independence | The first month you could stop saving and fund the remaining budget, assuming pension eligibility stays fixed |
| Portfolio depletion | The first withdrawal that uses up the available balance |
| Unfunded expenses | The cumulative amount of spending that pension income and net withdrawals fail to cover |

An account can run out on the last payment and still cover every expense. Conversely, a later financial independence date assumes continued employment and saving. The main projection always uses your selected retirement age. See [how the reserve is calculated](solvers.md#required-capital-and-financial-independence).

## Risk Analysis

Choose **Analyze risk** from Calculator, Investment Timeline, or Retirement. Alternatively, open **Risk Analysis** and select **Projection source**. **Edit source** returns to the underlying inputs.

- **Expected annual return** follows the active Calculator scenario’s gross effective return unless you override it. Timeline and Retirement supply their own rates.
- **Annual log volatility** sets the variability of returns. Set it to zero to inspect the fixed projection. For a direct comparison with Calculator, also clear any return override.
- **Target balance** is nominal. A manually entered target persists when you switch sources. **Use calculator assumptions** clears both the target and return overrides when Calculator is selected.
- **Paths** sets the sample size. Keep the **Random seed** and other inputs fixed to reproduce the sample. Choose **Run with next seed** to draw another sample.

Compare the chances of finishing at or above the target and reaching it at any observation. A path can reach the target and later fall below it. The shaded bands show the spread of balances at each date. The median line can draw on different paths at different dates.

### Explore alternative assumptions

Choose **Horizontal axis**, **Vertical axis**, and **Outcome** to vary two inputs in a sensitivity table. For example, vary retirement age and monthly expenses to examine the funding gap. For a timeline, choose the phase to vary. Each cell represents a fixed projection. Selecting it leaves your plan unchanged. A dash indicates an unavailable result.

Compare early and late losses in the stress table to see how the timing of withdrawals changes the outcome. The [risk model](risk.md) explains the simulations, stress scenarios, and sampling uncertainty.

### Replay historical returns

Under **Historical market replay**, follow the **Fama/French 3 Factors (ZIP)** link. Extract the archive and select the original U.S. three-factor CSV under **Annual factors CSV**. Choose a **Starting year** with enough consecutive annual observations for the entire plan, including any partial final year.

The file remains in memory until you leave Risk Analysis or reload. The [historical replay method](risk.md#historical-market-replay) spreads each annual return across the year. It does not reconstruct daily prices.

## Review and export a report

In Calculator, expand **Breakdown** to inspect the active scenario. The on-screen table shows 12 rows per page. The opening observation and any final partial year are included.

For print and spreadsheet exports, open **Share** and choose **Report detail**. This setting is independent of the chart interval. If **Share** is unavailable, correct any invalid inputs and wait for the calculation to finish. Goal Planner requires a solution before it can produce a report.

| Detail | PDF | XLSX detailed data |
| --- | --- | --- |
| Summary | Results, chart, and assumptions | Monthly observations for reference |
| Annual (default) | Summary plus annual tables | Annual observations |
| Detailed monthly report | Summary plus monthly tables | Monthly observations |

Annual observations cover successive 12-month intervals from the start of the projection. A shorter final interval ends at the selected horizon. Each row totals activity, such as contributions and withdrawals, during that interval. Closing balances, capital requirements, and risk percentiles are measured at the interval's end. If a year spans multiple timeline phases, the phase column shows the range.

Choose **Share → Print / PDF** and select a printer or the browser's PDF destination. Wide ledgers are split into groups of columns. Use the repeated period column to match rows across groups. Long monthly ledgers can span many pages.

**Share → Download XLSX** creates a workbook with separate **Assumptions**, **Results**, and **Detailed data** sheets. Check the assumptions to identify the source scenario, rate convention, cash-flow timing, and any one-time timeline transactions. Risk reports include the source model, target, volatility, path count, and random seed. The detailed sheet stores numeric observations before display rounding. Keep a JSON backup to reload the original settings.

**Share → Download CSV** uses the workspace’s own reporting interval, independent of **Report detail**.

| Workspace | CSV contents |
| --- | --- |
| Calculator | Every row at the selected chart interval for the active scenario, including rows on other pages of **Breakdown** |
| Goal Planner | Monthly observations for the revised plan |
| Investment Timeline | Monthly activity, including separate columns for one-time payments already included in the totals |
| Retirement | Monthly savings, pension income, spending, withdrawals, taxes, and balances |
| Risk Analysis | Annual percentile observations and any partial final year |

Calculator’s **Export CSV** and **Share → Download CSV** produce the same table. Calculator rounds amounts to the currency’s precision in CSV, so the sum of exported values can differ slightly from the workbook total. **Export replay CSV** provides a separate table of years and closing balances for historical replay.

## Manage and share plans

**My plans** manages named copies in the current browser. Compound saves valid changes to a working draft automatically. A named copy preserves the state of all five workspaces at the time you save it.

- To keep a version, enter a unique **Plan name** of 1–60 characters and choose **Save a copy**.
- To start from an example, choose **New plan from template** and select **New plan**. The four examples cover long-term investing, a home deposit, saving followed by withdrawals, and retirement income.
- To edit a saved version, choose **Open**. Changes affect the working draft. Use the save icon beside the named copy and confirm to replace it. You can also duplicate, rename, export, or delete a copy.

If another tab has saved a newer draft, automatic saving stops in the older tab. To keep your edits there, save a named copy in **My plans** before reloading. If the library itself changed in another tab, close and reopen **My plans** to see its current contents.

### Compare saved plans

Select two or three named copies, then choose **Compare** at the top of the library. The first selection is the baseline. Select a workspace to focus on its results or expand **Differences in assumptions** to inspect the inputs.

Comparable results show the change from the baseline and, when the baseline is nonzero, the relative change. Monetary differences are omitted for different currencies. With matching currencies, **Compare in calculator** copies the selected scenarios into a comparison using the first plan’s other workspace settings. The saved copies remain unchanged.

### Back up and restore plans

| To save | Choose |
| --- | --- |
| The current draft, including all five workspaces | **Share → Back up plan (JSON)** |
| One named copy | **My plans → Export JSON** beside the copy |
| All named copies | **My plans → Export all** |

To restore a backup, open **My plans → Import JSON**, select the file, and choose **Open** beside the imported plan. Import adds copies to the library. Duplicate names receive a suffix. A backup can be up to 1 MiB, and the library holds up to 40 entries.

Back up the working draft separately if it differs from your named copies. JSON files contain readable financial inputs. Keep a backup before clearing site data or changing devices. If browser storage is unavailable, the working plan lasts only until you leave or reload the page.

### Share a plan

**Share → Copy summary** copies results as text. **Share → Copy link** creates an editable preview. If the browser blocks clipboard access, use the manual copy field.

| Active workspace | What the link contains, in addition to the currency |
| --- | --- |
| Calculator | All comparison scenarios, the active selection, and the reporting interval |
| Goal Planner | The active Calculator scenario and the settings for the selected goal |
| Investment Timeline | Starting capital, phases, and one-time transactions |
| Retirement | Retirement assumptions |
| Risk Analysis | The selected source’s inputs, simulation settings, and sensitivity settings for that source |

Anyone with the link can read its inputs. Saved names, unrelated workspaces, theme, language, and imported market observations stay out of the link.

A **Shared preview** opens with automatic saving suspended. Compound removes the encoded inputs from the address bar after reading them.

- **Save a copy** preserves the preview as a named plan.
- **Return to draft** discards preview edits and loads the latest valid draft, including changes saved in another tab.
- **Replace current plan** makes the preview your draft. Workspaces omitted from the link receive default settings. **Undo** restores the draft as it stood immediately before replacement.

Reloading an unsaved preview returns to the working draft.

## Currency, language, and reset

Open the globe menu in the header. **Language** controls labels, number formatting, and the layout direction. On the first visit, Compound checks browser preferences and falls back to English.

The interface is available in Arabic, Brazilian Portuguese, English, French, German, Greek, Hindi, Italian, Japanese, Korean, Simplified Chinese, and Spanish. Arabic uses a right-to-left layout.

**Currency** controls the display unit and the smallest increment for contributions, withdrawals, and funding requirements. Switching currency preserves the numbers you entered. For example, switching from EUR to USD displays an amount of 500 euros as 500 dollars without applying an exchange rate.

| Smallest increment | Currency codes |
| --- | --- |
| 1 | CLP, JPY, KRW |
| 0.01 | AED, AUD, BRL, CAD, CHF, CNY, CZK, DKK, EUR, GBP, HKD, INR, MXN, NOK, NZD, PLN, SAR, SEK, SGD, THB, TRY, TWD, USD, ZAR |
| 0.001 | BHD, KWD |

Use the up and down arrow keys to browse a list. Home and End move to the first and last entries. Press Enter to select or Escape to close the menu. The theme control switches between light and dark appearances. The [mobile layout](images/compound-mobile.png) places results above the editor.

**Reset** in Calculator restores the defaults and removes additional comparison scenarios while retaining the currency. In the other workspaces it resets only the current model. A temporary **Undo** restores the previous state. Named copies remain unchanged.

## Installation and offline use

Open [Compound](https://compound-projection.vercel.app/) while connected and allow the initial download to finish. In a supported browser, use the install command or **Add to Home Screen** in the system share menu. Once the service worker has cached the application, the workspaces and language options are available offline. Historical replay still requires a local copy of the source file.

The browser can evict cached files or local data. If the application does not open offline, reconnect and load it again. A [JSON backup](#back-up-and-restore-plans) lets you recover saved inputs after site data has been cleared.
