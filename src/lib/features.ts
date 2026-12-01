import type { AppData, Bill, Committee, CommitteePayment, CommitteeReceipt, FamilyMember, Goal, Person, QistPlan, SalarySplitPart, Transaction } from './types'
import { COMMITTEE_CATEGORY_ID, INSTALLMENT_CATEGORY_ID, MAIN_MEMBER_ID, uid } from './defaults'
import { monthOf, todayISO } from './format'
import { getCycle, incomeInCycle, spentInCycle } from './pace'

/* ---------------- Khata / Udhaar ---------------- */

/** Balance for one person in paisa. Positive = they owe me, negative = I owe them. */
export function personBalance(data: AppData, personId: string): number {
  let balance = 0
  for (const t of data.transactions) {
    if (t.type !== 'khata' || t.khataPersonId !== personId) continue
    balance += t.khataDirection === 'received' ? -t.amount : t.amount
  }
  return balance
}

export function khataEntries(data: AppData, personId: string): Transaction[] {
  return data.transactions
    .filter((t) => t.type === 'khata' && t.khataPersonId === personId)
    .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1))
}

export interface KhataTotals {
  /** sum of positive balances (people owe me) */
  receivable: number
  /** sum of negative balances as a positive number (I owe people) */
  payable: number
}

export function khataTotals(data: AppData): KhataTotals {
  let receivable = 0
  let payable = 0
  for (const p of data.people) {
    const b = personBalance(data, p.id)
    if (b > 0) receivable += b
    else if (b < 0) payable += -b
  }
  return { receivable, payable }
}

export function personById(data: AppData, personId?: string): Person | undefined {
  return data.people.find((p) => p.id === personId)
}

/**
 * Normalize a Pakistani mobile number to international digits for wa.me
 * links: 03xx-xxxxxxx -> 923xxxxxxxxx. Returns '' when the input does not
 * look like a usable number.
 */
export function normalizePhonePK(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  if (!digits) return ''
  if (digits.startsWith('92')) return digits
  if (digits.startsWith('0')) return `92${digits.slice(1)}`
  if (digits.startsWith('3') && digits.length === 10) return `92${digits}`
  return digits
}

/** Build a wa.me link that OPENS WhatsApp with the text ready (never auto-sends). */
export function whatsappLink(phone: string, text: string): string {
  return `https://wa.me/${normalizePhonePK(phone)}?text=${encodeURIComponent(text)}`
}

/* ---------------- Bills ---------------- */

function isoOf(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

/** Due date of a bill in a given month (dueDay clamped to month length), as yyyy-mm-dd. */
export function dueDateInMonth(bill: Bill, year: number, monthIndex: number): string {
  const lastDay = new Date(year, monthIndex + 1, 0).getDate()
  const day = Math.min(Math.max(1, bill.dueDay), lastDay)
  return isoOf(new Date(year, monthIndex, day))
}

export type BillStatus = 'overdue' | 'due-soon' | 'upcoming'

export interface BillDue {
  /** the earliest unpaid due date, yyyy-mm-dd */
  dueDate: string
  /** days from today until dueDate (negative when overdue) */
  daysLeft: number
  status: BillStatus
}

/**
 * The next due date that still needs paying: the earliest unpaid due date
 * scanning from 2 months back to 2 months ahead. If a past due date was
 * never paid, that is the one returned (overdue).
 */
export function nextBillDue(bill: Bill, today: Date = new Date()): BillDue {
  const paid = new Set(bill.payments.map((p) => p.dueDate))
  const t = startOfDay(today)
  const createdISO = isoOf(new Date(bill.createdAt))
  for (let offset = -2; offset <= 2; offset++) {
    const ref = new Date(t.getFullYear(), t.getMonth() + offset, 1)
    const due = dueDateInMonth(bill, ref.getFullYear(), ref.getMonth())
    // Never treat a due date from before the bill was created as overdue
    if (due < createdISO) continue
    if (!paid.has(due)) {
      const dueDateObj = new Date(`${due}T00:00:00`)
      const daysLeft = Math.round((dueDateObj.getTime() - t.getTime()) / 86_400_000)
      const status: BillStatus = daysLeft < 0 ? 'overdue' : daysLeft <= bill.reminderDays ? 'due-soon' : 'upcoming'
      return { dueDate: due, daysLeft, status }
    }
  }
  // Fallback (should not happen): next month's due date
  const ref = new Date(t.getFullYear(), t.getMonth() + 3, 1)
  const due = dueDateInMonth(bill, ref.getFullYear(), ref.getMonth())
  return { dueDate: due, daysLeft: 90, status: 'upcoming' }
}

export interface BillWithDue {
  bill: Bill
  due: BillDue
}

/** Active bills that are overdue or inside their reminder window, worst first. */
export function billsNeedingAttention(data: AppData, today: Date = new Date()): BillWithDue[] {
  return data.bills
    .filter((b) => b.active)
    .map((bill) => ({ bill, due: nextBillDue(bill, today) }))
    .filter((x) => x.due.status !== 'upcoming')
    .sort((a, b) => a.due.daysLeft - b.due.daysLeft)
}

/* ---------------- Savings goals ---------------- */

/** Saved amount for a goal in paisa (money moved in minus money withdrawn). */
export function goalBalance(data: AppData, goalId: string): number {
  let balance = 0
  for (const t of data.transactions) {
    if (t.type !== 'goal' || t.goalId !== goalId) continue
    balance += t.goalDirection === 'out' ? -t.amount : t.amount
  }
  return balance
}

export function goalEntries(data: AppData, goalId: string): Transaction[] {
  return data.transactions
    .filter((t) => t.type === 'goal' && t.goalId === goalId)
    .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1))
}

