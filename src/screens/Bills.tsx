import { useMemo, useState } from 'react'
import type { Bill, Transaction } from '../lib/types'
import { useStore } from '../lib/store'
import { nextBillDue } from '../lib/features'
import { formatDateLabel, formatPKR, parseRupees, paisaToInput, todayISO } from '../lib/format'
import { uid } from '../lib/defaults'
import { Card, EmptyState, Field, GhostButton, IconTile, Modal, Pill, PrimaryButton, inputCls } from '../components/ui'
import { categoryIcon, Icon } from '../components/icons'

export function BillsScreen() {
  const { data, update } = useStore()
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<Bill | null>(null)
  const [paying, setPaying] = useState<Bill | null>(null)
  const [historyOf, setHistoryOf] = useState<Bill | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<Bill | null>(null)
  const [notifState, setNotifState] = useState<string>(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported')

  const sorted = useMemo(
    () =>
      [...data.bills]
        .map((bill) => ({ bill, due: nextBillDue(bill) }))
        .sort((a, b) => (a.bill.active === b.bill.active ? a.due.daysLeft - b.due.daysLeft : a.bill.active ? -1 : 1)),
    [data.bills],
  )

  async function enableNotifications() {
    if (typeof Notification === 'undefined') return
    const result = await Notification.requestPermission()
    setNotifState(result)
  }

  async function deleteBill(bill: Bill) {
    await update({ ...data, bills: data.bills.filter((b) => b.id !== bill.id) })
    setConfirmDelete(null)
  }

  async function deletePayment(bill: Bill, paymentId: string, txId: string) {
    await update({
      ...data,
      bills: data.bills.map((b) => (b.id === bill.id ? { ...b, payments: b.payments.filter((p) => p.id !== paymentId) } : b)),
      transactions: data.transactions.filter((t) => t.id !== txId),
    })
    setHistoryOf((h) => (h ? { ...h, payments: h.payments.filter((p) => p.id !== paymentId) } : h))
  }

  return (
    <div className="space-y-4">
      <h1 className="text-[20px] font-extrabold tracking-tight text-[#222222]">Bills</h1>
      <Card className="!p-4">
        <div className="flex items-center gap-3.5">
          <IconTile icon="bell" color="#7c3aed" pastel size={46} iconSize={21} />
          <div className="min-w-0 flex-1">
            <div className="font-extrabold text-[#222222]">Reminders</div>
            <div className="mt-0.5 text-xs leading-relaxed text-gray-500">
              {notifState === 'granted'
                ? 'Notifications are on — you will be reminded when a bill is due.'
                : notifState === 'denied'
                  ? 'Notifications are blocked in browser settings. Bills still show on Home.'
                  : notifState === 'unsupported'
                    ? 'Notifications are not supported on this device. Bills still show on Home.'
                    : 'Turn on notifications to get a reminder when a bill is due.'}
            </div>
          </div>
          {notifState === 'default' ? (
            <button type="button" onClick={() => void enableNotifications()} className="min-h-[44px] shrink-0 rounded-full bg-[#007D51] px-4 py-2.5 text-sm font-extrabold text-white shadow-[0_6px_16px_rgba(0,125,81,0.35)] transition active:scale-95">Enable</button>
          ) : null}
        </div>
      </Card>

      {sorted.length === 0 ? (
        <Card>
          <EmptyState icon="receipt" title="No bills yet" body="Add your monthly bills — electricity, gas, rent, internet — and never miss a due date." />
        </Card>
      ) : (
        <div className="space-y-3">
          {sorted.map(({ bill, due }) => {
            const category = data.categories.find((c) => c.id === bill.categoryId)
            const wallet = data.wallets.find((w) => w.id === bill.walletId)
            const badge =
              due.status === 'overdue'
                ? { text: `${Math.abs(due.daysLeft)} day${Math.abs(due.daysLeft) === 1 ? '' : 's'} overdue`, tone: 'red' as const }
                : due.status === 'due-soon'
                  ? { text: due.daysLeft === 0 ? 'Due today' : `Due in ${due.daysLeft} day${due.daysLeft === 1 ? '' : 's'}`, tone: 'amber' as const }
                  : { text: `Due in ${due.daysLeft} days`, tone: 'neutral' as const }
            return (
              <Card key={bill.id} className={`!p-4 ${bill.active ? '' : 'opacity-55'}`}>
                <div className="flex items-start gap-3.5">
                  <IconTile icon={categoryIcon(category?.id, category?.name)} color={category?.color ?? '#130B59'} pastel size={50} iconSize={23} className="rounded-[16px]" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-[15px] font-extrabold text-[#222222]">{bill.name}</span>
                      {!bill.active ? <Pill>Paused</Pill> : null}
                    </div>
                    <div className="mt-0.5 text-xs text-gray-400">
                      {category?.name ?? 'Category'} · {wallet?.name ?? 'Wallet'} · Next due {formatDateLabel(due.dueDate)}
                    </div>
                    <span className="mt-2 inline-flex"><Pill tone={badge.tone}>{badge.text}</Pill></span>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-base font-extrabold tracking-tight text-[#130B59]">{formatPKR(bill.amount)}</div>
                    <div className="text-[11px] font-medium text-gray-400">every month</div>
                  </div>
                </div>
                <div className="mt-3.5 grid grid-cols-4 gap-1.5">
                  <button type="button" onClick={() => setPaying(bill)} disabled={!bill.active} className="min-h-[44px] rounded-full bg-[#007D51] px-2 py-2 text-xs font-bold text-white transition active:scale-[0.97] disabled:opacity-40">Mark Paid</button>
                  <button type="button" onClick={() => setHistoryOf(bill)} className="min-h-[44px] rounded-full bg-[#eef3f0] px-2 py-2 text-xs font-bold text-[#130B59] transition active:scale-[0.97]">History</button>
                  <button type="button" onClick={() => setEditing(bill)} className="min-h-[44px] rounded-full bg-[#eef3f0] px-2 py-2 text-xs font-bold text-[#130B59] transition active:scale-[0.97]">Edit</button>
                  <button type="button" onClick={() => setConfirmDelete(bill)} className="min-h-[44px] rounded-full bg-red-50 px-2 py-2 text-xs font-bold text-red-700 transition active:scale-[0.97]">Delete</button>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      <PrimaryButton onClick={() => setShowForm(true)}>Add Bill</PrimaryButton>

      {showForm ? <BillForm onDone={() => setShowForm(false)} /> : null}
      {editing ? <BillForm existing={editing} onDone={() => setEditing(null)} /> : null}
      {paying ? <PayBillForm bill={paying} onDone={() => setPaying(null)} /> : null}

      {historyOf ? (
        <Modal title={`${historyOf.name} — Payments`} onClose={() => setHistoryOf(null)}>
          {historyOf.payments.length === 0 ? (
            <p className="py-4 text-center text-sm text-gray-500">No payments recorded yet.</p>
          ) : (
            <div className="divide-y divide-[#f0f4f1]">
              {[...historyOf.payments].sort((a, b) => (a.paidDate < b.paidDate ? 1 : -1)).map((p) => (
                <div key={p.id} className="flex items-center gap-2 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-[#222222]">{formatPKR(p.amount)}</div>
                    <div className="text-xs text-gray-400">For due date {formatDateLabel(p.dueDate)} · Paid {formatDateLabel(p.paidDate)}</div>
                  </div>
                  <button type="button" onClick={() => void deletePayment(historyOf, p.id, p.txId)} className="min-h-[44px] shrink-0 rounded-full bg-red-50 px-3 py-2 text-xs font-bold text-red-700 transition active:scale-[0.97]">Delete</button>
                </div>
              ))}
            </div>
          )}
          <p className="mt-2 text-xs text-gray-400">Deleting a payment also removes its expense from History and wallet balances.</p>
          <div className="mt-3"><GhostButton onClick={() => setHistoryOf(null)}>Close</GhostButton></div>
        </Modal>
      ) : null}

      {confirmDelete ? (
        <Modal title="Delete Bill" onClose={() => setConfirmDelete(null)}>
          <div className="space-y-3">
            <p className="text-sm text-gray-700">
              Delete the bill "{confirmDelete.name}"? Past payments stay in your History as normal expenses. This cannot be undone.
            </p>
            <GhostButton danger onClick={() => void deleteBill(confirmDelete)}>Yes, Delete Bill</GhostButton>
            <GhostButton onClick={() => setConfirmDelete(null)}>Cancel</GhostButton>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}

function BillForm({ existing, onDone }: { existing?: Bill; onDone: () => void }) {
  const { data, update } = useStore()
  const [name, setName] = useState(existing?.name ?? '')
  const [amount, setAmount] = useState(existing ? paisaToInput(existing.amount) : '')
  const [dueDay, setDueDay] = useState(String(existing?.dueDay ?? 10))
  const [categoryId, setCategoryId] = useState(existing?.categoryId ?? data.categories[0]?.id ?? '')
  const [walletId, setWalletId] = useState(existing?.walletId ?? data.wallets[0]?.id ?? '')
  const [reminderDays, setReminderDays] = useState(String(existing?.reminderDays ?? 3))
  const [active, setActive] = useState(existing?.active ?? true)
  const [error, setError] = useState('')

  async function save() {
    if (!name.trim()) return setError('Please enter the bill name.')
    const amountPaisa = parseRupees(amount)
    if (Number.isNaN(amountPaisa) || amountPaisa <= 0) return setError('Please enter a valid bill amount.')
    const day = Number(dueDay)
    if (!Number.isInteger(day) || day < 1 || day > 31) return setError('Due day must be between 1 and 31.')
    const remind = Number(reminderDays)
    if (!Number.isInteger(remind) || remind < 0 || remind > 14) return setError('Reminder days must be between 0 and 14.')
    if (!categoryId || !walletId) return setError('Please select a category and a wallet.')
    const bill: Bill = {
      id: existing?.id ?? uid(),
      name: name.trim(),
      amount: amountPaisa,
      dueDay: day,
      categoryId,
      walletId,
      reminderDays: remind,
      active,
      createdAt: existing?.createdAt ?? Date.now(),
      payments: existing?.payments ?? [],
    }
    const bills = existing ? data.bills.map((b) => (b.id === existing.id ? bill : b)) : [...data.bills, bill]
    await update({ ...data, bills })
    onDone()
  }

  return (
    <Modal title={existing ? 'Edit Bill' : 'Add Bill'} onClose={onDone}>
      <div className="space-y-4">
        <Field label="Bill name">
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Electricity Bill" autoFocus={!existing} />
        </Field>
        <Field label="Amount (Rs)">
          <input className={`${inputCls} py-3.5 text-center text-[22px] font-extrabold`} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Due day">
            <select className={inputCls} value={dueDay} onChange={(e) => setDueDay(e.target.value)}>
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </Field>
          <Field label="Remind me (days before)">
            <select className={inputCls} value={reminderDays} onChange={(e) => setReminderDays(e.target.value)}>
              {Array.from({ length: 15 }, (_, i) => i).map((d) => (
                <option key={d} value={d}>{d} day{d === 1 ? '' : 's'}</option>
              ))}
            </select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category">
            <select className={inputCls} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {data.categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Pay from wallet">
            <select className={inputCls} value={walletId} onChange={(e) => setWalletId(e.target.value)}>
              {data.wallets.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </Field>
        </div>
        <label className="flex items-center justify-between rounded-2xl bg-[#f5f8f6] px-4 py-3">
          <span className="flex items-center gap-2 text-sm font-bold text-[#222222]"><Icon name="bell" size={16} /> Keep this bill on</span>
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-5 w-5 accent-[#007D51]" />
        </label>
        {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}
        <PrimaryButton onClick={() => void save()}>{existing ? 'Save Changes' : 'Add Bill'}</PrimaryButton>
        <GhostButton onClick={onDone}>Cancel</GhostButton>
      </div>
    </Modal>
  )
}

function PayBillForm({ bill, onDone }: { bill: Bill; onDone: () => void }) {
  const { data, update } = useStore()
  const due = nextBillDue(bill)
  const [amount, setAmount] = useState(paisaToInput(bill.amount))
  const [walletId, setWalletId] = useState(bill.walletId)
  const [date, setDate] = useState(todayISO())
  const [error, setError] = useState('')

  async function save() {
    const amountPaisa = parseRupees(amount)
    if (Number.isNaN(amountPaisa) || amountPaisa <= 0) return setError('Please enter a valid amount greater than zero.')
    if (!walletId) return setError('Please select a wallet.')
    if (!date) return setError('Please select a date.')
    const tx: Transaction = {
      id: uid(),
      type: 'expense',
      amount: amountPaisa,
      categoryId: bill.categoryId,
      walletId,
      date,
      note: `Bill paid: ${bill.name}`,
      tags: ['bill'],
      createdAt: Date.now(),
      billId: bill.id,
    }
    const payment = { id: uid(), dueDate: due.dueDate, paidDate: date, amount: amountPaisa, txId: tx.id }
    await update({
      ...data,
      transactions: [...data.transactions, tx],
      bills: data.bills.map((b) => (b.id === bill.id ? { ...b, payments: [...b.payments, payment] } : b)),
    })
    onDone()
  }

  return (
    <Modal title={`Pay Bill — ${bill.name}`} onClose={onDone}>
      <div className="space-y-4">
        <p className="text-sm text-gray-700">
          This pays the bill due on <span className="font-bold">{formatDateLabel(due.dueDate)}</span> and adds it as an expense in your History.
        </p>
        <Field label="Amount paid (Rs)">
          <input className={`${inputCls} py-3.5 text-center text-[22px] font-extrabold`} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Paid from wallet">
            <select className={inputCls} value={walletId} onChange={(e) => setWalletId(e.target.value)}>
              {data.wallets.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Paid on">
            <input className={inputCls} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}
        <PrimaryButton onClick={() => void save()}>Mark Paid</PrimaryButton>
        <GhostButton onClick={onDone}>Cancel</GhostButton>
      </div>
    </Modal>
  )
}
