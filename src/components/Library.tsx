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
import { t } from '../locale'
import { money, duration, planName } from '../format'
import { download } from '../reports'
import { tabLabel } from './Navigation'
import { calculate } from '../finance'
import { goalTarget } from '../planning/goals'
import { timeline } from '../planning/timeline'
import { projectRetirement } from '../planning/retirement'

interface Props {
  data: Session
  ready: boolean
  close: () => void
  load: (next: Session, message: string) => void
}

function compare(entry: SavedPlan) {
  const { calculator: c, models } = entry.data
  const plan = c.plans[c.active]
  const final = calculate(plan).final
  let retirement
  try {
    retirement = projectRetirement(models.retirement).atRetirement
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
  }
  const fmt = (n: number) => money(n, c.currency)
  function checked(fn: () => number) {
    try {
      return fmt(fn())
    } catch (error) {
      if (!(error instanceof RangeError)) throw error
      return t('Outside range', 'Εκτός ορίων')
    }
  }
  return [
    entry.name,
    duration(final.month),
    fmt(final.closing),
    fmt(final.earnings),
    fmt(goalTarget(models.goals)),
    checked(() => timeline(plan.initial, models.timeline).final.closing),
    retirement ? fmt(retirement.balance) : '—',
    retirement ? fmt(retirement.required) : '—',
  ]
}

