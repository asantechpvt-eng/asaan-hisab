import type { AppData, Bill, Committee, CommitteePayment, CommitteeReceipt, FamilyMember, Goal, Person, QistPlan, SalarySplitPart, Transaction } from './types'
import { COMMITTEE_CATEGORY_ID, INSTALLMENT_CATEGORY_ID, MAIN_MEMBER_ID, uid } from './defaults'
import { monthOf, todayISO } from './format'
import { getCycle, incomeInCycle, spentByCategory, spentInCycle } from './pace'

/* ---------------- Khata / Udhaar ---------------- */

/**
 * Balance for one person in paisa (personal khata only — Shop Mode
 * credit is counted separately in shop.ts). Positive = they owe me,
 * negative = I owe them.
 */
export function personBalance(data: AppData, personId: string): number {
  let balance = 0
  for (const t of data.transactions) {
    if (t.type !== 'khata' || t.khataPersonId !== personId || t.shop) continue
    balance += t.khataDirection === 'received' ? -t.amount : t.amount
  }
  return balance
}

export function khataEntries(data: AppData, personId: string): Transaction[] {
  return data.transactions
    .filter((t) => t.type === 'khata' && t.khataPersonId === personId && !t.shop)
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
/** Simple default labels for expenses (users can add their own). */
export const DEFAULT_LABELS = ['Home', 'Outside', 'Friend', 'Work', 'Family']

/** All labels in use (defaults + custom tags), sorted. */
export function allLabels(data: AppData): string[] {
  const set = new Set<string>(DEFAULT_LABELS)
  for (const t of data.transactions) for (const tag of t.tags) set.add(tag)
  return [...set].sort((a, b) => a.localeCompare(b))
}

export interface LabelTotal {
  label: string
  total: number
  count: number
}

/** Spending per label in a month (an expense with 2 labels counts in both). */
export function labelTotals(data: AppData, ym: string): LabelTotal[] {
  const map = new Map<string, LabelTotal>()
  for (const t of data.transactions) {
    if (t.type !== 'expense' || monthOf(t.date) !== ym) continue
    for (const tag of t.tags) {
      const row = map.get(tag) ?? { label: tag, total: 0, count: 0 }
      row.total += t.amount
      row.count += 1
      map.set(tag, row)
    }
  }
  return [...map.values()].sort((a, b) => b.total - a.total)
}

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
    .filter((t) => t.type === 'khata' && t.khataPersonId === personId && t.dueDate && !t.shop)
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

/* ---------------- Udhaar age ---------------- */

/** Udhaar older than this many days is shown in red. */
export const UDHAAR_OLD_DAYS = 30

/** How many days old an entry date is (0 = today). */
export function udhaarAgeDays(entryDate: string, today: Date = new Date()): number {
  const start = new Date(`${entryDate}T00:00:00`)
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.max(0, Math.round((t.getTime() - start.getTime()) / 86_400_000))
}

/**
 * Age of a person's open udhaar: days since their oldest entry.
 * Null when the person is settled (balance 0) — settled shows no age.
 * Shop credit is not counted here (personal khata only).
 */
export function personUdhaarAge(data: AppData, personId: string, today: Date = new Date()): number | null {
  if (personBalance(data, personId) === 0) return null
  const entries = khataEntries(data, personId)
  if (entries.length === 0) return null
  const oldest = entries[entries.length - 1]
  return udhaarAgeDays(oldest.date, today)
}

/** True when an age should show in red (older than 30 days). */
export function isOldUdhaar(ageDays: number): boolean {
  return ageDays > UDHAAR_OLD_DAYS
}

/* ---------------- Busiest day ---------------- */

export interface WeekdayTotal {
  /** 'Mon' … 'Sun' */
  day: string
  total: number
}

const WEEKDAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/**
 * Expense totals per day of the week (Mon–Sun) over the last
 * `monthsBack` calendar months, counting the current month.
 */
export function weekdayTotals(data: AppData, monthsBack = 3, today: Date = new Date()): WeekdayTotal[] {
  const totals = new Array<number>(7).fill(0)
  const firstMonth = new Date(today.getFullYear(), today.getMonth() - (monthsBack - 1), 1)
  const firstKey = `${firstMonth.getFullYear()}-${`${firstMonth.getMonth() + 1}`.padStart(2, '0')}`
  for (const t of data.transactions) {
    if (t.type !== 'expense') continue
    if (monthOf(t.date) < firstKey) continue
    const dow = new Date(`${t.date}T00:00:00`).getDay() // 0 Sun … 6 Sat
    totals[dow === 0 ? 6 : dow - 1] += t.amount
  }
  return WEEKDAY_NAMES.map((day, i) => ({ day, total: totals[i] }))
}

/** The weekday with the most spending, or null when nothing was spent. */
export function busiestDay(data: AppData, monthsBack = 3, today: Date = new Date()): WeekdayTotal | null {
  const totals = weekdayTotals(data, monthsBack, today)
  let best: WeekdayTotal | null = null
  for (const t of totals) {
    if (t.total > 0 && (!best || t.total > best.total)) best = t
  }
  return best
}

/** Full weekday name for simple sentences, e.g. 'Fri' -> 'Fridays'. */
export function weekdayPlural(day: string): string {
  const full: Record<string, string> = { Mon: 'Mondays', Tue: 'Tuesdays', Wed: 'Wednesdays', Thu: 'Thursdays', Fri: 'Fridays', Sat: 'Saturdays', Sun: 'Sundays' }
  return full[day] ?? day
}

/* ---------------- Family Spending (household view) ---------------- */

export interface HouseholdShare {
  memberId: string
  name: string
  color: string
  spent: number
  /** share of the month's household spending, whole percent */
  pct: number
  topCategoryName: string | null
}

export interface HouseholdSummary {
  total: number
  shares: HouseholdShare[]
}

/**
 * This month's household spending split by family member.
 * Amounts are exact paisa and add up to the total; percents are
 * rounded to whole numbers, so they can be 1% off from 100 in total.
 */
export function householdSummary(data: AppData, ym: string): HouseholdSummary {
  const totals = memberMonthTotals(data, ym)
  const total = totals.reduce((s, t) => s + t.spent, 0)
  const shares = totals.map((t) => ({
    memberId: t.member.id,
    name: t.member.name,
    color: t.member.color,
    spent: t.spent,
    pct: total > 0 ? Math.round((t.spent / total) * 100) : 0,
    topCategoryName: t.topCategory?.name ?? null,
  }))
  return { total, shares }
}

/* ---------------- Biggest purchase this week ---------------- */

/**
 * The single biggest expense of the last 7 days (today and the 6 days
 * before it — documented window). Null when there is no expense.
 */
export function biggestPurchase(data: AppData, today: Date = new Date()): Transaction | null {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6)
  const startKey = `${start.getFullYear()}-${`${start.getMonth() + 1}`.padStart(2, '0')}-${`${start.getDate()}`.padStart(2, '0')}`
  const todayKey = `${today.getFullYear()}-${`${today.getMonth() + 1}`.padStart(2, '0')}-${`${today.getDate()}`.padStart(2, '0')}`
  let best: Transaction | null = null
  for (const t of data.transactions) {
    if (t.type !== 'expense' || t.date < startKey || t.date > todayKey) continue
    if (!best || t.amount > best.amount) best = t
  }
  return best
}

