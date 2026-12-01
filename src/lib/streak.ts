import type { AppData } from './types'

/**
 * Daily hisaab streak + no-spend challenge. Pure date maths over the
 * user's own entries (local yyyy-mm-dd dates as stored on transactions).
 */

function dateKey(d: Date): string {
  const m = `${d.getMonth() + 1}`.padStart(2, '0')
  const day = `${d.getDate()}`.padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

function addDays(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number)
  return dateKey(new Date(y, m - 1, d + days))
}

export interface StreakInfo {
  current: number
  best: number
  /** today already has at least one entry */
  todayDone: boolean
}

/**
 * Current streak = run of consecutive days with ≥1 entry, ending today —
 * or ending yesterday if today has no entry yet (the day isn't over, so
 * the streak is still alive). Best = longest run ever.
 */
export function computeStreak(data: AppData, today: Date = new Date()): StreakInfo {
  const days = new Set(data.transactions.map((t) => t.date))
  const todayKey = dateKey(today)
  const todayDone = days.has(todayKey)

  let current = 0
  let cursor = todayDone ? todayKey : addDays(todayKey, -1)
  while (days.has(cursor)) {
    current++
    cursor = addDays(cursor, -1)
  }

  let best = 0
  const sorted = [...days].sort()
  let run = 0
  let prev: string | null = null
  for (const key of sorted) {
    run = prev != null && addDays(prev, 1) === key ? run + 1 : 1
    if (run > best) best = run
    prev = key
  }
  return { current, best, todayDone }
}

// ---------------------------------------------------------------------------
// No-spend challenge: one zero-expense day per week (Mon–Sun).
// Only expense-type entries break a day; income and transfers do not.
// ---------------------------------------------------------------------------

export interface NoSpendStatus {
  /** a completed day this week (before today) had zero expenses */
  doneThisWeek: boolean
  /** yyyy-mm-dd of the successful day this week, if any */
  successDay: string | null
  /** today has zero expenses so far */
  todayClean: boolean
  /** past weeks (before this week) with at least one zero-expense day */
  successfulWeeks: number
}

/** Monday of the week containing `key`. */
export function weekStart(key: string): string {
  const [y, m, d] = key.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  const dow = date.getDay() // 0 Sun … 6 Sat
  const back = dow === 0 ? 6 : dow - 1
  return dateKey(new Date(y, m - 1, d - back))
}

export function noSpendStatus(data: AppData, today: Date = new Date()): NoSpendStatus {
  const todayKey = dateKey(today)
  const expenseDays = new Set(
    data.transactions.filter((t) => t.type === 'expense').map((t) => t.date),
  )
  const thisWeekStart = weekStart(todayKey)

  // This week: completed days (before today) with zero expenses.
  let successDay: string | null = null
  for (let i = 0; i < 7; i++) {
    const key = addDays(thisWeekStart, i)
    if (key >= todayKey) break
    if (!expenseDays.has(key)) {
      successDay = key
      break
    }
  }

  // Past weeks: from the week of the earliest entry up to last week, a week
  // counts when at least one of its 7 days had zero expenses. Weeks before
  // the user started using the app are not counted.
  let successfulWeeks = 0
  if (data.transactions.length > 0) {
    const firstDay = data.transactions.map((t) => t.date).sort()[0]
    let ws = weekStart(firstDay)
    while (ws < thisWeekStart) {
      let ok = false
      for (let i = 0; i < 7; i++) {
        if (!expenseDays.has(addDays(ws, i))) {
          ok = true
          break
        }
      }
      if (ok) successfulWeeks++
      ws = addDays(ws, 7)
    }
  }

  return {
    doneThisWeek: successDay != null,
    successDay,
    todayClean: !expenseDays.has(todayKey),
    successfulWeeks,
  }
}
