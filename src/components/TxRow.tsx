import type { Transaction } from '../lib/types'
import { useStore } from '../lib/store'
import { goalById, personById } from '../lib/features'
import { formatDateLabel, formatPKR } from '../lib/format'

export function TxRow({ tx, onClick }: { tx: Transaction; onClick?: () => void }) {
  const { data } = useStore()
  const category = data.categories.find((c) => c.id === tx.categoryId)
  const wallet = data.wallets.find((w) => w.id === tx.walletId)
  const toWallet = data.wallets.find((w) => w.id === tx.toWalletId)
  const person = personById(data, tx.khataPersonId)
  const goal = goalById(data, tx.goalId)

  let title: string
  let subtitle: string
  let sign = ''
  let amountColor = 'text-[#130B59]'
  let badgeColor = category?.color ?? '#130B59'

  if (tx.type === 'transfer') {
    title = `Transfer: ${wallet?.name ?? 'Wallet'} → ${toWallet?.name ?? 'Wallet'}`
    subtitle = `${wallet?.name ?? ''} · ${formatDateLabel(tx.date)}`
  } else if (tx.type === 'khata') {
    const gave = tx.khataDirection !== 'received'
    title = `Khata: ${person?.name ?? 'Person'} — ${gave ? 'I gave' : 'I received'}`
    subtitle = `Khata / Udhaar · ${wallet?.name ?? ''} · ${formatDateLabel(tx.date)}`
    sign = gave ? '−' : '+'
    amountColor = gave ? 'text-[#130B59]' : 'text-[#007D51]'
    badgeColor = '#130B59'
  } else if (tx.type === 'goal') {
    const isIn = tx.goalDirection !== 'out'
    title = `Goal: ${goal?.name ?? 'Savings'} — ${isIn ? 'added' : 'withdrawn'}`
    subtitle = `Savings goal · ${wallet?.name ?? ''} · ${formatDateLabel(tx.date)}`
    sign = isIn ? '−' : '+'
    amountColor = isIn ? 'text-[#130B59]' : 'text-[#007D51]'
    badgeColor = goal?.color ?? '#007D51'
  } else {
    title = tx.note.trim() || category?.name || (tx.type === 'income' ? 'Income' : 'Expense')
    subtitle = `${category ? `${category.name} · ` : ''}${wallet?.name ?? ''} · ${formatDateLabel(tx.date)}${tx.receiptId ? ' · Receipt attached' : ''}`
    sign = tx.type === 'income' ? '+' : '−'
    amountColor = tx.type === 'income' ? 'text-[#007D51]' : 'text-red-600'
  }

  const initial = (category?.name ?? title).charAt(0).toUpperCase()

  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 py-3 text-left">
      <div
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-base font-extrabold text-white"
        style={{ backgroundColor: badgeColor }}
      >
        {initial}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold text-[#222222]">{title}</div>
        <div className="truncate text-xs text-gray-500">{subtitle}</div>
      </div>
      <div className={`shrink-0 font-bold ${amountColor}`}>
        {sign}{formatPKR(tx.amount)}
      </div>
    </button>
  )
}