export function goalById(data: AppData, goalId?: string): Goal | undefined {
  return data.goals.find((g) => g.id === goalId)
}

/**
 * Projected completion date at the current saving speed: average saved
 * per month since the first contribution (or goal creation) extended
 * forward. Null when nothing saved yet or the goal is already reached.
 */
export function goalProjectedCompletion(data: AppData, goal: Goal, today: Date = new Date()): Date | null {
  const saved = goalBalance(data, goal.id)
  const remaining = goal.targetAmount - saved
  if (saved <= 0 || remaining <= 0) return null
  const entries = goalEntries(data, goal.id)
  const firstDate = entries.length > 0 ? new Date(`${entries[entries.length - 1].date}T00:00:00`) : new Date(goal.createdAt)
  const t = startOfDay(today)
  const daysElapsed = Math.max(1, Math.round((t.getTime() - startOfDay(firstDate).getTime()) / 86_400_000))
  const perDay = saved / daysElapsed
  if (perDay <= 0) return null
  const daysNeeded = Math.ceil(remaining / perDay)
  return new Date(t.getFullYear(), t.getMonth(), t.getDate() + daysNeeded)
}

/** Amount to save per month to reach the target by targetDate. Null when no date set or already reached. */
export function goalMonthlyNeeded(goal: Goal, saved: number, today: Date = new Date()): number | null {
  const remaining = goal.targetAmount - saved
  if (remaining <= 0 || !goal.targetDate) return null
  const target = new Date(`${goal.targetDate}T00:00:00`)
  const days = Math.round((startOfDay(target).getTime() - startOfDay(today).getTime()) / 86_400_000)
  if (days <= 0) return remaining
  const months = Math.max(1, Math.ceil(days / 30.44))
  return Math.ceil(remaining / months)
}

/* ---------------- Reports (calendar months) ---------------- */

export function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function currentMonth(): string {
  return monthOf(isoOf(new Date()))
}

export interface MonthSummary {
  income: number
  expense: number
  savings: number
}

export function monthSummary(data: AppData, ym: string): MonthSummary {
  let income = 0
  let expense = 0
  for (const t of data.transactions) {
    if (monthOf(t.date) !== ym) continue
    if (t.type === 'income') income += t.amount
    else if (t.type === 'expense') expense += t.amount
  }
  return { income, expense, savings: income - expense }
}

/** Expense totals per categoryId for a calendar month. */
export function monthCategoryTotals(data: AppData, ym: string): Record<string, number> {
  const out: Record<string, number> = {}
  for (const t of data.transactions) {
    if (t.type === 'expense' && t.categoryId && monthOf(t.date) === ym) {
      out[t.categoryId] = (out[t.categoryId] ?? 0) + t.amount
    }
  }
  return out
}

/** Expense total per day of the month (index 0 = day 1). */
export function monthDailyTotals(data: AppData, ym: string): number[] {
  const [y, m] = ym.split('-').map(Number)
  const days = new Date(y, m, 0).getDate()
  const out = new Array<number>(days).fill(0)
  for (const t of data.transactions) {
    if (t.type !== 'expense' || monthOf(t.date) !== ym) continue
    const day = Number(t.date.slice(8, 10))
    if (day >= 1 && day <= days) out[day - 1] += t.amount
  }
  return out
}

