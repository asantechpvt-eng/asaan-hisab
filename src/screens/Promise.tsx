import { useState } from 'react'
import type { SpendingPromise } from '../lib/types'
import { useStore } from '../lib/store'
import { promiseHistory, promisePeriodLabel, promiseStatus } from '../lib/promises'
import { formatPKR, parseRupees, paisaToInput, todayISO } from '../lib/format'
import { uid } from '../lib/defaults'
import { Card, EmptyState, Field, GhostButton, Modal, Pill, PrimaryButton, ProgressBar, SmallButton, inputCls } from '../components/ui'
import { categoryIcon, Icon } from '../components/icons'

export function PromiseScreen() {
  const { data } = useStore()
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<SpendingPromise | null>(null)

  return (
    <div className="space-y-4">
      <p className="px-0.5 text-sm text-gray-500">
        Make a promise to yourself — like “at most Rs 2,000 on eating out each week”. The app watches your spending and tells you if the promise breaks.
      </p>

      {data.promises.length === 0 ? (
        <Card>
          <EmptyState icon="shield" title="No promises yet" body="Tap Make a Promise and pick a limit. Small promise, big saving." />
        </Card>
      ) : (
        <div className="space-y-3">
          {data.promises.map((p) => (
            <PromiseCard key={p.id} promise={p} onEdit={() => setEditing(p)} />
          ))}
        </div>
      )}

      <PrimaryButton onClick={() => setShowForm(true)}>Make a Promise</PrimaryButton>

      {showForm ? <PromiseForm onDone={() => setShowForm(false)} /> : null}
      {editing ? <PromiseForm existing={editing} onDone={() => setEditing(null)} /> : null}
    </div>
  )
}

