import type { AppData } from './types'
import { khataTotals, monthCategoryTotals, monthLabel, monthSummary } from './features'
import { monthlyScore } from './score'
import { formatDateLabel, formatPKR } from './format'

/**
 * Month PDF — the month's money record as a printable A4 PDF,
 * made on the phone with jsPDF (free, open-source, loaded only
 * when the user taps — a lazy chunk, so the app stays light).
 *
 * `monthPdfData` is the pure data builder (tested); `buildMonthPdf`
 * turns it into the PDF file.
 */

export interface MonthPdfData {
  monthName: string
  income: number
  spent: number
  saved: number
  categories: { name: string; amount: number }[]
  entries: { date: string; label: string; amount: number; kind: 'in' | 'out' }[]
  toGet: number
  toPay: number
  score: number | null
  grade: string | null
}

export function monthPdfData(data: AppData, ym: string, today: Date = new Date()): MonthPdfData {
  const summary = monthSummary(data, ym)
  const catTotals = monthCategoryTotals(data, ym)
  const categories = data.categories
    .map((c) => ({ name: c.name, amount: catTotals[c.id] ?? 0 }))
    .filter((c) => c.amount > 0)
    .sort((a, b) => b.amount - a.amount)
  const entries = data.transactions
    .filter((t) => (t.type === 'expense' || t.type === 'income') && t.date.startsWith(ym))
    .sort((a, b) => (a.date === b.date ? a.createdAt - b.createdAt : a.date < b.date ? -1 : 1))
    .map((t) => ({
      date: formatDateLabel(t.date),
      label: t.note.trim() || data.categories.find((c) => c.id === t.categoryId)?.name || (t.type === 'income' ? 'Income' : 'Expense'),
      amount: t.amount,
      kind: (t.type === 'income' ? 'in' : 'out') as 'in' | 'out',
    }))
  const khata = khataTotals(data)
  const score = monthlyScore(data, ym, today)
  return {
    monthName: monthLabel(ym),
    income: summary.income,
    spent: summary.expense,
    saved: summary.savings,
    categories,
    entries,
    toGet: khata.receivable,
    toPay: khata.payable,
    score: score?.score ?? null,
    grade: score?.grade ?? null,
  }
}

/** Build the A4 PDF file. jsPDF loads lazily (only on tap). */
export async function buildMonthPdf(data: AppData, ym: string): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const d = monthPdfData(data, ym)
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const pageW = 210
  const margin = 15
  let y = 18

  const line = (text: string, size: number, bold = false, gap = 7) => {
    if (y > 280) {
      doc.addPage()
      y = 18
    }
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.setFontSize(size)
    doc.text(text, margin, y)
    y += gap
  }
  const row = (left: string, right: string, size = 11, bold = false) => {
    if (y > 280) {
      doc.addPage()
      y = 18
    }
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.setFontSize(size)
    doc.text(left, margin, y)
    doc.text(right, pageW - margin, y, { align: 'right' })
    y += 6.5
  }

  doc.setTextColor(19, 11, 89)
  line('Asaan Hisab — Month PDF', 18, true, 9)
  doc.setTextColor(34, 34, 34)
  line(d.monthName, 14, true, 9)

  line('Summary', 13, true, 8)
  row('Income', formatPKR(d.income))
  row('Spent', formatPKR(d.spent))
  row(d.saved >= 0 ? 'Saved' : 'Over by', formatPKR(Math.abs(d.saved)), 11, true)
  if (d.score != null) row('Monthly Result', `${d.score} / 100 (Grade ${d.grade})`)
  y += 3

  if (d.categories.length > 0) {
    line('Spending by category', 13, true, 8)
    for (const c of d.categories) row(c.name, formatPKR(c.amount))
    y += 3
  }

  line('Money lent / borrowed (now)', 13, true, 8)
  row('To get back', formatPKR(d.toGet))
  row('To pay back', formatPKR(d.toPay))
  y += 3

  line('Entries', 13, true, 8)
  if (d.entries.length === 0) {
    line('No entries this month.', 11)
  } else {
    for (const e of d.entries) {
      row(`${e.date} — ${e.label}`, `${e.kind === 'in' ? '+' : '−'} ${formatPKR(e.amount)}`)
    }
  }

  y += 6
  doc.setFontSize(9)
  doc.setTextColor(120, 120, 120)
  doc.text('Made with Asaan Hisab by AsanAI', margin, Math.min(y, 290))

  return doc.output('blob')
}
