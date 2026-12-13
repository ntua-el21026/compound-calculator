import { useState, useRef, useEffect } from 'react'
import { ChevronDown, SlidersHorizontal, Undo2, Settings2 } from 'lucide-react'
import { type Plan, type Flow, defaultPlan } from '../finance'
import { symbol, type Currency } from '../format'
import { Hint, Numeric, Select, Slider } from './Controls'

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

function FlowFields({
  kind,
  flow,
  update,
  errors,
  unit,
  expanded,
  showLabel,
}: {
  kind: 'deposit' | 'withdrawal'
  flow: Flow
  update: (v: Flow) => void
  errors: Errors
  unit: string
  expanded: boolean
  showLabel: boolean
}) {
  const name = kind === 'deposit' ? 'Deposit' : 'Withdrawal'
  const set = (change: Partial<Flow>) => update({ ...flow, ...change })
  return (
    <div className="cash">
      {showLabel && <label htmlFor={kind}>{name} amount</label>}
      <div className="pair">
        <Numeric
          prefix={unit}
          id={kind}
          value={flow.amount}
          label={name + ' amount'}
          error={errors[kind + '.amount']}
          onChange={(amount) => set({ amount })}
        />
        <Select
          label={name + ' frequency'}
          value={flow.frequency}
          onChange={(n) => set({ frequency: Number(n) })}
        >
          {periods}
        </Select>
      </div>
      {expanded && (
        <>
          <label htmlFor={kind + '-timing'}>{name} timing</label>
          <Select
            id={kind + '-timing'}
            label={name + ' timing'}
            value={flow.timing}
            onChange={(timing) => set({ timing: timing as Flow['timing'] })}
          >
            <option value="begin">Beginning of period</option>
            <option value="end">End of period</option>
          </Select>
          <label htmlFor={kind + '-change'}>Annual {kind} change</label>
          <div className="pair">
            <Numeric
              signed
              id={kind + '-change'}
              label={'Annual ' + kind + ' change'}
              value={flow.change}
              suffix={flow.adjustment === 'percent' ? '%' : unit}
              error={errors[kind + '.change']}
              onChange={(change) => set({ change })}
            />
            <Select
              label={name + ' change type'}
              value={flow.adjustment}
              onChange={(adjustment) => set({ adjustment: adjustment as Flow['adjustment'] })}
            >
              <option value="percent">Percent</option>
              <option value="fixed">Fixed</option>
            </Select>
          </div>
        </>
      )}
    </div>
  )
}

