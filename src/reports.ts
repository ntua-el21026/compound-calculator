import type { Report, ReportMode } from './workspaces/shared'
import { columnsFor, periodLabel } from './breakdown'
import type { Currency, Mode } from './format'
import { thresholdValue, minorScale, percentLabel, money, planName } from './format'
import type { Flow, Plan, Projection } from './finance'
import { localeTag, t } from './locale'
import type { Session } from './library'
import type { TimelineSettings } from './planning/timeline'

export function download(name: string, data: BlobPart, type: string) {
  const link = document.createElement('a')
  link.download = name
  link.href = URL.createObjectURL(new Blob([data], { type }))
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 3000)
}
export function csvReport(report: Report) {
  return (
    [report.columns, ...report.rows]
      .map((row) =>
        row
          .map((cell) => {
            if (typeof cell === 'number') return String(cell)
            const safe = /^\s*[=+@-]/.test(cell) ? "'" + cell : cell
            return '"' + safe.replaceAll('"', '""') + '"'
          })
          .join(','),
      )
      .join('\r\n') + '\r\n'
  )
}
type Pair = Report['summary'][number]
type Rows = Report['rows']

// Preserve all significant digits of user-entered rates, amounts and model parameters.
export function precise(value: number) {
  return value.toLocaleString(localeTag(), {
    maximumSignificantDigits: 17,
    notation: Math.abs(value) > 0 && Math.abs(value) < 1e-8 ? 'scientific' : 'standard',
  })
}

function flowAssumption(flow: Flow) {
  return [
    precise(flow.amount) + ' × ' + precise(flow.frequency) + t('/year'),
    flow.timing === 'begin' ? t('period start') : t('period end'),
    t('Annual change') +
      ' ' +
      (flow.adjustment === 'percent'
        ? percentLabel(precise(flow.change))
        : precise(flow.change) + ' ' + t('fixed')),
  ].join(' · ')
}

function calculatorInputs(plan: Plan, index: number, includeGoal: boolean): Pair[] {
  const rateType =
    plan.convention === 'monthly' ? t('Effective monthly rate') : plan.convention.toUpperCase()
  return [
    [t('Calculator scenario'), planName(index)],
    [t('Initial investment'), plan.initial],
    [t('Elapsed months'), plan.years * 12 + plan.months],
    [rateType, percentLabel(precise(plan.rate))],
    ...(plan.convention === 'apr'
      ? [
          [
            t('Compounding'),
            plan.compound === 'continuous' ? t('Continuous') : precise(plan.compound) + t('/year'),
          ] as Pair,
        ]
      : []),
    [t('Deposits'), plan.deposit ? flowAssumption(plan.deposit) : t('No deposits')],
    [t('Withdrawals'), plan.withdrawal ? flowAssumption(plan.withdrawal) : t('No withdrawals')],
    [t('Annual fee'), percentLabel(precise(plan.fee))],
    [
      t('Inflation'),
      plan.inflation === null
        ? t('No inflation adjustment')
        : percentLabel(precise(plan.inflation)),
    ],
    // Goal Planner and Risk Analysis report their own resolved target.
    ...(includeGoal ? [[t('Target balance'), plan.goal ?? t('No target set')] as Pair] : []),
  ]
}

function timelineInputs(settings: TimelineSettings, initial: number, active: number): Pair[] {
  const change = (value: number | 'inflation') =>
    value === 'inflation' ? t('Inflation') : percentLabel(precise(value))
  const inputs: Pair[] = [
    [t('Calculator scenario'), planName(active)],
    [t('Starting balance'), initial],
  ]
  settings.phases.forEach((phase, i) => {
    const label = t('Phase') + ' ' + precise(i + 1)
    const timing = phase.timing === 'begin' ? t('Start of month') : t('End of month')
    inputs.push(
      [label + ' · ' + t('Duration (months)'), phase.months],
      [
        label + ' · APY / ' + t('Annual fee') + ' / ' + t('Inflation'),
        [phase.rate, phase.fee, phase.inflation].map((n) => percentLabel(precise(n))).join(' / '),
      ],
      [label + ' · ' + t('Monthly cash flows'), timing],
      [
        label + ' · ' + t('Contribution'),
        precise(phase.deposit) + ' · ' + t('Annual change') + ' ' + change(phase.depositChange),
      ],
      [
        label + ' · ' + t('Withdrawal'),
        precise(phase.withdrawal) +
          ' · ' +
          t('Annual change') +
          ' ' +
          change(phase.withdrawalChange),
      ],
    )
  })
  // Keep distinct entries at the same month. Combining them would lose input details.
  for (const tx of settings.transactions) {
    const label = tx.kind === 'deposit' ? t('One-time deposit') : t('One-time withdrawal')
    inputs.push([
      t('Month') + ' ' + precise(tx.month) + ' · ' + label + ' · ' + t('End of month'),
      tx.amount,
    ])
  }
  return inputs
}

