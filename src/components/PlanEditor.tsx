import { useState } from 'react'
import { ArrowDownUp, Layers, RotateCcw, ChevronDown, Plus, SlidersHorizontal } from 'lucide-react'
import { type Plan, type Flow, defaultPlan } from '../finance'
import { symbol, type Currency } from '../format'
import { Hint, Numeric, Select, Slider } from './Controls'
import '../editor.css'

const frequencies: Record<number, string> = {
  365: 'Daily',
  52: 'Weekly',
  26: 'Biweekly',
  12: 'Monthly',
  4: 'Quarterly',
  2: 'Semiannually',
  1: 'Annually',
}
const periods = Object.entries(frequencies)
  .reverse()
  .map(([n, name]) => (
    <option key={n} value={n}>
      {name}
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
  const name = kind === 'deposit' ? 'Deposit' : 'Withdrawal'
  return (
    <>
      <Numeric
        prefix={unit}
        id={kind}
        value={flow.amount}
        label={name + ' amount'}
        error={errors[kind + '.amount']}
        onChange={(amount) => update({ ...flow, amount })}
      />
      <Select
        label={name + ' frequency'}
        caption={frequencies[flow.frequency]}
        short={flow.frequency === 2 ? '6 mo' : undefined}
        value={flow.frequency}
        onChange={(n) => update({ ...flow, frequency: Number(n) })}
      >
        {periods}
      </Select>
    </>
  )
}
function Schedule(props: FlowProps & { secondary: boolean }) {
  const { kind, flow, errors, unit, update, secondary } = props
  const name = kind === 'deposit' ? 'Deposit' : 'Withdrawal'
  return (
    <div className="schedule">
      {secondary && (
        <div>
          <label htmlFor={kind}>{name} amount</label>
          <div className="pair">
            <Payment {...props} />
          </div>
        </div>
      )}
      <div>
        <label htmlFor={kind + '-timing'}>{name} timing</label>
        <Select
          id={kind + '-timing'}
          label={name + ' timing'}
          value={flow.timing}
          onChange={(timing) => update({ ...flow, timing: timing as Flow['timing'] })}
        >
          <option value="begin">Beginning of period</option>
          <option value="end">End of period</option>
        </Select>
      </div>
      <div>
        <label htmlFor={kind + '-change'}>Annual {kind} change</label>
        <div className="pair">
          <Numeric
            signed
            id={kind + '-change'}
            label={'Annual ' + kind + ' change'}
            value={flow.change}
            suffix={flow.adjustment === 'percent' ? '%' : unit}
            error={errors[kind + '.change']}
            onChange={(change) => update({ ...flow, change })}
          />
          <Select
            label={name + ' change type'}
            value={flow.adjustment}
            onChange={(adjustment) =>
              update({ ...flow, adjustment: adjustment as Flow['adjustment'] })
            }
          >
            <option value="percent">Percent</option>
            <option value="fixed">Fixed</option>
          </Select>
        </div>
      </div>
    </div>
  )
}

export function PlanEditor({ balance, plan: p, currency, errors, onChange, onReset }: Props) {
  const set = (v: Partial<Plan>) => onChange({ ...p, ...v })
  const unit = symbol(currency)
  const [custom, setCustom] = useState(p.compound !== 'continuous' && !frequencies[p.compound])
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
    <section className="editor" id="plan" aria-label="Investment plan" tabIndex={-1}>
      <div className="edit-balance" aria-hidden="true">
        <span>Projected balance</span>
        <strong>{balance}</strong>
      </div>
      <div className="editor-title">
        <h2>Investment plan</h2>
        <button className="reset" onClick={onReset}>
          <RotateCcw size={15} aria-hidden="true" />
          Reset
        </button>
      </div>
      <div className="inputs">
        <div className="knob">
          <label htmlFor="initial">Initial investment</label>
          <div className="dial">
            <Numeric
              id="initial"
              label="Initial investment"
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
            label="Adjust initial investment"
            value={p.initial}
            onChange={(initial) => set({ initial })}
          />
        </div>
        <div className="knob">
          {primary ? (
            <>
              <label htmlFor={kind}>
                {p.deposit ? (p.withdrawal ? 'Deposits' : 'Contributions') : 'Withdrawals'}
              </label>
              <div className="dial with-select">
                <Payment key={kind} {...paymentProps(kind, primary)} />
              </div>
              <Slider
                label={'Adjust ' + kind + ' amount'}
                min={0}
                max={Math.max(2000, Math.ceil(primary.amount / 2000) * 2000 || 0)}
                step={10}
                value={primary.amount}
                onChange={(amount) => set({ [kind]: { ...primary, amount } })}
              />
            </>
          ) : (
            <>
              <span>Cash flows</span>
              <button
                className="enable"
                onClick={() => {
                  selectFlows('deposit')
                  setExpanded(true)
                }}
              >
                <Plus size={18} />
                Add deposits
              </button>
            </>
          )}
        </div>
        <div className="knob">
          <div className="label-line">
            <label htmlFor="rate">Interest rate</label>
            <Hint label="About interest rates">
              APR is a nominal annual rate. Compounding changes its annual yield. APY already
              includes compounding. A monthly return compounds 12 times a year.
            </Hint>
          </div>
          <div className="dial with-select">
            <Numeric
              signed
              id="rate"
              label="Interest rate"
              value={p.rate}
              suffix="%"
              error={errors.rate}
              onChange={(rate) => set({ rate })}
            />
            <Select
              label="Rate convention"
              caption={
                p.convention === 'monthly' ? 'Monthly' : 'Annual ' + p.convention.toUpperCase()
              }
              short={p.convention === 'monthly' ? 'Monthly' : p.convention.toUpperCase()}
              value={p.convention}
              onChange={(s) => set({ convention: s as Plan['convention'] })}
            >
              <option value="apr">Annual APR</option>
              <option value="apy">Annual APY</option>
              <option value="monthly">Monthly</option>
            </Select>
          </div>
          <Slider
            min={Math.max(-1000, Math.min(-5, Math.floor(p.rate) || 0))}
            max={Math.min(1000, Math.max(25, Math.ceil(p.rate) || 0))}
            step={0.1}
            label="Adjust interest rate"
            value={p.rate}
            onChange={(rate) => set({ rate })}
          />
        </div>
        <div className="knob">
          <label htmlFor="years">Duration</label>
          <div className="dial horizon">
            <Numeric
              integer
              id="years"
              label="Years"
              value={p.years}
              suffix="y"
              error={errors.years}
              onChange={(years) => set({ years })}
            />
            <Numeric
              integer
              id="months"
              label="Months"
              value={p.months}
              suffix="m"
              error={errors.months}
              onChange={(months) => set({ months })}
            />
          </div>
          <Slider
            min={0}
            max={100}
            label="Adjust years"
            value={p.years}
            onChange={(years) => set({ years })}
          />
        </div>
      </div>
      <div className="settings">
        <div className="compound">
          <Layers size={19} aria-hidden="true" />
          <label htmlFor="compound">Compounding</label>
          <Select
            id="compound"
            label="Compounding"
            caption={
              custom
                ? 'Custom'
                : p.compound === 'continuous'
                  ? 'Continuous'
                  : frequencies[p.compound]
            }
            short={!custom && p.compound === 2 ? '6 mo' : undefined}
            value={custom ? 'custom' : p.compound}
            onChange={(s) => {
              setCustom(s === 'custom')
              set({ compound: s === 'custom' ? 6 : s === 'continuous' ? 'continuous' : Number(s) })
            }}
          >
            {periods}
            <option value="continuous">Continuous</option>
            <option value="custom">Custom</option>
          </Select>
        </div>
        {(custom || p.convention !== 'apr') && (
          <div className="custom">
            {custom && (
              <>
                <label htmlFor="custom">Periods per year</label>
                <Numeric
                  id="custom"
                  label="Periods per year"
                  integer
                  value={Number(p.compound)}
                  error={errors.compound}
                  onChange={(compound) => set({ compound })}
                />
              </>
            )}
            {p.convention !== 'apr' && (
              <p className="note">
                The effective return is fixed. Changing compounding leaves the projection unchanged.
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
          Cash flows <ChevronDown size={17} aria-hidden="true" />
        </button>
        {showFlows && (
          <div id="cash-flow-settings" className="expand cash">
            <div className="flow-select">
              <label htmlFor="flow">Flow type</label>
              <Select id="flow" label="Flow type" value={flowType} onChange={selectFlows}>
                <option value="none">None</option>
                <option value="deposit">Deposits</option>
                <option value="withdrawal">Withdrawals</option>
                <option value="both">Both</option>
              </Select>
            </div>
            {(['deposit', 'withdrawal'] as const).map(
              (k) => p[k] && <Schedule key={k} {...paymentProps(k, p[k])} secondary={kind !== k} />,
            )}
            {primary && (
              <p className="note">
                Use negative changes for decreases. Adjustments apply to periods starting on or
                after each anniversary.
              </p>
            )}
          </div>
        )}
        <button
          aria-expanded={showAdvanced}
          aria-controls={showAdvanced ? 'advanced-settings' : undefined}
          aria-label="Advanced settings"
          className={hasAdvanced ? 'configured' : ''}
          onClick={() => setAdvanced(!showAdvanced)}
        >
          <SlidersHorizontal size={19} aria-hidden="true" />
          Advanced settings <ChevronDown size={17} aria-hidden="true" />
        </button>
        {showAdvanced && (
          <div id="advanced-settings" className="expand advanced">
            <div>
              <div className="label-line">
                <label htmlFor="fee">Annual management fee</label>
                <Hint label="About fees">
                  A 1% fee multiplies the annual growth factor by 0.99. We apply the equivalent
                  reduction between each pair of cash flows.
                </Hint>
              </div>
              <Numeric
                id="fee"
                label="Management fee"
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
                Adjust for inflation
              </label>
              {p.inflation !== null ? (
                <Numeric
                  signed
                  id="inflation"
                  label="Annual inflation"
                  value={p.inflation}
                  suffix="%"
                  error={errors.inflation}
                  onChange={(inflation) => set({ inflation })}
                />
              ) : (
                <p className="note">Show purchasing power in today's money.</p>
              )}
            </div>
            <div>
              <label className="check">
                <input
                  type="checkbox"
                  checked={p.goal !== null}
                  onChange={(e) => set({ goal: e.target.checked ? 500000 : null })}
                />
                Set a goal
              </label>
              {p.goal !== null ? (
                <Numeric
                  id="goal"
                  label="Target value"
                  value={p.goal}
                  prefix={unit}
                  error={errors.goal}
                  onChange={(goal) => set({ goal })}
                />
              ) : (
                <p className="note">Find the first month you reach a target.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
