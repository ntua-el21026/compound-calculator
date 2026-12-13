import '../report.css'
import { TriangleAlert } from 'lucide-react'
import { duration, money, percent, planName, type Currency, type Mode } from '../format'
import type { Projection, Plan } from '../finance'
import { GrowthChart } from './GrowthChart'

interface SummaryProps {
  plan: Plan
  projection: Projection
  currency: Currency
}

function Metrics({
  plan,
  projection: p,
  currency,
  selected,
}: SummaryProps & { selected?: string }) {
  const { final: f } = p
  const fmt = (n: number) => money(n, currency)
  const value = fmt(f.closing)
  const gap = p.goalShortfall
  const gapLabel =
    gap && fmt(gap) === fmt(0) ? '<' + fmt(currency === 'JPY' ? 1 : 0.01) : fmt(gap ?? 0)
  const [whole, cents] = value.split('.')
  const gain = f.earnings > 0 && fmt(f.earnings) !== fmt(0)
  return (
    <>
      <div
        className="summary-strip"
        data-components={!selected && f.earnings >= 0 && f.invested >= 0}
      >
        <div className="total">
          <h1>
            {selected ? selected + ' balance' : 'Projected balance'}{' '}
            <span>in {duration(f.month)}</span>
          </h1>
          <div
            className="headline"
            data-testid="balance"
            aria-live="polite"
            aria-atomic="true"
            style={{ fontSize: `min(var(--headline), ${166 / value.length}cqi)` }}
          >
            {whole}
            {cents && <span>.{cents}</span>}
          </div>
        </div>
        <dl
          className={
            Math.max(fmt(f.invested).length, fmt(f.earnings).length, percent(p.netApy).length) > 14
              ? 'metrics long'
              : 'metrics'
          }
        >
          <div>
            <dt>
              <i className="swatch invested" aria-hidden="true" />
              Net invested
            </dt>
            <dd>{fmt(f.invested)}</dd>
          </div>
          <div>
            <dt>
              <i className="swatch earnings" aria-hidden="true" />
              Net earnings
            </dt>
            <dd className={f.earnings < 0 ? 'negative' : ''}>
              {gain ? '+' : ''}
              {fmt(f.earnings)}
            </dd>
          </div>
          <div>
            <dt title="Effective annual return after any fees">
              {plan.fee ? 'Net APY' : 'Effective APY'}
            </dt>
            <dd>{percent(p.netApy)}</dd>
          </div>
        </dl>
      </div>
      {(f.real !== null || plan.goal !== null) && (
        <div className="outcomes">
          {f.real !== null && (
            <p>
              Purchasing power today <b>{fmt(f.real)}</b>
            </p>
          )}
          {plan.goal !== null && (
            <p>
              {p.goalMonth === null
                ? 'Goal shortfall '
                : p.goalMonth === 0
                  ? 'Goal reached at the start'
                  : 'Goal reached after ' + duration(p.goalMonth)}
              {p.goalMonth === null && <b>{gapLabel}</b>}
              {p.goalMonth !== null && gap !== null && gap > 0 && (
                <> · Ends {gapLabel} below target</>
              )}
            </p>
          )}
        </div>
      )}
      {p.depletionYears !== null && (
        <div role="status" className="warning">
          <TriangleAlert size={18} />
          <div>
            <strong>
              Balance depleted{' '}
              {p.depletionYears === 0
                ? 'at the start'
                : Number.isInteger(12 * p.depletionYears)
                  ? 'after ' + duration(12 * p.depletionYears)
                  : 'in month ' + Math.ceil(p.depletionYears * 12)}
              .
            </strong>{' '}
            Requested {fmt(f.totalRequested)}, paid {fmt(f.totalWithdrawals)}. Withdrawal shortfall{' '}
            {fmt(f.totalShortfall)}.
          </div>
        </div>
      )}
    </>
  )
}

