/**
 * Card Bill Money — set money aside for the credit card bill before
 * it arrives. One active card bill at a time (expected amount + due
 * date). Reserved money moves from a wallet into the reserve using
 * goal-type transfers (goalId "cardbill", same mechanics as My
 * Gullak) — so pace/budget never double-count it.
 *
 * Mark Bill Paid releases the reserved money back to the chosen
 * wallet and clears the bill. Paying the actual bill is then a
 * normal expense from that wallet.
 */
import type { AppData, Transaction } from './types'
import { uid } from './defaults'
import { goalBalance } from './features'

export const CARD_BILL_GOAL_ID = 'cardbill'
/** Home reminder shows when the due date is this close. */
export const CARD_BILL_REMIND_DAYS = 5

export function cardBillReserved(data: AppData): number {
  return goalBalance(data, CARD_BILL_GOAL_ID)
}

/** Move money from a wallet into the card bill reserve. */
export function buildReserveAdd(input: { amount: number; walletId: string; date: string }): Transaction {
  return {
    id: uid(),
    type: 'goal',
    amount: input.amount,
    walletId: input.walletId,
    date: input.date,
    note: 'Card bill money',
    tags: [],
    createdAt: Date.now(),
    goalId: CARD_BILL_GOAL_ID,
    goalDirection: 'in',
  }
}

/** Release all reserved money back to a wallet (bill paid or cancelled). */
export function buildReserveRelease(data: AppData, input: { walletId: string; date: string }): Transaction[] {
  const reserved = cardBillReserved(data)
  if (reserved <= 0) return []
  return [
    {
      id: uid(),
      type: 'goal',
      amount: reserved,
      walletId: input.walletId,
      date: input.date,
      note: 'Card bill money back',
      tags: [],
      createdAt: Date.now(),
      goalId: CARD_BILL_GOAL_ID,
      goalDirection: 'out',
    },
  ]
}

export interface CardBillStatus {
  reserved: number
  amount: number
  dueDate: string
  /** days until due date (negative = overdue) */
  daysLeft: number
  /** reserved as % of expected amount (0–100+, capped at 100 for bars) */
  pct: number
  /** due within CARD_BILL_REMIND_DAYS or overdue */
  dueSoon: boolean
}

export function cardBillStatus(data: AppData, today: Date = new Date()): CardBillStatus | null {
  if (!data.cardBill) return null
  const reserved = cardBillReserved(data)
  const due = new Date(`${data.cardBill.dueDate}T00:00:00`)
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const daysLeft = Math.round((due.getTime() - start.getTime()) / 86_400_000)
  return {
    reserved,
    amount: data.cardBill.amount,
    dueDate: data.cardBill.dueDate,
    daysLeft,
    pct: data.cardBill.amount > 0 ? Math.min(100, Math.round((reserved / data.cardBill.amount) * 100)) : 0,
    dueSoon: daysLeft <= CARD_BILL_REMIND_DAYS,
  }
}
