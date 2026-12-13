import { flushSync } from 'react-dom'
import { useId, useState, type ReactNode, type CSSProperties } from 'react'
import { ChevronDown, Info } from 'lucide-react'
import type { Mode } from '../format'

export function PeriodSwitch({ mode, onMode }: { mode: Mode; onMode: (mode: Mode) => void }) {
  return (
    <div className="period-switch" role="group" aria-label="Reporting interval">
      {(['yearly', 'monthly'] as const).map((m) => (
        <button key={m} aria-pressed={mode === m} onClick={() => onMode(m)}>
          {m === 'yearly' ? 'Yearly' : 'Monthly'}
        </button>
      ))}
    </div>
  )
}

export function Select({
  label,
  value,
  onChange,
  children,
  id,
}: {
  label: string
  value: string | number
  onChange: (s: string) => void
  children: ReactNode
  id?: string
}) {
  return (
    <div className="select">
      <select
        id={id}
        name={label}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {children}
      </select>
      <ChevronDown size={16} />
    </div>
  )
}

const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/
const grouped = /^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d*)?$/
function parse(raw: string) {
  const n = raw.trim().replace('−', '-')
  if (grouped.test(n)) return Number(n.replaceAll(',', ''))
  if (/^[+-]?\d+,\d{1,2}$/.test(n)) return Number(n.replace(',', '.'))
  if (!decimal.test(n)) return NaN
  return Number(n)
}
function plain(value: number) {
  if (!Number.isFinite(value)) return ''
  const s = String(value)
  if (!s.includes('e-')) return s
  const [digits, power] = s.split('e-')
  return (value < 0 ? '-' : '') + '0.' + '0'.repeat(Number(power) - 1) + digits.replace(/[-.]/g, '')
}
interface NumericProps {
  id: string
  label: string
  value: number
  onChange: (n: number) => void
  prefix?: string
  suffix?: string
  error?: string
  signed?: boolean
  integer?: boolean
}
export function Numeric({
  id,
  label,
  value,
  onChange,
  prefix,
  suffix,
  error,
  signed,
  integer,
}: NumericProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const [whole, fraction] = plain(value).split('.')
  const shown = whole.replace(/\B(?=(?:\d{3})+(?!\d))/g, ',') + (fraction ? '.' + fraction : '')
  const editing = draft !== null && Object.is(parse(draft), value)
  return (
    <div className="field">
      <div className={error ? 'numeric invalid' : 'numeric'}>
        {prefix && <span aria-hidden="true">{prefix}</span>}
        <input
          id={id}
          name={id}
          aria-label={label}
          type="text"
          autoComplete="off"
          spellCheck={false}
          inputMode={signed ? 'text' : integer ? 'numeric' : 'decimal'}
          value={editing ? draft : shown}
          aria-invalid={!!error}
          aria-describedby={error ? id + '-error' : undefined}
          onFocus={(e) => {
            if (!error) {
              flushSync(() => setDraft(plain(value)))
              e.currentTarget.select()
            }
          }}
          onBlur={() => {
            if (!error) setDraft(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
          onChange={(e) => {
            const s = e.target.value
            setDraft(s)
            onChange(parse(s))
          }}
        />
        {suffix && <span aria-hidden="true">{suffix}</span>}
      </div>
      {error && (
        <span className="error" role="alert" id={id + '-error'}>
          {error}
        </span>
      )}
    </div>
  )
}
export function Slider({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
}: {
  label: string
  value: number
  onChange: (n: number) => void
  min: number
  max: number
  step?: number
}) {
  const pos = Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min
  return (
    <input
      type="range"
      className="slider"
      aria-label={label}
      name={label}
      min={min}
      max={max}
      step={step}
      value={pos}
      style={{ '--progress': (100 * (pos - min)) / (max - min) + '%' } as CSSProperties}
      onChange={(e) => onChange(e.target.valueAsNumber)}
    />
  )
}

export function Hint({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <span
      className="hint"
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') setOpen(true)
      }}
      onPointerLeave={() => setOpen(false)}
    >
      <button
        aria-label={label}
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false)
        }}
      >
        <Info size={16} />
      </button>
      {open && (
        <span role="tooltip" id={id}>
          {children}
        </span>
      )}
    </span>
  )
}
