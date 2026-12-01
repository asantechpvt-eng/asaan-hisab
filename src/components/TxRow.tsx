import type { Transaction } from '../lib/types'
import { useStore } from '../lib/store'
import { goalById, personById } from '../lib/features'
import { formatDateLabel, formatPKR } from '../lib/format'
import { categoryIcon, type IconName } from './icons'
import { IconTile } from './ui'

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
  let tileColor = category?.color ?? '#130B59'
  let icon: IconName = categoryIcon(category?.id, category?.name)

  if (tx.type === 'transfer') {
    title = `Moved: ${wallet?.name ?? 'Wallet'} → ${toWallet?.name ?? 'Wallet'}`
    subtitle = `${wallet?.name ?? ''} · ${formatDateLabel(tx.date)}`
    icon = 'swap'
    tileColor = '#2563eb'
  } else if (tx.type === 'shop') {
    if (tx.shopKind === 'sale') {
      title = tx.saleType === 'udhaar' ? `Shop credit sale${person ? ` — ${person.name}` : ''}` : 'Shop cash sale'
      sign = '+'
      amountColor = 'text-[#007D51]'
      tileColor = '#007D51'
      icon = 'store'
    } else {
      title = `Shop expense — ${tx.shopCategory ?? 'Other'}`
      sign = '−'
      amountColor = 'text-[#c2410c]'
      tileColor = '#e11d48'
      icon = 'receipt'
    }
    subtitle = `${tx.note ? `${tx.note} · ` : ''}My Shop · ${formatDateLabel(tx.date)}`
  } else if (tx.type === 'khata') {
    const gave = tx.khataDirection !== 'received'
    title = tx.shop
      ? `Shop credit: ${person?.name ?? 'Person'} — ${gave ? 'goods given' : 'paid back'}`
      : `${person?.name ?? 'Person'} — ${gave ? 'I gave' : 'I received'}`
    subtitle = `${tx.shop ? 'Shop credit' : 'Money lent / borrowed'} · ${formatDateLabel(tx.date)}`
    sign = gave ? '−' : '+'
    amountColor = gave ? 'text-[#130B59]' : 'text-[#007D51]'
    tileColor = '#130B59'
    icon = 'book'
  } else if (tx.type === 'goal') {
    const isIn = tx.goalDirection !== 'out'
    title = `Goal: ${goal?.name ?? 'Savings'} — ${isIn ? 'added' : 'withdrawn'}`
    subtitle = `Savings goal · ${wallet?.name ?? ''} · ${formatDateLabel(tx.date)}`
    sign = isIn ? '−' : '+'
    amountColor = isIn ? 'text-[#130B59]' : 'text-[#007D51]'
    tileColor = goal?.color ?? '#007D51'
    icon = 'target'
  } else {
    title = tx.note.trim() || category?.name || (tx.type === 'income' ? 'Income' : 'Expense')
    subtitle = `${category ? `${category.name} · ` : ''}${wallet?.name ?? ''} · ${formatDateLabel(tx.date)}${tx.receiptId ? ' · Receipt photo' : ''}${tx.recurringId ? ' · Auto' : ''}`
    sign = tx.type === 'income' ? '+' : '−'
    amountColor = tx.type === 'income' ? 'text-[#007D51]' : 'text-[#c2410c]'
  }

  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3.5 py-3 text-left transition active:opacity-70">
      <IconTile icon={icon} color={tileColor} pastel size={46} iconSize={22} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-bold text-[#222222]">{title}</div>
        <div className="mt-0.5 truncate text-xs text-gray-500">{subtitle}</div>
      </div>
      <div className={`shrink-0 text-[15px] font-extrabold ${amountColor}`}>
        {sign}{formatPKR(tx.amount)}
      </div>
    </button>
  )
}
