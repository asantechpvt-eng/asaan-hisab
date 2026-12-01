/**
 * Monthly Fixed Expenses (recurring expenses) — fixed costs like rent
 * or internet are written AUTOMATICALLY every month (auto-entry, not
 * just a reminder — bill reminders are separate).
 *
 * How it works: when the app opens, each active rule is checked. For
 * every month from the rule's start month up to this month where the
 * rule day has come and no entry was made yet, a normal expense
 * transaction is created (tagged "auto", linked by recurringId, so
 * History can show an Auto badge).
 *
 * - Idempotent: generated months are recorded per rule — reopening the
 *   app never creates a second entry for the same month.
 * - Backfill: if the app was not opened for months, missed months are
 *   created too, capped at the last 12 months.
 * - Deleting an auto entry does NOT recreate it: the month stays in
 *   generatedMonths.
 * - Wallet balance: entries are created even if the wallet goes
 *   negative — the same behaviour as manual expenses in this app.
 */
import type { AppData, RecurringRule, Transaction } from './types'
import { uid } from './defaults'

/** Max months of backfill when the app was closed for a long time. */
export const RECURRING_BACKFILL_MONTHS = 12

function monthKey(y: number, m: number): string {
  return `${y}-${`${m}`.padStart(2, '0')}`
}

function shiftMonthKey(ym: string, n: number): string {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return monthKey(d.getFullYear(), d.getMonth() + 1)
}

function todayKeyOf(today: Date): string {
  return `${today.getFullYear()}-${`${today.getMonth() + 1}`.padStart(2, '0')}-${`${today.getDate()}`.padStart(2, '0')}`
}

/** Next date this rule will fire (yyyy-mm-dd), or null when paused. */
export function nextRecurringDate(rule: RecurringRule, today: Date = new Date()): string | null {
  if (!rule.active) return null
  const todayKey = todayKeyOf(today)
  const currentYm = todayKey.slice(0, 7)
  const day = `${rule.dayOfMonth}`.padStart(2, '0')
  const startYm = rule.startMonth > currentYm ? rule.startMonth : currentYm
  const thisMonthDate = `${startYm}-${day}`
  if (startYm === currentYm && thisMonthDate >= todayKey && !rule.generatedMonths.includes(currentYm)) {
    return thisMonthDate
  }
  return `${shiftMonthKey(startYm, 1)}-${day}`
}

/**
 * Run all active rules. Returns the next AppData (same object when
 * nothing was created) and the created transactions.
 */
export function runRecurringRules(data: AppData, today: Date = new Date()): { data: AppData; created: Transaction[] } {
  const rules = data.recurringRules ?? []
  if (rules.length === 0) return { data, created: [] }
  const todayKey = todayKeyOf(today)
  const currentYm = todayKey.slice(0, 7)
  const created: Transaction[] = []
  let changed = false

  const nextRules = rules.map((rule) => {
    if (!rule.active) return rule
    const generated = new Set(rule.generatedMonths)
    // Months to consider: from start month to current month, capped
    // to the last RECURRING_BACKFILL_MONTHS months.
    let from = rule.startMonth
    const earliest = shiftMonthKey(currentYm, -(RECURRING_BACKFILL_MONTHS - 1))
    if (from < earliest) from = earliest
    let ym = from
    let ruleChanged = false
    while (ym <= currentYm) {
      if (!generated.has(ym)) {
        const date = `${ym}-${`${rule.dayOfMonth}`.padStart(2, '0')}`
        // Current month: only when the rule day has come.
        if (ym < currentYm || date <= todayKey) {
          created.push({
            id: uid(),
            type: 'expense',
            amount: rule.amount,
            categoryId: rule.categoryId,
            walletId: rule.walletId,
            date,
            note: rule.name,
            tags: ['auto'],
            createdAt: Date.now(),
            recurringId: rule.id,
          })
          generated.add(ym)
          ruleChanged = true
        }
      }
      ym = shiftMonthKey(ym, 1)
    }
    if (ruleChanged) changed = true
    return ruleChanged ? { ...rule, generatedMonths: [...generated].sort() } : rule
  })

  if (!changed) return { data, created: [] }
  return {
    data: { ...data, recurringRules: nextRules, transactions: [...data.transactions, ...created] },
    created,
  }
}
