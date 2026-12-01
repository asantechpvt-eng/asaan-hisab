import type { AppData, Goal, Medal, Transaction } from './types'
import { goalBalance, monthCategoryTotals, monthLabel, monthSummary, starCountInYear } from './features'
import { monthlyScore } from './score'
import { computeStreak } from './streak'
import { uid } from './defaults'
import { formatPKR } from './format'

/**
 * Data for shareable picture cards (Month Card + Goal Done card).
 * Pure maths over the user's own entries — the drawing lives in
 * cardImage.ts. Real data only, nothing is made up.
 */

export interface MonthCardData {
  ym: string
  /** e.g. "December 2026" */
  monthName: string
  /** total spent in the month, paisa */
  spent: number
  /** income minus spent (can be negative), paisa */
  saved: number
  income: number
  /** Monthly Result score 0–100, null when it cannot be worked out */
  score: number | null
  grade: string | null
  topCategoryName: string | null
  topCategoryAmount: number
  /** best run of days with entries, up to the end of this month */
  streakBest: number
}

export function monthCardData(data: AppData, ym: string, today: Date = new Date()): MonthCardData {
  const summary = monthSummary(data, ym)
  const catTotals = monthCategoryTotals(data, ym)
  let topCategoryName: string | null = null
  let topCategoryAmount = 0
  for (const c of data.categories) {
    const amount = catTotals[c.id] ?? 0
    if (amount > topCategoryAmount) {
      topCategoryAmount = amount
      topCategoryName = c.name
    }
  }
  const score = monthlyScore(data, ym, today)

  // Streak as it stood at the end of this month (later entries do not count).
  const [y, m] = ym.split('-').map(Number)
  const monthEnd = new Date(y, m, 0)
  const asOf = today < monthEnd ? today : monthEnd
  const asOfKey = `${asOf.getFullYear()}-${`${asOf.getMonth() + 1}`.padStart(2, '0')}-${`${asOf.getDate()}`.padStart(2, '0')}`
  const pastData: AppData = { ...data, transactions: data.transactions.filter((t) => t.date <= asOfKey) }
  const streakBest = computeStreak(pastData, asOf).best

  return {
    ym,
    monthName: monthLabel(ym),
    spent: summary.expense,
    saved: summary.savings,
    income: summary.income,
    score: score?.score ?? null,
    grade: score?.grade ?? null,
    topCategoryName,
    topCategoryAmount,
    streakBest,
  }
}

export interface GoalCardData {
  goalName: string
  /** target amount, paisa */
  targetAmount: number
  /** amount saved in the goal, paisa */
  saved: number
  /** e.g. "1 December 2026" */
  dateLabel: string
}

export function goalCardData(data: AppData, goal: Goal, today: Date = new Date()): GoalCardData {
  return {
    goalName: goal.name,
    targetAmount: goal.targetAmount,
    saved: goalBalance(data, goal.id),
    dateLabel: today.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
  }
}

/**
 * Goals that reached 100% but whose "Goal Done!" celebration has not
 * been shown yet. Each goal celebrates once (see markGoalCelebrated).
 */
export function goalsToCelebrate(data: AppData): Goal[] {
  return data.goals.filter((g) => !g.celebrated && g.targetAmount > 0 && goalBalance(data, g.id) >= g.targetAmount)
}

/**
 * Mark a goal's celebration as shown, so it never pops up again —
 * and add its medal to My Medals (once per goal). Pure.
 */
export function markGoalCelebrated(data: AppData, goalId: string, today: Date = new Date()): AppData {
  const goal = data.goals.find((g) => g.id === goalId)
  const alreadyHasMedal = data.medals.some((m) => m.goalId === goalId)
  const medal: Medal | null =
    goal && !alreadyHasMedal
      ? {
          id: uid(),
          goalId,
          goalName: goal.name,
          amount: goalBalance(data, goalId),
          date: `${today.getFullYear()}-${`${today.getMonth() + 1}`.padStart(2, '0')}-${`${today.getDate()}`.padStart(2, '0')}`,
        }
      : null
  return {
    ...data,
    goals: data.goals.map((g) => (g.id === goalId ? { ...g, celebrated: true } : g)),
    medals: medal ? [...data.medals, medal] : data.medals,
  }
}

/* ---------------- Today's Expenses card ---------------- */

export interface DayCardData {
  date: string
  /** e.g. "Tuesday, 15 December 2026" */
  dateLabel: string
  items: { name: string; amount: number }[]
  total: number
}

/** Today's expenses as picture-card data (name = note, else category name). */
export function dayCardData(data: AppData, dateKey: string): DayCardData {
  const items = data.transactions
    .filter((t) => t.type === 'expense' && t.date === dateKey)
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((t) => ({
      name: t.note.trim() || data.categories.find((c) => c.id === t.categoryId)?.name || 'Expense',
      amount: t.amount,
    }))
  const d = new Date(`${dateKey}T00:00:00`)
  return {
    date: dateKey,
    dateLabel: d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    items,
    total: items.reduce((s, i) => s + i.amount, 0),
  }
}

/* ---------------- Year Card ---------------- */

