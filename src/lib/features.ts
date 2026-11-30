import type { AppData, Bill, Goal, Person, Transaction } from './types'
import { monthOf } from './format'

/* ---------------- Khata / Udhaar ---------------- */

/** Balance for one person in paisa. Positive = they owe me, negative = I owe them. */
export function personBalance(data: AppData, personId: string): number {
  let balance = 0
  for (const t of data.transactions) {
    if (t.type !== 'khata' || t.khataPersonId !== personId) continue
    balance += t.khataDirection === 'received' ? -t.amount : t.amount
  }
  return balance
}

export function khataEntries(data: AppData, personId: string): Transaction[] {
  return data.transactions
    .filter((t) => t.type === 'khata' && t.khataPersonId === personId)
    .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1))
}

export interface KhataTotals {
  /** sum of positive balances (people owe me) */
  receivable: number
  /** sum of negative balances as a positive number (I owe people) */
  payable: number
}

export function khataTotals(data: AppData): KhataTotals {
  let receivable = 0
  let payable = 0
  for (const p of data.people) {
    const b = personBalance(data, p.id)
    if (b > 0) receivable += b
    else if (b < 0) payable += -b
  }
  return { receivable, payable }
}

export function personById(data: AppData, personId?: string): Person | undefined {
  return data.people.find((p) => p.id === personId)
}

/* ---------------- Bills ---------------- */

function isoOf(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

/** Due date of a bill in a given month (dueDay clamped to month length), as yyyy-mm-dd. */
export function dueDateInMonth(bill: Bill, year: number, monthIndex: number): string {
  const lastDay = new Date(year, monthIndex + 1, 0).getDate()
  const day = Math.min(Math.max(1, bill.dueDay), lastDay)
  return isoOf(new Date(year, monthIndex, day))
}

export type BillStatus = 'overdue' | 'due-soon' | 'upcoming'

export interface BillDue {
  /** the earliest unpaid due date, yyyy-mm-dd */
  dueDate: string
  /** days from today until dueDate (negative when overdue) */
  daysLeft: number
  status: BillStatus
}

/**
 * The next due date that still needs paying: the earliest unpaid due date
 * scanning from 2 months back to 2 months ahead. If a past due date was
 * never paid, that is the one returned (overdue).
 */
export function nextBillDue(bill: Bill, today: Date = new Date()): BillDue {
  const paid = new Set(bill.payments.map((p) => p.dueDate))
  const t = startOfDay(today)
  const createdISO = isoOf(new Date(bill.createdAt))
  for (let offset = -2; offset <= 2; offset++) {
    const ref = new Date(t.getFullYear(), t.getMonth() + offset, 1)
    const due = dueDateInMonth(bill, ref.getFullYear(), ref.getMonth())
    // Never treat a due date from before the bill was created as overdue
    if (due < createdISO) continue
    if (!paid.has(due)) {
      const dueDateObj = new Date(`${due}T00:00:00`)
      const daysLeft = Math.round((dueDateObj.getTime() - t.getTime()) / 86_400_000)
      const status: BillStatus = daysLeft < 0 ? 'overdue' : daysLeft <= bill.reminderDays ? 'due-soon' : 'upcoming'
      return { dueDate: due, daysLeft, status }
    }
  }
  // Fallback (should not happen): next month's due date
  const ref = new Date(t.getFullYear(), t.getMonth() + 3, 1)
  const due = dueDateInMonth(bill, ref.getFullYear(), ref.getMonth())
  return { dueDate: due, daysLeft: 90, status: 'upcoming' }
}

export interface BillWithDue {
  bill: Bill
  due: BillDue
}

/** Active bills that are overdue or inside their reminder window, worst first. */
export function billsNeedingAttention(data: AppData, today: Date = new Date()): BillWithDue[] {
  return data.bills
    .filter((b) => b.active)
    .map((bill) => ({ bill, due: nextBillDue(bill, today) }))
    .filter((x) => x.due.status !== 'upcoming')
    .sort((a, b) => a.due.daysLeft - b.due.daysLeft)
}

/* ---------------- Savings goals ---------------- */

/** Saved amount for a goal in paisa (money moved in minus money withdrawn). */
export function goalBalance(data: AppData, goalId: string): number {
  let balance = 0
  for (const t of data.transactions) {
    if (t.type !== 'goal' || t.goalId !== goalId) continue
    balance += t.goalDirection === 'out' ? -t.amount : t.amount
  }
  return balance
}

export function goalEntries(data: AppData, goalId: string): Transaction[] {
  return data.transactions
    .filter((t) => t.type === 'goal' && t.goalId === goalId)
    .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1))
}