export function topExpenses(data: AppData, ym: string, limit = 5): Transaction[] {
  return data.transactions
    .filter((t) => t.type === 'expense' && monthOf(t.date) === ym)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, limit)
}

/** Week bucket of a day-of-month: 0 = days 1-7, 1 = 8-14, 2 = 15-21, 3 = 22-end. */
export function weekOfDay(day: number): number {
  return Math.min(3, Math.floor((day - 1) / 7))
}

/** Heatmap cells: categoryId -> [week0..week3] expense totals for the month. */
export function monthHeatmap(data: AppData, ym: string): Record<string, number[]> {
  const out: Record<string, number[]> = {}
  for (const t of data.transactions) {
    if (t.type !== 'expense' || !t.categoryId || monthOf(t.date) !== ym) continue
    const day = Number(t.date.slice(8, 10))
    const row = out[t.categoryId] ?? [0, 0, 0, 0]
    row[weekOfDay(day)] += t.amount
    out[t.categoryId] = row
  }
  return out
}

export function monthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
}

/* ---------------- Committee (BC) ---------------- */

/** Add n months to a yyyy-mm month string. */
export function addMonthsYM(ym: string, n: number): string {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** Pot taken by one member in their turn month, in paisa. */
export function committeePot(committee: Committee): number {
  return committee.installment * committee.members.length
}

export type CommitteeMonthStatus =
  | 'paid' // installment paid for this month
  | 'due' // current month, installment not paid yet
  | 'unpaid' // past month, installment not paid
  | 'upcoming' // future month
  | 'your-turn' // user's turn month, pot not received yet
  | 'received' // user's turn month, pot received

export interface CommitteeMonth {
  /** 0-based month number within the committee */
  index: number
  /** yyyy-mm */
  month: string
  /** member who takes the pot this month */
  memberName: string
  memberIndex: number
  isUserTurn: boolean
  isCurrentMonth: boolean
  isPastMonth: boolean
  pot: number
  payment?: CommitteePayment
  receipt?: CommitteeReceipt
  status: CommitteeMonthStatus
}

/** Month-by-month schedule for a committee, in turn order. */
export function committeeSchedule(committee: Committee, today: Date = new Date()): CommitteeMonth[] {
  const thisMonth = monthOf(isoOf(today))
  const pot = committeePot(committee)
  return committee.members.map((memberName, index) => {
    const month = addMonthsYM(committee.startMonth, index)
    const isUserTurn = index === committee.userMemberIndex
    const isCurrentMonth = month === thisMonth
    const isPastMonth = month < thisMonth
    const payment = committee.payments.find((p) => p.month === month)
    const receipt = committee.receipts.find((r) => r.month === month)
    let status: CommitteeMonthStatus
    if (isUserTurn && receipt) status = 'received'
    else if (payment) status = 'paid'
    else if (isUserTurn && (isCurrentMonth || isPastMonth)) status = 'your-turn'
    else if (isCurrentMonth) status = 'due'
    else if (isPastMonth) status = 'unpaid'
    else status = 'upcoming'
    return { index, month, memberName, memberIndex: index, isUserTurn, isCurrentMonth, isPastMonth, pot, payment, receipt, status }
  })
}

export interface CommitteeSummary {
  pot: number
  totalPaid: number
  totalReceived: number
  /** months from the current month to the end, including the current month (0 when finished) */
  monthsRemaining: number
  /** months fully done (paid, or pot received on the user's turn) */
  monthsDone: number
  totalMonths: number
  finished: boolean
  /** the user's own turn month, yyyy-mm */
  userTurnMonth: string
  /** current month's row, when the committee is running this month */
  currentMonth?: CommitteeMonth
  /** status of the current month for the user */
  thisMonthStatus: 'paid' | 'pending' | 'your-turn' | 'received' | 'not-started' | 'finished'
}

export function committeeSummary(committee: Committee, today: Date = new Date()): CommitteeSummary {
  const schedule = committeeSchedule(committee, today)
  const thisMonth = monthOf(isoOf(today))
  const totalPaid = committee.payments.reduce((s, p) => s + p.amount, 0)
  const totalReceived = committee.receipts.reduce((s, r) => s + r.amount, 0)
  const monthsRemaining = schedule.filter((m) => m.month >= thisMonth).length
  const monthsDone = schedule.filter((m) => m.status === 'paid' || m.status === 'received').length
  const finished = schedule.length > 0 && thisMonth > schedule[schedule.length - 1].month
  const currentMonth = schedule.find((m) => m.isCurrentMonth)
  let thisMonthStatus: CommitteeSummary['thisMonthStatus']
  if (finished) thisMonthStatus = 'finished'
  else if (!currentMonth) thisMonthStatus = 'not-started'
  else if (currentMonth.status === 'received') thisMonthStatus = 'received'
  else if (currentMonth.status === 'your-turn') thisMonthStatus = 'your-turn'
  else if (currentMonth.status === 'paid') thisMonthStatus = 'paid'
  else thisMonthStatus = 'pending'
  return {
    pot: committeePot(committee),
    totalPaid,
    totalReceived,
    monthsRemaining,
    monthsDone,
    totalMonths: schedule.length,
    finished,
    userTurnMonth: addMonthsYM(committee.startMonth, committee.userMemberIndex),
    currentMonth,
    thisMonthStatus,
  }
}

/**
 * Build the expense transaction + payment record for paying one month's
 * installment. It is a normal expense (category "Committee") so wallet
 * balances, budgets and pace all count it exactly once.
 */
export function buildCommitteePayment(
  committee: Committee,
  month: string,
  walletId: string,
  paidDate: string = todayISO(),
): { tx: Transaction; payment: CommitteePayment } {
  const tx: Transaction = {
    id: uid(),
    type: 'expense',
    amount: committee.installment,
    categoryId: COMMITTEE_CATEGORY_ID,
    walletId,
    date: paidDate,
    note: `Committee: ${committee.name} (${monthLabel(month)})`,
    tags: ['committee'],
    createdAt: Date.now(),
    committeeId: committee.id,
  }
  const payment: CommitteePayment = { id: uid(), month, paidDate, amount: committee.installment, txId: tx.id }
  return { tx, payment }
}

/**
 * Build the income transaction + receipt record for receiving the pot in
 * the user's turn month. It is a normal income entry.
 */
export function buildCommitteeReceipt(
  committee: Committee,
  month: string,
  walletId: string,
  receivedDate: string = todayISO(),
): { tx: Transaction; receipt: CommitteeReceipt } {
  const pot = committeePot(committee)
  const tx: Transaction = {
    id: uid(),
    type: 'income',
    amount: pot,
    categoryId: COMMITTEE_CATEGORY_ID,
    walletId,
    date: receivedDate,
    note: `Committee pot received: ${committee.name} (${monthLabel(month)})`,
    tags: ['committee'],
    createdAt: Date.now(),
    committeeId: committee.id,
  }
  const receipt: CommitteeReceipt = { id: uid(), month, receivedDate, amount: pot, txId: tx.id }
  return { tx, receipt }
}

/* ---------------- Family members ---------------- */

/** The main member's id (first family member; falls back to the built-in id). */
export function mainMemberId(data: AppData): string {
  return data.familyMembers[0]?.id ?? MAIN_MEMBER_ID
}

/**
 * Which member a transaction belongs to. Older transactions without a
 * memberId (and entries of a removed member) belong to the main member.
 */
export function txMemberId(data: AppData, tx: Transaction): string {
  if (tx.memberId && data.familyMembers.some((m) => m.id === tx.memberId)) return tx.memberId
  return mainMemberId(data)
}

export function memberById(data: AppData, memberId?: string): FamilyMember | undefined {
  return data.familyMembers.find((m) => m.id === memberId)
}

export interface MemberMonthTotals {
  member: FamilyMember
  spent: number
  income: number
  topCategory: { name: string; amount: number } | null
}

/** Per-member income/expense totals for one calendar month (yyyy-mm). */
export function memberMonthTotals(data: AppData, ym: string): MemberMonthTotals[] {
  return data.familyMembers.map((member) => {
    let spent = 0
    let income = 0
    const byCat = new Map<string, number>()
    for (const t of data.transactions) {
      if (monthOf(t.date) !== ym || txMemberId(data, t) !== member.id) continue
      if (t.type === 'expense') {
        spent += t.amount
        if (t.categoryId) byCat.set(t.categoryId, (byCat.get(t.categoryId) ?? 0) + t.amount)
      } else if (t.type === 'income') {
        income += t.amount
      }
    }
    let topCategory: MemberMonthTotals['topCategory'] = null
    for (const [catId, amount] of byCat) {
      if (!topCategory || amount > topCategory.amount) {
        topCategory = { name: data.categories.find((c) => c.id === catId)?.name ?? 'Other', amount }
      }
    }
    return { member, spent, income, topCategory }
  })
}

/* ---------------- Salary Day split ---------------- */

export interface SalarySplitAmount {
  part: SalarySplitPart
  amount: number
}

/**
 * Turn split rules into paisa amounts for a given salary. Percent parts
 * are floored; when the parts total exactly 100% (or the fixed parts
 * total the salary), any rounding remainder goes to the largest part so
 * the applied budgets always add up to the salary exactly.
 */
export function salarySplitAmounts(parts: SalarySplitPart[], salary: number): SalarySplitAmount[] {
  const amounts = parts.map((part) => ({
    part,
    amount: part.kind === 'percent' ? Math.floor((salary * part.value) / 100) : Math.max(0, Math.round(part.value)),
  }))
  const total = amounts.reduce((s, a) => s + a.amount, 0)
  const percentTotal = parts.filter((p) => p.kind === 'percent').reduce((s, p) => s + p.value, 0)
  const hasFixed = parts.some((p) => p.kind === 'fixed')
  // Only force an exact salary total when the rules are meant to cover it all.
  if (amounts.length > 0 && salary > 0 && ((!hasFixed && percentTotal === 100) || total === salary)) {
    const remainder = salary - total
    if (remainder !== 0) {
      let largest = 0
      for (let i = 1; i < amounts.length; i++) if (amounts[i].amount > amounts[largest].amount) largest = i
      amounts[largest] = { ...amounts[largest], amount: amounts[largest].amount + remainder }
    }
  }
  return amounts
}

/** Plain-English validation for split rules. Returns '' when valid. */
export function validateSalarySplit(parts: SalarySplitPart[], salary: number): string {
  if (parts.length === 0) return 'Add at least one part.'
  if (parts.some((p) => !p.name.trim())) return 'Every part needs a name.'
  if (parts.some((p) => p.kind === 'percent' && (p.value <= 0 || p.value > 100))) return 'Percent parts must be between 1 and 100.'
  if (parts.some((p) => p.kind === 'fixed' && p.value <= 0)) return 'Fixed amounts must be more than zero.'
  const percentTotal = parts.filter((p) => p.kind === 'percent').reduce((s, p) => s + p.value, 0)
  const hasFixed = parts.some((p) => p.kind === 'fixed')
  if (!hasFixed && percentTotal !== 100) return `Percent parts must total 100% (now ${percentTotal}%).`
  if (percentTotal > 100) return `Percent parts total ${percentTotal}% — more than 100%.`
  if (salary > 0) {
    const total = salarySplitAmounts(parts, salary).reduce((s, a) => s + a.amount, 0)
    if (total > salary) return 'The split is more than your salary. Please reduce a part.'
  }
  return ''
}

/**
 * Apply the split: set this cycle's category budgets from the parts.
 * Returns the new budgets record (other categories keep their budgets).
 */
export function applySalarySplitBudgets(data: AppData): Record<string, number> {
  const budgets = { ...data.budgets }
  for (const { part, amount } of salarySplitAmounts(data.salarySplit, data.salary)) {
    if (part.categoryId && amount > 0) budgets[part.categoryId] = amount
  }
  return budgets
}

/* ---------------- Qist (installments) ---------------- */

export interface QistSummary {
  paidCount: number
  /** total paid so far in paisa (down payment + paid installments) */
  paidAmount: number
  remainingCount: number
  /** total price − down payment − paid installments, in paisa */
  remainingAmount: number
  /** yyyy-mm-dd of the next unpaid installment, null when finished */
  nextDueDate: string | null
  nextQistNumber: number | null
  /** 0-100 */
  progressPct: number
}

export function qistDueDate(plan: QistPlan, qistNumber: number): string {
  const ym = addMonthsYM(plan.startMonth, qistNumber - 1)
  const [y, m] = ym.split('-').map(Number)
  const lastDay = new Date(y, m, 0).getDate()
  const day = Math.min(Math.max(plan.dueDay, 1), lastDay)
  return `${ym}-${`${day}`.padStart(2, '0')}`
}

export function qistSummary(plan: QistPlan): QistSummary {
  const paidCount = plan.payments.length
  const paidInstallments = plan.payments.reduce((s, p) => s + p.amount, 0)
  const paidAmount = plan.downPayment + paidInstallments
  const remainingAmount = Math.max(0, plan.totalPrice - paidAmount)
  const nextQistNumber = paidCount < plan.totalQists ? paidCount + 1 : null
  return {
    paidCount,
    paidAmount,
    remainingCount: Math.max(0, plan.totalQists - paidCount),
    remainingAmount,
    nextDueDate: nextQistNumber != null ? qistDueDate(plan, nextQistNumber) : null,
    nextQistNumber,
    progressPct: plan.totalPrice > 0 ? Math.min(100, Math.round((paidAmount / plan.totalPrice) * 100)) : 0,
  }
}

/** Build the real expense transaction for paying the next qist. */
export function buildQistPayment(plan: QistPlan, walletId: string, date: string): { tx: Transaction; qistNumber: number; amount: number } {
  const summary = qistSummary(plan)
  const qistNumber = summary.nextQistNumber ?? plan.totalQists
  // Last installment can be smaller if the maths does not divide evenly.
  const amount = Math.min(plan.monthlyAmount, summary.remainingAmount)
  const tx: Transaction = {
    id: uid(),
    type: 'expense',
    amount,
    walletId,
    categoryId: INSTALLMENT_CATEGORY_ID,
    date,
    note: `${plan.name} — qist ${qistNumber} of ${plan.totalQists}`,
    tags: [],
    createdAt: Date.now(),
    qistId: plan.id,
  }
  return { tx, qistNumber, amount }
}

/* ---------------- Round-Up Bachat ---------------- */

/** Leftover to save when rounding `amount` (paisa) up to the nearest step. 0 when already exact. */
export function roundUpDiff(amount: number, stepRs: number): number {
  const step = stepRs * 100
  if (amount <= 0 || step <= 0) return 0
  const rem = amount % step
  return rem === 0 ? 0 : step - rem
}

/**
 * Build the savings movement for one expense (transfer to a wallet, or a
 * goal 'in' movement). Returns null when round-up is off, the expense is
 * already exact, or no valid target is chosen. These movements move wallet
 * balances but are NOT expenses, so pace/budget totals never double-count.
 */
export function buildRoundUpTx(data: AppData, expense: Transaction): Transaction | null {
  const settings = data.roundUp
  if (!settings?.enabled || expense.type !== 'expense') return null
  const diff = roundUpDiff(expense.amount, settings.stepRs)
  if (diff <= 0) return null
  const base: Transaction = {
    id: uid(),
    type: 'transfer',
    amount: diff,
    walletId: expense.walletId,
    date: expense.date,
    note: 'Small Savings',
    tags: [],
    createdAt: Date.now(),
    roundUp: true,
  }
  if (settings.targetGoalId && data.goals.some((g) => g.id === settings.targetGoalId)) {
    return { ...base, type: 'goal', goalId: settings.targetGoalId, goalDirection: 'in' }
  }
  if (settings.targetWalletId && settings.targetWalletId !== expense.walletId && data.wallets.some((w) => w.id === settings.targetWalletId)) {
    return { ...base, toWalletId: settings.targetWalletId }
  }
  return null
}

/** Total round-up saved in a calendar month (paisa). */
export function roundUpSavedInMonth(data: AppData, ym: string): number {
  return data.transactions
    .filter((t) => t.roundUp && monthOf(t.date) === ym)
    .reduce((s, t) => s + t.amount, 0)
}

/* ---------------- Category limit notice ---------------- */

export interface CategoryLimitNotice {
  used: number
  limit: number
  pct: number
  over: boolean
}

/**
 * After an expense is saved: if its category has a monthly limit and this
 * month's spending in that category is now at 80% or more, return the
 * figures for a calm notice. Null otherwise.
 */
export function categoryLimitNotice(data: AppData, categoryId: string, ym: string): CategoryLimitNotice | null {
  const limit = data.budgets[categoryId]
  if (!limit || limit <= 0) return null
  const used = monthCategoryTotals(data, ym)[categoryId] ?? 0
  const pct = Math.round((used / limit) * 100)
  if (pct < 80) return null
  return { used, limit, pct, over: used >= limit }
}

/* ---------------- Budget copy + savings graph ---------------- */

/** Save a snapshot of the current budgets under a month (yyyy-mm). */
export function snapshotBudgets(data: AppData, ym: string): Record<string, { monthlyBudget: number; budgets: Record<string, number> }> {
  return {
    ...(data.budgetHistory ?? {}),
    [ym]: { monthlyBudget: data.monthlyBudget, budgets: { ...data.budgets } },
  }
}

export interface MonthlySaving {
  ym: string
  label: string
  income: number
  expense: number
  /** net saved this month = income − expenses (can be negative) */
  saved: number
  /** running total of saved up to and including this month */
  cumulative: number
}

/** Net saved per month for the last N months (oldest first), with cumulative line. */
export function monthlySavings(data: AppData, monthsBack = 6, today: Date = new Date()): MonthlySaving[] {
  const out: MonthlySaving[] = []
  let cumulative = 0
  const thisYm = monthOf(`${today.getFullYear()}-${`${today.getMonth() + 1}`.padStart(2, '0')}-01`)
  for (let i = monthsBack - 1; i >= 0; i--) {
    const ym = shiftMonth(thisYm, -i)
    const s = monthSummary(data, ym)
    cumulative += s.savings
    out.push({ ym, label: monthLabel(ym), income: s.income, expense: s.expense, saved: s.savings, cumulative })
  }
  return out
}

/* ---------------- Expense search with total ---------------- */

const QUESTION_WORDS = new Set([
  'kitna', 'kitne', 'kitni', 'kharch', 'kharcha', 'hua', 'hui', 'par', 'per', 'pe', 'mera', 'mere', 'meri',
  'how', 'much', 'spent', 'spend', 'total', 'on', 'the', 'a', 'an', 'my', 'me', 'is', 'in', 'for',
  'batao', 'bata', 'dikhao', 'hai', 'hain', 'tha', 'thi', 'kya',
])

/** Turn a typed question like "mobile par kitna kharch hua" into search keywords: ["mobile"]. */
export function extractSearchKeywords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9\u0600-\u06FF]+/)
    .filter((w) => w.length > 1 && !QUESTION_WORDS.has(w))
}

