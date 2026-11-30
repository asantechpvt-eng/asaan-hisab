import type { Transaction } from '../lib/types'
import { useStore } from '../lib/store'
import { formatDateLabel, formatPKR } from '../lib/format'

export function TxRow({ tx, onClick }: { tx: Transaction; onClick?: () => void }) {
  const { data } = useStore()
  const category = data.categories.find((c) => c.id === tx.categoryId)
  const wallet = data.wallets.find((w) => w.id === tx.walletId)
  const toWallet = data.wallets.find((w) => w.id === tx.toWalletId)
  const title =
    tx.type === 'transfer'
      ? `Transfer: ${wallet?.name ?? 'Wallet'} → ${toWallet?.name ?? 'Wallet'}`
      : tx.note.trim() || category?.name || (tx.type === 'income' ? 'Income' : 'Expense')
  const sign = tx.type === 'income' ? '+' : tx.type === 'expense' ? '−' : ''
  const amountColor = tx.type === 'income' ? 'text-[#007D51]' : tx.type === 'expense' ? 'text-red-600' : 'text-[#130B59]'
  const initial = (category?.name ?? title).charAt(0).toUpperCase()

  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 py-3 text-left">
      <div
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-base font-extrabold text-white"
        style={{ backgroundColor: category?.color ?? '#130B59' }}
      >
        {initial}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold text-[#222222]">{title}</div>
        <div className="truncate text-xs text-gray-500">
          {category ? `${category.name} · ` : ''}{wallet?.name ?? ''} · {formatDateLabel(tx.date)}
          {tx.receiptId ? ' · Receipt attached' : ''}
        </div>
      </div>
      <div className={`shrink-0 font-bold ${amountColor}`}>
        {sign}{formatPKR(tx.amount)}
      </div>
    </button>
  )
}
