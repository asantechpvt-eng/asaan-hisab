/**
 * Month Summary SMS — at month end the app prepares a simple summary
 * text and opens the phone's own SMS app (sms: link) addressed to the
 * user's own number. The user taps Send (free, from their own SIM).
 * No paid SMS service is used.
 */
import type { AppData } from './types'
import { formatPKR } from './format'
import { monthCategoryTotals, monthLabel, monthSummary } from './features'
import { normalizeChatPhone } from './chat'

/** Simple-words month summary text for SMS. */
export function monthSmsText(data: AppData, ym: string): string {
  const s = monthSummary(data, ym)
  const totals = monthCategoryTotals(data, ym)
  const topEntry = Object.entries(totals).sort((a, b) => b[1] - a[1])[0]
  const savedLine =
    s.savings >= 0
      ? `Saved: ${formatPKR(s.savings)}`
      : `Spent ${formatPKR(-s.savings)} more than earned`
  const lines = [
    `Asaan Hisab — ${monthLabel(ym)}`,
    `Income: ${formatPKR(s.income)}`,
    `Spent: ${formatPKR(s.expense)}`,
    savedLine,
  ]
  if (topEntry) {
    const name = data.categories.find((c) => c.id === topEntry[0])?.name ?? 'Other'
    lines.push(`Most spent on: ${name} (${formatPKR(topEntry[1])})`)
  }
  return lines.join('\n')
}

/** sms: link that opens the phone SMS app prefilled to the user's number. */
export function monthSmsLink(phone: string, text: string): string {
  const normalized = normalizeChatPhone(phone) ?? phone.replace(/[^\d+]/g, '')
  return `sms:${normalized}?&body=${encodeURIComponent(text)}`
}