/** Expenses matching every keyword in note / category name / tags. */
export function searchExpenses(data: AppData, text: string): { matches: Transaction[]; total: number } {
  const keywords = extractSearchKeywords(text)
  if (keywords.length === 0) return { matches: [], total: 0 }
  const matches = data.transactions.filter((t) => {
    if (t.type !== 'expense') return false
    const cat = data.categories.find((c) => c.id === t.categoryId)?.name ?? ''
    const haystack = `${t.note} ${cat} ${t.tags.join(' ')}`.toLowerCase()
    return keywords.every((k) => haystack.includes(k))
  })
  return { matches, total: matches.reduce((s, t) => s + t.amount, 0) }
}

/* ---------------- Evening reminder ---------------- */

/**
 * Should the evening reminder fire now? Yes when: reminder is on, the set
 * time has passed today, and no expense was written today. (The app fires
 * it on open — browsers cannot run true background timers without a server.)
 */
export function shouldRemindToday(data: AppData, now: Date = new Date()): boolean {
  const setting = data.eveningReminder ?? { enabled: true, time: '21:00' }
  if (!setting.enabled) return false
  const [h, m] = setting.time.split(':').map(Number)
  const reminderAt = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h || 21, m || 0)
  if (now < reminderAt) return false
  const todayKey = `${now.getFullYear()}-${`${now.getMonth() + 1}`.padStart(2, '0')}-${`${now.getDate()}`.padStart(2, '0')}`
  return !data.transactions.some((t) => t.type === 'expense' && t.date === todayKey)
}

