# User Guide

[Compound](../README.md) · [Open the application](https://compound-projection.vercel.app/)

Compound updates a projection as investment assumptions change. The main workspace places the projected balance and growth chart alongside the investment editor on desktop. On mobile, the result appears above the editor. Cash-flow schedules and advanced settings expand within the editor.

## Start a projection

Set four values in **Investment plan**:

1. **Initial investment:** the balance at the start of the projection.
2. **Contributions:** the recurring deposit amount and its payment frequency.
3. **Interest rate:** the assumed return and its rate convention.
4. **Duration:** whole years and additional months.

Enter exact values in the numeric fields or use the sliders. The numeric fields permit amounts beyond the initial slider range, within the model's input limits. The selected currency supplies the display units.

The initial example contains €10,000, €500 deposited at each month-end, 7% nominal annual interest compounded monthly, and 25 years. It produces a final balance of €462,290.03.

A temporarily incomplete or invalid field pauses the projection and displays an explanation. The calculator resumes when all inputs are valid. Invalid drafts do not replace the last valid settings saved in the browser.

Use a period as the decimal separator. A comma followed by one or two digits is also accepted for decimal keyboards. Commas in groups of three indicate thousands.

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

Open **Cash flows** and choose **None**, **Deposits**, **Withdrawals**, or **Both** under **Flow type**. Deposits and withdrawals have their own amounts, frequencies, timing, and annual adjustments.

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

Enable **Adjust for inflation** and enter an annual inflation rate. **Purchasing power today** expresses the nominal final balance in start-of-projection monetary units. The chart and detailed report also include purchasing power. A negative inflation assumption represents deflation.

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

At narrow widths, bar charts may draw fewer bars and state their display interval. Inspection still includes every reporting observation. The opening point and each plan's endpoint remain visible. Line data, tables, CSV files, and print reports retain the full selected series.

## Compare plans

Select **Compare** to copy the active plan into a second plan. Use **Add plan** for a third. The plans initially have the same assumptions and can then be edited separately.

Select **Plan A**, **Plan B**, or **Plan C** to edit it. The chart displays the plans together, while the headline, goal and inflation overlays, detailed report, and CSV export follow the active plan. The comparison summary lists the final balance, duration, annual return, invested capital, and earnings for each plan.

Each plan retains its own horizon. A shorter plan ends at its final observation. When a plan ends between annual observations, continuing plans are compared using their actual monthly balance at that date.

Use **Remove plan** to delete the active plan. A temporary **Undo** action restores the previous settings.

![Three investment plans compared in Compound's dark theme.](images/compound-comparison-dark.png)

## Review and export a report

Expand **Breakdown** for the selected plan's monthly or yearly accounting rows. The opening observation and final partial year are included. The on-screen table shows 12 rows per page and scrolls horizontally when needed.

**Export CSV** beside the breakdown, or **Share → Download CSV**, downloads every row for the selected plan and interval. Pagination and the disclosure's open or closed state do not limit the export. Conditional columns include purchasing power and withdrawal shortfalls when applicable.

Choose **Share → Print** to open the browser's print interface. The report includes the active plan's assumptions, chart, summary, and full selected table. Use the browser's PDF destination to save a PDF. Printed tables retain the financial accounting order and split wide reports into readable sections.

Financial values are rounded for display and export. The calculation itself retains unrounded values, so adding separately rounded entries may differ by one currency minor unit from a displayed total.

## Save and share a calculation

Valid plans, the active plan, the currency, and the reporting interval are saved automatically in the current browser. The theme is stored separately. These settings persist after a reload when browser storage is available.

The **Share** menu provides:

- **Copy link:** encodes the complete set of plans and display settings in a reproducible link.
- **Copy summary:** copies a textual summary of all current plans.
- **Download CSV:** exports the active plan and interval.
- **Print:** prepares the current report for printing.

A share link contains readable plan assumptions. Anyone who receives it can reproduce them. The encoded settings reside in the URL fragment. After a successful import, the application removes the fragment from the address bar and offers **Undo**. The recipient's theme remains unchanged.

If automatic clipboard access is unavailable, the application provides a manual copy field. If browser storage is unavailable, the current session continues and a notice explains that settings will not survive reload.

## Currency, appearance, and reset

Choose EUR, USD, GBP, CHF, CAD, AUD, JPY, or INR from the header. Currency selection changes formatting without converting amounts. The interface uses English number formatting, with the appropriate currency precision.

The theme control switches between light and dark appearances. The [mobile interface](images/compound-mobile.png) retains the same calculations and controls in a vertical layout.

**Reset** restores the default calculation and removes additional comparison plans. It also resets the display currency and reporting interval. The theme remains unchanged. Use the temporary **Undo** action to recover the previous settings.

For exact domains and scheduling rules, see the [mathematical model](mathematical-model.md).
