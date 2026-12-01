import { useMemo, useState } from 'react'
import type { Transaction, Wallet } from '../lib/types'
import { useStore } from '../lib/store'
import { totalBalance, walletBalance } from '../lib/pace'
import { formatPKR, parseRupees, todayISO } from '../lib/format'
import { uid } from '../lib/defaults'
import { Card, EmptyState, Field, GhostButton, HeroCard, HeroPill, IconTile, Modal, PrimaryButton, SectionHeader, inputCls } from '../components/ui'
import { walletIcon, Icon } from '../components/icons'

const KIND_LABEL: Record<Wallet['kind'], string> = {
  cash: 'Cash',
  bank: 'Bank account',
  easypaisa: 'Easypaisa',
  jazzcash: 'JazzCash',
  custom: 'Other wallet',
}

const KIND_COLOR: Record<Wallet['kind'], string> = {
  cash: '#007D51',
  bank: '#130B59',
  easypaisa: '#059669',
  jazzcash: '#e11d48',
  custom: '#7c3aed',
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
      note: 'Money moved',
      tags: [],
      createdAt: Date.now(),
    }
    await update({ ...data, transactions: [...data.transactions, tx] })
    setTransferAmount('')
    setShowTransfer(false)
  }

  return (
    <div className="space-y-4">
      <h1 className="text-[20px] font-extrabold tracking-tight text-[#222222]">Wallets</h1>

      <HeroCard>
        <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">Total Balance</div>
        <div className="mt-1.5 text-[34px] font-extrabold leading-none tracking-tight">{formatPKR(total)}</div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <HeroPill label="Wallets" value={`${data.wallets.length}`} icon="wallet" />
          <HeroPill label="Largest wallet" value={formatPKR(Math.max(0, ...data.wallets.map((w) => walletBalance(data, w.id))))} icon="piggy" />
        </div>
      </HeroCard>

      <div>
        <SectionHeader title="My Wallets" />
        {data.wallets.length === 0 ? (
          <Card className="mt-3"><EmptyState icon="wallet" title="No wallets yet" body="Tap Add Wallet below to add your first wallet." /></Card>
        ) : (
        <div className="mt-3 space-y-3">
          {data.wallets.map((w) => (
            <Card key={w.id} className="flex items-center gap-3.5 !p-4">
              <IconTile icon={walletIcon(w.kind)} color={KIND_COLOR[w.kind]} size={50} iconSize={23} className="rounded-[16px]" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px] font-bold text-[#222222]">{w.name}</div>
                <div className="text-xs font-medium text-gray-400">{KIND_LABEL[w.kind]}</div>
              </div>
              <div className="shrink-0 text-base font-extrabold tracking-tight text-[#130B59]">{formatPKR(walletBalance(data, w.id))}</div>
            </Card>
          ))}
        </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => { setError(''); setShowTransfer(true) }}
          className="flex min-w-0 items-center justify-center gap-2 rounded-full bg-[#007D51] px-4 py-3.5 text-[15px] font-bold text-white shadow-[0_8px_20px_rgba(0,125,81,0.35)] transition active:scale-[0.99]"
        >
          <Icon name="swap" size={18} strokeWidth={2.2} /> Move Money
        </button>
        <GhostButton onClick={() => { setError(''); setShowAdd(true) }}>Add Wallet</GhostButton>
      </div>

      {showAdd ? (
        <Modal title="Add Wallet" onClose={() => setShowAdd(false)}>
          <div className="space-y-3">
            <Field label="Wallet name">
              <input className={inputCls} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Savings" />
            </Field>
            <Field label="Starting money (Rs)">
              <input className={inputCls} value={newBalance} onChange={(e) => setNewBalance(e.target.value)} inputMode="decimal" placeholder="0" />
            </Field>
            {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}
            <PrimaryButton onClick={() => void addWallet()}>Add Wallet</PrimaryButton>
          </div>
        </Modal>
      ) : null}

      {showTransfer ? (
        <Modal title="Move Money" onClose={() => setShowTransfer(false)}>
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
            {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}
            <PrimaryButton onClick={() => void doTransfer()}>Move Money</PrimaryButton>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