interface Props {
  balance: string
  plan: Plan
  currency: Currency
  errors: Errors
  onChange: (p: Plan) => void
  onReset: () => void
}
export function PlanEditor({ balance, plan: p, currency, errors, onChange, onReset }: Props) {
  const editorTitle = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const title = editorTitle.current!
    const observer = new IntersectionObserver(([entry]) => {
      title.closest('.editor')?.classList.toggle('scrolled', entry.boundingClientRect.bottom < 0)
    })
    observer.observe(title)
    return () => observer.disconnect()
  }, [])
  const set = (v: Partial<Plan>) => onChange({ ...p, ...v })
  const unit = symbol(currency)
  const [custom, setCustom] = useState(p.compound !== 'continuous' && !frequencies[p.compound])
  const [expanded, setExpanded] = useState(
    Boolean(p.withdrawal || p.deposit?.change || p.deposit?.timing === 'begin' || !p.deposit),
  )
  const [advanced, setAdvanced] = useState(
    Boolean(p.fee || p.inflation !== null || p.goal !== null),
  )
  const flowType = p.deposit
    ? p.withdrawal
      ? 'both'
      : 'deposit'
    : p.withdrawal
      ? 'withdrawal'
      : 'none'
  const showFlows = expanded || !!errors['deposit.change'] || !!errors['withdrawal.change']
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
  return (
    <section className="panel editor" id="plan" aria-labelledby="plan-title">
      <div className="edit-balance" aria-hidden="true">
        <div>
          Projected value <b>{balance}</b>
        </div>
      </div>
      <div className="row">
        <h1 ref={editorTitle} id="plan-title">
          Investment plan
        </h1>
        <button className="reset" onClick={onReset}>
          <Undo2 size={18} />
          Reset
        </button>
      </div>
      <div className="inputs">
        <div>
          <label htmlFor="initial">Initial investment</label>
          <Numeric
            id="initial"
            label="Initial investment"
            prefix={unit}
            value={p.initial}
            onChange={(initial) => set({ initial })}
            error={errors.initial}
          />
        </div>
        <div className={showFlows ? 'flows expanded' : 'flows'}>
          <button
            className="field-button"
            title="Contribution settings"
            aria-expanded={showFlows}
            onClick={() => setExpanded(!showFlows)}
          >
            {flowType === 'withdrawal'
              ? 'Regular withdrawals'
              : flowType === 'both'
                ? 'Deposits and withdrawals'
                : flowType === 'none'
                  ? 'No regular contributions'
                  : 'Regular contributions'}
            <Settings2 size={19} />
          </button>
          {showFlows && (
            <Select label="Cash flows" value={flowType} onChange={selectFlows}>
              <option value="none">None</option>
              <option value="deposit">Deposits</option>
              <option value="withdrawal">Withdrawals</option>
              <option value="both">Both</option>
            </Select>
          )}
          {(['deposit', 'withdrawal'] as const).map((kind) => {
            const flow = p[kind]
            return (
              flow && (
                <FlowFields
                  key={kind}
                  kind={kind}
                  flow={flow}
                  errors={errors}
                  expanded={showFlows}
                  unit={unit}
                  showLabel={showFlows || flowType === 'both'}
                  update={(v) => set({ [kind]: v })}
                />
              )
            )
          })}
          {showFlows && flowType !== 'none' && (
            <p className="note">
              Use negative changes for decreases. Each adjustment applies to periods starting on or
              after the anniversary.
            </p>
          )}
        </div>
        <div>
          <div className="label-line">
            <label htmlFor="rate">Interest rate</label>
            <Hint label="About interest rates">
              APR is a nominal annual rate. Compounding changes its annual yield. APY already
              includes compounding. A monthly return compounds 12 times a year.
            </Hint>
          </div>
          <div className="pair">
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
              value={p.convention}
              onChange={(s) => set({ convention: s as Plan['convention'] })}
            >
              <option value="apr">Annual (APR)</option>
              <option value="apy">Annual (APY)</option>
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
        <div>
          <label htmlFor="compound">Compounding</label>
          <Select
            id="compound"
            label="Compounding"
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
          {custom && (
            <div className="custom">
              <label htmlFor="custom">Periods per year</label>
              <Numeric
                id="custom"
                label="Periods per year"
                integer
                value={Number(p.compound)}
                error={errors.compound}
                onChange={(compound) => set({ compound })}
              />
            </div>
          )}
          {p.convention !== 'apr' && (
            <p className="note">
              The effective return is fixed. Changing compounding leaves the projection unchanged.
            </p>
          )}
        </div>
        <div>
          <label htmlFor="years">Duration</label>
          <div className="pair equal">
            <Numeric
              integer
              id="years"
              label="Years"
              value={p.years}
              suffix="years"
              error={errors.years}
              onChange={(years) => set({ years })}
            />
            <Numeric
              integer
              id="months"
              label="Months"
              value={p.months}
              suffix="months"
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
      <button
        className="disclosure"
        aria-expanded={showAdvanced}
        onClick={() => setAdvanced(!showAdvanced)}
      >
        <SlidersHorizontal size={18} />
        Advanced settings
        <ChevronDown className="caret" size={18} />
      </button>
      {showAdvanced && (
        <div className="extra">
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
          <label className="check">
            <input
              type="checkbox"
              checked={p.inflation !== null}
              onChange={(e) => set({ inflation: e.target.checked ? 2 : null })}
            />
            Adjust for inflation
          </label>
          {p.inflation !== null && (
            <>
              <label htmlFor="inflation">Annual inflation</label>
              <Numeric
                signed
                id="inflation"
                label="Annual inflation"
                value={p.inflation}
                suffix="%"
                error={errors.inflation}
                onChange={(inflation) => set({ inflation })}
              />
            </>
          )}
          <label className="check">
            <input
              type="checkbox"
              checked={p.goal !== null}
              onChange={(e) => set({ goal: e.target.checked ? 500000 : null })}
            />
            Set a goal
          </label>
          {p.goal !== null && (
            <>
              <label htmlFor="goal">Target value</label>
              <Numeric
                id="goal"
                label="Target value"
                value={p.goal}
                prefix={unit}
                error={errors.goal}
                onChange={(goal) => set({ goal })}
              />
            </>
          )}
        </div>
      )}
    </section>
  )
}
