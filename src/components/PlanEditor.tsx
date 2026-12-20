import { t } from '../locale'
import { useState } from 'react'
import { ArrowDownUp, Layers, RotateCcw, ChevronDown, Plus, SlidersHorizontal } from 'lucide-react'
import { type Plan, type Flow, defaultPlan } from '../finance'
import { symbol, type Currency } from '../format'
import { Hint, Numeric, Select, Slider } from './Controls'
import '../editor.css'

const frequencies: Record<number, import('../locale').Message> = {
  365: 'Daily',
  52: 'Weekly',
  26: 'Biweekly',
  12: 'Monthly',
  4: 'Quarterly',
  2: 'Semiannually',
  1: 'Annually',
}
const frequencyLabel = (n: number) => t(frequencies[n])
const periods = () =>
  Object.entries(frequencies)
    .reverse()
    .map(([n]) => (
      <option key={n} value={n}>
        {frequencyLabel(+n)}
      </option>
    ))
type Errors = Record<string, string>
interface Props {
  balance: string
  plan: Plan
  currency: Currency
  errors: Errors
  onChange: (p: Plan) => void
  onReset: () => void
}
type Kind = 'deposit' | 'withdrawal'
interface FlowProps {
  kind: Kind
  flow: Flow
  errors: Errors
  unit: string
  update: (v: Flow) => void
}

function Payment({ kind, flow, errors, unit, update }: FlowProps) {
  return (
    <>
      <Numeric
        prefix={unit}
        id={kind}
        value={flow.amount}
        label={kind === 'deposit' ? t('Deposit amount') : t('Withdrawal amount')}
        error={errors[kind + '.amount']}
        onChange={(amount) => update({ ...flow, amount })}
      />
      <Select
        label={kind === 'deposit' ? t('Deposit frequency') : t('Withdrawal frequency')}
        caption={frequencyLabel(flow.frequency)}
        short={flow.frequency === 2 ? t('6 mo') : undefined}
        value={flow.frequency}
        onChange={(n) => update({ ...flow, frequency: Number(n) })}
      >
        {periods()}
      </Select>
    </>
  )
}
function Schedule(props: FlowProps & { secondary: boolean }) {
  const { kind, flow, errors, unit, update, secondary } = props
  return (
    <div className="schedule">
      {secondary && (
        <div>
          <label htmlFor={kind}>
            {kind === 'deposit' ? t('Deposit amount') : t('Withdrawal amount')}
          </label>
          <div className="pair">
            <Payment {...props} />
          </div>
        </div>
      )}
      <div>
        <label htmlFor={kind + '-timing'}>
          {kind === 'deposit' ? t('Deposit timing') : t('Withdrawal timing')}
        </label>
        <Select
          id={kind + '-timing'}
          label={kind === 'deposit' ? t('Deposit timing') : t('Withdrawal timing')}
          value={flow.timing}
          onChange={(timing) => update({ ...flow, timing: timing as Flow['timing'] })}
        >
          <option value="begin">{t('Beginning of period')}</option>
          <option value="end">{t('End of period')}</option>
        </Select>
      </div>
      <div>
        <label htmlFor={kind + '-change'}>
          {kind === 'deposit' ? t('Annual deposit change') : t('Annual withdrawal change')}
        </label>
        <div className="pair">
          <Numeric
            signed
            id={kind + '-change'}
            label={kind === 'deposit' ? t('Annual deposit change') : t('Annual withdrawal change')}
            value={flow.change}
            suffix={flow.adjustment === 'percent' ? '%' : unit}
            error={errors[kind + '.change']}
            onChange={(change) => update({ ...flow, change })}
          />
          <Select
            label={kind === 'deposit' ? t('Deposit change type') : t('Withdrawal change type')}
            value={flow.adjustment}
            onChange={(adjustment) =>
              update({ ...flow, adjustment: adjustment as Flow['adjustment'] })
            }
          >
            <option value="percent">{t('Percent')}</option>
            <option value="fixed">{t('Fixed')}</option>
          </Select>
        </div>
      </div>
    </div>
  )
}

