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

// Individual radial strokes avoid a browser-dependent seam at half a circle.
const divisions = Array.from({ length: 50 }, (_, i) => {
  const angle = (i * Math.PI) / 25
  const x = Math.cos(angle),
    y = Math.sin(angle)
  return `M${60 + 45 * x} ${60 + 45 * y}l${14 * x} ${14 * y}`
}).join('')

// A share of the final balance is only meaningful with nonnegative components.
function EarningsShare({ final }: Pick<Projection, 'final'>) {
  const { closing, earnings, invested } = final
  if (closing <= 0 || earnings < 0 || invested < 0) return null
  const share = (earnings / closing) * 100
  const display =
    share > 0 && share < 0.05 ? '<0.1' : share < 100 && share >= 99.95 ? '>99.9' : share.toFixed(1)
  return (
    <div
      className="earnings-share"
      role="img"
      aria-label={display + '% of the projected balance comes from net earnings'}
    >
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <g transform="rotate(-90 60 60)" fill="none">
          <circle cx="60" cy="60" r="52" stroke="var(--bar-mid)" strokeWidth="13" />
          <circle
            cx="60"
            cy="60"
            r="52"
            stroke="var(--plan-0)"
            strokeWidth="13"
            pathLength="100"
            strokeDasharray={share + ' 100'}
          />
          <path d={divisions} stroke="var(--surface)" opacity=".8" strokeWidth="1.25" />
        </g>
      </svg>
      <span>{display}%</span>
      <small>earnings</small>
    </div>
  )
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
  const metrics = [
    { label: 'Net invested', value: fmt(f.invested), swatch: 'invested' },
    {
      label: 'Net earnings',
      value: (gain ? '+' : '') + fmt(f.earnings),
      swatch: 'earnings',
      negative: f.earnings < 0,
    },
    {
      label: plan.fee ? 'Net APY' : 'Effective APY',
      value: percent(p.netApy),
      title: 'Effective annual return after any fees',
    },
  ]
  return (
    <>
      <div className="summary-strip">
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
            style={{ fontSize: `min(var(--headline), ${160 / value.length}cqi)` }}
          >
            {whole}
            {cents && <span>.{cents}</span>}
          </div>
        </div>
        <EarningsShare final={f} />
        <dl className={metrics.some((item) => item.value.length > 15) ? 'metrics long' : 'metrics'}>
          {metrics.map(({ label, value, swatch, title, negative }) => (
            <div key={label}>
              <dt title={title}>
                {swatch && <i className={'swatch ' + swatch} aria-hidden="true" />}
                {label}
              </dt>
              <dd
                className={negative ? 'negative' : undefined}
                style={{ fontSize: `min(var(--metric), ${160 / value.length}cqi)` }}
              >
                {value}
              </dd>
            </div>
          ))}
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