export function goalById(data: AppData, goalId?: string): Goal | undefined {
  return data.goals.find((g) => g.id === goalId)
}

/** Amount to save per month to reach the target by targetDate. Null when no date set or already reached. */
export function goalMonthlyNeeded(goal: Goal, saved: number, today: Date = new Date()): number | null {
  const remaining = goal.targetAmount - saved
  if (remaining <= 0 || !goal.targetDate) return null
  const target = new Date(`${goal.targetDate}T00:00:00`)
  const days = Math.round((startOfDay(target).getTime() - startOfDay(today).getTime()) / 86_400_000)
  if (days <= 0) return remaining
  const months = Math.max(1, Math.ceil(days / 30.44))
  return Math.ceil(remaining / months)
}

/* ---------------- Reports (calendar months) ---------------- */

export function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function currentMonth(): string {
  return monthOf(isoOf(new Date()))
}

export interface MonthSummary {
  income: number
  expense: number
  savings: number
}

export function monthSummary(data: AppData, ym: string): MonthSummary {
  let income = 0
  let expense = 0
  for (const t of data.transactions) {
    if (monthOf(t.date) !== ym) continue
    if (t.type === 'income') income += t.amount
    else if (t.type === 'expense') expense += t.amount
  }
  return { income, expense, savings: income - expense }
}

/** Expense totals per categoryId for a calendar month. */
export function monthCategoryTotals(data: AppData, ym: string): Record<string, number> {
  const out: Record<string, number> = {}
  for (const t of data.transactions) {
    if (t.type === 'expense' && t.categoryId && monthOf(t.date) === ym) {
      out[t.categoryId] = (out[t.categoryId] ?? 0) + t.amount
    }
  }
  return out
}

/** Expense total per day of the month (index 0 = day 1). */
export function monthDailyTotals(data: AppData, ym: string): number[] {
  const [y, m] = ym.split('-').map(Number)
  const days = new Date(y, m, 0).getDate()
  const out = new Array<number>(days).fill(0)
  for (const t of data.transactions) {
    if (t.type !== 'expense' || monthOf(t.date) !== ym) continue
    const day = Number(t.date.slice(8, 10))
    if (day >= 1 && day <= days) out[day - 1] += t.amount
  }
  return out
}

export function topExpenses(data: AppData, ym: string, limit = 5): Transaction[] {
  return data.transactions
    .filter((t) => t.type === 'expense' && monthOf(t.date) === ym)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, limit)
}

/** Week bucket of a day-of-month: 0 = days 1-7, 1 = 8-14, 2 = 15-21, 3 = 22-end. */
export function weekOfDay(day: number): number {
  return Math.min(3, Math.floor((day - 1) / 7))
}

/** Heatmap cells: categoryId -> [week0..week3] expense totals for the month. */
export function monthHeatmap(data: AppData, ym: string): Record<string, number[]> {
  const out: Record<string, number[]> = {}
  for (const t of data.transactions) {
    if (t.type !== 'expense' || !t.categoryId || monthOf(t.date) !== ym) continue
    const day = Number(t.date.slice(8, 10))
    const row = out[t.categoryId] ?? [0, 0, 0, 0]
    row[weekOfDay(day)] += t.amount
    out[t.categoryId] = row
  }
  return out
}

export function monthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
}
