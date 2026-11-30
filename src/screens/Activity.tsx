import { useMemo, useState } from 'react'
import type { Transaction } from '../lib/types'
import { useStore } from '../lib/store'
import { formatDateLabel, formatPKR, monthOf } from '../lib/format'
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
  const [selected, setSelected] = useState<Transaction | null>(null)
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return data.transactions
      .filter((t) => (typeFilter === 'all' ? true : t.type === typeFilter))
      .filter((t) => (categoryFilter === 'all' ? true : t.categoryId === categoryFilter))
      .filter((t) => (walletFilter === 'all' ? true : t.walletId === walletFilter || t.toWalletId === walletFilter))
      .filter((t) => (!monthFilter ? true : monthOf(t.date) === monthFilter))
      .filter((t) => {
        if (!q) return true
        const cat = data.categories.find((c) => c.id === t.categoryId)?.name ?? ''
        return t.note.toLowerCase().includes(q) || cat.toLowerCase().includes(q) || t.tags.some((tag) => tag.toLowerCase().includes(q))
      })
      .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1))
  }, [data, search, typeFilter, categoryFilter, walletFilter, monthFilter])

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
    await update({ ...data, bills, transactions: data.transactions.filter((t) => t.id !== selected.id) })
    setSelected(null)
    setConfirmDelete(false)
  }

  function closeModal() {
    setSelected(null)
    setEditing(false)
    setConfirmDelete(false)
  }

  return (
    <div className="space-y-5">
      <h1 className="text-[24px] font-extrabold tracking-tight text-[#222222]">Activity</h1>

      <div className="relative">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-gray-400">
          <Icon name="search" size={19} />
        </span>
        <input className={`${inputCls} !pl-11`} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search note, category or tag…" />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <select className={inputCls} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}>
          <option value="all">All types</option>
          <option value="expense">Expense</option>
          <option value="income">Income</option>
          <option value="transfer">Transfer</option>
          <option value="khata">Khata</option>
          <option value="goal">Goal</option>
        </select>
        <input className={inputCls} type="month" value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)} aria-label="Filter by month" />
        <select className={inputCls} value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
          <option value="all">All categories</option>
          {data.categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select className={inputCls} value={walletFilter} onChange={(e) => setWalletFilter(e.target.value)}>
          <option value="all">All wallets</option>
          {data.wallets.map((w) => (
            <option key={w.id} value={w.id}>{w.name}</option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <MiniStat icon="arrowDown" label="Income" value={formatPKR(totals.income)} bg="#e2f4ec" fg="#007D51" />
        <MiniStat icon="arrowUp" label="Expense" value={formatPKR(totals.expense)} bg="#fde8ee" fg="#e11d48" />
        <MiniStat icon="piggy" label="Net" value={formatPKR(totals.income - totals.expense)} bg="#e3ebfd" fg="#2563eb" />
      </div>

      {groups.length === 0 ? (
        <Card><EmptyState icon="activity" title="Nothing found" body="No transactions match your filters." /></Card>
      ) : (
        groups.map(([date, list]) => (
          <div key={date}>
            <div className="mb-2 px-1 text-xs font-extrabold uppercase tracking-wide text-gray-400">{formatDateLabel(date)}</div>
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
        <Modal title={editing ? 'Edit Transaction' : 'Transaction Details'} onClose={closeModal}>
          {editing ? (
            <AddTransaction existing={selected} onDone={closeModal} onCancel={() => setEditing(false)} />
          ) : confirmDelete ? (
            <div className="space-y-3">
              <p className="text-sm text-gray-700">Delete this transaction permanently? This cannot be undone.</p>
              <GhostButton danger onClick={() => void doDelete()}>Yes, Delete</GhostButton>
              <GhostButton onClick={() => setConfirmDelete(false)}>Keep Transaction</GhostButton>
            </div>
          ) : (
            <div className="space-y-3">
              <TxRow tx={selected} />
              {selected.tags.length > 0 ? <div className="text-sm text-gray-600">Tags: {selected.tags.join(', ')}</div> : null}
              {selected.type === 'khata' || selected.type === 'goal' ? (
                <p className="rounded-2xl bg-[#f5f8f6] px-3.5 py-2.5 text-sm text-gray-600">
                  This is a {selected.type === 'khata' ? 'khata' : 'savings goal'} entry. To edit it, open {selected.type === 'khata' ? 'Khata' : 'Goals'} from the More tab. Deleting it here is safe and updates balances.
                </p>
              ) : (
                <GhostButton onClick={() => setEditing(true)}>Edit</GhostButton>
              )}
              <GhostButton danger onClick={() => setConfirmDelete(true)}>Delete</GhostButton>
            </div>
          )}
        </Modal>
      ) : null}
    </div>
  )
}