export interface YearCardData {
  year: number
  income: number
  spent: number
  saved: number
  bestMonthName: string | null
  bestMonthSaved: number
  topCategoryName: string | null
  topCategoryAmount: number
  stars: number
  medals: number
}

/** Whole-year totals for the Year Card (year-to-date works any time). */
export function yearCardData(data: AppData, year: number, today: Date = new Date()): YearCardData {
  let income = 0
  let spent = 0
  let bestMonthName: string | null = null
  let bestMonthSaved = 0
  const catTotals = new Map<string, number>()
  for (let m = 1; m <= 12; m++) {
    const ym = `${year}-${`${m}`.padStart(2, '0')}`
    const s = monthSummary(data, ym)
    income += s.income
    spent += s.expense
    if (s.savings > bestMonthSaved) {
      bestMonthSaved = s.savings
      bestMonthName = monthLabel(ym)
    }
    const cats = monthCategoryTotals(data, ym)
    for (const [id, amount] of Object.entries(cats)) catTotals.set(id, (catTotals.get(id) ?? 0) + amount)
  }
  let topCategoryName: string | null = null
  let topCategoryAmount = 0
  for (const c of data.categories) {
    const amount = catTotals.get(c.id) ?? 0
    if (amount > topCategoryAmount) {
      topCategoryAmount = amount
      topCategoryName = c.name
    }
  }
  return {
    year,
    income,
    spent,
    saved: income - spent,
    bestMonthName,
    bestMonthSaved,
    topCategoryName,
    topCategoryAmount,
    stars: starCountInYear(data, year, today),
    medals: data.medals.filter((md) => md.date.startsWith(`${year}-`)).length,
  }
}

/* ---------------- Month Video frames ---------------- */

export interface VideoFrame {
  title: string
  lines: string[]
}

/**
 * The scenes of the Month Video, as plain data (the drawing lives in
 * monthVideo.ts). Real figures only — an empty month says so.
 */
export function monthVideoFrames(data: AppData, ym: string, today: Date = new Date()): VideoFrame[] {
  const card = monthCardData(data, ym, today)
  const frames: VideoFrame[] = [{ title: 'Asaan Hisab', lines: [`My ${card.monthName}`] }]
  if (card.spent === 0 && card.income === 0) {
    frames.push({ title: card.monthName, lines: ['No entries this month yet.'] })
    return frames
  }
  frames.push({
    title: 'Money in, money out',
    lines: [
      `Income: ${formatPKR(card.income)}`,
      `Spent: ${formatPKR(card.spent)}`,
      card.saved >= 0 ? `Saved: ${formatPKR(card.saved)}` : `Over by: ${formatPKR(-card.saved)}`,
    ],
  })
  if (card.topCategoryName) {
    frames.push({ title: 'Biggest spending', lines: [card.topCategoryName, formatPKR(card.topCategoryAmount)] })
  }
  if (card.score != null) {
    frames.push({ title: 'Monthly Result', lines: [`${card.score} / 100`, card.grade ?? ''] })
  }
  frames.push({ title: 'Well done!', lines: ['Made with Asaan Hisab'] })
  return frames
}

/* ---------------- Week Card ---------------- */

export interface WeekCardData {
  /** e.g. "9 – 15 Dec 2026" */
  rangeLabel: string
  total: number
  /** 7 days, oldest first */
  days: { label: string; total: number }[]
  topCategoryName: string | null
  topCategoryAmount: number
  biggestName: string | null
  biggestAmount: number
}

/**
 * Week Card data. Week = last 7 days including today (same definition
 * as Biggest Purchase This Week).
 */
export function weekCardData(data: AppData, today: Date = new Date()): WeekCardData {
  const days: { label: string; total: number }[] = []
  const keys: string[] = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i)
    const key = `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, '0')}-${`${d.getDate()}`.padStart(2, '0')}`
    keys.push(key)
    days.push({ label: d.toLocaleDateString('en-GB', { weekday: 'short' }), total: 0 })
  }
  const keySet = new Set(keys)
  const byCat = new Map<string, number>()
  let total = 0
  let biggest: Transaction | null = null
  for (const t of data.transactions) {
    if (t.type !== 'expense' || !keySet.has(t.date)) continue
    total += t.amount
    days[keys.indexOf(t.date)].total += t.amount
    if (t.categoryId) byCat.set(t.categoryId, (byCat.get(t.categoryId) ?? 0) + t.amount)
    if (!biggest || t.amount > biggest.amount) biggest = t
  }
  const topEntry = [...byCat.entries()].sort((a, b) => b[1] - a[1])[0]
  const first = new Date(`${keys[0]}T00:00:00`)
  const last = new Date(`${keys[6]}T00:00:00`)
  const rangeLabel = `${first.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} – ${last.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`
  return {
    rangeLabel,
    total,
    days,
    topCategoryName: topEntry ? data.categories.find((c) => c.id === topEntry[0])?.name ?? null : null,
    topCategoryAmount: topEntry ? topEntry[1] : 0,
    biggestName: biggest ? biggest.note || data.categories.find((c) => c.id === biggest?.categoryId)?.name || 'Expense' : null,
    biggestAmount: biggest ? biggest.amount : 0,
  }
}