function PromiseCard({ promise, onEdit }: { promise: SpendingPromise; onEdit: () => void }) {
  const { data, update } = useStore()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const status = promiseStatus(data, promise)
  const history = promiseHistory(data, promise)
  const category = promise.categoryId ? data.categories.find((c) => c.id === promise.categoryId) : undefined
  const matchLabel = category ? category.name : `word “${promise.keyword}” in note`
  const periodWord = promise.period === 'week' ? 'This week' : 'This month'

  async function deletePromise() {
    await update({ ...data, promises: data.promises.filter((p) => p.id !== promise.id) })
    setConfirmDelete(false)
  }

  return (
    <Card className="!p-4">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#130B59]/10 text-[#130B59]">
          <Icon name={category ? categoryIcon(category.id, category.name) : 'shield'} size={21} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate font-extrabold text-[#222222]">{promise.name}</div>
          <div className="text-xs text-gray-400">
            At most {formatPKR(promise.limit)} on {matchLabel} · {promise.period === 'week' ? 'each week' : 'each month'}
          </div>
        </div>
        {status.broken ? <Pill tone="red" className="shrink-0">Broken</Pill> : <Pill tone="green" className="shrink-0">On track</Pill>}
      </div>

      <div className="mt-3.5">
        <ProgressBar pct={status.pct} color={status.broken ? '#dc2626' : undefined} />
        <div className="mt-2 flex items-center justify-between gap-3 text-[13px]">
          <span className="min-w-0 truncate font-bold text-[#222222]">{formatPKR(status.spent)} spent</span>
          {status.broken ? (
            <span className="shrink-0 font-bold text-red-600">Promise broken — {formatPKR(status.over)} over</span>
          ) : (
            <span className="shrink-0 font-semibold text-gray-500">{formatPKR(status.remaining)} left · {status.daysLeft} day{status.daysLeft === 1 ? '' : 's'} to go</span>
          )}
        </div>
        <div className="mt-0.5 text-[11px] text-gray-400">{periodWord}: {promisePeriodLabel(promise, status.periodStart)}</div>
      </div>

      {history.length > 0 ? (
        <div className="mt-3.5 border-t border-[#f0f4f1] pt-3">
          <div className="text-[11px] font-bold uppercase tracking-wide text-gray-400">Past {promise.period === 'week' ? 'weeks' : 'months'}</div>
          <div className="mt-1.5 space-y-1">
            {history.slice(0, 4).map((h) => (
              <div key={h.periodStart} className="flex items-center justify-between text-[13px]">
                <span className="text-gray-600">{promisePeriodLabel(promise, h.periodStart)}</span>
                <span className="flex items-center gap-2">
                  <span className="font-semibold text-gray-500">{formatPKR(h.spent)}</span>
                  <Pill tone={h.kept ? 'green' : 'red'}>{h.kept ? 'Kept' : 'Broken'}</Pill>
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mt-3.5 flex gap-2">
        <SmallButton onClick={onEdit}>Edit</SmallButton>
        <SmallButton tone="danger" onClick={() => setConfirmDelete(true)}>Delete</SmallButton>
      </div>

      {confirmDelete ? (
        <Modal title="Delete Promise" onClose={() => setConfirmDelete(false)}>
          <div className="space-y-3">
            <p className="text-sm text-gray-700">Delete the promise “{promise.name}”? Your expenses stay safe. This cannot be undone.</p>
            <GhostButton danger onClick={() => void deletePromise()}>Yes, Delete</GhostButton>
            <GhostButton onClick={() => setConfirmDelete(false)}>Cancel</GhostButton>
          </div>
        </Modal>
      ) : null}
    </Card>
  )
}

function PromiseForm({ existing, onDone }: { existing?: SpendingPromise; onDone: () => void }) {
  const { data, update } = useStore()
  const [name, setName] = useState(existing?.name ?? '')
  const [matchBy, setMatchBy] = useState<'category' | 'word'>(existing?.keyword ? 'word' : 'category')
  const [categoryId, setCategoryId] = useState(existing?.categoryId ?? data.categories[0]?.id ?? '')
  const [keyword, setKeyword] = useState(existing?.keyword ?? '')
  const [limit, setLimit] = useState(existing ? paisaToInput(existing.limit) : '')
  const [period, setPeriod] = useState<'week' | 'month'>(existing?.period ?? 'week')
  const [error, setError] = useState('')

  async function save() {
    if (!name.trim()) return setError('Please give your promise a name.')
    const limitPaisa = parseRupees(limit)
    if (Number.isNaN(limitPaisa) || limitPaisa <= 0) return setError('Please enter a valid limit.')
    if (matchBy === 'category' && !categoryId) return setError('Please pick a category.')
    if (matchBy === 'word' && !keyword.trim()) return setError('Please write the word to watch for.')
    const promise: SpendingPromise = {
      id: existing?.id ?? uid(),
      name: name.trim(),
      categoryId: matchBy === 'category' ? categoryId : undefined,
      keyword: matchBy === 'word' ? keyword.trim() : undefined,
      limit: limitPaisa,
      period,
      startDate: existing?.startDate ?? todayISO(),
      createdAt: existing?.createdAt ?? Date.now(),
    }
    const promises = existing ? data.promises.map((p) => (p.id === existing.id ? promise : p)) : [...data.promises, promise]
    await update({ ...data, promises })
    onDone()
  }

  return (
    <Modal title={existing ? 'Edit Promise' : 'Make a Promise'} onClose={onDone}>
      <div className="space-y-4">
        <Field label="Promise name">
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Less eating out" autoFocus={!existing} />
        </Field>

        <div>
          <div className="mb-2 text-sm font-bold text-[#222222]">Watch spending on…</div>
          <div className="grid grid-cols-2 rounded-full bg-[#eef3f0] p-1.5">
            {(['category', 'word'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMatchBy(m)}
                className={`rounded-full py-3 text-sm font-extrabold transition ${matchBy === m ? 'bg-[#130B59] text-white shadow' : 'text-gray-500'}`}
              >
                {m === 'category' ? 'A category' : 'A word in notes'}
              </button>
            ))}
          </div>
        </div>

        {matchBy === 'category' ? (
          <Field label="Category">
            <select className={inputCls} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {data.categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </Field>
        ) : (
          <Field label="Word in the note">
            <input className={inputCls} value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="e.g. chai" />
          </Field>
        )}

        <Field label="Spend at most (Rs)">
          <input className={`${inputCls} py-3.5 text-center text-[26px] font-extrabold`} value={limit} onChange={(e) => setLimit(e.target.value)} inputMode="decimal" placeholder="0" />
        </Field>

        <div>
          <div className="mb-2 text-sm font-bold text-[#222222]">Time</div>
          <div className="grid grid-cols-2 rounded-full bg-[#eef3f0] p-1.5">
            {(['week', 'month'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`rounded-full py-3 text-sm font-extrabold transition ${period === p ? 'bg-[#007D51] text-white shadow' : 'text-gray-500'}`}
              >
                {p === 'week' ? 'Each week' : 'Each month'}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-gray-400">
            A week runs Monday to Sunday. Spending from the start of this {period} counts.
          </p>
        </div>

        {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}
        <PrimaryButton onClick={() => void save()}>{existing ? 'Save Changes' : 'Make Promise'}</PrimaryButton>
        <GhostButton onClick={onDone}>Cancel</GhostButton>
      </div>
    </Modal>
  )
}
