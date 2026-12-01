import type { GroupExpense, MoneyGroup } from './types'

/**
 * Group Money — shared expenses for a trip or party, kept on this
 * phone only (v1 has no server sync for groups; members are names).
 *
 * Split rule (documented): an expense is split equally between the
 * members picked for it. When the amount does not divide exactly,
 * the leftover paisa go one each to the first members in the group's
 * member order, so shares always add up to the full amount.
 * A custom split can be given instead (member -> paisa); it must add
 * up to the full amount.
 *
 * Balance rule: balance = money paid for the group − own shares
 * − settle money given + settle money received. Positive = the
 * group owes this member. All balances always add up to zero.
 * All amounts are paisa.
 */

/** Equal split of `amount` between `memberIds` (in group order). Shares add up to amount. */
export function equalShares(amount: number, memberIds: string[]): Record<string, number> {
  const shares: Record<string, number> = {}
  if (memberIds.length === 0) return shares
  const base = Math.floor(amount / memberIds.length)
  let remainder = amount - base * memberIds.length
  for (const id of memberIds) {
    shares[id] = base + (remainder > 0 ? 1 : 0)
    if (remainder > 0) remainder--
  }
  return shares
}

/** Check a custom split: every share >= 0 and the total equals the amount. */
export function customSharesOk(amount: number, shares: Record<string, number>): boolean {
  let total = 0
  for (const v of Object.values(shares)) {
    if (!Number.isFinite(v) || v < 0) return false
    total += v
  }
  return total === amount
}

/** Build one group expense. `memberIds` = who shares it (equal split), or pass custom `shares`. */
export function buildGroupExpense(input: {
  id: string
  paidBy: string
  amount: number
  note: string
  date: string
  memberIds: string[]
  shares?: Record<string, number>
  createdAt?: number
}): GroupExpense {
  return {
    id: input.id,
    paidBy: input.paidBy,
    amount: input.amount,
    note: input.note,
    date: input.date,
    shares: input.shares ?? equalShares(input.amount, input.memberIds),
    createdAt: input.createdAt ?? Date.now(),
  }
}

export interface MemberBalance {
  memberId: string
  name: string
  /** money this member paid for the group, paisa */
  paid: number
  /** this member's share of all expenses, paisa */
  share: number
  /** settle money given, paisa */
  settleGiven: number
  /** settle money received, paisa */
  settleReceived: number
  /** paid − share − settleGiven + settleReceived (positive = group owes them) */
  balance: number
}

/** Every member's balance in a group. Balances always add up to zero. */
export function groupBalances(group: MoneyGroup): MemberBalance[] {
  const map = new Map<string, MemberBalance>()
  for (const m of group.members) {
    map.set(m.id, { memberId: m.id, name: m.name, paid: 0, share: 0, settleGiven: 0, settleReceived: 0, balance: 0 })
  }
  for (const e of group.expenses) {
    const payer = map.get(e.paidBy)
    if (payer) payer.paid += e.amount
    for (const [memberId, share] of Object.entries(e.shares)) {
      const member = map.get(memberId)
      if (member) member.share += share
    }
  }
  for (const s of group.settles) {
    const from = map.get(s.from)
    const to = map.get(s.to)
    if (from) from.settleGiven += s.amount
    if (to) to.settleReceived += s.amount
  }
  const out = [...map.values()]
  for (const b of out) b.balance = b.paid - b.share - b.settleGiven + b.settleReceived
  return out
}

/** Total spent by the group, paisa. */
export function groupTotalSpent(group: MoneyGroup): number {
  return group.expenses.reduce((s, e) => s + e.amount, 0)
}

export interface SettleSuggestion {
  from: string
  to: string
  amount: number
}

/**
 * Simple "who pays whom" list that settles everyone: members who owe
 * pay members who are owed, biggest first. Uses the fewest payments
 * a simple greedy match can make.
 */
export function settleSuggestions(group: MoneyGroup): SettleSuggestion[] {
  const balances = groupBalances(group)
  const debtors = balances.filter((b) => b.balance < 0).map((b) => ({ id: b.memberId, left: -b.balance })).sort((a, b) => b.left - a.left)
  const creditors = balances.filter((b) => b.balance > 0).map((b) => ({ id: b.memberId, left: b.balance })).sort((a, b) => b.left - a.left)
  const out: SettleSuggestion[] = []
  let i = 0
  let j = 0
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].left, creditors[j].left)
    if (amount > 0) out.push({ from: debtors[i].id, to: creditors[j].id, amount })
    debtors[i].left -= amount
    creditors[j].left -= amount
    if (debtors[i].left === 0) i++
    if (creditors[j].left === 0) j++
  }
  return out
}
