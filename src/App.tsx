import { useEffect, useMemo, useState, useRef, useCallback, lazy, Suspense } from 'react'
import { t, language, languageKey, errorText } from './locale'
import { empty, draftKey, validModels, type Session, type Tab, type initialState } from './library'
import { Navigation, tabLabel } from './components/Navigation'
import { Library } from './components/Library'
import type { Report } from './workspaces/shared'
import { PrintReport } from './components/PrintReport'
import { Plus, Trash2, X } from 'lucide-react'
import { defaults, project, save, storageKey, themeKey, type Settings } from './state'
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
  const [includeRows, setIncludeRows] = useState(true)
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
  const ready = valid && validModels(models)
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
      notify(
        t(
          'Browser storage is unavailable. Changes last until reload.',
          'Η αποθήκευση δεν είναι διαθέσιμη. Οι αλλαγές ισχύουν μέχρι την ανανέωση.',
        ),
      )
  }
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'dark' ? '#09191e' : '#e1f1ed')
  }, [theme])
  useEffect(() => {
    if (
      ready &&
      (!save(storageKey, JSON.stringify(settings)) ||
        !save(draftKey, JSON.stringify({ version: 2, tab, models })))
    ) {
      const id = setTimeout(
        () =>
          notify(
            t(
              'Storage is unavailable. Copy a link to keep this plan.',
              'Η αποθήκευση δεν είναι διαθέσιμη. Αντιγράψτε έναν σύνδεσμο για να κρατήσετε το πλάνο.',
            ),
          ),
        100,
      )
      return () => clearTimeout(id)
    }
  }, [settings, ready, tab, models])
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
    notify(planName(active) + t(' removed.', ' διαγράφηκε.'), data)
  }
  function reset() {
    set(defaults)
    bump((n) => n + 1)
    notify(t('Calculator reset.', 'Έγινε επαναφορά.'), data)
  }
  function onMode(mode: Mode) {
    set({ mode })
  }
  function navigate(next: Tab) {
    if (!ready) {
      notify(t('Correct the highlighted fields first.', 'Διορθώστε πρώτα τα πεδία με σφάλματα.'))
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
        t('Applied to calculator.', 'Εφαρμόστηκε στον υπολογιστή.'),
      ),
  }
  return (
    <>
      <a className="skip" href={basic ? '#plan' : '#parameters'}>
        {t('Skip to investment plan', 'Μετάβαση στις ρυθμίσεις')}
      </a>
      <Header
        data={data}
        report={report}
        onLanguage={() => {
          const next = lang === 'en' ? 'el' : 'en'
          document.documentElement.lang = next
          changeLang(next)
          save(languageKey, next)
        }}
        onLibrary={() => setLibrary(true)}
        includeRows={includeRows}
        setIncludeRows={setIncludeRows}
        onCompare={add}
        projections={ready && (basic || report) ? projections : []}
        dark={theme === 'dark'}
        onTheme={changeTheme}
        onCurrency={(currency) => {
          set({ currency })
          notify(
            t(
              'Display currency changed. No exchange rate applied.',
              'Το νόμισμα άλλαξε χωρίς μετατροπή ποσών.',
            ),
          )
        }}
        notify={notify}
      />
      <Navigation current={tab} onTab={navigate} />
      {library && <Library data={data} ready={ready} close={() => setLibrary(false)} load={load} />}
      <main className="shell">
        {!basic && (
          <>
            <div className="work-title">
              <h1>{tabLabel(tab)}</h1>
              <div>
                <button
                  className="edit-jump"
                  onClick={() => {
                    const e = document.getElementById('parameters')
                    e?.scrollIntoView()
                    e?.querySelector<HTMLElement>('input,select,button')?.focus({
                      preventScroll: true,
                    })
                  }}
                >
                  {t('Edit inputs', 'Ρυθμίσεις')}
                </button>
                <button
                  onClick={() =>
                    load(
                      { ...data, models: { ...models, [tab]: empty.models[tab] } },
                      t('Workspace reset.', 'Επαναφορά ρυθμίσεων.'),
                    )
                  }
                >
                  {t('Reset', 'Επαναφορά')}
                </button>
              </div>
            </div>
            <Suspense key={revision} fallback={<p role="status">{t('Loading…', 'Φόρτωση…')}</p>}>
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
                    settings={models.risk}
                    onChange={(risk) => update({ ...data, models: { ...models, risk } })}
                  />
                  <Replay plan={plan} currency={currency} />
                </>
              )}
            </Suspense>
            {report && (
              <PrintReport report={report} currency={currency} includeRows={includeRows} />
            )}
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
                      {t('Add plan', 'Νέο πλάνο')}
                    </button>
                  )}
                </div>
                <button
                  className="remove"
                  aria-label={t('Remove ', 'Αφαίρεση ') + planName(active)}
                  onClick={remove}
                >
                  <Trash2 size={16} />
                  <span>
                    {t('Remove', 'Αφαίρεση')} {planName(active)}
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
                  <h1>{t('Projection paused', 'Η προβολή διακόπηκε')}</h1>
                  <p>
                    {(errors.plan && errorText(errors.plan)) ??
                      t(
                        'Correct the highlighted fields to resume calculation.',
                        'Διορθώστε τα επισημασμένα πεδία για να συνεχίσετε.',
                      )}
                  </p>
                </section>
              )}
              <PlanEditor
                balance={
                  valid
                    ? money(projections[active].final.closing, currency)
                    : t('Paused', 'Σε παύση')
                }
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
            <section className="details" aria-label={t('Details', 'Λεπτομέρειες')}>
              {valid && plans.length > 1 && (
                <h2 className="plan-report" style={{ color: 'var(--plan-' + active + ')' }}>
                  {planName(active)} {t('report', '· αναφορά')}
                </h2>
              )}
              {valid && (
                <Breakdown
                  projection={projections[active]}
                  onExport={() => notify(t('CSV download started.', 'Έναρξη λήψης CSV.'))}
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
        <footer>
          Compound · Michail Athanasios Peppas
          <br />
          {basic
            ? t(
                'Projections use constant return, fee, and inflation assumptions.',
                'Οι αποδόσεις, οι χρεώσεις και ο πληθωρισμός παραμένουν σταθερά.',
              )
            : t(
                'Illustrative projections based on your assumptions.',
                'Ενδεικτικές προβολές με βάση τις παραδοχές σας.',
              )}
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
                  notify(
                    t('Previous settings restored.', 'Έγινε επαναφορά των προηγούμενων ρυθμίσεων.'),
                  )
                }}
              >
                {t('Undo', 'Αναίρεση')}
              </button>
            )}
            <button aria-label={t('Dismiss', 'Κλείσιμο')} onClick={() => notify('')}>
              <X size={15} />
            </button>
          </div>
        )}
      </div>
    </>
  )
}