/* ---------------- Wapsi countdown (khata due dates) ---------------- */

export interface DueCountdown {
  /** days until due (negative = late) */
  days: number
  label: string
  overdue: boolean
  dueToday: boolean
}

export function dueCountdown(dueDate: string, today: Date = new Date()): DueCountdown {
  const [y, m, d] = dueDate.split('-').map(Number)
  const due = new Date(y, m - 1, d)
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const days = Math.round((due.getTime() - t.getTime()) / 86_400_000)
  if (days > 1) return { days, label: `${days} days left`, overdue: false, dueToday: false }
  if (days === 1) return { days, label: '1 day left', overdue: false, dueToday: false }
  if (days === 0) return { days, label: 'Due today', overdue: false, dueToday: true }
  const late = Math.abs(days)
  return { days, label: `${late} day${late === 1 ? '' : 's'} late`, overdue: true, dueToday: false }
}

/** Most urgent open due date for one khata person (entries with money still out). */
export function personDueCountdown(data: AppData, personId: string, today: Date = new Date()): DueCountdown | null {
  const balance = personBalance(data, personId)
  if (balance === 0) return null
  const dues = data.transactions
    .filter((t) => t.type === 'khata' && t.khataPersonId === personId && t.dueDate)
    .map((t) => t.dueDate!)
    .sort()
  if (dues.length === 0) return null
  return dueCountdown(dues[0], today)
}