export function PlanEditor({ balance, plan: p, currency, errors, onChange, onReset }: Props) {
  const set = (v: Partial<Plan>) => onChange({ ...p, ...v })
  const unit = symbol(currency)
  const [custom, setCustom] = useState<boolean>(
    p.compound !== 'continuous' && !frequencies[p.compound],
  )
  const [expanded, setExpanded] = useState(false)
  const [advanced, setAdvanced] = useState(false)
  const flowType = p.deposit
    ? p.withdrawal
      ? 'both'
      : 'deposit'
    : p.withdrawal
      ? 'withdrawal'
      : 'none'
  const showFlows =
    expanded ||
    !!errors['deposit.change'] ||
    !!errors['withdrawal.change'] ||
    !!(p.deposit && errors['withdrawal.amount'])
  const showAdvanced = advanced || !!errors.fee || !!errors.inflation || !!errors.goal
  function selectFlows(choice: string) {
    set({
      deposit:
        choice === 'both' || choice === 'deposit' ? (p.deposit ?? defaultPlan.deposit) : null,
      withdrawal:
        choice === 'both' || choice === 'withdrawal'
          ? (p.withdrawal ?? { ...defaultPlan.deposit!, amount: 250 })
          : null,
    })
  }
  const kind: Kind = p.deposit ? 'deposit' : 'withdrawal'
  const primary = p[kind]
  const paymentProps = (kind: Kind, flow: Flow) => ({
    kind,
    flow,
    unit,
    errors,
    update: (value: Flow) => set({ [kind]: value }),
  })
  const adjusted = (f: Flow | null) => f && (f.change !== 0 || f.timing === 'begin')
  const unusual = !!(p.withdrawal || adjusted(p.deposit) || !p.deposit)
  const hasAdvanced = !!(p.fee || p.inflation !== null || p.goal !== null)
  return (
    <section className="editor" id="plan" aria-label={t('Investment plan')} tabIndex={-1}>
      <div className="edit-balance" aria-hidden="true">
        <span>{t('Projected balance')}</span>
        <strong>{balance}</strong>
      </div>
      <div className="editor-title">
        <h2>{t('Investment plan')}</h2>
        <button className="reset" onClick={onReset}>
          <RotateCcw size={15} aria-hidden="true" />
          {t('Reset')}
        </button>
      </div>
      <div className="inputs">
        <div className="knob">
          <label htmlFor="initial">{t('Initial investment')}</label>
          <div className="dial">
            <Numeric
              id="initial"
              label={t('Initial investment')}
              prefix={unit}
              value={p.initial}
              onChange={(initial) => set({ initial })}
              error={errors.initial}
            />
          </div>
          <Slider
            min={0}
            max={Math.max(50000, Math.ceil(p.initial / 50000) * 50000 || 0)}
            step={100}
            label={t('Adjust initial investment')}
            value={p.initial}
            onChange={(initial) => set({ initial })}
          />
        </div>
        <div className="knob">
          {primary ? (
            <>
              <label htmlFor={kind}>
                {p.deposit ? (p.withdrawal ? t('Deposits') : t('Contributions')) : t('Withdrawals')}
              </label>
              <div className="dial with-select">
                <Payment key={kind} {...paymentProps(kind, primary)} />
              </div>
              <Slider
                label={
                  kind === 'deposit' ? t('Adjust deposit amount') : t('Adjust withdrawal amount')
                }
                min={0}
                max={Math.max(2000, Math.ceil(primary.amount / 2000) * 2000 || 0)}
                step={10}
                value={primary.amount}
                onChange={(amount) => set({ [kind]: { ...primary, amount } })}
              />
            </>
          ) : (
            <>
              <span>{t('Cash flows')}</span>
              <button
                className="enable"
                onClick={() => {
                  selectFlows('deposit')
                  setExpanded(true)
                }}
              >
                <Plus size={18} />
                {t('Add deposits')}
              </button>
            </>
          )}
        </div>
        <div className="knob">
          <div className="label-line">
            <label htmlFor="rate">{t('Interest rate')}</label>
            <Hint label={t('About interest rates')}>
              {t(
                'APR is a nominal annual rate. Compounding changes its annual yield. APY already includes compounding. A monthly return compounds 12 times a year.',
              )}
            </Hint>
          </div>
          <div className="dial with-select">
            <Numeric
              signed
              id="rate"
              label={t('Interest rate')}
              value={p.rate}
              suffix="%"
              error={errors.rate}
              onChange={(rate) => set({ rate })}
            />
            <Select
              label={t('Rate convention')}
              caption={
                p.convention === 'monthly'
                  ? t('Monthly')
                  : t('Annual') + ' ' + p.convention.toUpperCase()
              }
              short={p.convention === 'monthly' ? t('Monthly') : p.convention.toUpperCase()}
              value={p.convention}
              onChange={(s) => set({ convention: s as Plan['convention'] })}
            >
              <option value="apr">{t('Annual APR')}</option>
              <option value="apy">{t('Annual APY')}</option>
              <option value="monthly">{t('Monthly')}</option>
            </Select>
          </div>
          <Slider
            min={Math.max(-1000, Math.min(-5, Math.floor(p.rate) || 0))}
            max={Math.min(1000, Math.max(25, Math.ceil(p.rate) || 0))}
            step={0.1}
            label={t('Adjust interest rate')}
            value={p.rate}
            onChange={(rate) => set({ rate })}
          />
        </div>
        <div className="knob">
          <label htmlFor="years">{t('Duration')}</label>
          <div className="dial horizon">
            <Numeric
              integer
              id="years"
              label={t('Years')}
              value={p.years}
              suffix={t('y')}
              error={errors.years}
              onChange={(years) => set({ years })}
            />
            <Numeric
              integer
              id="months"
              label={t('Months')}
              value={p.months}
              suffix={t('m')}
              error={errors.months}
              onChange={(months) => set({ months })}
            />
          </div>
          <Slider
            min={0}
            max={100}
            label={t('Adjust years')}
            value={p.years}
            onChange={(years) => set({ years })}
          />
        </div>
      </div>
      <div className="settings">
        <div className="compound">
          <Layers size={19} aria-hidden="true" />
          <label htmlFor="compound">{t('Compounding')}</label>
          <Select
            id="compound"
            label={t('Compounding')}
            caption={
              custom
                ? t('Custom')
                : p.compound === 'continuous'
                  ? t('Continuous')
                  : frequencyLabel(p.compound)
            }
            short={!custom && p.compound === 2 ? t('6 mo') : undefined}
            value={custom ? 'custom' : p.compound}
            onChange={(s) => {
              setCustom(s === 'custom')
              set({ compound: s === 'custom' ? 6 : s === 'continuous' ? 'continuous' : Number(s) })
            }}
          >
            {periods()}
            <option value="continuous">{t('Continuous')}</option>
            <option value="custom">{t('Custom')}</option>
          </Select>
        </div>
        {(custom || p.convention !== 'apr') && (
          <div className="custom">
            {custom && (
              <>
                <label htmlFor="custom">{t('Periods per year')}</label>
                <Numeric
                  id="custom"
                  label={t('Periods per year')}
                  integer
                  value={Number(p.compound)}
                  error={errors.compound}
                  onChange={(compound) => set({ compound })}
                />
              </>
            )}
            {p.convention !== 'apr' && (
              <p className="note">
                {t(
                  'The effective return is fixed. Changing compounding leaves the projection unchanged.',
                )}
              </p>
            )}
          </div>
        )}
        <button
          aria-expanded={showFlows}
          aria-controls={showFlows ? 'cash-flow-settings' : undefined}
          className={unusual ? 'configured' : ''}
          onClick={() => setExpanded(!showFlows)}
        >
          <ArrowDownUp size={19} aria-hidden="true" />
          {t('Cash flows')} <ChevronDown size={17} aria-hidden="true" />
        </button>
        {showFlows && (
          <div id="cash-flow-settings" className="expand cash">
            <div className="flow-select">
              <label htmlFor="flow">{t('Flow type')}</label>
              <Select id="flow" label={t('Flow type')} value={flowType} onChange={selectFlows}>
                <option value="none">{t('No cash flows')}</option>
                <option value="deposit">{t('Deposits')}</option>
                <option value="withdrawal">{t('Withdrawals')}</option>
                <option value="both">{t('Both')}</option>
              </Select>
            </div>
            {(['deposit', 'withdrawal'] as const).map(
              (k) => p[k] && <Schedule key={k} {...paymentProps(k, p[k])} secondary={kind !== k} />,
            )}
            {primary && (
              <p className="note">
                {t(
                  'Use negative changes for decreases. Adjustments apply to periods starting on or after each anniversary.',
                )}
              </p>
            )}
          </div>
        )}
        <button
          aria-expanded={showAdvanced}
          aria-controls={showAdvanced ? 'advanced-settings' : undefined}
          aria-label={t('Advanced settings')}
          className={hasAdvanced ? 'configured' : ''}
          onClick={() => setAdvanced(!showAdvanced)}
        >
          <SlidersHorizontal size={19} aria-hidden="true" />
          {t('Advanced settings')} <ChevronDown size={17} aria-hidden="true" />
        </button>
        {showAdvanced && (
          <div id="advanced-settings" className="expand advanced">
            <div>
              <div className="label-line">
                <label htmlFor="fee">{t('Annual management fee')}</label>
                <Hint label={t('About fees')}>
                  {t(
                    'A 1% fee multiplies the annual growth factor by 0.99. We apply the equivalent reduction between each pair of cash flows.',
                  )}
                </Hint>
              </div>
              <Numeric
                id="fee"
                label={t('Management fee')}
                suffix="%"
                value={p.fee}
                error={errors.fee}
                onChange={(fee) => set({ fee })}
              />
            </div>
            <div>
              <label className="check">
                <input
                  type="checkbox"
                  checked={p.inflation !== null}
                  onChange={(e) => set({ inflation: e.target.checked ? 2 : null })}
                />
                {t('Adjust for inflation')}
              </label>
              {p.inflation !== null ? (
                <Numeric
                  signed
                  id="inflation"
                  label={t('Annual inflation')}
                  value={p.inflation}
                  suffix="%"
                  error={errors.inflation}
                  onChange={(inflation) => set({ inflation })}
                />
              ) : (
                <p className="note">{t("Show purchasing power in today's money.")}</p>
              )}
            </div>
            <div>
              <label className="check">
                <input
                  type="checkbox"
                  checked={p.goal !== null}
                  onChange={(e) => set({ goal: e.target.checked ? 500000 : null })}
                />
                {t('Set a goal')}
              </label>
              {p.goal !== null ? (
                <Numeric
                  id="goal"
                  label={t('Target value')}
                  value={p.goal}
                  prefix={unit}
                  error={errors.goal}
                  onChange={(goal) => set({ goal })}
                />
              ) : (
                <p className="note">{t('Find the first month you reach a target.')}</p>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
