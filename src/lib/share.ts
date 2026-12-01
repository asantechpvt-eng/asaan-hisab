import type { AppData } from './types'
import { committeeSummary, khataTotals, monthCategoryTotals, monthLabel, monthSummary } from './features'
import { formatPKR } from './format'

/**
 * Clean plain-text monthly hisaab for sharing (e.g. on WhatsApp).
 * Real data only — khata/committee lines appear only when they exist.
 */
export function buildMonthlyShareText(data: AppData, ym: string): string {
  const summary = monthSummary(data, ym)
  const catTotals = monthCategoryTotals(data, ym)
  const topCats = data.categories
    .map((c) => ({ name: c.name, amount: catTotals[c.id] ?? 0 }))
    .filter((c) => c.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3)

  const lines: string[] = [
    `Asaan Hisab — ${monthLabel(ym)}`,
    `Income: ${formatPKR(summary.income)}`,
    `Spent: ${formatPKR(summary.expense)}`,
    summary.savings >= 0 ? `Saved: ${formatPKR(summary.savings)}` : `Over by: ${formatPKR(-summary.savings)}`,
  ]
  if (topCats.length > 0) {
    lines.push(`Top spending: ${topCats.map((c) => `${c.name} ${formatPKR(c.amount)}`).join(', ')}`)
  }
  const khata = khataTotals(data)
  if (khata.receivable > 0 || khata.payable > 0) {
    lines.push(`Money list: to get ${formatPKR(khata.receivable)}, to pay ${formatPKR(khata.payable)}`)
  }
  for (const c of data.committees) {
    const s = committeeSummary(c)
    const status =
      s.thisMonthStatus === 'your-turn'
        ? 'your turn this month'
        : s.thisMonthStatus === 'received'
          ? 'pot received'
          : s.thisMonthStatus === 'paid'
            ? 'paid this month'
            : s.thisMonthStatus === 'pending'
              ? 'installment due'
              : s.thisMonthStatus === 'finished'
                ? 'finished'
                : 'not started'
    lines.push(`Committee ${c.name}: ${status}, your turn ${monthLabel(s.userTurnMonth)}`)
  }
  return lines.join('\n')
}

/** WhatsApp share link — opens WhatsApp with the text ready; the user taps Send. */
export function whatsappShareLink(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}