export function calculatorReport(projection: Projection, currency: Currency, mode: Mode): Report {
  const columns = columnsFor(projection.monthly)
  const periodNumber = new Intl.NumberFormat(localeTag(), { useGrouping: false })
  const data = (interval: Mode) =>
    projection[interval].map((row) => [
      periodLabel(row.month, interval).replace(/\d+/g, (digits) =>
        periodNumber.format(Number(digits)),
      ),
      row.month,
      ...columns.map(({ key }) => row[key] ?? ''),
    ])
  const { final } = projection
  const currencyRow = (label: string, value: number): Pair => [label, money(value, currency)]
  const monthlyRows = data('monthly'),
    annualRows = data('yearly')
  return {
    title: t('Growth projection'),
    summary: [
      currencyRow(t('Final balance'), final.closing),
      currencyRow(t('Net invested'), final.invested),
      currencyRow(t('Net earnings'), final.earnings),
      currencyRow(t('Total fees'), final.totalFees),
      currencyRow(t('Deposits'), final.totalDeposits),
      currencyRow(t('Withdrawals'), final.totalWithdrawals),
      ...(final.real === null ? [] : [currencyRow(t('Purchasing power'), final.real)]),
      ...(final.totalShortfall
        ? [
            currencyRow(
              t('Withdrawal shortfall'),
              thresholdValue(final.totalShortfall, 'up', minorScale(currency)),
            ),
          ]
        : []),
      [t('Annual return after fees'), percentLabel(precise(projection.netApy))],
    ],
    series: columns.flatMap(({ key }, i) => (key === 'closing' || key === 'real' ? [i + 2] : [])),
    columns: [
      t('Period'),
      t('Elapsed months'),
      ...columns.map((c) => c.label + ' (' + currency + ')'),
    ],
    rows: mode === 'monthly' ? monthlyRows : annualRows,
    monthlyRows,
    annualRows,
  }
}

// Stocks and quantiles are observed at each close. Only period activity sums.
// Calculator annual observations come directly from the validated event engine.
function annualData(rows: Rows, tab: Session['tab']): Rows {
  if (rows.length < 2) return rows
  const summed =
    tab === 'timeline'
      ? [3, 4, 5, 6, 7, 8, 11, 12]
      : tab === 'goals'
        ? [1, 2, 3, 4]
        : tab === 'retirement'
          ? [1, 2, 3, 4, 5, 6, 7]
          : []
  const result = [rows[0]]
  for (let first = 1; first < rows.length; first += 12) {
    const periods = rows.slice(first, first + 12)
    const end = [...periods.at(-1)!]
    if (tab === 'timeline') {
      if (periods[0][1] !== end[1])
        end[1] = precise(Number(periods[0][1])) + '–' + precise(Number(end[1]))
      end[2] = periods[0][2]
    }
    for (const k of summed) end[k] = periods.reduce((sum, row) => sum + Number(row[k]), 0)
    result.push(end)
  }
  return result
}

export function prepareReport(report: Report, session: Session, mode: ReportMode): Report {
  const { tab, calculator, models } = session
  const { active, plans } = calculator
  const source = tab === 'risk' ? (models.risk.source ?? 'calculator') : tab
  const inputs =
    source === 'timeline'
      ? timelineInputs(models.timeline, plans[active].initial, active)
      : source === 'calculator' || source === 'goals'
        ? calculatorInputs(plans[active], active, tab === 'calculator')
        : []
  const monthlyRows = report.monthlyRows ?? report.rows
  const rows =
    mode === 'summary'
      ? []
      : mode === 'monthly'
        ? monthlyRows
        : (report.annualRows ?? annualData(monthlyRows, tab))
  return {
    ...report,
    summary:
      tab === 'calculator' &&
      plans[active].inflation !== null &&
      !report.summary.some(([key]) => key === t('Purchasing power'))
        ? [...report.summary, [t('Purchasing power'), t('Outside range')]]
        : report.summary,
    rows,
    monthlyRows,
    assumptions: [
      [
        t('Report detail'),
        mode === 'summary'
          ? t('Summary')
          : mode === 'annual'
            ? t('Annual')
            : t('Detailed monthly report'),
      ],
      [t('Currency'), calculator.currency],
      ...inputs,
      ...(report.assumptions ?? []),
    ],
  }
}
