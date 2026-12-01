import type { AppData, Transaction } from './types'
import { uid } from './defaults'
import { goalBalance } from './features'
import { getCycle } from './pace'

/**
 * My Gullak — a digital piggy bank. Put small money in any day; it
 * stays locked until the salary cycle ends, then you open it and
 * move the money to a wallet or a savings goal.
 *
 * Money model (documented): gullak money moves with the same
 * "goal" entries savings goals use (goalId = 'gullak'), so wallet
 * balances go down when you put money in and come back when you
 * open it — and pace/budget never count it twice, exactly like
 * goal savings. One gullak per cycle: deposits belong to the cycle
 * they were made in; opening empties it.
 *
 * Early open IS allowed, but only after a clear confirm in the app
 * ("Gullak opens at month end. Open now?") — documented choice.
 */

export const GULLAK_GOAL_ID = 'gullak'

function dateKeyOf(d: Date): string {
  return `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, '0')}-${`${d.getDate()}`.padStart(2, '0')}`
}

/** Money in the gullak right now, paisa. */
export function gullakBalance(data: AppData): number {
  return goalBalance(data, GULLAK_GOAL_ID)
}

/** Build the entry for putting money into the gullak (wallet -> gullak). Pure. */
export function buildGullakDeposit(input: { amount: number; walletId: string; date: string; note?: string }): Transaction {
  return {
    id: uid(),
    type: 'goal',
    amount: input.amount,
    walletId: input.walletId,
    date: input.date,
    note: input.note?.trim() ? input.note.trim() : 'Put in Gullak',
    tags: ['gullak'],
    createdAt: Date.now(),
    goalId: GULLAK_GOAL_ID,
    goalDirection: 'in',
  }
}

/**
 * Build the entries for opening the gullak: all money comes back to
 * `walletId`; when `toGoalId` is set it then moves into that goal.
 * Pure — returns [] when the gullak is empty.
 */
export function buildGullakOpen(data: AppData, input: { walletId: string; date: string; toGoalId?: string }): Transaction[] {
  const balance = gullakBalance(data)
  if (balance <= 0) return []
  const out: Transaction[] = [
    {
      id: uid(),
      type: 'goal',
      amount: balance,
      walletId: input.walletId,
      date: input.date,
      note: 'Gullak opened',
      tags: ['gullak'],
      createdAt: Date.now(),
      goalId: GULLAK_GOAL_ID,
      goalDirection: 'out',
    },
  ]
  if (input.toGoalId) {
    out.push({
      id: uid(),
      type: 'goal',
      amount: balance,
      walletId: input.walletId,
      date: input.date,
      note: 'From Gullak',
      tags: ['gullak'],
      createdAt: Date.now(),
      goalId: input.toGoalId,
      goalDirection: 'in',
    })
  }
  return out
}

export interface GullakStatus {
  balance: number
  /** first day of the current cycle, yyyy-mm-dd */
  cycleStart: string
  /** last day of the current cycle (the gullak opens after this), yyyy-mm-dd */
  cycleEnd: string
  /** days left until the gullak can open (0 = can open now) */
  daysLeft: number
  /** true while the cycle is still running */
  locked: boolean
  /** money put in during this cycle, paisa */
  putThisCycle: number
}

export function gullakStatus(data: AppData, today: Date = new Date()): GullakStatus {
  const cycle = getCycle(data.cycleDay, today)
  const cycleStart = dateKeyOf(cycle.start)
  const cycleEndDate = new Date(cycle.endExclusive.getFullYear(), cycle.endExclusive.getMonth(), cycle.endExclusive.getDate() - 1)
  const cycleEnd = dateKeyOf(cycleEndDate)
  let putThisCycle = 0
  for (const t of data.transactions) {
    if (t.type === 'goal' && t.goalId === GULLAK_GOAL_ID && t.goalDirection === 'in' && t.date >= cycleStart && t.date <= cycleEnd) {
      putThisCycle += t.amount
    }
  }
  return {
    balance: gullakBalance(data),
    cycleStart,
    cycleEnd,
    daysLeft: Math.max(0, cycle.remainingDays - 1),
    locked: cycle.remainingDays > 1,
    putThisCycle,
  }
}