/* ---------------- Kharcha calendar ---------------- */

export type DayBucket = 'none' | 'light' | 'medium' | 'heavy'

export interface CalendarDay {
  date: string
  day: number
  total: number
  bucket: DayBucket
}

/**
 * Daily expense totals for a month with colour buckets. Buckets compare
 * the day to the daily budget (monthly budget ÷ days in month):
 * 0 = none, ≤50% = light, ≤100% = medium, above = heavy. Without a
 * budget, buckets are relative to the month's heaviest day.
 */
export function calendarDays(data: AppData, ym: string): CalendarDay[] {
  const daily = monthDailyTotals(data, ym)
  const daysInMonth = daily.length
  const dailyBudget = data.monthlyBudget > 0 ? data.monthlyBudget / daysInMonth : 0
  const maxDay = Math.max(0, ...daily)
  return daily.map((total, i) => {
    let bucket: DayBucket = 'none'
    if (total > 0) {
      if (dailyBudget > 0) {
        const ratio = total / dailyBudget
        bucket = ratio <= 0.5 ? 'light' : ratio <= 1 ? 'medium' : 'heavy'
      } else if (maxDay > 0) {
        const ratio = total / maxDay
        bucket = ratio <= 0.33 ? 'light' : ratio <= 0.66 ? 'medium' : 'heavy'
      }
    }
    return { date: `${ym}-${`${i + 1}`.padStart(2, '0')}`, day: i + 1, total, bucket }
  })
}

