import { t } from '../locale'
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
const frequencyLabel = (n: number) =>
  t(
    frequencies[n],
    (
      {
        365: 'Ημερησίως',
        52: 'Εβδομαδιαία',
        26: 'Ανά 2 εβδομάδες',
        12: 'Μηνιαία',
        4: 'Τριμηνιαία',
        2: 'Ανά εξάμηνο',
        1: 'Ετησίως',
      } as Record<number, string>
    )[n],
  )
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
  const name = kind === 'deposit' ? 'Deposit' : 'Withdrawal'
  const noun = kind === 'deposit' ? 'κατάθεσης' : 'ανάληψης'
  return (
    <>
      <Numeric
        prefix={unit}
        id={kind}
        value={flow.amount}
        label={t(name + ' amount', 'Ποσό ' + noun)}
        error={errors[kind + '.amount']}
        onChange={(amount) => update({ ...flow, amount })}
      />
      <Select
        label={t(name + ' frequency', 'Συχνότητα ' + noun)}
        caption={frequencyLabel(flow.frequency)}
        short={flow.frequency === 2 ? t('6 mo', '6 μήν.') : undefined}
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
  const name = kind === 'deposit' ? 'Deposit' : 'Withdrawal'
  const noun = kind === 'deposit' ? 'κατάθεσης' : 'ανάληψης'
  return (
    <div className="schedule">
      {secondary && (
        <div>
          <label htmlFor={kind}>{t(name + ' amount', 'Ποσό ' + noun)}</label>
          <div className="pair">
            <Payment {...props} />
          </div>
        </div>
      )}
      <div>
        <label htmlFor={kind + '-timing'}>{t(name + ' timing', 'Χρόνος ' + noun)}</label>
        <Select
          id={kind + '-timing'}
          label={t(name + ' timing', 'Χρόνος ' + noun)}
          value={flow.timing}
          onChange={(timing) => update({ ...flow, timing: timing as Flow['timing'] })}
        >
          <option value="begin">{t('Beginning of period', 'Αρχή περιόδου')}</option>
          <option value="end">{t('End of period', 'Τέλος περιόδου')}</option>
        </Select>
      </div>
      <div>
        <label htmlFor={kind + '-change'}>
          {t('Annual ' + kind + ' change', 'Ετήσια μεταβολή ' + noun)}
        </label>
        <div className="pair">
          <Numeric
            signed
            id={kind + '-change'}
            label={t('Annual ' + kind + ' change', 'Ετήσια μεταβολή ' + noun)}
            value={flow.change}
            suffix={flow.adjustment === 'percent' ? '%' : unit}
            error={errors[kind + '.change']}
            onChange={(change) => update({ ...flow, change })}
          />
          <Select
            label={t(name + ' change type', 'Τύπος μεταβολής ' + noun)}
            value={flow.adjustment}
            onChange={(adjustment) =>
              update({ ...flow, adjustment: adjustment as Flow['adjustment'] })
            }
          >
            <option value="percent">{t('Percent', 'Ποσοστό')}</option>
            <option value="fixed">{t('Fixed', 'Ποσό')}</option>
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
    <section
      className="editor"
      id="plan"
      aria-label={t('Investment plan', 'Πλάνο επένδυσης')}
      tabIndex={-1}
    >
      <div className="edit-balance" aria-hidden="true">
        <span>{t('Projected balance', 'Προβλεπόμενο υπόλοιπο')}</span>
        <strong>{balance}</strong>
      </div>
      <div className="editor-title">
        <h2>{t('Investment plan', 'Πλάνο επένδυσης')}</h2>
        <button className="reset" onClick={onReset}>
          <RotateCcw size={15} aria-hidden="true" />
          {t('Reset', 'Επαναφορά')}
        </button>
      </div>
      <div className="inputs">
        <div className="knob">
          <label htmlFor="initial">{t('Initial investment', 'Αρχικό κεφάλαιο')}</label>
          <div className="dial">
            <Numeric
              id="initial"
              label={t('Initial investment', 'Αρχικό κεφάλαιο')}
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
            label={t('Adjust initial investment', 'Ρύθμιση αρχικού κεφαλαίου')}
            value={p.initial}
            onChange={(initial) => set({ initial })}
          />
        </div>
        <div className="knob">
          {primary ? (
            <>
              <label htmlFor={kind}>
                {p.deposit
                  ? p.withdrawal
                    ? t('Deposits', 'Καταθέσεις')
                    : t('Contributions', 'Εισφορές')
                  : t('Withdrawals', 'Αναλήψεις')}
              </label>
              <div className="dial with-select">
                <Payment key={kind} {...paymentProps(kind, primary)} />
              </div>
              <Slider
                label={t(
                  'Adjust ' + kind + ' amount',
                  kind === 'deposit' ? 'Ρύθμιση ποσού κατάθεσης' : 'Ρύθμιση ποσού ανάληψης',
                )}
                min={0}
                max={Math.max(2000, Math.ceil(primary.amount / 2000) * 2000 || 0)}
                step={10}
                value={primary.amount}
                onChange={(amount) => set({ [kind]: { ...primary, amount } })}
              />
            </>
          ) : (
            <>
              <span>{t('Cash flows', 'Χρηματοροές')}</span>
              <button
                className="enable"
                onClick={() => {
                  selectFlows('deposit')
                  setExpanded(true)
                }}
              >
                <Plus size={18} />
                {t('Add deposits', 'Προσθήκη καταθέσεων')}
              </button>
            </>
          )}
        </div>
        <div className="knob">
          <div className="label-line">
            <label htmlFor="rate">{t('Interest rate', 'Επιτόκιο')}</label>
            <Hint label={t('About interest rates', 'Πληροφορίες για τα επιτόκια')}>
              {t(
                'APR is a nominal annual rate. Compounding changes its annual yield. APY already includes compounding. A monthly return compounds 12 times a year.',
                'Το APR είναι ονομαστικό ετήσιο επιτόκιο. Το APY περιλαμβάνει ήδη τον ανατοκισμό. Η μηνιαία απόδοση ανατοκίζεται 12 φορές τον χρόνο.',
              )}
            </Hint>
          </div>
          <div className="dial with-select">
            <Numeric
              signed
              id="rate"
              label={t('Interest rate', 'Επιτόκιο')}
              value={p.rate}
              suffix="%"
              error={errors.rate}
              onChange={(rate) => set({ rate })}
            />
            <Select
              label={t('Rate convention', 'Τύπος επιτοκίου')}
              caption={
                p.convention === 'monthly'
                  ? t('Monthly', 'Μηνιαία')
                  : t('Annual ', 'Ετήσιο ') + p.convention.toUpperCase()
              }
              short={
                p.convention === 'monthly' ? t('Monthly', 'Μηνιαία') : p.convention.toUpperCase()
              }
              value={p.convention}
              onChange={(s) => set({ convention: s as Plan['convention'] })}
            >
              <option value="apr">{t('Annual APR', 'Ετήσιο APR')}</option>
              <option value="apy">{t('Annual APY', 'Ετήσιο APY')}</option>
              <option value="monthly">{t('Monthly', 'Μηνιαία')}</option>
            </Select>
          </div>
          <Slider
            min={Math.max(-1000, Math.min(-5, Math.floor(p.rate) || 0))}
            max={Math.min(1000, Math.max(25, Math.ceil(p.rate) || 0))}
            step={0.1}
            label={t('Adjust interest rate', 'Ρύθμιση επιτοκίου')}
            value={p.rate}
            onChange={(rate) => set({ rate })}
          />
        </div>
        <div className="knob">
          <label htmlFor="years">{t('Duration', 'Διάρκεια')}</label>
          <div className="dial horizon">
            <Numeric
              integer
              id="years"
              label={t('Years', 'Έτη')}
              value={p.years}
              suffix={t('y', 'έτ.')}
              error={errors.years}
              onChange={(years) => set({ years })}
            />
            <Numeric
              integer
              id="months"
              label={t('Months', 'Μήνες')}
              value={p.months}
              suffix={t('m', 'μ.')}
              error={errors.months}
              onChange={(months) => set({ months })}
            />
          </div>
          <Slider
            min={0}
            max={100}
            label={t('Adjust years', 'Ρύθμιση ετών')}
            value={p.years}
            onChange={(years) => set({ years })}
          />
        </div>
      </div>
      <div className="settings">
        <div className="compound">
          <Layers size={19} aria-hidden="true" />
          <label htmlFor="compound">{t('Compounding', 'Ανατοκισμός')}</label>
          <Select
            id="compound"
            label={t('Compounding', 'Ανατοκισμός')}
            caption={
              custom
                ? t('Custom', 'Προσαρμογή')
                : p.compound === 'continuous'
                  ? t('Continuous', 'Συνεχής')
                  : frequencyLabel(p.compound)
            }
            short={!custom && p.compound === 2 ? t('6 mo', '6 μήν.') : undefined}
            value={custom ? 'custom' : p.compound}
            onChange={(s) => {
              setCustom(s === 'custom')
              set({ compound: s === 'custom' ? 6 : s === 'continuous' ? 'continuous' : Number(s) })
            }}
          >
            {periods()}
            <option value="continuous">{t('Continuous', 'Συνεχής')}</option>
            <option value="custom">{t('Custom', 'Προσαρμογή')}</option>
          </Select>
        </div>
        {(custom || p.convention !== 'apr') && (
          <div className="custom">
            {custom && (
              <>
                <label htmlFor="custom">{t('Periods per year', 'Περίοδοι ανά έτος')}</label>
                <Numeric
                  id="custom"
                  label={t('Periods per year', 'Περίοδοι ανά έτος')}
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
                  'Η πραγματική συχνότητα ανατοκισμού δεν αλλάζει τη δεδομένη αποτελεσματική απόδοση.',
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
          {t('Cash flows', 'Χρηματοροές')} <ChevronDown size={17} aria-hidden="true" />
        </button>
        {showFlows && (
          <div id="cash-flow-settings" className="expand cash">
            <div className="flow-select">
              <label htmlFor="flow">{t('Flow type', 'Είδος ροών')}</label>
              <Select
                id="flow"
                label={t('Flow type', 'Είδος ροών')}
                value={flowType}
                onChange={selectFlows}
              >
                <option value="none">{t('None', 'Χωρίς ροές')}</option>
                <option value="deposit">{t('Deposits', 'Καταθέσεις')}</option>
                <option value="withdrawal">{t('Withdrawals', 'Αναλήψεις')}</option>
                <option value="both">{t('Both', 'Και τα δύο')}</option>
              </Select>
            </div>
            {(['deposit', 'withdrawal'] as const).map(
              (k) => p[k] && <Schedule key={k} {...paymentProps(k, p[k])} secondary={kind !== k} />,
            )}
            {primary && (
              <p className="note">
                {t(
                  'Use negative changes for decreases. Adjustments apply to periods starting on or after each anniversary.',
                  'Για μειώσεις εισαγάγετε αρνητική μεταβολή. Οι αλλαγές ισχύουν από την πρώτη περίοδο που αρχίζει στη νέα επέτειο ή μετά από αυτή.',
                )}
              </p>
            )}
          </div>
        )}
        <button
          aria-expanded={showAdvanced}
          aria-controls={showAdvanced ? 'advanced-settings' : undefined}
          aria-label={t('Advanced settings', 'Πρόσθετες ρυθμίσεις')}
          className={hasAdvanced ? 'configured' : ''}
          onClick={() => setAdvanced(!showAdvanced)}
        >
          <SlidersHorizontal size={19} aria-hidden="true" />
          {t('Advanced settings', 'Πρόσθετες ρυθμίσεις')}{' '}
          <ChevronDown size={17} aria-hidden="true" />
        </button>
        {showAdvanced && (
          <div id="advanced-settings" className="expand advanced">
            <div>
              <div className="label-line">
                <label htmlFor="fee">
                  {t('Annual management fee', 'Ετήσια χρέωση διαχείρισης')}
                </label>
                <Hint label={t('About fees', 'Πληροφορίες για τις χρεώσεις')}>
                  {t(
                    'A 1% fee multiplies the annual growth factor by 0.99. We apply the equivalent reduction between each pair of cash flows.',
                    'Χρέωση 1% πολλαπλασιάζει τον ετήσιο συντελεστή αύξησης επί 0,99. Η αντίστοιχη μείωση εφαρμόζεται μεταξύ διαδοχικών ροών.',
                  )}
                </Hint>
              </div>
              <Numeric
                id="fee"
                label={t('Management fee', 'Χρέωση διαχείρισης')}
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
                {t('Adjust for inflation', 'Προσαρμογή στον πληθωρισμό')}
              </label>
              {p.inflation !== null ? (
                <Numeric
                  signed
                  id="inflation"
                  label={t('Annual inflation', 'Ετήσιος πληθωρισμός')}
                  value={p.inflation}
                  suffix="%"
                  error={errors.inflation}
                  onChange={(inflation) => set({ inflation })}
                />
              ) : (
                <p className="note">
                  {t(
                    "Show purchasing power in today's money.",
                    'Δείτε την αγοραστική δύναμη σε σημερινές τιμές.',
                  )}
                </p>
              )}
            </div>
            <div>
              <label className="check">
                <input
                  type="checkbox"
                  checked={p.goal !== null}
                  onChange={(e) => set({ goal: e.target.checked ? 500000 : null })}
                />
                {t('Set a goal', 'Ορισμός στόχου')}
              </label>
              {p.goal !== null ? (
                <Numeric
                  id="goal"
                  label={t('Target value', 'Ποσό στόχου')}
                  value={p.goal}
                  prefix={unit}
                  error={errors.goal}
                  onChange={(goal) => set({ goal })}
                />
              ) : (
                <p className="note">
                  {t(
                    'Find the first month you reach a target.',
                    'Βρείτε τον πρώτο μήνα επίτευξης του στόχου.',
                  )}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
