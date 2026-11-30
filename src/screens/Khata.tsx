import { useMemo, useState } from 'react'
import type { KhataDirection, Person, Transaction } from '../lib/types'
import { useStore } from '../lib/store'
import { khataEntries, khataTotals, personBalance } from '../lib/features'
import { formatDateLabel, formatPKR, parseRupees, paisaToInput, todayISO } from '../lib/format'
import { uid } from '../lib/defaults'
import { Card, Field, GhostButton, Modal, PrimaryButton, inputCls } from '../components/ui'

export function KhataScreen() {
  const { data, update } = useStore()
  const totals = useMemo(() => khataTotals(data), [data])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showAddPerson, setShowAddPerson] = useState(false)
  const [personName, setPersonName] = useState('')
  const [personPhone, setPersonPhone] = useState('')
  const [error, setError] = useState('')

  const selected = data.people.find((p) => p.id === selectedId) ?? null

  async function addPerson() {
    setError('')
    if (!personName.trim()) return setError('Please enter the person\'s name.')
    const person: Person = { id: uid(), name: personName.trim(), phone: personPhone.trim() || undefined, createdAt: Date.now() }
    await update({ ...data, people: [...data.people, person] })
    setPersonName('')
    setPersonPhone('')
    setShowAddPerson(false)
    setSelectedId(person.id)
  }

  if (selected) {
    return <PersonDetail person={selected} onBack={() => setSelectedId(null)} />
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-3xl bg-[#007D51] p-4 text-white shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-white/75">To Receive</div>
          <div className="mt-1 text-2xl font-extrabold">{formatPKR(totals.receivable)}</div>
          <div className="text-xs text-white/75">People owe you</div>
        </div>
        <div className="rounded-3xl bg-[#130B59] p-4 text-white shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-white/75">To Pay</div>
          <div className="mt-1 text-2xl font-extrabold">{formatPKR(totals.payable)}</div>
          <div className="text-xs text-white/75">You owe people</div>
        </div>
      </div>

      {data.people.length === 0 ? (
        <Card>
          <p className="py-6 text-center text-sm text-gray-500">
            No people in your khata yet. Add a person to track udhaar — money you gave or received.
          </p>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {data.people.map((p) => {
            const balance = personBalance(data, p.id)
            return (
              <button key={p.id} type="button" onClick={() => setSelectedId(p.id)} className="block w-full text-left">
                <Card className="flex items-center gap-3 !p-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#130B59] text-base font-extrabold text-white">
                    {p.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-bold text-[#222222]">{p.name}</div>
                    <div className="text-xs text-gray-500">{p.phone ?? 'No phone saved'}</div>
                  </div>
                  {balance > 0 ? (
                    <div className="text-right">
                      <div className="font-extrabold text-[#007D51]">{formatPKR(balance)}</div>
                      <div className="text-[11px] font-semibold text-gray-500">owes you</div>
                    </div>
                  ) : balance < 0 ? (
                    <div className="text-right">
                      <div className="font-extrabold text-red-600">{formatPKR(-balance)}</div>
                      <div className="text-[11px] font-semibold text-gray-500">you owe</div>
                    </div>
                  ) : (
                    <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-bold text-gray-500">Settled</span>
                  )}
                </Card>
              </button>
            )
          })}
        </div>
      )}

      <PrimaryButton onClick={() => { setError(''); setShowAddPerson(true) }}>Add Person</PrimaryButton>

      {showAddPerson ? (
        <Modal title="Add Person" onClose={() => setShowAddPerson(false)}>
          <div className="space-y-3">
            <Field label="Name">
              <input className={inputCls} value={personName} onChange={(e) => setPersonName(e.target.value)} placeholder="e.g. Ahmed" autoFocus />
            </Field>
            <Field label="Phone (optional)">
              <input className={inputCls} value={personPhone} onChange={(e) => setPersonPhone(e.target.value)} inputMode="tel" placeholder="e.g. 03xx-xxxxxxx" />
            </Field>
            {error ? <div className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</div> : null}
            <PrimaryButton onClick={() => void addPerson()}>Add Person</PrimaryButton>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}

function PersonDetail({ person, onBack }: { person: Person; onBack: () => void }) {
  const { data, update } = useStore()
  const balance = personBalance(data, person.id)
  const entries = khataEntries(data, person.id)
  const [showEntry, setShowEntry] = useState(false)
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [showSettle, setShowSettle] = useState(false)
  const [showEditPerson, setShowEditPerson] = useState(false)
  const [confirmDeletePerson, setConfirmDeletePerson] = useState(false)
  const [confirmDeleteEntry, setConfirmDeleteEntry] = useState<Transaction | null>(null)
  const [copied, setCopied] = useState(false)
  const [reminderText, setReminderText] = useState<string | null>(null)
  const [name, setName] = useState(person.name)
  const [phone, setPhone] = useState(person.phone ?? '')
  const [error, setError] = useState('')

  async function savePerson() {
    if (!name.trim()) return setError('Name cannot be empty.')
    await update({ ...data, people: data.people.map((p) => (p.id === person.id ? { ...p, name: name.trim(), phone: phone.trim() || undefined } : p)) })
    setShowEditPerson(false)
  }

  async function deletePerson() {
    await update({
      ...data,
      people: data.people.filter((p) => p.id !== person.id),
      transactions: data.transactions.filter((t) => t.khataPersonId !== person.id),
    })
    onBack()
  }

  async function deleteEntry(tx: Transaction) {
    await update({ ...data, transactions: data.transactions.filter((t) => t.id !== tx.id) })
    setConfirmDeleteEntry(null)
  }

  async function copyReminder() {
    const text =
      `Assalam-o-Alaikum ${person.name}, this is a gentle reminder about the ${formatPKR(balance)} ` +
      `pending in our khata. Please let me know when you can settle it. JazakAllah.`
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      setReminderText(text)
    }
  }

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="text-sm font-bold text-[#007D51]">← All People</button>

      <Card className="!p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#130B59] text-lg font-extrabold text-white">
            {person.name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-lg font-extrabold text-[#222222]">{person.name}</div>
            <div className="text-sm text-gray-500">{person.phone ?? 'No phone saved'}</div>
          </div>
          <button type="button" onClick={() => { setName(person.name); setPhone(person.phone ?? ''); setError(''); setShowEditPerson(true) }} className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-bold text-[#130B59]">Edit</button>
        </div>
        <div className="mt-4 rounded-2xl bg-gray-50 p-3 text-center">
          {balance > 0 ? (
            <>
              <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">{person.name} owes you</div>
              <div className="text-2xl font-extrabold text-[#007D51]">{formatPKR(balance)}</div>
            </>
          ) : balance < 0 ? (
            <>
              <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">You owe {person.name}</div>
              <div className="text-2xl font-extrabold text-red-600">{formatPKR(-balance)}</div>
            </>
          ) : (
            <div className="py-1 font-bold text-gray-500">All settled — no pending balance</div>
          )}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setShowEntry(true)} className="rounded-xl bg-[#007D51] px-3 py-2.5 text-sm font-bold text-white">Add Entry</button>
          <button type="button" onClick={() => setShowSettle(true)} disabled={balance === 0} className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm font-bold text-[#130B59] disabled:opacity-40">Settle Up</button>
        </div>
        {balance > 0 ? (
          <button type="button" onClick={() => void copyReminder()} className="mt-2 w-full rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm font-bold text-emerald-800">
            {copied ? 'Copied — paste it in WhatsApp' : 'Copy Reminder for WhatsApp'}
          </button>
        ) : null}
      </Card>

      <h2 className="px-1 font-bold text-[#222222]">Ledger</h2>
      {entries.length === 0 ? (
        <Card><p className="py-5 text-center text-sm text-gray-500">No entries yet. Tap Add Entry when money is given or received.</p></Card>
      ) : (
        <Card className="!p-2">
          <div className="divide-y divide-gray-50 px-2">
            {entries.map((tx) => {
              const wallet = data.wallets.find((w) => w.id === tx.walletId)
              const gave = tx.khataDirection !== 'received'
              return (
                <div key={tx.id} className="flex items-center gap-3 py-3">
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-sm font-extrabold text-white ${gave ? 'bg-[#130B59]' : 'bg-[#007D51]'}`}>
                    {gave ? 'G' : 'R'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-[#222222]">{gave ? 'I gave' : 'I received'}{tx.note ? ` — ${tx.note}` : ''}</div>
                    <div className="truncate text-xs text-gray-500">{wallet?.name ?? ''} · {formatDateLabel(tx.date)}</div>
                  </div>
                  <div className={`shrink-0 font-bold ${gave ? 'text-[#130B59]' : 'text-[#007D51]'}`}>{gave ? '−' : '+'}{formatPKR(tx.amount)}</div>
                  <div className="flex shrink-0 flex-col gap-1">
                    <button type="button" onClick={() => setEditing(tx)} className="rounded-lg bg-gray-100 px-2 py-1 text-[11px] font-bold text-[#130B59]">Edit</button>
                    <button type="button" onClick={() => setConfirmDeleteEntry(tx)} className="rounded-lg bg-red-50 px-2 py-1 text-[11px] font-bold text-red-700">Delete</button>
                  </div>
                </div>
              )
            })}
          </div>
        </Card>
      )}

      <GhostButton danger onClick={() => setConfirmDeletePerson(true)}>Delete Person</GhostButton>

      {showEntry ? <KhataEntryForm person={person} onDone={() => setShowEntry(false)} /> : null}
      {editing ? <KhataEntryForm person={person} existing={editing} onDone={() => setEditing(null)} /> : null}
      {showSettle ? <SettleForm person={person} balance={balance} onDone={() => setShowSettle(false)} /> : null}

      {showEditPerson ? (
        <Modal title="Edit Person" onClose={() => setShowEditPerson(false)}>
          <div className="space-y-3">
            <Field label="Name">
              <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Phone (optional)">
              <input className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" />
            </Field>
            {error ? <div className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</div> : null}
            <PrimaryButton onClick={() => void savePerson()}>Save</PrimaryButton>
          </div>
        </Modal>
      ) : null}

      {confirmDeletePerson ? (
        <Modal title="Delete Person" onClose={() => setConfirmDeletePerson(false)}>
          <div className="space-y-3">
            <p className="text-sm text-gray-700">
              Delete {person.name} and all {entries.length} khata {entries.length === 1 ? 'entry' : 'entries'}? Wallet balances will change accordingly. This cannot be undone.
            </p>
            <GhostButton danger onClick={() => void deletePerson()}>Yes, Delete Person</GhostButton>
            <GhostButton onClick={() => setConfirmDeletePerson(false)}>Cancel</GhostButton>
          </div>
        </Modal>
      ) : null}

      {confirmDeleteEntry ? (
        <Modal title="Delete Entry" onClose={() => setConfirmDeleteEntry(null)}>
          <div className="space-y-3">
            <p className="text-sm text-gray-700">Delete this khata entry of {formatPKR(confirmDeleteEntry.amount)}? This cannot be undone.</p>
            <GhostButton danger onClick={() => void deleteEntry(confirmDeleteEntry)}>Yes, Delete</GhostButton>
            <GhostButton onClick={() => setConfirmDeleteEntry(null)}>Cancel</GhostButton>
          </div>
        </Modal>
      ) : null}

      {reminderText ? (
        <Modal title="Reminder Text" onClose={() => setReminderText(null)}>
          <div className="space-y-3">
            <p className="text-sm text-gray-600">Copy this text and paste it in WhatsApp:</p>
            <textarea className={inputCls} rows={4} readOnly value={reminderText} onFocus={(e) => e.target.select()} />
            <GhostButton onClick={() => setReminderText(null)}>Close</GhostButton>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}

function KhataEntryForm({ person, existing, onDone }: { person: Person; existing?: Transaction; onDone: () => void }) {
  const { data, update } = useStore()
  const [direction, setDirection] = useState<KhataDirection>(existing?.khataDirection ?? 'gave')
  const [amount, setAmount] = useState(existing ? paisaToInput(existing.amount) : '')
  const [walletId, setWalletId] = useState(existing?.walletId ?? data.wallets[0]?.id ?? '')
  const [date, setDate] = useState(existing?.date ?? todayISO())
  const [note, setNote] = useState(existing?.note ?? '')
  const [error, setError] = useState('')

  async function save() {
    const amountPaisa = parseRupees(amount)
    if (Number.isNaN(amountPaisa) || amountPaisa <= 0) return setError('Please enter a valid amount greater than zero.')
    if (!walletId) return setError('Please select a wallet.')
    if (!date) return setError('Please select a date.')
    const tx: Transaction = {
      id: existing?.id ?? uid(),
      type: 'khata',
      amount: amountPaisa,
      walletId,
      date,
      note: note.trim(),
      tags: existing?.tags ?? ['khata'],
      createdAt: existing?.createdAt ?? Date.now(),
      khataPersonId: person.id,
      khataDirection: direction,
    }
    const transactions = existing ? data.transactions.map((t) => (t.id === existing.id ? tx : t)) : [...data.transactions, tx]
    await update({ ...data, transactions })
    onDone()
  }

  return (
    <Modal title={existing ? 'Edit Khata Entry' : `Khata Entry — ${person.name}`} onClose={onDone}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 rounded-2xl bg-gray-100 p-1">
          {(['gave', 'received'] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDirection(d)}
              className={`rounded-xl py-2.5 font-bold transition ${direction === d ? 'bg-[#130B59] text-white' : 'text-gray-600'}`}
            >
              {d === 'gave' ? 'I Gave' : 'I Received'}
            </button>
          ))}
        </div>
        <p className="text-xs text-gray-500">
          {direction === 'gave'
            ? `Money leaves your wallet and ${person.name} will owe you. This is not counted as an expense.`
            : `Money comes into your wallet from ${person.name}. This is not counted as income.`}
        </p>
        <Field label="Amount (Rs)">
          <input className={`${inputCls} py-3 text-center text-2xl font-extrabold`} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0" autoFocus={!existing} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Wallet">
            <select className={inputCls} value={walletId} onChange={(e) => setWalletId(e.target.value)}>
              {data.wallets.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Date">
            <input className={inputCls} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <Field label="Note (optional)">
          <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. For shop stock" />
        </Field>
        {error ? <div className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</div> : null}
        <PrimaryButton onClick={() => void save()}>{existing ? 'Save Changes' : 'Save Entry'}</PrimaryButton>
        <GhostButton onClick={onDone}>Cancel</GhostButton>
      </div>
    </Modal>
  )
}

function SettleForm({ person, balance, onDone }: { person: Person; balance: number; onDone: () => void }) {
  const { data, update } = useStore()
  const theyOweMe = balance > 0
  const [amount, setAmount] = useState(paisaToInput(Math.abs(balance)))
  const [walletId, setWalletId] = useState(data.wallets[0]?.id ?? '')
  const [date, setDate] = useState(todayISO())
  const [error, setError] = useState('')

  async function save() {
    const amountPaisa = parseRupees(amount)
    if (Number.isNaN(amountPaisa) || amountPaisa <= 0) return setError('Please enter a valid amount greater than zero.')
    if (amountPaisa > Math.abs(balance)) return setError(`Amount cannot be more than the pending balance of ${formatPKR(Math.abs(balance))}.`)
    if (!walletId) return setError('Please select a wallet.')
    const tx: Transaction = {
      id: uid(),
      type: 'khata',
      amount: amountPaisa,
      walletId,
      date,
      note: 'Settle up',
      tags: ['khata', 'settle'],
      createdAt: Date.now(),
      khataPersonId: person.id,
      khataDirection: theyOweMe ? 'received' : 'gave',
    }
    await update({ ...data, transactions: [...data.transactions, tx] })
    onDone()
  }

  return (
    <Modal title={`Settle Up — ${person.name}`} onClose={onDone}>
      <div className="space-y-4">
        <p className="text-sm text-gray-700">
          {theyOweMe
            ? `${person.name} owes you ${formatPKR(balance)}. Record the amount you received back.`
            : `You owe ${person.name} ${formatPKR(-balance)}. Record the amount you paid back.`}
        </p>
        <Field label="Amount settled (Rs)">
          <input className={`${inputCls} py-3 text-center text-2xl font-extrabold`} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Wallet">
            <select className={inputCls} value={walletId} onChange={(e) => setWalletId(e.target.value)}>
              {data.wallets.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Date">
            <input className={inputCls} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        {error ? <div className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</div> : null}
        <PrimaryButton onClick={() => void save()}>Record Settlement</PrimaryButton>
        <GhostButton onClick={onDone}>Cancel</GhostButton>
      </div>
    </Modal>
  )
}
