import { useEffect, useRef, useState } from 'react'
import {
  Upload,
  GitCompareArrows,
  Sun,
  Moon,
  Link,
  Copy,
  Printer,
  Download,
  ChevronDown,
} from 'lucide-react'
import { currencies, money, planName, duration, percent, type Currency } from '../format'
import { shareURL, type Settings } from '../state'
import { downloadCsv } from '../breakdown'
import type { Projection } from '../finance'
import { Select } from './Controls'

interface Props {
  settings: Settings
  projections: Projection[]
  dark: boolean
  onTheme: () => void
  onCurrency: (code: Currency) => void
  notify: (s: string) => void
  onCompare: () => void
}

export function Header({
  settings,
  projections,
  dark,
  onTheme,
  onCurrency,
  notify,
  onCompare,
}: Props) {
  const { currency, mode, active } = settings
  const [open, setOpen] = useState(false)
  const [manual, setManual] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const share = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    function dismiss(e: Event) {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    if (open) {
      document.addEventListener('pointerdown', dismiss)
      document.addEventListener('focusin', dismiss)
    }
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
    }
  }, [open])
  function close() {
    setOpen(false)
    share.current?.focus()
  }
  async function copy(isLink: boolean) {
    const value = isLink
      ? shareURL(settings, location.href)
      : projections
          .map((p, i) =>
            [
              'Compound · ' + planName(i) + ' · ' + duration(p.final.month),
              'Projected value ' + money(p.final.closing, currency),
              'Net invested ' + money(p.final.invested, currency),
              'Net earnings ' + money(p.final.earnings, currency),
              'Annual return after fees ' + percent(p.netApy),
              ...(p.final.real !== null
                ? ['Purchasing power ' + money(p.final.real, currency)]
                : []),
              ...(p.final.totalShortfall
                ? ['Withdrawal shortfall ' + money(p.final.totalShortfall, currency)]
                : []),
            ].join('\n'),
          )
          .join('\n\n')
    try {
      await navigator.clipboard.writeText(value)
      close()
      notify(isLink ? 'Link copied.' : 'Summary copied.')
    } catch {
      setManual(value)
    }
  }
  return (
    <header>
      <div className="shell top">
        <div className="brand" translate="no">
          <svg className="emblem" viewBox="0 0 42 42" aria-hidden="true">
            <path fill="currentColor" d="M37 9.5 21 1 4 10v9l17-9 8 4.25z" />
            <path fill="currentColor" opacity=".66" d="m4 22 17-9 8 4.25L12 26.4 4 31z" />
            <path fill="currentColor" d="m4 34 8.3-4.5L21 34l16-9v8l-16 9z" />
            <path fill="currentColor" opacity=".45" d="m15 28 16-9 6 3.2-16 9z" />
          </svg>
          Compound
        </div>
        <div className="utilities">
          <div className="currency" title="Changes display units only, without currency conversion">
            <Select label="Currency" value={currency} onChange={(s) => onCurrency(s as Currency)}>
              {currencies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </div>
          <button
            className="theme"
            onClick={onTheme}
            aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          {settings.plans.length === 1 && (
            <button
              className="compare"
              aria-label="Compare"
              title="Compare plans"
              onClick={onCompare}
              disabled={!projections.length}
            >
              <GitCompareArrows size={20} aria-hidden="true" />
              <span>Compare</span>
            </button>
          )}
          <div
            className="share"
            ref={root}
            onKeyDown={(e) => {
              if (e.key === 'Escape') close()
            }}
          >
            <button
              ref={share}
              className="primary"
              aria-label="Share"
              aria-expanded={open}
              onClick={() => {
                setOpen(!open)
                setManual('')
              }}
              disabled={!projections.length}
            >
              <Upload size={19} aria-hidden="true" />
              <span>Share</span>
              <ChevronDown size={16} />
            </button>
            {open && projections.length > 0 && (
              <div className="menu">
                <button onClick={() => copy(true)}>
                  <Link size={17} />
                  Copy link
                </button>
                <button onClick={() => copy(false)}>
                  <Copy size={17} />
                  Copy summary
                </button>
                <button
                  onClick={() => {
                    downloadCsv(projections[active][mode], currency, mode)
                    notify('CSV download started.')
                    close()
                  }}
                >
                  <Download size={17} />
                  Download CSV
                </button>
                <button
                  onClick={() => {
                    close()
                    window.print()
                  }}
                >
                  <Printer size={17} />
                  Print
                </button>
                <p>Links include all plan assumptions. CSV uses the selected plan and interval.</p>
                {manual && (
                  <label>
                    Copy manually
                    <textarea readOnly value={manual} onFocus={(e) => e.target.select()} />
                  </label>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
