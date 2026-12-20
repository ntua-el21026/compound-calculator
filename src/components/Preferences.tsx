import { useState, useRef, useEffect, type KeyboardEvent } from 'react'
import { Globe2, Check, X } from 'lucide-react'
import { languages, language, localeTag, supported, t, type Language } from '../locale'
import { currencies, type Currency } from '../format'

interface Props {
  currency: Currency
  onLanguage: (lang: Language) => void
  onCurrency: (currency: Currency) => void
}
export function Preferences({ currency, onLanguage, onCurrency }: Props) {
  const trigger = useRef<HTMLButtonElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [panel, setPanel] = useState<'language' | 'currency' | null>(null)
  const lang = language()
  const choosing = panel === 'language'
  const name = t('Language and currency')
  useEffect(() => {
    if (!panel) return
    const dismiss = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) setPanel(null)
    }
    const current = list.current?.querySelector<HTMLButtonElement>('[aria-checked=true]')
    current?.focus({ preventScroll: true })
    if (current && list.current)
      list.current.scrollTop =
        current.offsetTop - list.current.clientHeight / 2 + current.offsetHeight / 2
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
    }
  }, [panel])
  function close() {
    setPanel(null)
    trigger.current?.focus({ preventScroll: true })
  }
  function keys(e: KeyboardEvent) {
    const items = list.current?.querySelectorAll('button')
    if (!items) return
    const i = Array.from(items).indexOf(e.target as HTMLButtonElement)
    const position: Record<string, number> = {
      ArrowDown: i + 1,
      ArrowUp: i - 1,
      Home: 0,
      End: items.length - 1,
    }
    if (Object.hasOwn(position, e.key)) {
      e.preventDefault()
      items[(position[e.key] + items.length) % items.length].focus()
    }
  }
  const display =
    panel === 'currency' ? new Intl.DisplayNames(localeTag(), { type: 'currency' }) : null
  return (
    <div
      ref={box}
      className="preferences"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && panel) {
          e.preventDefault()
          close()
        }
      }}
    >
      <button
        ref={trigger}
        className="globe"
        title={name}
        aria-label={name}
        aria-haspopup="dialog"
        aria-expanded={!!panel}
        onClick={() => (panel ? close() : setPanel('language'))}
      >
        <Globe2 size={21} strokeWidth={1.85} aria-hidden="true" />
      </button>
      {panel && (
        <div className="region-popup" role="dialog" aria-label={name}>
          <div className="region-head">
            <button aria-pressed={choosing} onClick={() => setPanel('language')}>
              {t('Language')}
            </button>
            <button aria-pressed={!choosing} onClick={() => setPanel('currency')}>
              {t('Currency')} <bdi>{currency}</bdi>
            </button>
            <button aria-label={t('Close')} onClick={close}>
              <X size={17} />
            </button>
          </div>
          <div
            ref={list}
            className="region-choices"
            role="radiogroup"
            aria-label={choosing ? t('Language') : t('Currency')}
            onKeyDown={keys}
          >
            {choosing
              ? supported.map((code) => (
                  <button
                    key={code}
                    role="radio"
                    aria-checked={lang === code}
                    tabIndex={lang === code ? 0 : -1}
                    onClick={() => {
                      onLanguage(code)
                      close()
                    }}
                  >
                    <bdi lang={code} translate="no">
                      {languages[code][0]}
                    </bdi>
                    {lang === code && <Check size={17} aria-hidden="true" />}
                  </button>
                ))
              : currencies.map((code) => (
                  <button
                    key={code}
                    role="radio"
                    aria-checked={currency === code}
                    tabIndex={currency === code ? 0 : -1}
                    onClick={() => {
                      onCurrency(code)
                      close()
                    }}
                  >
                    <bdi>{code}</bdi> <span>{display?.of(code)}</span>
                    {currency === code && <Check size={17} aria-hidden="true" />}
                  </button>
                ))}
          </div>
          {!choosing && <p>{t('Changes display units only, without currency conversion')}</p>}
        </div>
      )}
    </div>
  )
}
