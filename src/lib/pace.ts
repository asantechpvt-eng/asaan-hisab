import type { AppData, Transaction } from './types'

export interface CycleInfo {
  /** first day of the current cycle (inclusive) */
  start: Date
  /** first day of the next cycle (exclusive) */
  endExclusive: Date
  totalDays: number
  /** days elapsed including today */
  elapsedDays: number
  /** days remaining including today */
  remainingDays: number
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

/**
 * Cycle runs from the cycle-start day (e.g. salary day) to the day before
 * the next cycle-start day. cycleDay is clamped to 1..28.
 */
export function getCycle(cycleDay: number, today: Date = new Date()): CycleInfo {
  const day = Math.min(28, Math.max(1, cycleDay))
  const t = startOfDay(today)
  let start: Date
  if (t.getDate() >= day) {
    start = new Date(t.getFullYear(), t.getMonth(), day)
  } else {
    start = new Date(t.getFullYear(), t.getMonth() - 1, day)
  }
  const endExclusive = new Date(start.getFullYear(), start.getMonth() + 1, day)
  const msPerDay = 86_400_000
  const totalDays = Math.round((endExclusive.getTime() - start.getTime()) / msPerDay)
  const elapsedDays = Math.round((t.getTime() - start.getTime()) / msPerDay) + 1
  const remainingDays = totalDays - elapsedDays + 1
  return { start, endExclusive, totalDays, elapsedDays, remainingDays }
}

export function inCycle(tx: Transaction, cycle: CycleInfo): boolean {
  const d = new Date(`${tx.date}T00:00:00`)
  return d >= cycle.start && d < cycle.endExclusive
}

export function spentInCycle(data: AppData, cycle: CycleInfo): number {
  return data.transactions
    .filter((t) => t.type === 'expense' && inCycle(t, cycle))
    .reduce((sum, t) => sum + t.amount, 0)
}

export function incomeInCycle(data: AppData, cycle: CycleInfo): number {
  return data.transactions
    .filter((t) => t.type === 'income' && inCycle(t, cycle))
    .reduce((sum, t) => sum + t.amount, 0)
}

export function spentByCategory(data: AppData, cycle: CycleInfo): Record<string, number> {
  const out: Record<string, number> = {}
  for (const t of data.transactions) {
    if (t.type === 'expense' && t.categoryId && inCycle(t, cycle)) {
      out[t.categoryId] = (out[t.categoryId] ?? 0) + t.amount
    }
  }
  return out
}

export type PaceStatus = 'On Track' | 'Spending Fast' | 'Over Budget'

export interface PaceResult {
  cycle: CycleInfo
  spent: number
  income: number
  budget: number
  remaining: number
  /** (budget - spent) / remaining days including today, in paisa */
  dailyAllowance: number
  spentPct: number
  elapsedPct: number
  status: PaceStatus
}

export function computePace(data: AppData, today: Date = new Date()): PaceResult {
  const cycle = getCycle(data.cycleDay, today)
  const spent = spentInCycle(data, cycle)
  const income = incomeInCycle(data, cycle)
  const budget = data.monthlyBudget
  const remaining = budget - spent
  const dailyAllowance = cycle.remainingDays > 0 ? Math.floor(remaining / cycle.remainingDays) : remaining
  const spentPct = budget > 0 ? (spent / budget) * 100 : 0
  const elapsedPct = (cycle.elapsedDays / cycle.totalDays) * 100
  let status: PaceStatus = 'On Track'
  if (budget > 0 && spent > budget) status = 'Over Budget'
  else if (spentPct > elapsedPct + 10) status = 'Spending Fast'
  return { cycle, spent, income, budget, remaining, dailyAllowance, spentPct, elapsedPct, status }
}

/**
 * Live wallet balance: starting + income - expense +/- transfers,
 * plus khata movements (gave = out, received = in) and goal movements
 * (in = wallet -> goal, out = goal -> wallet).
 * Khata and goal movements are NOT income/expense — pace and budget
 * totals above only count 'income'/'expense', so they never double-count.
 */
export function walletBalance(data: AppData, walletId: string): number {
  const wallet = data.wallets.find((w) => w.id === walletId)
  let balance = wallet?.startingBalance ?? 0
  for (const t of data.transactions) {
    if (t.walletId !== walletId && t.toWalletId !== walletId) continue
    if (t.type === 'income' && t.walletId === walletId) balance += t.amount
    else if (t.type === 'expense' && t.walletId === walletId) balance -= t.amount
    else if (t.type === 'transfer') {
      if (t.walletId === walletId) balance -= t.amount
      if (t.toWalletId === walletId) balance += t.amount
    } else if (t.type === 'khata' && t.walletId === walletId) {
      balance += t.khataDirection === 'received' ? t.amount : -t.amount
    } else if (t.type === 'goal' && t.walletId === walletId) {
      balance += t.goalDirection === 'out' ? t.amount : -t.amount
    }
  }
  return balance
}

export function totalBalance(data: AppData): number {
  return data.wallets.reduce((sum, w) => sum + walletBalance(data, w.id), 0)
}