/* ---------------- When you spend most (time of day) ---------------- */

export type DayPart = 'Morning' | 'Afternoon' | 'Evening' | 'Night'

/**
 * Time buckets (documented, local time of when the entry was written):
 * Morning 5:00–11:59, Afternoon 12:00–16:59, Evening 17:00–20:59,
 * Night 21:00–4:59. Entries with no usable time (createdAt 0) are
 * left out and counted in `noTimeCount` — never guessed.
 */
export function dayPartOf(createdAt: number): DayPart | null {
  if (!createdAt || createdAt <= 0) return null
  const hour = new Date(createdAt).getHours()
  if (hour >= 5 && hour < 12) return 'Morning'
  if (hour >= 12 && hour < 17) return 'Afternoon'
  if (hour >= 17 && hour < 21) return 'Evening'
  return 'Night'
}

export interface SpendingTimeResult {
  parts: { part: DayPart; total: number }[]
  /** the part with the most spending, or null when nothing counted */
  top: DayPart | null
  /** expenses left out because they have no time */
  noTimeCount: number
}

/** Expense totals by time of day for one calendar month. */
export function spendingTime(data: AppData, ym: string): SpendingTimeResult {
  const totals: Record<DayPart, number> = { Morning: 0, Afternoon: 0, Evening: 0, Night: 0 }
  let noTimeCount = 0
  for (const t of data.transactions) {
    if (t.type !== 'expense' || monthOf(t.date) !== ym) continue
    const part = dayPartOf(t.createdAt)
    if (!part) {
      noTimeCount++
      continue
    }
    totals[part] += t.amount
  }
  const order: DayPart[] = ['Morning', 'Afternoon', 'Evening', 'Night']
  const parts = order.map((part) => ({ part, total: totals[part] }))
  let top: DayPart | null = null
  for (const p of parts) {
    if (p.total > 0 && (!top || p.total > totals[top])) top = p.part
  }
  return { parts, top, noTimeCount }
}

/* ---------------- Repeat expense ---------------- */

