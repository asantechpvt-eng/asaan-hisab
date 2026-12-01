/**
 * Excel File — the month's hisaab as a file that opens in Excel.
 * Choice: CSV (opens directly in Excel, no heavy library, works
 * everywhere). The file starts with a small summary, then the full
 * transaction table: Date, Type, Category, Note, Wallet, Amount (Rs).
 */
import type { AppData } from './types'
import { monthLabel, monthSummary } from './features'
import { monthOf } from './format'

function csvCell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

/** Rupees with 2 decimals from paisa (exact). */
function rupees(paisa: number): string {
  return (paisa / 100).toFixed(2)
}

export function monthCsv(data: AppData, ym: string): string {
  const s = monthSummary(data, ym)
  const rows: string[] = []
  rows.push(`Asaan Hisab — ${monthLabel(ym)}`)
  rows.push(`Income (Rs),${rupees(s.income)}`)
  rows.push(`Spent (Rs),${rupees(s.expense)}`)
  rows.push(`Saved (Rs),${rupees(s.savings)}`)
  rows.push('')
  rows.push('Date,Type,Category,Note,Wallet,Amount (Rs)')
  const txs = data.transactions
    .filter((t) => monthOf(t.date) === ym && (t.type === 'expense' || t.type === 'income'))
    .sort((a, b) => (a.date === b.date ? a.createdAt - b.createdAt : a.date < b.date ? -1 : 1))
  for (const t of txs) {
    const category = t.categoryId ? data.categories.find((c) => c.id === t.categoryId)?.name ?? '' : ''
    const wallet = data.wallets.find((w) => w.id === t.walletId)?.name ?? ''
    rows.push([t.date, t.type === 'expense' ? 'Expense' : 'Income', category, t.note, wallet, rupees(t.amount)].map(csvCell).join(','))
  }
  return rows.join('\n')
}

export function monthCsvFileName(ym: string): string {
  return `asaan-hisab-${ym}.csv`
}
