import type { AppData } from './types'
import { computePace, inCycle, spentByCategory } from './pace'
import { billsNeedingAttention, committeeSummary, currentMonth, khataTotals, monthCategoryTotals, monthLabel, personBalance, shiftMonth } from './features'
import { formatPKR } from './format'

export type InsightTone = 'good' | 'warn' | 'info'

export interface Insight {
  id: string
  title: string
  body: string
  tone: InsightTone
}

/**
 * Rule-based Tips — computed locally from the user's own data.
 * No network calls, no AI service. Every tip shows the exact numbers
 * behind it.
 */
export function generateInsights(data: AppData, today: Date = new Date()): Insight[] {
  const insights: Insight[] = []
  const pace = computePace(data, today)
  const cycle = pace.cycle

  // 1. Month-end forecast at current pace
  if (pace.spent > 0 && pace.budget > 0) {
    const dailyAvg = pace.spent / cycle.elapsedDays
    const projected = Math.round(dailyAvg * cycle.totalDays)
    const projectedSaving = pace.budget - projected
    insights.push({
      id: 'forecast',
      title: projectedSaving >= 0 ? 'You should stay within budget' : 'You may go over budget',
      body:
        `You have spent ${formatPKR(pace.spent)} in ${cycle.elapsedDays} of ${cycle.totalDays} days ` +
        `(about ${formatPKR(Math.round(dailyAvg))} per day). At this pace you will spend about ${formatPKR(projected)} ` +
        `by salary day, against a budget of ${formatPKR(pace.budget)} — ` +
        (projectedSaving >= 0
          ? `saving about ${formatPKR(projectedSaving)}.`
          : `about ${formatPKR(-projectedSaving)} over budget.`) +
        (pace.willRunOutEarly && pace.runOutDate
          ? ` At this speed, money will finish on ${pace.runOutDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} — ${pace.runOutDaysEarly} day${pace.runOutDaysEarly === 1 ? '' : 's'} before salary day.`
          : ''),
      tone: projectedSaving >= 0 ? 'good' : 'warn',
    })
  }

  // 2. Fastest-growing category vs last calendar month
  const thisMonth = monthCategoryTotals(data, currentMonth())
  const lastMonth = monthCategoryTotals(data, shiftMonth(currentMonth(), -1))
  let growthBest: { name: string; now: number; before: number; pct: number } | null = null
  for (const c of data.categories) {
    const now = thisMonth[c.id] ?? 0
    const before = lastMonth[c.id] ?? 0
    if (before > 0 && now > before) {
      const pct = ((now - before) / before) * 100
      if (!growthBest || pct > growthBest.pct) growthBest = { name: c.name, now, before, pct }
    }
  }
  if (growthBest) {
    insights.push({
      id: 'growth',
      title: `${growthBest.name} spending is rising fastest`,
      body:
        `${growthBest.name} is ${formatPKR(growthBest.now)} this month vs ${formatPKR(growthBest.before)} last month ` +
        `— up ${Math.round(growthBest.pct)}% (${formatPKR(growthBest.now - growthBest.before)} more).`,
      tone: 'warn',
    })
  }

  // 3. Budget risk: categories projected to exceed their limit this cycle
  const byCat = spentByCategory(data, cycle)
  const risky: string[] = []
  for (const c of data.categories) {
    const limit = data.budgets[c.id]
    const spent = byCat[c.id] ?? 0
    if (!limit || limit <= 0 || spent <= 0) continue
    const projected = Math.round((spent / cycle.elapsedDays) * cycle.totalDays)
    if (projected > limit) {
      risky.push(`${c.name} (projected ${formatPKR(projected)} vs limit ${formatPKR(limit)})`)
    }
  }
  if (risky.length > 0) {
    insights.push({
      id: 'budget-risk',
      title: 'Some categories may go over their limit',
      body: `At the current pace these categories will go over their monthly limit: ${risky.join('; ')}.`,
      tone: 'warn',
    })
  }

  // 4. Unusual single expense: >= 3x the category average (needs 3+ expenses in that category)
  const catExpenses = new Map<string, number[]>()
  for (const t of data.transactions) {
    if (t.type !== 'expense' || !t.categoryId) continue
    const list = catExpenses.get(t.categoryId) ?? []
    list.push(t.amount)
    catExpenses.set(t.categoryId, list)
  }
  let unusual: { note: string; amount: number; avg: number; catName: string; date: string } | null = null
  for (const t of data.transactions) {
    if (t.type !== 'expense' || !t.categoryId || !inCycle(t, cycle)) continue
    const list = catExpenses.get(t.categoryId) ?? []
    if (list.length < 3) continue
    const avg = list.reduce((s, v) => s + v, 0) / list.length
    if (t.amount >= avg * 3 && (!unusual || t.amount > unusual.amount)) {
      const catName = data.categories.find((c) => c.id === t.categoryId)?.name ?? 'Category'
      unusual = { note: t.note.trim() || catName, amount: t.amount, avg: Math.round(avg), catName, date: t.date }
    }
  }
  if (unusual) {
    insights.push({
      id: 'unusual',
      title: 'One very big expense',
      body:
        `"${unusual.note}" on ${unusual.date} was ${formatPKR(unusual.amount)} — ` +
        `about ${Math.round(unusual.amount / unusual.avg)}x your average ${unusual.catName} expense of ${formatPKR(unusual.avg)}.`,
      tone: 'info',
    })
  }

  // 5. Saving suggestion from the largest category this cycle
  const topCat = data.categories
    .map((c) => ({ name: c.name, spent: byCat[c.id] ?? 0 }))
    .sort((a, b) => b.spent - a.spent)[0]
  if (topCat && topCat.spent > 0) {
    const saving = Math.round(topCat.spent * 0.1)
    insights.push({
      id: 'saving-tip',
      title: `A small cut in ${topCat.name} adds up`,
      body:
        `${topCat.name} is your biggest category this cycle at ${formatPKR(topCat.spent)}. ` +
        `Cutting it by just 10% would save about ${formatPKR(saving)} every cycle — ${formatPKR(saving * 12)} in a year.`,
      tone: 'good',
    })
  }

  // 6. Bills due summary
  const due = billsNeedingAttention(data, today)
  if (due.length > 0) {
    const parts = due.map(({ bill, due: d }) =>
      d.status === 'overdue'
        ? `${bill.name} ${formatPKR(bill.amount)} (${Math.abs(d.daysLeft)} day${Math.abs(d.daysLeft) === 1 ? '' : 's'} overdue)`
        : `${bill.name} ${formatPKR(bill.amount)} (due in ${d.daysLeft} day${d.daysLeft === 1 ? '' : 's'})`,
    )
    insights.push({
      id: 'bills-due',
      title: `${due.length} bill${due.length === 1 ? '' : 's'} need${due.length === 1 ? 's' : ''} attention`,
      body: parts.join('; ') + '. Open Bills to mark them paid.',
      tone: due.some((x) => x.due.status === 'overdue') ? 'warn' : 'info',
    })
  }

  // 7. Khata pending summary
  const totals = khataTotals(data)
  if (totals.receivable > 0 || totals.payable > 0) {
    const pending = data.people
      .map((p) => ({ name: p.name, balance: personBalance(data, p.id) }))
      .filter((x) => x.balance !== 0)
      .sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance))
    const top = pending[0]
    insights.push({
      id: 'khata',
      title: 'Money still to settle',
      body:
        `People owe you ${formatPKR(totals.receivable)} and you owe ${formatPKR(totals.payable)} across ${pending.length} ` +
        `${pending.length === 1 ? 'person' : 'people'}. Largest balance: ${top.name} ` +
        `(${top.balance > 0 ? `owes you ${formatPKR(top.balance)}` : `you owe ${formatPKR(-top.balance)}`}).`,
      tone: 'info',
    })
  }

  // 8. Committee (BC) this month
  for (const c of data.committees) {
    const s = committeeSummary(c, today)
    if (s.thisMonthStatus === 'your-turn') {
      insights.push({
        id: `committee-turn-${c.id}`,
        title: `Your turn in "${c.name}" this month`,
        body: `The pot of ${formatPKR(s.pot)} is yours in ${monthLabel(s.userTurnMonth)}. Open Committee (BC) to mark it received when you get it.`,
        tone: 'good',
      })
      break
    }
    if (s.thisMonthStatus === 'pending') {
      insights.push({
        id: `committee-due-${c.id}`,
        title: `Committee installment due: ${c.name}`,
        body: `This month's installment of ${formatPKR(c.installment)} is not paid yet. Open Committee (BC) to mark it paid. Your turn comes in ${monthLabel(s.userTurnMonth)} (pot ${formatPKR(s.pot)}).`,
        tone: 'warn',
      })
      break
    }
  }

  // Fallback when there is not enough data yet
  if (insights.length === 0) {
    insights.push({
      id: 'getting-started',
      title: 'Tips will appear as you add expenses',
      body: 'Add a few expenses, set category budgets, and check back — Tips use only your own data on this phone to show where your month is heading, spot rising categories, and flag bills and khata balances.',
      tone: 'info',
    })
  }

  return insights
}
