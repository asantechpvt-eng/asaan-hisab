import { useMemo, useState } from 'react'
import type { Transaction } from '../lib/types'
import { useStore } from '../lib/store'
import { formatDateLabel, formatPKR, monthOf } from '../lib/format'
import { allLabels, extractSearchKeywords, txMemberId } from '../lib/features'
import { speechSupported, stopSpeaking, todayExpensesSpeechText } from '../lib/assistant'
import { speakUrdu, todayExpensesSpeechUrdu } from '../lib/urduSpeech'
import { paidUnlocked } from '../lib/plan'
import { deleteReceipt } from '../lib/db'
import { Card, EmptyState, GhostButton, MiniStat, Modal, inputCls } from '../components/ui'
import { Icon } from '../components/icons'
import { TxRow } from '../components/TxRow'
import { AddTransaction } from './AddTransaction'

export function ActivityScreen() {
  const { data, update } = useStore()
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'income' | 'transfer' | 'khata' | 'goal'>('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [walletFilter, setWalletFilter] = useState('all')
  const [monthFilter, setMonthFilter] = useState('')
  const [labelFilter, setLabelFilter] = useState('all')
  const [memberFilter, setMemberFilter] = useState('all')
  const [speakText, setSpeakText] = useState('')
  const [speaking, setSpeaking] = useState(false)
  const unlocked = paidUnlocked(data)

  function listenToday() {
    const text = todayExpensesSpeechText(data)
    setSpeakText(text)
    if (speechSupported()) {
      setSpeaking(true)
      speakUrdu(todayExpensesSpeechUrdu(data))
      const check = window.setInterval(() => {
        if (!window.speechSynthesis.speaking) {
          setSpeaking(false)
          window.clearInterval(check)
        }
      }, 400)
    }
  }
  const showMemberFilter = data.familyMembers.length > 1 && paidUnlocked(data)
  const [selected, setSelected] = useState<Transaction | null>(null)
  const [editing, setEditing] = useState(false)
  const [repeating, setRepeating] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    // Question-style search: "mobile par kitna kharch hua" → keyword "mobile".
    const keywords = q ? extractSearchKeywords(q) : []
    return data.transactions
      .filter((t) => (typeFilter === 'all' ? true : t.type === typeFilter))
      .filter((t) => (categoryFilter === 'all' ? true : t.categoryId === categoryFilter))
      .filter((t) => (walletFilter === 'all' ? true : t.walletId === walletFilter || t.toWalletId === walletFilter))
      .filter((t) => (!monthFilter ? true : monthOf(t.date) === monthFilter))
      .filter((t) => (labelFilter === 'all' ? true : t.tags.includes(labelFilter)))
      .filter((t) => (memberFilter === 'all' || !showMemberFilter ? true : txMemberId(data, t) === memberFilter))
      .filter((t) => {
        if (!q) return true
        const cat = data.categories.find((c) => c.id === t.categoryId)?.name ?? ''
        if (keywords.length > 0) {
          const haystack = `${t.note} ${cat} ${t.tags.join(' ')}`.toLowerCase()
          return keywords.every((k) => haystack.includes(k))
        }
        return t.note.toLowerCase().includes(q) || cat.toLowerCase().includes(q) || t.tags.some((tag) => tag.toLowerCase().includes(q))
      })
      .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1))
  }, [data, search, typeFilter, categoryFilter, walletFilter, monthFilter, labelFilter, memberFilter, showMemberFilter])

  const totals = useMemo(() => {
    let income = 0
    let expense = 0
    for (const t of filtered) {
      if (t.type === 'income') income += t.amount
      if (t.type === 'expense') expense += t.amount
    }
    return { income, expense }
  }, [filtered])

  const groups = useMemo(() => {
    const map = new Map<string, Transaction[]>()
    for (const t of filtered) {
      const list = map.get(t.date) ?? []
      list.push(t)
      map.set(t.date, list)
    }
    return [...map.entries()]
  }, [filtered])

  async function doDelete() {
    if (!selected) return
    if (selected.receiptId) await deleteReceipt(selected.receiptId)
    // If this expense came from paying a bill, remove the bill payment too
    // so the bill correctly shows as unpaid again.
    const bills = selected.billId
      ? data.bills.map((b) => (b.id === selected.billId ? { ...b, payments: b.payments.filter((p) => p.txId !== selected.id) } : b))
      : data.bills
    // Same for committee entries: remove the payment/receipt record so the
    // month correctly shows as unpaid / not received again.
    const committees = selected.committeeId
      ? data.committees.map((c) =>
          c.id === selected.committeeId
            ? {
                ...c,
                payments: c.payments.filter((p) => p.txId !== selected.id),
                receipts: c.receipts.filter((r) => r.txId !== selected.id),
              }
            : c,
        )
      : data.committees
    // Same for qist entries: remove the payment record so the qist shows unpaid again.
    const qists = selected.qistId
      ? data.qists.map((q) => (q.id === selected.qistId ? { ...q, payments: q.payments.filter((p) => p.txId !== selected.id) } : q))
      : data.qists
    await update({ ...data, bills, committees, qists, transactions: data.transactions.filter((t) => t.id !== selected.id) })
    setSelected(null)
    setConfirmDelete(false)
  }

  function closeModal() {
    setSelected(null)
    setEditing(false)
    setRepeating(false)
    setConfirmDelete(false)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[20px] font-extrabold tracking-tight text-[#222222]">History</h1>
        {unlocked ? (
          speaking ? (
            <button type="button" onClick={() => { stopSpeaking(); setSpeaking(false) }} className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-[#e11d48] px-4 py-2.5 text-xs font-extrabold text-white transition active:scale-95">
              <Icon name="x" size={14} strokeWidth={2.4} /> Stop
            </button>
          ) : (
            <button type="button" onClick={listenToday} className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-[#130B59] px-4 py-2.5 text-xs font-extrabold text-white transition active:scale-95">
              <Icon name="mic" size={14} strokeWidth={2.2} /> Listen to Spending
            </button>
          )
        ) : null}
      </div>
      {speakText ? (
        <div className="rounded-2xl bg-[#eef0ff] px-4 py-3 text-sm leading-relaxed text-[#130B59]">{speakText}</div>
      ) : null}

      <div className="relative">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-gray-400">
          <Icon name="search" size={19} />
        </span>
        <input className={`${inputCls} !pl-11`} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search entries…" />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <select className={`${inputCls} min-w-0`} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}>
          <option value="all">All</option>
          <option value="expense">Expense</option>
          <option value="income">Income</option>
          <option value="transfer">Moved money</option>
          <option value="khata">Money Lent / Borrowed</option>
          <option value="goal">Savings goal</option>
        </select>
        <input className={`${inputCls} min-w-0`} type="month" value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)} aria-label="Filter by month" />
        <select className={`${inputCls} min-w-0`} value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
          <option value="all">All categories</option>
          {data.categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select className={`${inputCls} min-w-0`} value={walletFilter} onChange={(e) => setWalletFilter(e.target.value)}>
          <option value="all">All wallets</option>
          {data.wallets.map((w) => (
            <option key={w.id} value={w.id}>{w.name}</option>
          ))}
        </select>
        <select className={`${inputCls} min-w-0`} value={labelFilter} onChange={(e) => setLabelFilter(e.target.value)}>
          <option value="all">All labels</option>
          {allLabels(data).map((label) => (
            <option key={label} value={label}>{label}</option>
          ))}
        </select>
        {showMemberFilter ? (
          <select className={`${inputCls} min-w-0`} value={memberFilter} onChange={(e) => setMemberFilter(e.target.value)} aria-label="Filter by family member">
            <option value="all">Everyone</option>
            {data.familyMembers.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        ) : null}
      </div>

      {search.trim() ? (
        <div className="rounded-2xl bg-[#130B59] px-4 py-3 text-center text-sm font-extrabold text-white">
          Total spent: {formatPKR(totals.expense)} · {filtered.filter((t) => t.type === 'expense').length} expense{filtered.filter((t) => t.type === 'expense').length === 1 ? '' : 's'} found
        </div>
      ) : null}

      <div className="grid grid-cols-3 gap-3">
        <MiniStat icon="arrowDown" label="Income" value={formatPKR(totals.income)} bg="#e2f4ec" fg="#007D51" />
        <MiniStat icon="arrowUp" label="Expense" value={formatPKR(totals.expense)} bg="#fde8ee" fg="#e11d48" />
        <MiniStat icon="piggy" label="Saved" value={formatPKR(totals.income - totals.expense)} bg="#e3ebfd" fg="#2563eb" />
      </div>

      {groups.length === 0 ? (
        <Card><EmptyState icon="activity" title="Nothing found" body="No entries match your search." /></Card>
      ) : (
        groups.map(([date, list]) => (
          <div key={date}>
            <div className="mb-2 px-1 text-xs font-extrabold uppercase tracking-wide text-gray-500">{formatDateLabel(date)}</div>
            <Card className="!p-2">
              <div className="divide-y divide-[#f0f4f1] px-3">
                {list.map((tx) => (
                  <TxRow key={tx.id} tx={tx} onClick={() => setSelected(tx)} />
                ))}
              </div>
            </Card>
          </div>
        ))
      )}

      {selected ? (
        <Modal title={editing ? 'Edit Entry' : repeating ? 'Repeat Expense' : 'Entry Details'} onClose={closeModal}>
          {editing ? (
            <AddTransaction existing={selected} onDone={closeModal} onCancel={() => setEditing(false)} />
          ) : repeating ? (
            <AddTransaction
              prefill={{ amount: selected.amount, categoryId: selected.categoryId, walletId: selected.walletId, note: selected.note }}
              onDone={closeModal}
              onCancel={() => setRepeating(false)}
            />
          ) : confirmDelete ? (
            <div className="space-y-3">
              <p className="text-sm text-gray-700">Delete this entry? This cannot be undone.</p>
              <GhostButton danger onClick={() => void doDelete()}>Yes, Delete</GhostButton>
              <GhostButton onClick={() => setConfirmDelete(false)}>Keep It</GhostButton>
            </div>
          ) : (
            <div className="space-y-3">
              <TxRow tx={selected} />
              {selected.tags.length > 0 ? <div className="text-sm text-gray-600">Labels: {selected.tags.join(', ')}</div> : null}
              {selected.type === 'khata' || selected.type === 'goal' ? (
                <p className="rounded-2xl bg-[#f5f8f6] px-3.5 py-2.5 text-sm text-gray-600">
                  This is a {selected.type === 'khata' ? 'money lent / borrowed' : 'savings goal'} entry. To edit it, open {selected.type === 'khata' ? 'Money Lent / Borrowed' : 'Goals'} from the Settings tab. Deleting it here is safe and updates balances.
                </p>
              ) : (
                <GhostButton onClick={() => setEditing(true)}>Edit</GhostButton>
              )}
              {selected.type === 'expense' ? (
                <GhostButton onClick={() => setRepeating(true)}>Repeat This Expense</GhostButton>
              ) : null}
              <GhostButton danger onClick={() => setConfirmDelete(true)}>Delete</GhostButton>
            </div>
          )}
        </Modal>
      ) : null}
    </div>
  )
}
