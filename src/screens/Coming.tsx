import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { comingSorted, comingTotal, daysUntil } from '../lib/coming'
import { formatDateLabel, formatPKR, parseRupees, todayISO } from '../lib/format'
import { uid } from '../lib/defaults'
import { Card, EmptyState, Field, GhostButton, HeroCard, Modal, Pill, PrimaryButton, SmallButton, inputCls } from '../components/ui'

/**
 * Coming Big Expenses — write big costs in advance. Display +
 * reminder only: this never changes Today's Limit (documented).
 */
export function ComingScreen() {
  const { data, update } = useStore()
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayISO())
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  const items = useMemo(() => comingSorted(data), [data])
  const total = useMemo(() => comingTotal(data), [data])

  async function save() {
    const value = parseRupees(amount) ?? 0
    if (!name.trim()) return setError('Give it a name, like "School fees".')
    if (value <= 0) return setError('Enter the amount.')
    if (!date) return setError('Pick the date.')
    await update({
      ...data,
      comingExpenses: [...data.comingExpenses, { id: uid(), name: name.trim(), amount: value, date, note: note.trim(), createdAt: Date.now() }],
    })
    setName('')
    setAmount('')
    setNote('')
    setError('')
    setShowForm(false)
  }

  async function remove(id: string) {
    await update({ ...data, comingExpenses: data.comingExpenses.filter((c) => c.id !== id) })
  }

  return (
    <div className="space-y-4">
      <HeroCard navy>
        <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">Keep aside</div>
        <div className="mt-1.5 text-[30px] font-extrabold leading-none tracking-tight">{formatPKR(total)}</div>
        <div className="mt-1.5 text-xs font-medium text-white/75">For {items.length} coming expense{items.length === 1 ? '' : 's'}</div>
      </HeroCard>

      <p className="px-0.5 text-[13px] leading-relaxed text-gray-500">
        Write big expenses before they come — fees, Eid, a repair. The app reminds you when the date is near. This does not change your daily limit.
      </p>

      {items.length === 0 ? (
        <Card>
          <EmptyState icon="calendar" title="No big expenses yet" body="Add the next big expense so the month does not surprise you." />
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((c) => {
            const days = daysUntil(c.date)
            return (
              <Card key={c.id} className="!p-4">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-extrabold text-[#222222]">{c.name}</div>
                    <div className="mt-0.5 truncate text-xs text-gray-400">{formatDateLabel(c.date)}{c.note ? ` · ${c.note}` : ''}</div>
                    <span className="mt-2 inline-flex">
                      {days < 0 ? (
                        <Pill tone="red">Date passed</Pill>
                      ) : days === 0 ? (
                        <Pill tone="red">Today</Pill>
                      ) : days <= 7 ? (
                        <Pill tone="amber">In {days} day{days === 1 ? '' : 's'}</Pill>
                      ) : (
                        <Pill tone="neutral">In {days} days</Pill>
                      )}
                    </span>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-extrabold text-[#130B59]">{formatPKR(c.amount)}</div>
                    <div className="mt-2 flex flex-wrap justify-end gap-1.5">
                      <SmallButton onClick={() => void remove(c.id)}>Done</SmallButton>
                      <SmallButton tone="danger" onClick={() => void remove(c.id)}>Delete</SmallButton>
                    </div>
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      <PrimaryButton onClick={() => setShowForm(true)}>Add Coming Expense</PrimaryButton>

      {showForm ? (
        <Modal title="Coming Expense" onClose={() => setShowForm(false)}>
          <div className="space-y-3.5">
            <Field label="What is it?">
              <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="School fees, Eid, bike repair…" />
            </Field>
            <Field label="Amount (Rs)">
              <input className={inputCls} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="20,000" />
            </Field>
            <Field label="Expected date">
              <input className={inputCls} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label="Note (optional)">
              <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Any small detail" />
            </Field>
            {error ? <p className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</p> : null}
            <PrimaryButton onClick={() => void save()}>Save</PrimaryButton>
            <GhostButton onClick={() => setShowForm(false)}>Cancel</GhostButton>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
