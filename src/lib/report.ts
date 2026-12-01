import type { AppData } from './types'
import { monthCategoryTotals, monthLabel, monthSummary, shiftMonth, topExpenses } from './features'
import { formatDateLabel, formatPKR } from './format'

export interface MonthlyReport {
  /** yyyy-mm the report is for */
  month: string
  monthLabel: string
  hasData: boolean
  income: number
  expense: number
  saved: number
  topCategory: { name: string; amount: number; pct: number } | null
  biggestExpense: { label: string; amount: number; date: string } | null
  /** expense change vs last month in paisa (positive = spent more) */
  expenseChange: number
  expenseChangePct: number | null
  /** plain-English lines, ready to show */
  lines: string[]
  /** one plain tip line */
  tip: string
}

/**
 * Auto-written monthly summary from the user's own data — simple rules
 * and maths only, no external calls. Every number is real.
 */
export function generateMonthlyReport(data: AppData, ym: string): MonthlyReport {
  const summary = monthSummary(data, ym)
  const prev = monthSummary(data, shiftMonth(ym, -1))
  const catTotals = monthCategoryTotals(data, ym)
  const top = topExpenses(data, ym, 1)[0]

  let topCategory: MonthlyReport['topCategory'] = null
  for (const c of data.categories) {
    const amount = catTotals[c.id] ?? 0
    if (amount > 0 && (!topCategory || amount > topCategory.amount)) {
      topCategory = { name: c.name, amount, pct: summary.expense > 0 ? Math.round((amount / summary.expense) * 100) : 0 }
    }
  }

  const biggestExpense = top
    ? {
        label: top.note.trim() || data.categories.find((c) => c.id === top.categoryId)?.name || 'Expense',
        amount: top.amount,
        date: top.date,
      }
    : null

  const expenseChange = summary.expense - prev.expense
  const expenseChangePct = prev.expense > 0 ? Math.round((expenseChange / prev.expense) * 100) : null
  const hasData = summary.income > 0 || summary.expense > 0

  const lines: string[] = []
  if (hasData) {
    lines.push(`Money in: ${formatPKR(summary.income)} · Money out: ${formatPKR(summary.expense)}`)
    lines.push(summary.savings >= 0 ? `You saved ${formatPKR(summary.savings)} this month.` : `You spent ${formatPKR(-summary.savings)} more than you earned.`)
    if (topCategory) lines.push(`Most money went on ${topCategory.name}: ${formatPKR(topCategory.amount)} (${topCategory.pct}% of spending).`)
    if (biggestExpense) lines.push(`Biggest single expense: ${biggestExpense.label} — ${formatPKR(biggestExpense.amount)} on ${formatDateLabel(biggestExpense.date)}.`)
    if (prev.expense > 0) {
      lines.push(
        expenseChange === 0
          ? `Spending is the same as ${monthLabel(shiftMonth(ym, -1))}.`
          : `Spending is ${formatPKR(Math.abs(expenseChange))} (${Math.abs(expenseChangePct ?? 0)}%) ${expenseChange > 0 ? 'more' : 'less'} than ${monthLabel(shiftMonth(ym, -1))}.`,
      )
    }
  }

  let tip: string
  if (!hasData) tip = 'Add your income and expenses and this report will write itself.'
  else if (summary.savings < 0) tip = 'Tip: spending was more than income — check the biggest category first.'
  else if (topCategory && topCategory.pct >= 40) tip = `Tip: ${topCategory.name} takes ${topCategory.pct}% of your spending — even a small cut there helps the most.`
  else if (expenseChangePct !== null && expenseChangePct >= 20) tip = 'Tip: spending jumped a lot vs last month — open Reports to see which category grew.'
  else if (summary.savings > 0) tip = `Tip: good month — ${formatPKR(summary.savings)} saved. Keep the same pace next month.`
  else tip = 'Tip: income and spending were equal — try saving a small fixed amount first.'

  return {
    month: ym,
    monthLabel: monthLabel(ym),
    hasData,
    income: summary.income,
    expense: summary.expense,
    saved: summary.savings,
    topCategory,
    biggestExpense,
    expenseChange,
    expenseChangePct,
    lines,
    tip,
  }
}
