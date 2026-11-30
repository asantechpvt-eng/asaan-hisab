import { useMemo, useState } from 'react'
import type { Transaction, Wallet } from '../lib/types'
import { useStore } from '../lib/store'
import { totalBalance, walletBalance } from '../lib/pace'
import { formatPKR, parseRupees, todayISO } from '../lib/format'
import { uid } from '../lib/defaults'
import { Card, Field, GhostButton, Modal, PrimaryButton, inputCls } from '../components/ui'

const KIND_LABEL: Record<Wallet['kind'], string> = {
  cash: 'Cash',
  bank: 'Bank account',
  easypaisa: 'Easypaisa',
  jazzcash: 'JazzCash',
  custom: 'Custom wallet',
}

export function WalletsScreen() {
  const { data, update } = useStore()
  const total = useMemo(() => totalBalance(data), [data])
  const [showAdd, setShowAdd] = useState(false)
  const [showTransfer, setShowTransfer] = useState(false)
  const [newName, setNewName] = useState('')
  const [newBalance, setNewBalance] = useState('')
  const [fromId, setFromId] = useState(data.wallets[0]?.id ?? '')
  const [toId, setToId] = useState(data.wallets[1]?.id ?? '')
  const [transferAmount, setTransferAmount] = useState('')
  const [error, setError] = useState('')

  async function addWallet() {
    setError('')
    if (!newName.trim()) return setError('Please enter a wallet name.')
    const parsed = newBalance.trim() ? parseRupees(newBalance) : 0
    if (Number.isNaN(parsed)) return setError('Please enter a valid starting balance.')
    const wallet: Wallet = { id: uid(), name: newName.trim(), kind: 'custom', startingBalance: parsed }
    await update({ ...data, wallets: [...data.wallets, wallet] })
    setNewName('')
    setNewBalance('')
    setShowAdd(false)
  }

  async function doTransfer() {
    setError('')
    const amount = parseRupees(transferAmount)
    if (Number.isNaN(amount) || amount <= 0) return setError('Please enter a valid transfer amount.')
    if (!fromId || !toId) return setError('Please select both wallets.')
    if (fromId === toId) return setError('From and To wallets must be different.')
    const tx: Transaction = {
      id: uid(),
      type: 'transfer',
      amount,
      walletId: fromId,
      toWalletId: toId,
      date: todayISO(),
      note: 'Wallet transfer',
      tags: [],
      createdAt: Date.now(),
    }
    await update({ ...data, transactions: [...data.transactions, tx] })
    setTransferAmount('')
    setShowTransfer(false)
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-extrabold text-[#130B59]">Wallets</h1>
      <div className="rounded-3xl bg-gradient-to-br from-[#130B59] to-[#007D51] p-5 text-white shadow-md">
        <div className="text-xs font-semibold uppercase tracking-wide text-white/70">Total Balance</div>
        <div className="mt-1 text-3xl font-extrabold">{formatPKR(total)}</div>
      </div>

      <div className="space-y-3">
        {data.wallets.map((w) => (
          <Card key={w.id} className="flex items-center justify-between">
            <div>
              <div className="font-bold text-[#222222]">{w.name}</div>
              <div className="text-xs text-gray-500">{KIND_LABEL[w.kind]}</div>
            </div>
            <div className="text-lg font-extrabold text-[#130B59]">{formatPKR(walletBalance(data, w.id))}</div>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <GhostButton onClick={() => { setError(''); setShowTransfer(true) }}>Transfer Money</GhostButton>
        <GhostButton onClick={() => { setError(''); setShowAdd(true) }}>Add Wallet</GhostButton>
      </div>

      {showAdd ? (
        <Modal title="Add Wallet" onClose={() => setShowAdd(false)}>
          <div className="space-y-3">
            <Field label="Wallet name">
              <input className={inputCls} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Savings" />
            </Field>
            <Field label="Starting balance (Rs)">
              <input className={inputCls} value={newBalance} onChange={(e) => setNewBalance(e.target.value)} inputMode="decimal" placeholder="0" />
            </Field>
            {error ? <div className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</div> : null}
            <PrimaryButton onClick={() => void addWallet()}>Add Wallet</PrimaryButton>
          </div>
        </Modal>
      ) : null}

      {showTransfer ? (
        <Modal title="Transfer Between Wallets" onClose={() => setShowTransfer(false)}>
          <div className="space-y-3">
            <Field label="From wallet">
              <select className={inputCls} value={fromId} onChange={(e) => setFromId(e.target.value)}>
                {data.wallets.map((w) => (
                  <option key={w.id} value={w.id}>{w.name} — {formatPKR(walletBalance(data, w.id))}</option>
                ))}
              </select>
            </Field>
            <Field label="To wallet">
              <select className={inputCls} value={toId} onChange={(e) => setToId(e.target.value)}>
                {data.wallets.map((w) => (
                  <option key={w.id} value={w.id}>{w.name} — {formatPKR(walletBalance(data, w.id))}</option>
                ))}
              </select>
            </Field>
            <Field label="Amount (Rs)">
              <input className={inputCls} value={transferAmount} onChange={(e) => setTransferAmount(e.target.value)} inputMode="decimal" placeholder="0" />
            </Field>
            {error ? <div className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</div> : null}
            <PrimaryButton onClick={() => void doTransfer()}>Transfer</PrimaryButton>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
