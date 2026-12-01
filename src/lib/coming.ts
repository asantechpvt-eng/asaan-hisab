import type { AppData, ComingExpense } from './types'

/**
 * Coming Big Expenses — big costs written in advance (school fees,
 * Eid, a repair…) so the month does not surprise you.
 *
 * Documented choice: this is a display + reminder feature only. It
 * does NOT change Today's Limit or any pace maths — the Home card
 * simply shows "Keep aside Rs X for coming expenses". Reserving
 * money inside pace would risk wrong daily limits, so v1 keeps the
 * maths untouched and the warning clear.
 */

/** Days before the expected date when the reminder starts (on app open). */
export const COMING_REMIND_DAYS = 7

function dateKeyOf(d: Date): string {
  return `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, '0')}-${`${d.getDate()}`.padStart(2, '0')}`
}

/** Days from today until the expected date (negative = date passed). */
export function daysUntil(dateKey: string, today: Date = new Date()): number {
  const start = new Date(`${dateKey}T00:00:00`)
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.round((start.getTime() - t.getTime()) / 86_400_000)
}

/** All coming expenses, soonest first. */
export function comingSorted(data: AppData): ComingExpense[] {
  return [...data.comingExpenses].sort((a, b) => (a.date === b.date ? a.createdAt - b.createdAt : a.date < b.date ? -1 : 1))
}

/** Total to keep aside for all coming expenses, paisa. */
export function comingTotal(data: AppData): number {
  return data.comingExpenses.reduce((s, c) => s + c.amount, 0)
}

/** Coming expenses whose date is near (within the reminder window, or just passed). */
export function comingSoon(data: AppData, today: Date = new Date()): ComingExpense[] {
  return comingSorted(data).filter((c) => daysUntil(c.date, today) <= COMING_REMIND_DAYS)
}

export { dateKeyOf as comingDateKeyOf }
