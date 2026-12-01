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

export type PaceStatus = 'On Track' | 'Spending Too Fast' | 'Over Budget'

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
  /** average expense per day so far this cycle, in paisa (0 when nothing spent) */
  avgDailySpend: number
  /**
   * Projected date the budget runs out at the current average daily spend,
   * or null when there is no projection (no budget, nothing spent yet, or
   * the money lasts until salary day).
   */
  runOutDate: Date | null
  /** whole days before salary day (cycle end) the money runs out; 0 when it lasts */
  runOutDaysEarly: number
  /** true when the projection finishes the money before salary day */
  willRunOutEarly: boolean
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
  else if (spentPct > elapsedPct + 10) status = 'Spending Too Fast'

  // Run-out projection: at the average daily spend so far, on which date
  // does the remaining money finish? Only meaningful with a real budget
  // and some spending already recorded.
  const avgDailySpend = cycle.elapsedDays > 0 ? spent / cycle.elapsedDays : 0
  let runOutDate: Date | null = null
  let runOutDaysEarly = 0
  let willRunOutEarly = false
  if (budget > 0 && spent > 0 && avgDailySpend > 0) {
    if (remaining <= 0) {
      // Already over budget — the money has run out.
      runOutDate = startOfDay(today)
      runOutDaysEarly = Math.max(0, cycle.remainingDays - 1)
      willRunOutEarly = true
    } else {
      const daysLeft = remaining / avgDailySpend
      const t = startOfDay(today)
      const projected = new Date(t.getFullYear(), t.getMonth(), t.getDate() + Math.floor(daysLeft))
      if (projected < cycle.endExclusive) {
        runOutDate = projected
        runOutDaysEarly = Math.round((cycle.endExclusive.getTime() - projected.getTime()) / 86_400_000)
        willRunOutEarly = runOutDaysEarly > 0
      }
    }
  }
  return {
    cycle, spent, income, budget, remaining, dailyAllowance, spentPct, elapsedPct, status,
    avgDailySpend: Math.round(avgDailySpend), runOutDate, runOutDaysEarly, willRunOutEarly,
  }
}

/**
 * Salary-day warning (balance-based, different from Today's Limit which
 * is budget-based):
 * - daysToSalary = days left in this salary cycle, counting today
 *   (salary day itself is the first day of the next cycle).
 * - inHand = total balance across all personal wallets right now.
 * - dailyCap = inHand ÷ daysToSalary, rounded down to whole paisa —
 *   spend at most this per day and the money lasts until salary day.
 * Shown on Home when salary is set AND (salary is 7 days away or less,
 * OR the cap is tighter than Today's Limit, OR no money is left).
 */
export interface SalaryWarning {
  daysToSalary: number
  /** total balance across wallets, paisa */
  inHand: number
  /** max to spend per day so money lasts until salary day, paisa */
  dailyCap: number
  visible: boolean
}

export function salaryWarning(data: AppData, today: Date = new Date()): SalaryWarning | null {
  if (data.salary <= 0) return null
  const pace = computePace(data, today)
  const daysToSalary = Math.max(1, pace.cycle.remainingDays)
  const inHand = totalBalance(data)
  const dailyCap = Math.floor(inHand / daysToSalary)
  const visible = daysToSalary <= 7 || inHand <= 0 || (pace.dailyAllowance > 0 && dailyCap < pace.dailyAllowance)
  return { daysToSalary, inHand, dailyCap, visible }
}

/**
 * Live wallet balance: starting + income - expense +/- transfers,
 * plus khata movements (gave = out, received = in) and goal movements
 * (in = wallet -> goal, out = goal -> wallet).
 * Khata and goal movements are NOT income/expense — pace and budget
 * totals above only count 'income'/'expense', so they never double-count.
 * Shop Mode entries ('shop' type, and khata entries flagged shop) never
 * move personal wallets — shop money has its own tally (see shop.ts).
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
    } else if (t.type === 'khata' && t.walletId === walletId && !t.shop) {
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
