import { useEffect, useMemo, useState, useRef } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import {
  defaults,
  project,
  save,
  storageKey,
  themeKey,
  type Settings,
  type initialState,
} from './state'
import type { Plan } from './finance'
import { money, planName, type Mode } from './format'
import { Header } from './components/Header'
import { PlanEditor } from './components/PlanEditor'
import { Comparison, Composition, Results } from './components/Results'
import { Breakdown } from './components/Breakdown'
import { Method } from './components/Method'

// Editing a daily schedule should not rerun two other 100-year projections.
// Each edit replaces only the affected plan, so its identity is a safe key.
function useProjection(plan?: Plan) {
  return useMemo(() => plan && project(plan), [plan])
}

export function App({ start }: { start: ReturnType<typeof initialState> }) {
  const [settings, update] = useState(start.settings)
  const [theme, setTheme] = useState(start.theme)
  const [notice, setNotice] = useState({ text: start.message, undo: start.previous })
  const [revision, bump] = useState(0)
  const { active, plans, currency, mode } = settings
  const plan = plans[active]
  const first = useProjection(plans[0])
  const second = useProjection(plans[1])
  const third = useProjection(plans[2])
  const results = useMemo(
    () => [first, second, third].filter((r) => r !== undefined),
    [first, second, third],
  )
  const projections = useMemo(
    () => results.flatMap((r) => (r.projection ? [r.projection] : [])),
    [results],
  )
  const valid = projections.length === plans.length
  const errors = results[active].errors

  const workspace = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const grid = workspace.current
    const panel = grid?.querySelector('.results')
    if (!grid || !panel) return
    // Preserve the editor position while a temporary draft pauses the projection.
    const observer = new ResizeObserver(([entry]) => {
      grid.style.setProperty('--results-height', entry.borderBoxSize[0].blockSize + 'px')
    })
    observer.observe(panel)
    const top = new IntersectionObserver(([entry]) => {
      grid.toggleAttribute('data-pinned', entry.boundingClientRect.bottom < 0)
    })
    top.observe(panel.querySelector('.total')!)
    return () => {
      observer.disconnect()
      top.disconnect()
    }
  }, [valid])

  function set(v: Partial<Settings>) {
    update({ ...settings, ...v })
  }
  function notify(text: string, undo: Settings | null = null) {
    setNotice({ text, undo })
  }
  function changeTheme() {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    if (!save(themeKey, next)) notify('Browser storage is unavailable. Changes last until reload.')
  }
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'dark' ? '#09191e' : '#e1f1ed')
  }, [theme])
  useEffect(() => {
    if (valid && !save(storageKey, JSON.stringify(settings))) {
      const id = setTimeout(
        () => notify('Storage is unavailable. Copy a link to keep this plan.'),
        100,
      )
      return () => clearTimeout(id)
    }
  }, [settings, valid])
  useEffect(() => {
    if (!notice.text) return
    const id = setTimeout(() => setNotice({ text: '', undo: null }), notice.undo ? 12000 : 3800)
    return () => clearTimeout(id)
  }, [notice])
  useEffect(() => {
    const onHash = () => {
      if (location.hash.startsWith('#plan=')) location.reload()
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  function add() {
    set({ plans: [...plans, plan], active: plans.length })
  }
  function remove() {
    set({ plans: plans.filter((_, i) => i !== active), active: 0 })
    bump((n) => n + 1)
    notify(planName(active) + ' removed.', settings)
  }
  function reset() {
    update(defaults)
    bump((n) => n + 1)
    notify('Calculator reset.', settings)
  }
  function onMode(mode: Mode) {
    set({ mode })
  }
  return (
    <>
      <a className="skip" href="#plan">
        Skip to investment plan
      </a>
      <Header
        settings={settings}
        onCompare={add}
        projections={valid ? projections : []}
        dark={theme === 'dark'}
        onTheme={changeTheme}
        onCurrency={(currency) => {
          set({ currency })
          notify('Display currency changed. No exchange rate applied.')
        }}
        notify={notify}
      />
      <main className="shell">
        {plans.length > 1 && (
          <div className="plans">
            <div className="row">
              {plans.map((_, i) => (
                <button
                  key={i}
                  disabled={!valid && active !== i}
                  aria-pressed={i === active}
                  onClick={() => set({ active: i })}
                >
                  <span style={{ background: `var(--plan-${i})` }} />
                  {planName(i)}
                </button>
              ))}
              {plans.length < 3 && (
                <button className="add" onClick={add} disabled={!valid}>
                  <Plus size={16} />
                  Add plan
                </button>
              )}
            </div>
            <button className="remove" aria-label={'Remove ' + planName(active)} onClick={remove}>
              <Trash2 size={16} />
              <span>Remove {planName(active)}</span>
            </button>
          </div>
        )}
        <div ref={workspace} className="workspace">
          {valid ? (
            <Results
              projections={projections}
              plan={plan}
              active={active}
              currency={currency}
              mode={mode}
              onMode={onMode}
            />
          ) : (
            <section className="paused" role="status">
              <h1>Projection paused</h1>
              <p>{errors.plan ?? 'Correct the highlighted fields to resume calculation.'}</p>
            </section>
          )}
          <PlanEditor
            balance={valid ? money(projections[active].final.closing, currency) : 'Paused'}
            key={revision + '-' + active}
            plan={plan}
            currency={currency}
            errors={errors}
            onReset={reset}
            onChange={(newPlan) =>
              set({ plans: plans.map((p, i) => (i === active ? newPlan : p)) })
            }
          />
        </div>
        {valid && plans.length > 1 && (
          <Comparison plans={plans} projections={projections} currency={currency} />
        )}
        <section className="details" aria-label="Details">
          {valid && plans.length > 1 && (
            <h2 className="plan-report" style={{ color: 'var(--plan-' + active + ')' }}>
              {planName(active)} report
            </h2>
          )}
          {valid && (
            <Breakdown
              projection={projections[active]}
              onExport={() => notify('CSV download started.')}
              currency={currency}
              mode={mode}
              onMode={onMode}
            />
          )}
          {valid && (
            <Composition projection={projections[active]} plan={plan} currency={currency} />
          )}
          <Method />
        </section>
        <footer>
          Compound · Michail Athanasios Peppas
          <br />
          Projections use constant return, fee, and inflation assumptions.
        </footer>
      </main>
      <div role="status" className="notification">
        {notice.text && (
          <div>
            {notice.text}
            {notice.undo && (
              <button
                onClick={() => {
                  update(notice.undo!)
                  bump((n) => n + 1)
                  notify('Previous settings restored.')
                }}
              >
                Undo
              </button>
            )}
            <button aria-label="Dismiss" onClick={() => notify('')}>
              <X size={15} />
            </button>
          </div>
        )}
      </div>
    </>
  )
}
