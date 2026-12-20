import { t } from '../locale'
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
  const raw =
    share > 0 && share < 0.05 ? '<0.1' : share < 100 && share >= 99.95 ? '>99.9' : share.toFixed(1)
  const display = raw.replace('.', t('.', ','))
  return (
    <div
      className="earnings-share"
      role="img"
      aria-label={
        display +
        t(
          '% of the projected balance comes from net earnings',
          '% του υπολοίπου προέρχεται από κέρδη',
        )
      }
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
      <small>{t('earnings', 'κέρδη')}</small>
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
  const [whole, cents] = value.split(t('.', ','))
  const gain = f.earnings > 0 && fmt(f.earnings) !== fmt(0)
  const metrics = [
    { label: t('Net invested', 'Καθαρό κεφάλαιο'), value: fmt(f.invested), swatch: 'invested' },
    {
      label: t('Net earnings', 'Καθαρά κέρδη'),
      value: (gain ? '+' : '') + fmt(f.earnings),
      swatch: 'earnings',
      negative: f.earnings < 0,
    },
    {
      label: plan.fee ? t('Net APY', 'Καθαρό APY') : t('Effective APY', 'Ετήσιο APY'),
      value: percent(p.netApy),
      title: t('Effective annual return after any fees', 'Ετήσια απόδοση μετά τις χρεώσεις'),
    },
  ]
  return (
    <>
      <div className="summary-strip">
        <div className="total">
          <h1>
            {selected
              ? t(selected + ' balance', 'Υπόλοιπο · ' + selected)
              : t('Projected balance', 'Προβλεπόμενο υπόλοιπο')}{' '}
            <span>
              {t('in', 'σε')} {duration(f.month)}
            </span>
          </h1>
          <div
            className="headline"
            data-testid="balance"
            aria-live="polite"
            aria-atomic="true"
            style={{ fontSize: `min(var(--headline), ${160 / value.length}cqi)` }}
          >
            {whole}
            {cents && (
              <span>
                {t('.', ',')}
                {cents}
              </span>
            )}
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
              {t('Purchasing power today', 'Σημερινή αγοραστική δύναμη')} <b>{fmt(f.real)}</b>
            </p>
          )}
          {plan.goal !== null && (
            <p>
              {p.goalMonth === null
                ? t('Goal shortfall ', 'Έλλειμμα στόχου ')
                : p.goalMonth === 0
                  ? t('Goal reached at the start', 'Ο στόχος καλύπτεται εξαρχής')
                  : t('Goal reached after ', 'Επίτευξη στόχου μετά από ') + duration(p.goalMonth)}
              {p.goalMonth === null && <b>{gapLabel}</b>}
              {p.goalMonth !== null && gap !== null && gap > 0 && (
                <>
                  {' '}
                  {t('· Ends', '· Τελική υστέρηση')} {gapLabel} {t('below target', 'από τον στόχο')}
                </>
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
              {t('Balance depleted', 'Εξάντληση υπολοίπου')}{' '}
              {p.depletionYears === 0
                ? t('at the start', 'στην αρχή')
                : Number.isInteger(12 * p.depletionYears)
                  ? t('after ', 'μετά από ') + duration(12 * p.depletionYears)
                  : t('in month ', 'τον μήνα ') + Math.ceil(p.depletionYears * 12)}
              .
            </strong>{' '}
            {t('Requested', 'Ζητήθηκαν')} {fmt(f.totalRequested)}
            {t(', paid', ', καταβλήθηκαν')} {fmt(f.totalWithdrawals)}
            {t('. Withdrawal shortfall', '. Έλλειμμα αναλήψεων')} {fmt(f.totalShortfall)}.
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
    <section className="results" aria-label={t('Projection', 'Προβολή')}>
      <p className="print-assumptions">
        {t('Initial investment', 'Αρχικό κεφάλαιο')} {money(plan.initial, currency)} · {plan.rate}%{' '}
        {plan.convention === 'apr'
          ? 'APR · ' +
            (plan.compound === 'continuous'
              ? t('Continuous', 'Συνεχής')
              : plan.compound + t(' periods per year', ' περίοδοι ανά έτος'))
          : plan.convention === 'apy'
            ? 'APY'
            : t('effective monthly return', 'μηνιαία απόδοση')}{' '}
        {t('· Annual fee', '· Ετήσια χρέωση')} {plan.fee}%{' '}
        {plan.inflation !== null ? t('· Inflation ', '· Πληθωρισμός ') + plan.inflation + '%' : ''}{' '}
        {plan.goal !== null ? t('· Goal ', '· Στόχος ') + money(plan.goal, currency) : ''}
        {(['deposit', 'withdrawal'] as const).map((kind) => {
          const flow = plan[kind]
          return (
            flow && (
              <span key={kind}>
                <br />
                {kind === 'deposit'
                  ? t('Deposits', 'Καταθέσεις')
                  : t('Withdrawals', 'Αναλήψεις')}{' '}
                {money(flow.amount, currency)} × {flow.frequency} {t('per year,', 'ανά έτος,')}{' '}
                {flow.timing === 'begin' ? t('beginning', 'αρχή') : t('end', 'τέλος')}{' '}
                {t('of period, annual change', 'περιόδου, ετήσια μεταβολή')}{' '}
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
        [t('Net invested', 'Καθαρό κεφάλαιο'), f.invested],
        [t('Net earnings', 'Καθαρά κέρδη'), f.earnings],
      ] as const)
    : ([
        [t('Initial investment', 'Αρχικό κεφάλαιο'), plan.initial],
        [t('Deposits', 'Καταθέσεις'), f.totalDeposits],
        [t('Net earnings', 'Καθαρά κέρδη'), f.earnings],
      ] as const)
  const valid = f.closing > 0 && pieces.every(([, value]) => value >= 0)
  const fmt = (n: number) => money(n, currency)
  const doubling =
    p.doublingYears === null
      ? '—'
      : p.doublingYears < 0.01
        ? t('< 0.01 years', '< 0,01 έτη')
        : p.doublingYears.toLocaleString(t('en-US', 'el-GR'), { maximumFractionDigits: 2 }) +
          t(' years', ' έτη')
  return (
    <section
      className="composition"
      aria-label={t('Portfolio composition', 'Σύνθεση χαρτοφυλακίου')}
    >
      <h2>
        {valid
          ? t('Portfolio composition', 'Σύνθεση χαρτοφυλακίου')
          : t('Balance reconciliation', 'Ανάλυση υπολοίπου')}
      </h2>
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
              <dt>{t('Initial investment', 'Αρχικό κεφάλαιο')}</dt>
              <dd>{fmt(plan.initial)}</dd>
            </div>
            <div>
              <dt>{t('Deposits', 'Καταθέσεις')}</dt>
              <dd>{fmt(f.totalDeposits)}</dd>
            </div>
          </>
        )}
        <div>
          <dt>{t('Withdrawals paid', 'Αναλήψεις που καλύφθηκαν')}</dt>
          <dd>{fmt(f.totalWithdrawals)}</dd>
        </div>
        <div>
          <dt>{t('Gross earnings', 'Μικτά κέρδη')}</dt>
          <dd>{fmt(f.totalGross)}</dd>
        </div>
        <div>
          <dt>{t('Management fees', 'Χρεώσεις διαχείρισης')}</dt>
          <dd>{fmt(f.totalFees)}</dd>
        </div>
        {!!plan.fee && (
          <div>
            <dt>{t('Gross APY', 'Μικτό APY')}</dt>
            <dd>{percent(p.apy)}</dd>
          </div>
        )}
        {p.doublingYears !== null && (
          <div>
            <dt>{t('Time to double after fees', 'Χρόνος διπλασιασμού μετά τις χρεώσεις')}</dt>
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
      <h2>{t('Plan comparison', 'Σύγκριση πλάνων')}</h2>
      <div className="compare-grid">
        {projections.map((p, i) => (
          <div key={i}>
            <h3 style={{ color: `var(--plan-${i})` }}>{planName(i)}</h3>
            <dl>
              {[
                [t('Final balance', 'Τελικό υπόλοιπο'), money(p.final.closing, currency)],
                [t('Duration', 'Διάρκεια'), duration(p.final.month)],
                [t('Net annual return', 'Καθαρή ετήσια απόδοση'), percent(p.netApy)],
                [t('Net invested', 'Καθαρό κεφάλαιο'), money(p.final.invested, currency)],
                [t('Net earnings', 'Καθαρά κέρδη'), money(p.final.earnings, currency)],
                ...(plans[i].inflation === null
                  ? []
                  : [[t('Purchasing power', 'Αγοραστική δύναμη'), money(p.final.real!, currency)]]),
                ...(p.final.totalShortfall
                  ? [
                      [
                        t('Withdrawal shortfall', 'Έλλειμμα αναλήψεων'),
                        money(p.final.totalShortfall, currency),
                      ],
                    ]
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
