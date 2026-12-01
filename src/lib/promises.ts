import type { AppData, SpendingPromise, Transaction } from './types'
import { weekStart } from './streak'

/**
 * My Promise — "I will spend at most Rs X on this, each week / each month."
 *
 * How it counts (documented rule):
 * - Only expense entries count. Income, transfers, khata and goal moves never count.
 * - A promise matches either by category (expense category is the picked
 *   category) OR by word (the expense note contains the word, capital
 *   letters do not matter). Exactly one of the two is set.
 * - Periods follow the calendar: a week runs Monday to Sunday, a month
 *   is a calendar month. The first period is the one the promise was
 *   made in; earlier spending in that same period also counts, because
 *   the promise is about the whole week/month.
 * - A period is "broken" when spending goes over the limit.
 * All amounts are paisa.
 */

function dateKeyOf(d: Date): string {
  return `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, '0')}-${`${d.getDate()}`.padStart(2, '0')}`
}

function addDays(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number)
  return dateKeyOf(new Date(y, m - 1, d + days))
}

export interface PromiseRange {
  /** first day of the period, yyyy-mm-dd */
  start: string
  /** last day of the period, yyyy-mm-dd */
  end: string
}

/** The week (Mon–Sun) or calendar month that contains `dateKey`. */
export function promisePeriodRange(promise: SpendingPromise, dateKey: string): PromiseRange {
  if (promise.period === 'week') {
    const start = weekStart(dateKey)
    return { start, end: addDays(start, 6) }
  }
  const [y, m] = dateKey.split('-').map(Number)
  const lastDay = new Date(y, m, 0).getDate()
  const ym = dateKey.slice(0, 7)
  return { start: `${ym}-01`, end: `${ym}-${`${lastDay}`.padStart(2, '0')}` }
}

/** Does this expense count towards the promise? (Expense entries only.) */
export function promiseMatches(promise: SpendingPromise, tx: Transaction): boolean {
  if (tx.type !== 'expense') return false
  if (promise.categoryId) return tx.categoryId === promise.categoryId
  const keyword = (promise.keyword ?? '').trim().toLowerCase()
  if (!keyword) return false
  return tx.note.toLowerCase().includes(keyword)
}

/** Total spent on the promise between two dates (both included), in paisa. */
export function promiseSpent(data: AppData, promise: SpendingPromise, start: string, end: string): number {
  let total = 0
  for (const tx of data.transactions) {
    if (tx.date < start || tx.date > end) continue
    if (promiseMatches(promise, tx)) total += tx.amount
  }
  return total
}

export interface PromiseStatus {
  periodStart: string
  periodEnd: string
  /** spent in this period so far, paisa */
  spent: number
  /** limit minus spent (negative when over), paisa */
  remaining: number
  /** how much over the limit (0 when not over), paisa */
  over: number
  /** true when spending went over the limit */
  broken: boolean
  /** spent as a percent of the limit (can pass 100) */
  pct: number
  /** days left in this period, counting today */
  daysLeft: number
}

/** Where the promise stands in the current week/month. */
export function promiseStatus(data: AppData, promise: SpendingPromise, today: Date = new Date()): PromiseStatus {
  const todayKey = dateKeyOf(today)
  const range = promisePeriodRange(promise, todayKey)
  const spent = promiseSpent(data, promise, range.start, range.end)
  const remaining = promise.limit - spent
  const over = Math.max(0, spent - promise.limit)
  const daysLeft = Math.max(0, Math.round((new Date(`${range.end}T00:00:00`).getTime() - new Date(`${todayKey}T00:00:00`).getTime()) / 86_400_000) + 1)
  return {
    periodStart: range.start,
    periodEnd: range.end,
    spent,
    remaining,
    over,
    broken: spent > promise.limit,
    pct: promise.limit > 0 ? Math.round((spent / promise.limit) * 100) : 0,
    daysLeft,
  }
}

export interface PromiseHistoryEntry {
  periodStart: string
  periodEnd: string
  spent: number
  /** true when the promise was kept in that finished period */
  kept: boolean
}

/**
 * Finished periods before the current one, newest first — did the user
 * keep the promise? Starts from the period the promise was made in.
 */
export function promiseHistory(data: AppData, promise: SpendingPromise, today: Date = new Date(), maxPeriods = 12): PromiseHistoryEntry[] {
  const todayKey = dateKeyOf(today)
  const current = promisePeriodRange(promise, todayKey)
  const first = promisePeriodRange(promise, promise.startDate)
  const out: PromiseHistoryEntry[] = []
  let range = first
  let guard = 0
  while (range.start < current.start && guard < 600) {
    const spent = promiseSpent(data, promise, range.start, range.end)
    out.push({ periodStart: range.start, periodEnd: range.end, spent, kept: spent <= promise.limit })
    range = promisePeriodRange(promise, addDays(range.end, 1))
    guard++
  }
  return out.reverse().slice(0, maxPeriods)
}

/** Simple label for a period, e.g. "8–14 Dec" or "December 2026". */
export function promisePeriodLabel(promise: SpendingPromise, startKey: string): string {
  const start = new Date(`${startKey}T00:00:00`)
  if (promise.period === 'month') {
    return start.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
  }
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6)
  const sameMonth = start.getMonth() === end.getMonth()
  const startLabel = start.toLocaleDateString('en-GB', sameMonth ? { day: 'numeric' } : { day: 'numeric', month: 'short' })
  const endLabel = end.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  return `${startLabel}–${endLabel}`
}