interface ResultsProps {
  projections: Projection[]
  plan: Plan
  active: number
  currency: Currency
  mode: Mode
  onMode: (mode: Mode) => void
}
export function Results({ projections, plan, active, currency, mode, onMode }: ResultsProps) {
  const p = projections[active]
  return (
    <section className="results" aria-label="Projection">
      <p className="print-assumptions">
        Initial investment {money(plan.initial, currency)} · {plan.rate}%{' '}
        {plan.convention === 'apr'
          ? 'APR · ' +
            (plan.compound === 'continuous' ? 'Continuous' : plan.compound + ' periods per year')
          : plan.convention === 'apy'
            ? 'APY'
            : 'effective monthly return'}{' '}
        · Annual fee {plan.fee}%{' '}
        {plan.inflation !== null ? '· Inflation ' + plan.inflation + '%' : ''}{' '}
        {plan.goal !== null ? '· Goal ' + money(plan.goal, currency) : ''}
        {(['deposit', 'withdrawal'] as const).map((kind) => {
          const flow = plan[kind]
          return (
            flow && (
              <span key={kind}>
                <br />
                {kind === 'deposit' ? 'Deposits' : 'Withdrawals'} {money(flow.amount, currency)} ×{' '}
                {flow.frequency} per year, {flow.timing === 'begin' ? 'beginning' : 'end'} of
                period, annual change{' '}
                {flow.adjustment === 'fixed' ? money(flow.change, currency) : flow.change + '%'}
              </span>
            )
          )
        })}
      </p>
      <Metrics
        plan={plan}
        projection={p}
        currency={currency}
        selected={projections.length > 1 ? planName(active) : undefined}
      />
      <GrowthChart
        goal={plan.goal}
        projections={projections}
        active={active}
        currency={currency}
        mode={mode}
        onMode={onMode}
      />
    </section>
  )
}

export function Composition({ plan, projection: p, currency }: SummaryProps) {
  const f = p.final
  const pieces = f.totalWithdrawals
    ? ([
        ['Net invested', f.invested],
        ['Net earnings', f.earnings],
      ] as const)
    : ([
        ['Initial investment', plan.initial],
        ['Deposits', f.totalDeposits],
        ['Net earnings', f.earnings],
      ] as const)
  const valid = f.closing > 0 && pieces.every(([, value]) => value >= 0)
  const fmt = (n: number) => money(n, currency)
  const doubling =
    p.doublingYears === null
      ? '—'
      : p.doublingYears < 0.01
        ? '< 0.01 years'
        : p.doublingYears.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' years'
  return (
    <section className="composition" aria-label="Portfolio composition">
      <h2>{valid ? 'Portfolio composition' : 'Balance reconciliation'}</h2>
      {valid && (
        <>
          <div className="bar" aria-hidden="true">
            {pieces.map(([label, amount]) => (
              <span key={label} style={{ width: (amount / f.closing) * 100 + '%' }} />
            ))}
          </div>
          <dl className="parts">
            {pieces.map(([label, amount]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  {fmt(amount)}{' '}
                  <span>
                    (
                    {amount > 0 && amount / f.closing < 0.00005
                      ? '<0.01%'
                      : percent((amount / f.closing) * 100)}
                    )
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
      <dl className="reconcile">
        {(!valid || !!f.totalWithdrawals) && (
          <>
            <div>
              <dt>Initial investment</dt>
              <dd>{fmt(plan.initial)}</dd>
            </div>
            <div>
              <dt>Deposits</dt>
              <dd>{fmt(f.totalDeposits)}</dd>
            </div>
          </>
        )}
        <div>
          <dt>Withdrawals paid</dt>
          <dd>{fmt(f.totalWithdrawals)}</dd>
        </div>
        <div>
          <dt>Gross earnings</dt>
          <dd>{fmt(f.totalGross)}</dd>
        </div>
        <div>
          <dt>Management fees</dt>
          <dd>{fmt(f.totalFees)}</dd>
        </div>
        {!!plan.fee && (
          <div>
            <dt>Gross APY</dt>
            <dd>{percent(p.apy)}</dd>
          </div>
        )}
        {p.doublingYears !== null && (
          <div>
            <dt>Time to double after fees</dt>
            <dd>{doubling}</dd>
          </div>
        )}
      </dl>
    </section>
  )
}

export function Comparison({
  plans,
  projections,
  currency,
}: {
  plans: Plan[]
  projections: Projection[]
  currency: Currency
}) {
  return (
    <section className="comparison">
      <h2>Plan comparison</h2>
      <div className="compare-grid">
        {projections.map((p, i) => (
          <div key={i}>
            <h3 style={{ color: `var(--plan-${i})` }}>{planName(i)}</h3>
            <dl>
              {[
                ['Final balance', money(p.final.closing, currency)],
                ['Duration', duration(p.final.month)],
                ['Net annual return', percent(p.netApy)],
                ['Net invested', money(p.final.invested, currency)],
                ['Net earnings', money(p.final.earnings, currency)],
                ...(plans[i].inflation === null
                  ? []
                  : [['Purchasing power', money(p.final.real!, currency)]]),
                ...(p.final.totalShortfall
                  ? [['Withdrawal shortfall', money(p.final.totalShortfall, currency)]]
                  : []),
              ].map(([label, v]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </section>
  )
}