export interface FrequentExpense {
  amount: number
  categoryId?: string
  note: string
  walletId: string
  count: number
  lastDate: string
}

/**
 * Expenses written 2+ times with the same amount, category and note —
 * the "quick repeat" chips on the Add screen. Most repeated first.
 */
export function frequentExpenses(data: AppData, limit = 5): FrequentExpense[] {
  const map = new Map<string, FrequentExpense>()
  for (const t of data.transactions) {
    if (t.type !== 'expense') continue
    const key = `${t.amount}|${t.categoryId ?? ''}|${t.note.trim().toLowerCase()}`
    const existing = map.get(key)
    if (existing) {
      existing.count++
      if (t.date > existing.lastDate) {
        existing.lastDate = t.date
        existing.walletId = t.walletId
      }
    } else {
      map.set(key, { amount: t.amount, categoryId: t.categoryId, note: t.note, walletId: t.walletId, count: 1, lastDate: t.date })
    }
  }
  return [...map.values()]
    .filter((f) => f.count >= 2)
    .sort((a, b) => b.count - a.count || (a.lastDate < b.lastDate ? 1 : -1))
    .slice(0, limit)
}

/**
 * Build a repeat of an old expense for today (same amount, category,
 * note and wallet). The app opens it prefilled so the user can change
 * anything before saving — documented choice. Pure.
 */
export function buildRepeatExpense(original: Transaction, date: string): Transaction {
  return {
    id: uid(),
    type: 'expense',
    amount: original.amount,
    categoryId: original.categoryId,
    walletId: original.walletId,
    date,
    note: original.note,
    tags: [...original.tags],
    createdAt: Date.now(),
    memberId: original.memberId,
  }
}

/* ---------------- Salary Card ---------------- */

export interface SalaryCardData {
  /** income received in this cycle, paisa */
  income: number
  /** spent in this cycle, paisa */
  spent: number
  /** top spending categories this cycle (name + paisa), biggest first */
  topCategories: { name: string; amount: number }[]
  /** money put into savings goals + gullak this cycle (net of take-outs), paisa */
  saved: number
  /** money given to people this cycle (personal khata "gave"), paisa */
  udhaarGiven: number
  /** income − spent − saved − udhaarGiven, paisa (can be negative) */
  left: number
}

/**
 * "Salary Card" — where this cycle's money went. Documented maths:
 * saved = goal/gullak money put in minus taken out, this cycle;
 * udhaarGiven = personal money given out this cycle (shop credit
 * does not count); left = income − spent − saved − udhaarGiven.
 */
export function salaryCard(data: AppData, today: Date = new Date()): SalaryCardData {
  const cycle = getCycle(data.cycleDay, today)
  const income = incomeInCycle(data, cycle)
  const spent = spentInCycle(data, cycle)
  const byCat = spentByCategory(data, cycle)
  const topCategories = data.categories
    .map((c) => ({ name: c.name, amount: byCat[c.id] ?? 0 }))
    .filter((c) => c.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3)
  let saved = 0
  let udhaarGiven = 0
  for (const t of data.transactions) {
    const d = new Date(`${t.date}T00:00:00`)
    if (d < cycle.start || d >= cycle.endExclusive) continue
    if (t.type === 'goal') saved += t.goalDirection === 'out' ? -t.amount : t.amount
    else if (t.type === 'khata' && !t.shop && t.khataDirection !== 'received') udhaarGiven += t.amount
  }
  return { income, spent, topCategories, saved, udhaarGiven, left: income - spent - saved - udhaarGiven }
}

/* ---------------- Savings Ladder ---------------- */

