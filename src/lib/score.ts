import { monthDailyTotals, monthSummary } from './features'
import type { AppData } from './types'

/**
 * Monthly Score (0–100) — computed only from the user's own data.
 *
 * Formula (documented for the owner):
 * - Budget discipline — 40 pts: spent ≤ budget scores 30–40 (less spent =
 *   more points); over budget loses 0.3 pts per 1% over, down to 0.
 * - Saving — 30 pts: saving rate (income − spent) / income; 20% or more
 *   saved = full 30; scales linearly below that; saving nothing or less = 0.
 * - Daily discipline — 20 pts: share of days in the month whose spending
 *   stayed at or under the month's daily budget (budget ÷ days in month).
 * - Regular entries — 10 pts: share of elapsed days that have at least
 *   one entry (keeps the hisaab honest).
 *
 * No budget set (salary 0) or no entries → null (UI shows a friendly
 * "add income to see your score" state instead of fake numbers).
 */

export interface MonthlyScore {
  score: number
  grade: string
  budgetPts: number
  savingPts: number
  dailyPts: number
  entryPts: number
}

export function gradeFor(score: number): string {
  if (score >= 85) return 'A'
  if (score >= 70) return 'B'
  if (score >= 55) return 'C'
  if (score >= 40) return 'D'
  return 'E'
}

export function scoreLine(score: number): string {
  if (score >= 85) return 'excellent — keep it up'
  if (score >= 70) return 'good — keep it up'
  if (score >= 55) return 'okay — small steps will lift it'
  if (score >= 40) return 'needs care — watch daily spending'
  return 'tight month — the daily limit can help'
}

export function monthlyScore(data: AppData, ym: string, today: Date = new Date()): MonthlyScore | null {
  const budget = data.monthlyBudget
  if (budget <= 0) return null
  const summary = monthSummary(data, ym)
  if (summary.income <= 0 && summary.expense <= 0) return null

  // Budget discipline (40)
  const spentPct = (summary.expense / budget) * 100
  const budgetPts =
    spentPct <= 100
      ? 40 - (spentPct / 100) * 10
      : Math.max(0, 30 - (spentPct - 100) * 0.3)

  // Saving (30)
  const savingRate = summary.income > 0 ? (summary.income - summary.expense) / summary.income : 0
  const savingPts = savingRate <= 0 ? 0 : Math.min(30, (savingRate / 0.2) * 30)

  // Daily discipline (20) + regular entries (10)
  const [y, m] = ym.split('-').map(Number)
  const daysInMonth = new Date(y, m, 0).getDate()
  const dailyBudget = budget / daysInMonth
  const daily = monthDailyTotals(data, ym)
  const isCurrentMonth = ym === `${today.getFullYear()}-${`${today.getMonth() + 1}`.padStart(2, '0')}`
  const elapsedDays = isCurrentMonth ? today.getDate() : daysInMonth

  let disciplinedDays = 0
  for (let d = 1; d <= elapsedDays; d++) {
    const spent = daily[d - 1] ?? 0
    if (spent <= dailyBudget) disciplinedDays++
  }
  const dailyPts = elapsedDays > 0 ? (disciplinedDays / elapsedDays) * 20 : 0

  const entryDays = new Set(
    data.transactions.filter((t) => t.date.startsWith(ym)).map((t) => t.date),
  )
  const entryPts = elapsedDays > 0 ? Math.min(10, (entryDays.size / elapsedDays) * 10) : 0

  const score = Math.round(budgetPts + savingPts + dailyPts + entryPts)
  return {
    score: Math.min(100, score),
    grade: gradeFor(score),
    budgetPts: Math.round(budgetPts),
    savingPts: Math.round(savingPts),
    dailyPts: Math.round(dailyPts),
    entryPts: Math.round(entryPts),
  }
}
