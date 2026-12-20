import { useEffect, useMemo, useState, useRef, useCallback, lazy, Suspense } from 'react'
import { t, activate, language, languageKey, errorText } from './locale'
import {
  empty,
  readDraft,
  withDraftLock,
  writeDraft,
  validModels,
  type Session,
  type Tab,
  type initialState,
} from './library'
import { Navigation, tabLabel } from './components/Navigation'
import { Library } from './components/Library'
import { prepareReport, calculatorReport } from './reports'
import type { Report, ReportMode } from './workspaces/shared'
import { PrintReport } from './components/PrintReport'
import { Plus, Trash2, X, ChartNoAxesCombined, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { defaults, project, save, themeKey, type Settings } from './state'
import type { Plan } from './finance'
import { money, planName, type Mode } from './format'
import { Header } from './components/Header'
import { PlanEditor } from './components/PlanEditor'
import { Comparison, Composition, Results } from './components/Results'
import { Breakdown } from './components/Breakdown'
import { Method } from './components/Method'

const Goals = lazy(() => import('./workspaces/Goals').then((m) => ({ default: m.Goals })))
const Timeline = lazy(() => import('./workspaces/Timeline').then((m) => ({ default: m.Timeline })))
const Retirement = lazy(() =>
  import('./workspaces/Retirement').then((m) => ({ default: m.Retirement })),
)
const Risk = lazy(() => import('./workspaces/Risk').then((m) => ({ default: m.Risk })))
const Replay = lazy(() => import('./workspaces/Replay'))

// Editing a daily schedule should not rerun two other 100-year projections.
// Each edit replaces only the affected plan, so its identity is a safe key.
function useProjection(plan?: Plan) {
  return useMemo(() => plan && project(plan), [plan])
}

export function App({ start }: { start: ReturnType<typeof initialState> }) {
  const [data, update] = useState(start.data)
  const { tab, calculator: settings, models } = data
  const [lang, changeLang] = useState(language)
  const [reportMode, setReportMode] = useState<ReportMode>('annual')
  const [preview, setPreview] = useState(start.previous)
  const draft = useRef<{ version: typeof start.version; data?: Session }>({
    version: start.version,
  })
  const [library, setLibrary] = useState(false)
  const [output, publish] = useState<{ data: Session; lang: string; report: Report | null } | null>(
    null,
  )
  const onReport = useCallback(
    (report: Report | null) => publish({ data, lang, report }),
    [data, lang],
  )
  const report = output?.data === data && output.lang === lang ? output.report : null
  const basic = tab === 'calculator'
  const [theme, setTheme] = useState(start.theme)
  const [notice, setNotice] = useState({ text: start.message, undo: null as Session | null })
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
  const ready = valid && validModels(models)
  const errors = results[active].errors
  const printable = useMemo(() => {
    if (!ready) return null
    const source = basic ? calculatorReport(projections[active], currency, 'monthly') : report
    return source ? prepareReport(source, data, reportMode) : null
  }, [active, basic, currency, data, projections, ready, report, reportMode])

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
  }, [valid, basic])

  function set(v: Partial<Settings>) {
    update({ ...data, calculator: { ...settings, ...v } })
  }
  function notify(text: string, undo: Session | null = null) {
    setNotice({ text, undo })
  }
  function changeTheme() {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    if (!save(themeKey, next))
      notify(t('Browser storage is unavailable. Changes last until reload.'))
  }
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'dark' ? '#09191e' : '#e1f1ed')
  }, [theme])
  const storageError = useCallback(() => {
    setNotice({ text: t('Storage is unavailable. Copy a link to keep this plan.'), undo: null })
  }, [])
  useEffect(() => {
    if (preview || !ready || data === draft.current.data) return
    let pending = true
    function persist() {
      if (!pending) return
      pending = false
      const result = writeDraft(data, draft.current.version)
      if (result === 'conflict')
        notify(t('Draft changed in another tab. Reload to use the latest version.'))
      else if (result === 'unavailable') storageError()
      else draft.current = { version: result, data }
    }
    void withDraftLock(persist).catch(storageError)
    // An immediate reload can unload the page before the queued lock is granted.
    window.addEventListener('pagehide', persist)
    return () => {
      pending = false
      window.removeEventListener('pagehide', persist)
    }
  }, [data, ready, preview, storageError])

  function leavePreview(replace: boolean) {
    if (!preview) return
    void withDraftLock(() => {
      const latest = readDraft(preview)
      if (replace) {
        const result = writeDraft(data, latest.version)
        if (typeof result === 'string') return storageError()
        draft.current = { version: result, data }
        notify(t('Saved'), latest.data)
      } else {
        draft.current = latest
        update(latest.data)
        bump((n) => n + 1)
        notify(t('Previous settings restored.'))
      }
      setPreview(null)
    }).catch(storageError)
  }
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
    notify(planName(active) + ' ' + t('removed.'), data)
  }
  function reset() {
    set({ ...defaults, currency })
    bump((n) => n + 1)
    notify(t('Calculator reset.'), data)
  }
  function onMode(mode: Mode) {
    set({ mode })
  }
  function navigate(next: Tab) {
    if (!ready) {
      notify(t('Correct the highlighted fields first.'))
      return
    }
    update({ ...data, tab: next })
  }
  function load(next: Session, message: string) {
    update(next)
    bump((n) => n + 1)
    notify(message, data)
    setLibrary(false)
    window.scrollTo(0, 0)
  }
  const common = {
    plan,
    currency,
    lang,
    onReport,
    onApplyPlan: (applied: Plan) =>
      load(
        {
          ...data,
          tab: 'calculator',
          calculator: { ...settings, plans: plans.map((p, i) => (i === active ? applied : p)) },
        },
        t('Applied to calculator.'),
      ),
  }
  return (
    <>
      <a className="skip" href={basic ? '#plan' : '#parameters'}>
        {t('Skip to investment plan')}
      </a>
      <Header
        data={data}
        report={report}
        onLanguage={async (next) => {
          try {
            if (await activate(next)) {
              changeLang(next)
              notify('')
              save(languageKey, next)
            }
          } catch {
            notify(t('Language unavailable. Reload to try again.'))
          }
        }}
        printable={printable}
        reportMode={reportMode}
        setReportMode={setReportMode}
        onLibrary={() => setLibrary(true)}
        onCompare={add}
        projections={ready && (basic || report) ? projections : []}
        dark={theme === 'dark'}
        onTheme={changeTheme}
        onCurrency={(currency) => {
          set({ currency })
          notify(t('Display currency changed. No exchange rate applied.'))
        }}
        notify={notify}
      />
      {preview && (
        <aside className="preview-notice shell">
          <div>
            <strong>{t('Shared preview')}</strong>
            <span>{t('Your draft is unchanged.')}</span>
          </div>
          <button className="p-primary" disabled={!ready} onClick={() => setLibrary(true)}>
            {t('Save a copy')}
          </button>
          <button className="p-action" disabled={!ready} onClick={() => leavePreview(true)}>
            {t('Replace current plan')}
          </button>
          <button onClick={() => leavePreview(false)}>{t('Return to draft')}</button>
        </aside>
      )}
      <Navigation current={tab} onTab={navigate} />
      {library && (
        <Library
          preview={!!preview}
          data={data}
          ready={ready}
          close={() => setLibrary(false)}
          load={load}
        />
      )}
      <main className="shell">
        {!basic && (
          <>
            <div className="work-title">
              <h1>{tabLabel(tab)}</h1>
              <div>
                <button
                  className="edit-jump"
                  aria-label={t('Edit inputs')}
                  title={t('Edit inputs')}
                  onClick={() => {
                    const e = document.getElementById('parameters')
                    e?.scrollIntoView()
                    e?.querySelector<HTMLElement>('input,select,button')?.focus({
                      preventScroll: true,
                    })
                  }}
                >
                  <SlidersHorizontal size={17} aria-hidden="true" />
                  <span>{t('Edit inputs')}</span>
                </button>
                <button
                  aria-label={t('Reset')}
                  title={t('Reset')}
                  onClick={() =>
                    load(
                      { ...data, models: { ...models, [tab]: empty.models[tab] } },
                      t('Workspace reset.'),
                    )
                  }
                >
                  <RotateCcw size={17} aria-hidden="true" />
                  <span>{t('Reset')}</span>
                </button>
              </div>
            </div>
            <Suspense key={revision} fallback={<p role="status">{t('Loading…')}</p>}>
              {tab === 'goals' && (
                <Goals
                  {...common}
                  settings={models.goals}
                  onChange={(goals) => update({ ...data, models: { ...models, goals } })}
                />
              )}
              {tab === 'timeline' && (
                <Timeline
                  {...common}
                  settings={models.timeline}
                  onChange={(timeline) => update({ ...data, models: { ...models, timeline } })}
                />
              )}
              {tab === 'retirement' && (
                <Retirement
                  {...common}
                  settings={models.retirement}
                  onChange={(retirement) => update({ ...data, models: { ...models, retirement } })}
                />
              )}
              {tab === 'risk' && (
                <>
                  <Risk
                    {...common}
                    timeline={models.timeline}
                    retirement={models.retirement}
                    onViewSource={() => navigate(models.risk.source ?? 'calculator')}
                    settings={models.risk}
                    onChange={(risk) => update({ ...data, models: { ...models, risk } })}
                  />
                  <Replay
                    plan={plan}
                    currency={currency}
                    settings={models.risk}
                    timeline={models.timeline}
                    retirement={models.retirement}
                  />
                </>
              )}
            </Suspense>
          </>
        )}
        {basic && (
          <>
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
                      {t('Add plan')}
                    </button>
                  )}
                </div>
                <button
                  className="remove"
                  aria-label={t('Remove') + ' ' + planName(active)}
                  onClick={remove}
                >
                  <Trash2 size={16} />
                  <span>
                    {t('Remove')} {planName(active)}
                  </span>
                </button>
              </div>
            )}
            <div ref={workspace} className="workspace">
              {valid ? (
                <Results
                  key={lang}
                  projections={projections}
                  plan={plan}
                  active={active}
                  currency={currency}
                  mode={mode}
                  onMode={onMode}
                />
              ) : (
                <section className="paused" role="status">
                  <h1>{t('Projection paused')}</h1>
                  <p>
                    {(errors.plan && errorText(errors.plan)) ??
                      t('Correct the highlighted fields to resume calculation.')}
                  </p>
                </section>
              )}
              <PlanEditor
                balance={valid ? money(projections[active].final.closing, currency) : t('Paused')}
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
            <section className="details" aria-label={t('Details')}>
              {valid && plans.length > 1 && (
                <h2 className="plan-report" style={{ color: 'var(--plan-' + active + ')' }}>
                  {planName(active)} {t('report')}
                </h2>
              )}
              {valid && (
                <Breakdown
                  projection={projections[active]}
                  onExport={() => notify(t('CSV download started.'))}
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
          </>
        )}
        {(tab === 'calculator' || tab === 'timeline' || tab === 'retirement') && (
          <div className="analysis-link">
            <button
              className="p-action"
              disabled={!ready}
              onClick={() => {
                update({
                  ...data,
                  tab: 'risk',
                  models: { ...models, risk: { ...models.risk, source: tab } },
                })
                window.scrollTo(0, 0)
              }}
            >
              <ChartNoAxesCombined size={17} />
              {t('Analyze risk')} · {tabLabel(tab)}
            </button>
          </div>
        )}
        {printable && <PrintReport report={printable} currency={currency} />}
        <footer>
          Compound · Michail Athanasios Peppas
          <br />
          {basic
            ? t('Projections use constant return, fee, and inflation assumptions.')
            : t('Illustrative projections based on your assumptions.')}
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
                  notify(t('Previous settings restored.'))
                }}
              >
                {t('Undo')}
              </button>
            )}
            <button aria-label={t('Dismiss')} onClick={() => notify('')}>
              <X size={15} />
            </button>
          </div>
        )}
      </div>
    </>
  )
}