/** Add `n` months to a yyyy-mm month key. */
export function shiftMonthKey(ym: string, n: number): string {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, '0')}`
}

/** Whole months from `from` to `to` (yyyy-mm keys). */
export function monthsBetween(from: string, to: string): number {
  const [fy, fm] = from.split('-').map(Number)
  const [ty, tm] = to.split('-').map(Number)
  return (ty - fy) * 12 + (tm - fm)
}

export interface LadderMonth {
  ym: string
  /** target saving for this month, paisa */
  target: number
  /** actual net saved (income − expenses), paisa */
  actual: number
  met: boolean
  isCurrent: boolean
}

/**
 * Savings Ladder: target rises by `stepAmount` every month from
 * `startAmount`. Actual = net saved that month (same definition as
 * everywhere: income − expenses). Shows from the start month to the
 * current month, plus the next 2 months as a preview.
 */
export function savingsLadder(data: AppData, today: Date = new Date()): LadderMonth[] {
  const ladder = data.savingsLadder
  if (!ladder) return []
  const currentYm = `${today.getFullYear()}-${`${today.getMonth() + 1}`.padStart(2, '0')}`
  const elapsed = Math.max(0, monthsBetween(ladder.startMonth, currentYm))
  const total = elapsed + 3 // past + current + 2 preview months
  const out: LadderMonth[] = []
  for (let i = 0; i < total; i++) {
    const ym = shiftMonthKey(ladder.startMonth, i)
    const target = ladder.startAmount + i * ladder.stepAmount
    const actual = monthSummary(data, ym).savings
    out.push({ ym, target, actual, met: actual >= target, isCurrent: ym === currentYm })
  }
  return out
}

/* ---------------- Old money warning + daily limit alert ---------------- */

export interface OldUdhaarWarning {
  personId: string
  name: string
  /** balance owed to me, paisa (positive) */
  balance: number
  ageDays: number
}

/**
 * People who owe me money older than the red threshold (30 days),
 * skipping anyone snoozed. Oldest first. Only money owed TO me
 * warns — money I owe does not trigger "ask for it back".
 */
export function oldUdhaarWarnings(data: AppData, today: Date = new Date()): OldUdhaarWarning[] {
  const todayKey = `${today.getFullYear()}-${`${today.getMonth() + 1}`.padStart(2, '0')}-${`${today.getDate()}`.padStart(2, '0')}`
  const out: OldUdhaarWarning[] = []
  for (const p of data.people) {
    const balance = personBalance(data, p.id)
    if (balance <= 0) continue
    const age = personUdhaarAge(data, p.id, today)
    if (age == null || !isOldUdhaar(age)) continue
    const snoozeUntil = data.udhaarWarnSnooze?.[p.id]
    if (snoozeUntil && snoozeUntil > todayKey) continue
    out.push({ personId: p.id, name: p.name, balance, ageDays: age })
  }
  return out.sort((a, b) => b.ageDays - a.ageDays)
}

/**
 * Daily Limit Alert rule (pure): the alert fires when today's
 * spending was below Today's Limit before this expense and reaches
 * or passes it with this expense — exactly once at the crossing.
 */
export function dailyLimitCrossed(spentBefore: number, newAmount: number, dailyLimit: number): boolean {
  if (dailyLimit <= 0) return false
  return spentBefore < dailyLimit && spentBefore + newAmount >= dailyLimit
}

/* ---------------- Star Day ---------------- */

export interface StarDay {
  date: string
  spent: number
  limit: number
  star: boolean
}

/**
 * Star Day rule (documented): a day earns a star when that day's
 * total spending stays within the day's limit. The limit for any
 * day = monthly budget ÷ days in that calendar month (whole paisa,
 * floor). Days with no spending earn a star too. Only days up to
 * today are judged. Budget 0 = no stars (no limit to stay within).
 */
export function starDaysInMonth(data: AppData, ym: string, today: Date = new Date()): StarDay[] {
  const [y, m] = ym.split('-').map(Number)
  const daysInMonth = new Date(y, m, 0).getDate()
  const limit = data.monthlyBudget > 0 ? Math.floor(data.monthlyBudget / daysInMonth) : 0
  const todayKey = `${today.getFullYear()}-${`${today.getMonth() + 1}`.padStart(2, '0')}-${`${today.getDate()}`.padStart(2, '0')}`
  const spentByDay = new Map<string, number>()
  for (const t of data.transactions) {
    if (t.type !== 'expense' || monthOf(t.date) !== ym) continue
    spentByDay.set(t.date, (spentByDay.get(t.date) ?? 0) + t.amount)
  }
  const out: StarDay[] = []
  for (let d = 1; d <= daysInMonth; d++) {
    const date = `${ym}-${`${d}`.padStart(2, '0')}`
    if (date > todayKey) break
    const spent = spentByDay.get(date) ?? 0
    out.push({ date, spent, limit, star: limit > 0 && spent <= limit })
  }
  return out
}

/** How many stars in a month (days within the limit, up to today). */
export function starCountInMonth(data: AppData, ym: string, today: Date = new Date()): number {
  return starDaysInMonth(data, ym, today).filter((d) => d.star).length
}

/**
 * The least-spending day of a month (up to today). Ties go to the
 * earliest day. Null when the month has no judged days yet.
 */
export function leastSpendingDay(data: AppData, ym: string, today: Date = new Date()): StarDay | null {
  const days = starDaysInMonth(data, ym, today)
  let best: StarDay | null = null
  for (const d of days) {
    if (!best || d.spent < best.spent) best = d
  }
  return best
}

/** Total stars across the whole year (for the Year Card). */
export function starCountInYear(data: AppData, year: number, today: Date = new Date()): number {
  let total = 0
  for (let m = 1; m <= 12; m++) {
    total += starCountInMonth(data, `${year}-${`${m}`.padStart(2, '0')}`, today)
  }
  return total
}