/** Expenses on one day (for the calendar day tap). */
export function expensesOnDay(data: AppData, date: string): Transaction[] {
  return data.transactions
    .filter((t) => t.type === 'expense' && t.date === date)
    .sort((a, b) => b.amount - a.amount)
}

/* ---------------- Monthly savings target ---------------- */

export interface SavingsTargetStatus {
  target: number
  /** saved so far this cycle = income − expenses */
  saved: number
  remaining: number
  /** ceil(remaining / days left in cycle), 0 when target met */
  dailyNeeded: number
  met: boolean
  /** 0-100 */
  pct: number
}

export function savingsTargetStatus(data: AppData, today: Date = new Date()): SavingsTargetStatus | null {
  const target = data.savingsTarget ?? 0
  if (target <= 0) return null
  const cycle = getCycle(data.cycleDay, today)
  const saved = incomeInCycle(data, cycle) - spentInCycle(data, cycle)
  const remaining = Math.max(0, target - saved)
  return {
    target,
    saved,
    remaining,
    dailyNeeded: remaining > 0 && cycle.remainingDays > 0 ? Math.ceil(remaining / cycle.remainingDays) : 0,
    met: saved >= target,
    pct: Math.min(100, Math.max(0, Math.round((saved / target) * 100))),
  }
}

/* ---------------- Big-expense warning ---------------- */

export interface BigExpenseInfo {
  /** percent of the remaining budget this expense used (before it was added) */
  pctOfRemaining: number
}

/**
 * A big expense = more than 20% of the remaining cycle budget, or more
 * than 3× the daily allowance. Returns info when the warning should
 * show, null otherwise. `remainingBefore` = budget left before this
 * expense; `dailyAllowance` = today's safe spend before this expense.
 */
export function bigExpenseInfo(amount: number, remainingBefore: number, dailyAllowance: number): BigExpenseInfo | null {
  if (amount <= 0 || remainingBefore <= 0) return null
  const pct = (amount / remainingBefore) * 100
  if (pct > 20 || (dailyAllowance > 0 && amount > 3 * dailyAllowance)) {
    return { pctOfRemaining: Math.round(pct) }
  }
  return null
}