export function Library({ data, ready, close, load }: Props) {
  const modal = useRef<HTMLDialogElement>(null)
  const upload = useRef<HTMLInputElement>(null)
  const [raw, setRaw] = useState(() => read(libraryKey))
  const entries = useMemo(() => (raw ? parseBackup(raw) : []), [raw])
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
  const comparison = useMemo(() => (selected.length >= 2 ? selected.map(compare) : []), [selected])
  const options = templates()
  const labels = [
    t('Name', 'Όνομα'),
    t('Duration', 'Διάρκεια'),
    t('Calculator balance', 'Υπόλοιπο υπολογιστή'),
    t('Net earnings', 'Καθαρά κέρδη'),
    t('Goal target', 'Στόχος'),
    t('Timeline balance', 'Υπόλοιπο χρονοδιαγράμματος'),
    t('At retirement', 'Στη σύνταξη'),
    t('Required capital', 'Απαιτούμενο κεφάλαιο'),
  ]
  const list = entries ?? []
  function commit(next: SavedPlan[], msg: string) {
    if (!entries) return
    if (next.length > limit) {
      setNotice(t('Up to 40 saved plans.', 'Έως 40 αποθηκευμένα πλάνα.'))
      return
    }
    const value = next.length ? backup(next) : ''
    if (raw !== read(libraryKey)) {
      setNotice(
        t(
          'Plans changed in another tab. Reopen My plans.',
          'Τα πλάνα άλλαξαν σε άλλη καρτέλα. Ανοίξτε τα ξανά.',
        ),
      )
      return
    }
    if (!save(libraryKey, value)) {
      setNotice(
        t(
          'Browser storage is unavailable. Download a JSON backup.',
          'Μη διαθέσιμος χώρος. Αποθηκεύστε αντίγραφο JSON.',
        ),
      )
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
      setNotice(
        t('Use a unique name of 1–60 characters.', 'Δώστε μοναδικό όνομα με 1–60 χαρακτήρες.'),
      )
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
      commit(next, t('Imported plans', 'Εισαχθέντα πλάνα') + ' · ' + incoming.length)
    } catch {
      setNotice(
        t(
          'Invalid JSON backup. No plans changed.',
          'Μη έγκυρο αρχείο JSON. Δεν έγινε καμία αλλαγή.',
        ),
      )
    }
  }
  return (
    <dialog className="library" ref={modal} aria-labelledby="library-title" onCancel={close}>
      <div className="library-top">
        <h2 id="library-title">{t('My plans', 'Τα πλάνα μου')}</h2>
        <button aria-label={t('Close', 'Κλείσιμο')} onClick={close}>
          <X size={20} />
        </button>
      </div>
      <p className="p-sub">
        {t(
          'The working plan saves automatically on this device. Save a named copy to keep all five workspaces together.',
          'Το τρέχον πλάνο αποθηκεύεται αυτόματα στη συσκευή σας. Κρατήστε ένα αντίγραφο και των πέντε ενοτήτων με δικό του όνομα.',
        )}
      </p>
      <form
        className="library-form"
        onSubmit={(e) => {
          e.preventDefault()
          const valid = checkName(name)
          if (valid && ready)
            commit([...list, { name: valid, data }], t('Saved', 'Αποθηκεύτηκε') + ' · ' + valid)
        }}
      >
        <label className="p-field">
          {t('Plan name', 'Όνομα πλάνου')}
          <input maxLength={60} required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="p-primary" disabled={!ready || !entries}>
          <Save size={17} />
          {t('Save a copy', 'Αποθήκευση αντιγράφου')}
        </button>
      </form>
      {!ready && (
        <p className="p-error">
          {t(
            'Correct input errors before saving.',
            'Διορθώστε τα σφάλματα πριν από την αποθήκευση.',
          )}
        </p>
      )}
      <div className="library-form">
        <label className="p-field">
          {t('New plan from template', 'Νέο πλάνο από πρότυπο')}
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
          onClick={() => load(options[preset].data, options[preset].name)}
        >
          <FolderPlus size={17} />
          {t('New plan', 'Νέο πλάνο')}
        </button>
      </div>
      {entries === null && (
        <p className="p-error">
          {t(
            'Saved plans could not be read. Export the original data for recovery.',
            'Δεν ήταν δυνατή η ανάγνωση των πλάνων. Εξαγάγετε τα αρχικά δεδομένα.',
          )}
        </p>
      )}
      <div className="library-tools">
        <button className="p-action" disabled={!entries} onClick={() => upload.current?.click()}>
          <Upload size={16} />
          {t('Import JSON', 'Εισαγωγή JSON')}
        </button>
        <input
          hidden
          ref={upload}
          type="file"
          accept=".json,application/json"
          aria-label={t('Choose backup', 'Επιλογή αντιγράφου')}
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
          {t('Export all', 'Εξαγωγή όλων')}
        </button>
      </div>
      {notice && (
        <p className="library-note" role="status">
          {notice}
        </p>
      )}
      {!!list.length && (
        <p className="p-sub">
          {t(
            'Select two or three plans to compare. Open a copy to edit it.',
            'Επιλέξτε δύο ή τρία πλάνα για σύγκριση. Ανοίξτε αντίγραφο για επεξεργασία.',
          )}
        </p>
      )}
      {comparison.length > 0 && (
        <div
          className="p-table"
          tabIndex={0}
          role="region"
          aria-label={t('Saved comparison', 'Σύγκριση πλάνων')}
        >
          <table>
            <thead>
              <tr>
                <th>{labels[0]}</th>
                {comparison.map((c) => (
                  <th key={c[0]}>{c[0]}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {labels.slice(1).map((label, i) => (
                <tr key={label}>
                  <th>{label}</th>
                  {comparison.map((c) => (
                    <td key={c[0]}>{c[i + 1]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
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
              {t('Compare in calculator', 'Σύγκριση στον υπολογιστή')}
            </button>
          ) : (
            <p className="p-sub">
              {t('Different currencies. No conversion.', 'Διαφορετικά νομίσματα χωρίς μετατροπή.')}
            </p>
          )}
        </div>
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
                aria-label={t('Compare ', 'Σύγκριση ') + entry.name}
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
                onClick={() => load(entry.data, t('Opened', 'Άνοιγμα') + ' · ' + entry.name)}
              >
                {t('Open', 'Άνοιγμα')}
              </button>
              <button
                aria-label={t('Update ', 'Ενημέρωση ') + entry.name}
                title={t('Replace with working plan', 'Αντικατάσταση με το τρέχον πλάνο')}
                disabled={!ready}
                onClick={() => change({ target: entry, action: 'update' })}
              >
                <Save size={17} />
              </button>
              <button
                aria-label={t('Duplicate ', 'Αντιγραφή ') + entry.name}
                title={t('Duplicate', 'Αντιγραφή')}
                onClick={() =>
                  commit(
                    [...list, { ...entry, name: uniqueName(entry.name, list) }],
                    t('Plan duplicated.', 'Δημιουργήθηκε αντίγραφο.'),
                  )
                }
              >
                <Copy size={17} />
              </button>
              <button
                aria-label={t('Rename ', 'Μετονομασία ') + entry.name}
                title={t('Rename', 'Μετονομασία')}
                onClick={() => {
                  rename(entry.name)
                  change({ target: entry, action: 'rename' })
                }}
              >
                <Pencil size={17} />
              </button>
              <button
                aria-label={t('Export ', 'Εξαγωγή ') + entry.name}
                title={t('Export JSON', 'Εξαγωγή JSON')}
                onClick={() => download('compound-plan.json', backup([entry]), 'application/json')}
              >
                <Download size={17} />
              </button>
              <button
                aria-label={t('Delete ', 'Διαγραφή ') + entry.name}
                title={t('Delete', 'Διαγραφή')}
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
                      t('Plan deleted.', 'Το πλάνο διαγράφηκε.'),
                    )
                  else if (edit.action === 'update')
                    commit(
                      list.map((x) => (x === entry ? { ...entry, data } : x)),
                      t('Plan updated.', 'Το πλάνο ενημερώθηκε.'),
                    )
                  else {
                    const valid = checkName(newName, entry)
                    if (valid)
                      commit(
                        list.map((x) => (x === entry ? { ...entry, name: valid } : x)),
                        t('Plan renamed.', 'Το πλάνο μετονομάστηκε.'),
                      )
                  }
                }}
              >
                {edit.action === 'rename' ? (
                  <label className="p-field">
                    {t('New name', 'Νέο όνομα')}
                    <input
                      maxLength={60}
                      required
                      value={newName}
                      onChange={(e) => rename(e.target.value)}
                    />
                  </label>
                ) : edit.action === 'delete' ? (
                  t('Delete this saved copy?', 'Διαγραφή αντιγράφου;')
                ) : (
                  t('Replace this copy with the working plan?', 'Αντικατάσταση με το τρέχον πλάνο;')
                )}
                <button className="p-primary">
                  <Check size={16} />
                  {t('Confirm', 'Επιβεβαίωση')}
                </button>
                <button type="button" onClick={() => change(null)}>
                  {t('Cancel', 'Ακύρωση')}
                </button>
              </form>
            )}
          </div>
        )
      })}
    </dialog>
  )
}
