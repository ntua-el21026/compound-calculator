import { t, language, errorText } from '../locale'
import { flushSync } from 'react-dom'
import { useId, useRef, useState, type ReactNode, type CSSProperties } from 'react'
import { ChevronDown, Info } from 'lucide-react'
import type { Mode } from '../format'

export function PeriodSwitch({ mode, onMode }: { mode: Mode; onMode: (mode: Mode) => void }) {
  return (
    <div
      className="period-switch"
      role="group"
      aria-label={t('Reporting interval', 'Περίοδος αναφοράς')}
    >
      {(['yearly', 'monthly'] as const).map((m) => (
        <button key={m} aria-pressed={mode === m} onClick={() => onMode(m)}>
          {m === 'yearly' ? t('Yearly', 'Ετήσια') : t('Monthly', 'Μηνιαία')}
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
  caption,
  short,
}: {
  label: string
  value: string | number
  onChange: (s: string) => void
  children: ReactNode
  id?: string
  caption?: string
  short?: string
}) {
  return (
    <div className={caption ? 'select compact' : 'select'}>
      {caption && (
        <span aria-hidden="true" className="selection">
          <span>{caption}</span>
          {short && <span>{short}</span>}
        </span>
      )}
      <select
        id={id}
        name={label}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {children}
      </select>
      <ChevronDown size={16} aria-hidden="true" />
    </div>
  )
}

const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/
const grouped = /^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d*)?$/
function parse(raw: string) {
  let n = raw.trim().replace('−', '-')
  if (language() === 'el') {
    if (/^[+-]?\d{1,3}(?:\.\d{3})+(?:,\d*)?$/.test(n)) n = n.replaceAll('.', '')
    if (n.includes(','))
      return decimal.test(n.replace(',', '.')) ? Number(n.replace(',', '.')) : NaN
    return decimal.test(n) ? Number(n) : NaN
  }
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
  const shown =
    whole.replace(/\B(?=(?:\d{3})+(?!\d))/g, t(',', '.')) + (fraction ? t('.', ',') + fraction : '')
  const editing = draft !== null && Object.is(parse(draft), value)
  const displayed = editing ? draft : shown
  const length = Math.max(1, (prefix?.length ?? 0) + (suffix?.length ?? 0) + displayed.length)
  return (
    <div
      className={length > 11 ? 'field extended' : 'field'}
      style={
        {
          '--length': length,
        } as CSSProperties
      }
    >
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
          value={displayed}
          aria-invalid={!!error}
          aria-describedby={error ? id + '-error' : undefined}
          onFocus={(e) => {
            if (!error) {
              flushSync(() => setDraft(plain(value).replace('.', t('.', ','))))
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
          {errorText(error)}
        </span>
      )}
    </div>
  )
}
export function Slider({
  label,
  value,
  onChange,
  min: lower,
  max: upper,
  step = 1,
}: {
  label: string
  value: number
  onChange: (n: number) => void
  min: number
  max: number
  step?: number
}) {
  // Keep the scale fixed during drags that start beyond the usual slider range.
  const [drag, setDrag] = useState<{ min: number; max: number } | null>(null)
  const min = drag?.min ?? lower
  const max = drag?.max ?? upper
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
      onPointerDown={() => setDrag({ min, max })}
      onPointerUp={() => setDrag(null)}
      onPointerCancel={() => setDrag(null)}
      onBlur={() => setDrag(null)}
      style={{ '--progress': (100 * (pos - min)) / (max - min) + '%' } as CSSProperties}
      onChange={(e) => onChange(e.target.valueAsNumber)}
    />
  )
}

export function Hint({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  // WebKit can synthesize a mouse click after a touch pointer event.
  const mouse = useRef(false)
  const id = useId()
  return (
    <span
      className="hint"
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') setOpen(true)
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') setOpen(false)
      }}
    >
      <button
        aria-label={label}
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onPointerDown={(e) => {
          mouse.current = e.pointerType === 'mouse'
        }}
        onClick={(e) => {
          e.currentTarget.focus({ preventScroll: true })
          setOpen(!open || (e.detail > 0 && mouse.current))
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false)
        }}
      >
        <Info size={16} aria-hidden="true" />
      </button>
      {open && (
        <span role="tooltip" id={id}>
          {children}
        </span>
      )}
    </span>
  )
}
