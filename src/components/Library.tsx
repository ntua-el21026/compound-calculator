import { useState, useRef, useEffect, useMemo } from 'react'
import { X, Copy, Trash2, Pencil, Download, Upload, FolderPlus, Save, Check } from 'lucide-react'
import {
  backup,
  libraryKey,
  parseBackup,
  templates,
  uniqueName,
  limit,
  normalizeName,
  usableName,
  maxBackup,
  type Session,
  type SavedPlan,
} from '../library'
import { read, save } from '../state'
import { t, localeTag } from '../locale'
import { planName } from '../format'
import { download } from '../reports'
import { tabLabel } from './Navigation'
import { PlanComparison } from './PlanComparison'
interface Props {
  preview: boolean
  data: Session
  ready: boolean
  close: () => void
  load: (next: Session, message: string) => void
}

export function Library({ preview, data, ready, close, load }: Props) {
  const modal = useRef<HTMLDialogElement>(null)
  const upload = useRef<HTMLInputElement>(null)
  const [raw, setRaw] = useState(() => read(libraryKey))
  const entries = useMemo(() => (raw ? parseBackup(raw) : []), [raw])
  const comparison = useRef<HTMLDivElement>(null)
  const [selected, select] = useState<SavedPlan[]>([])
  const [name, setName] = useState('')
  const [notice, setNotice] = useState('')
  const [edit, change] = useState<{
    target: SavedPlan
    action: 'rename' | 'delete' | 'update'
  } | null>(null)
  const [newName, rename] = useState('')
  const [preset, pick] = useState(0)
  useEffect(() => {
    modal.current?.showModal()
  }, [])
  const options = templates()
  const list = entries ?? []
  function commit(next: SavedPlan[], msg: string) {
    if (!entries) return
    if (next.length > limit) {
      setNotice(t('Up to 40 saved plans.'))
      return
    }
    const value = next.length ? backup(next) : ''
    if (raw !== read(libraryKey)) {
      setNotice(t('Plans changed in another tab. Reopen My plans.'))
      return
    }
    if (!save(libraryKey, value)) {
      setNotice(t('Browser storage is unavailable. Download a JSON backup.'))
      return
    }
    setRaw(value)
    select([])
    change(null)
    setNotice(msg)
    setName('')
  }
  function checkName(input: string, omit?: SavedPlan) {
    const value = normalizeName(input)
    if (
      !usableName(value) ||
      list.some((e) => e !== omit && e.name.toLowerCase() === value.toLowerCase())
    ) {
      setNotice(t('Use a unique name of 1–60 characters.'))
      return
    }
    return value
  }
  async function importPlans(file: File) {
    try {
      const incoming = file.size <= maxBackup ? parseBackup(await file.text()) : null
      if (!incoming) throw new RangeError()
      const next = [...list]
      for (const entry of incoming) next.push({ ...entry, name: uniqueName(entry.name, next) })
      commit(next, t('Imported plans') + ' · ' + incoming.length)
    } catch {
      setNotice(t('Invalid JSON backup. No plans changed.'))
    }
  }
  return (
    <dialog className="library" ref={modal} aria-labelledby="library-title" onCancel={close}>
      <div className="library-top">
        <h2 id="library-title">{t('My plans')}</h2>
        {selected.length > 1 && (
          <button
            className="p-action jump-compare"
            onClick={(event) => {
              const panel = comparison.current
              const title = event.currentTarget.parentElement
              if (!panel || !title) return
              panel.style.scrollMarginBlockStart = title.offsetHeight + 6 + 'px'
              panel.focus({ preventScroll: true })
              panel.scrollIntoView({ block: 'start' })
            }}
          >
            {t('Compare')} ({selected.length.toLocaleString(localeTag())})
          </button>
        )}
        <button aria-label={t('Close')} onClick={close}>
          <X size={20} />
        </button>
      </div>
      <p className="p-sub">
        {preview
          ? t('Your draft is unchanged.')
          : t(
              'The working plan saves automatically on this device. Save a named copy to keep all five workspaces together.',
            )}
      </p>
      <form
        className="library-form"
        onSubmit={(e) => {
          e.preventDefault()
          const valid = checkName(name)
          if (valid && ready) commit([...list, { name: valid, data }], t('Saved') + ' · ' + valid)
        }}
      >
        <label className="p-field">
          {t('Plan name')}
          <input maxLength={60} required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="p-primary" disabled={!ready || !entries}>
          <Save size={17} />
          {t('Save a copy')}
        </button>
      </form>
      {!ready && <p className="p-error">{t('Correct input errors before saving.')}</p>}
      <div className="library-form">
        <label className="p-field">
          {t('New plan from template')}
          <select value={preset} onChange={(e) => pick(+e.target.value)}>
            {options.map((o, i) => (
              <option value={i} key={i}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
        <button
          className="p-action"
          onClick={() =>
            load(
              {
                ...options[preset].data,
                calculator: {
                  ...options[preset].data.calculator,
                  currency: data.calculator.currency,
                },
              },
              options[preset].name,
            )
          }
        >
          <FolderPlus size={17} />
          {t('New plan')}
        </button>
      </div>
      {entries === null && (
        <p className="p-error">
          {t('Saved plans could not be read. Export the original data for recovery.')}
        </p>
      )}
      <div className="library-tools">
        <button className="p-action" disabled={!entries} onClick={() => upload.current?.click()}>
          <Upload size={16} />
          {t('Import JSON')}
        </button>
        <input
          hidden
          ref={upload}
          type="file"
          accept=".json,application/json"
          aria-label={t('Choose backup')}
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void importPlans(f)
            e.target.value = ''
          }}
        />
        <button
          className="p-action"
          disabled={!raw}
          onClick={() => download('compound-plans.json', raw!, 'application/json')}
        >
          <Download size={16} />
          {t('Export all')}
        </button>
      </div>
      {notice && (
        <p className="library-note" role="status">
          {notice}
        </p>
      )}
      {!!list.length && (
        <p className="p-sub">
          {t('Select two or three plans to compare. Open a copy to edit it.')}
        </p>
      )}
      {list.map((entry) => {
        const checked = selected.includes(entry)
        return (
          <div key={entry.name} className="saved-entry">
            <label>
              <input
                type="checkbox"
                checked={checked}
                disabled={!checked && selected.length === 3}
                aria-label={t('Compare') + ' ' + entry.name}
                onChange={() =>
                  select(checked ? selected.filter((e) => e !== entry) : [...selected, entry])
                }
              />
              <span>
                {entry.name}
                <small>
                  {tabLabel(entry.data.tab)} · {entry.data.calculator.currency}
                </small>
              </span>
            </label>
            <div>
              <button
                className="p-action"
                onClick={() => load(entry.data, t('Opened') + ' · ' + entry.name)}
              >
                {t('Open')}
              </button>
              <button
                aria-label={t('Update') + ' ' + entry.name}
                title={t('Replace with working plan')}
                disabled={!ready}
                onClick={() => change({ target: entry, action: 'update' })}
              >
                <Save size={17} />
              </button>
              <button
                aria-label={t('Duplicate') + ' ' + entry.name}
                title={t('Duplicate')}
                onClick={() =>
                  commit(
                    [...list, { ...entry, name: uniqueName(entry.name, list) }],
                    t('Plan duplicated.'),
                  )
                }
              >
                <Copy size={17} />
              </button>
              <button
                aria-label={t('Rename') + ' ' + entry.name}
                title={t('Rename')}
                onClick={() => {
                  rename(entry.name)
                  change({ target: entry, action: 'rename' })
                }}
              >
                <Pencil size={17} />
              </button>
              <button
                aria-label={t('Export') + ' ' + entry.name}
                title={t('Export JSON')}
                onClick={() => download('compound-plan.json', backup([entry]), 'application/json')}
              >
                <Download size={17} />
              </button>
              <button
                aria-label={t('Delete') + ' ' + entry.name}
                title={t('Delete')}
                onClick={() => change({ target: entry, action: 'delete' })}
              >
                <Trash2 size={17} />
              </button>
            </div>
            {edit?.target === entry && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (edit.action === 'delete')
                    commit(
                      list.filter((x) => x !== entry),
                      t('Plan deleted.'),
                    )
                  else if (edit.action === 'update')
                    commit(
                      list.map((x) => (x === entry ? { ...entry, data } : x)),
                      t('Plan updated.'),
                    )
                  else {
                    const valid = checkName(newName, entry)
                    if (valid)
                      commit(
                        list.map((x) => (x === entry ? { ...entry, name: valid } : x)),
                        t('Plan renamed.'),
                      )
                  }
                }}
              >
                {edit.action === 'rename' ? (
                  <label className="p-field">
                    {t('New name')}
                    <input
                      maxLength={60}
                      required
                      value={newName}
                      onChange={(e) => rename(e.target.value)}
                    />
                  </label>
                ) : edit.action === 'delete' ? (
                  t('Delete this saved copy?')
                ) : (
                  t('Replace this copy with the working plan?')
                )}
                <button className="p-primary">
                  <Check size={16} />
                  {t('Confirm')}
                </button>
                <button type="button" onClick={() => change(null)}>
                  {t('Cancel')}
                </button>
              </form>
            )}
          </div>
        )
      })}
      {selected.length > 1 && (
        <div
          ref={comparison}
          className="p-table"
          tabIndex={0}
          role="region"
          aria-label={t('Saved comparison')}
        >
          <PlanComparison selected={selected} />
          {selected.every(
            (e) => e.data.calculator.currency === selected[0].data.calculator.currency,
          ) ? (
            <button
              className="p-primary"
              onClick={() =>
                load(
                  {
                    ...selected[0].data,
                    tab: 'calculator',
                    calculator: {
                      ...selected[0].data.calculator,
                      active: 0,
                      plans: selected.map(({ data: { calculator: c } }) => c.plans[c.active]),
                    },
                  },
                  selected.map((e, i) => planName(i) + ' · ' + e.name).join(' / '),
                )
              }
            >
              {t('Compare in calculator')}
            </button>
          ) : (
            <p className="p-sub">{t('Different currencies. No conversion.')}</p>
          )}
        </div>
      )}
    </dialog>
  )
}
