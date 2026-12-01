export type TxType = 'expense' | 'income' | 'transfer' | 'khata' | 'goal' | 'shop'
export type WalletKind = 'cash' | 'bank' | 'easypaisa' | 'jazzcash' | 'custom'
export type KhataDirection = 'gave' | 'received'
export type GoalDirection = 'in' | 'out'

export interface Wallet {
  id: string
  name: string
  kind: WalletKind
  /** starting balance in paisa */
  startingBalance: number
}

export interface Category {
  id: string
  name: string
  /** Urdu name shown as a small sub-label (English stays primary) */
  urduName?: string
  color: string
  custom: boolean
}

export interface Transaction {
  id: string
  type: TxType
  /** amount in paisa (always positive) */
  amount: number
  categoryId?: string
  walletId: string
  toWalletId?: string
  /** yyyy-mm-dd */
  date: string
  note: string
  tags: string[]
  receiptId?: string
  createdAt: number
  /** khata only: the person this entry belongs to */
  khataPersonId?: string
  /** khata only: 'gave' = money left my wallet to the person, 'received' = money came back into my wallet */
  khataDirection?: KhataDirection
  /** goal only: the savings goal this movement belongs to */
  goalId?: string
  /** goal only: 'in' = wallet -> goal, 'out' = goal -> wallet */
  goalDirection?: GoalDirection
  /** expense only: set when this expense was created by paying a bill */
  billId?: string
  /** set when this expense/income was created from a committee (BC) */
  committeeId?: string
  /** family member who spent/received this (undefined = main member) */
  memberId?: string
  /** set when this expense was created by paying a qist (installment) */
  qistId?: string
  /** set when this expense was auto-created by a Monthly Fixed Expense rule */
  recurringId?: string
  /** true when this transfer/goal movement was created by Round-Up Bachat */
  roundUp?: boolean
  /** khata only: optional date the money should come back (yyyy-mm-dd) */
  dueDate?: string
  /**
   * Shop Mode flag. On a 'khata' entry: this is shop credit (goods given
   * on credit / money paid back) — it does NOT move personal wallets.
   * On a 'shop' entry: always true.
   */
  shop?: boolean
  /** shop only: 'sale' or 'expense' */
  shopKind?: 'sale' | 'expense'
  /** shop sale only: paid in cash now, or given on credit (udhaar sale) */
  saleType?: 'cash' | 'udhaar'
  /** shop expense only: Stock / Rent / Electricity / Other */
  shopCategory?: string
  /** khata only: id of the shop sale entry this credit came from */
  shopSaleId?: string
}

/** Round-Up Bachat settings: leftover change on every expense goes to savings. */
export interface RoundUpSettings {
  enabled: boolean
  /** round up to the nearest Rs 10 / 50 / 100 */
  stepRs: 10 | 50 | 100
  /** savings go to this wallet (transfer)… */
  targetWalletId?: string
  /** …or to this savings goal (goal movement). Goal wins if both set. */
  targetGoalId?: string
}

export interface Person {
  id: string
  name: string
  phone?: string
  /** chat user id when this person is linked to an app friend (for "Remind in App") */
  chatUserId?: string
  createdAt: number
}

export interface BillPayment {
  id: string
  /** the due date this payment covers, yyyy-mm-dd */
  dueDate: string
  /** the date it was actually paid, yyyy-mm-dd */
  paidDate: string
  /** amount paid in paisa */
  amount: number
  /** id of the expense transaction created for this payment */
  txId: string
}

export interface Bill {
  id: string
  name: string
  /** expected amount in paisa */
  amount: number
  /** day of month the bill is due, 1-31 (clamped to month length) */
  dueDay: number
  categoryId: string
  walletId: string
  /** remind this many days before the due date */
  reminderDays: number
  active: boolean
  createdAt: number
  payments: BillPayment[]
}

export type GoalPreset = 'eid' | 'wedding' | 'school' | 'custom'

export interface Goal {
  id: string
  name: string
  /** target amount in paisa */
  targetAmount: number
  /** optional target date, yyyy-mm-dd */
  targetDate?: string
  color: string
  createdAt: number
  /** event planner preset this goal was created from (undefined = plain goal) */
  preset?: GoalPreset
  /** true once the "Goal Done!" celebration has been shown for this goal */
  celebrated?: boolean
}

/** One recorded price for an item in Last Price (price book). */
export interface PriceEntry {
  id: string
  /** price in paisa */
  price: number
  /** yyyy-mm-dd */
  date: string
  createdAt: number
}

/** An item in Last Price with its price history (oldest first). */
export interface PriceItem {
  id: string
  name: string
  createdAt: number
  entries: PriceEntry[]
}

/** One AsanAI news line. Shows in the app only when approved is true. */
export interface NewsItem {
  id: string
  /** one short line, simple words */
  text: string
  /** yyyy-mm-dd */
  date: string
  /** owner must approve before this can show */
  approved: boolean
}

export type PromisePeriod = 'week' | 'month'

/**
 * A spending promise ("My Promise"): spend at most `limit` on one
 * category — or on expenses whose note contains `keyword` — in each
 * week (Mon–Sun) or each calendar month.
 */
export interface SpendingPromise {
  id: string
  name: string
  /** match expenses in this category (set when matching by category) */
  categoryId?: string
  /** match expenses whose note contains this word (set when matching by word) */
  keyword?: string
  /** limit in paisa */
  limit: number
  period: PromisePeriod
  /** first day the promise counts from, yyyy-mm-dd */
  startDate: string
  createdAt: number
}

/** One paid installment of a qist plan. */
export interface QistPayment {
  id: string
  /** 1-based installment number */
  qistNumber: number
  paidDate: string
  amount: number
  txId: string
}

/** An installment (qist) plan for a bike, mobile, etc. */
export interface QistPlan {
  id: string
  name: string
  /** full price in paisa */
  totalPrice: number
  /** down payment already paid, in paisa */
  downPayment: number
  /** monthly installment in paisa */
  monthlyAmount: number
  /** total number of installments */
  totalQists: number
  /** first installment month, yyyy-mm */
  startMonth: string
  /** day of month the qist is due, 1-31 */
  dueDay: number
  walletId: string
  createdAt: number
  payments: QistPayment[]
}

/** One monthly committee installment paid by the user. */
export interface CommitteePayment {
  id: string
  /** the month this installment covers, yyyy-mm */
  month: string
  /** the date it was actually paid, yyyy-mm-dd */
  paidDate: string
  /** amount paid in paisa */
  amount: number
  /** id of the expense transaction created for this payment */
  txId: string
}

/** The pot received by the user in their turn month. */
export interface CommitteeReceipt {
  id: string
  /** the turn month, yyyy-mm */
  month: string
  /** the date the pot was received, yyyy-mm-dd */
  receivedDate: string
  /** pot amount in paisa */
  amount: number
  /** id of the income transaction created for this receipt */
  txId: string
}

/**
 * A committee (BC): every member pays the same monthly installment and
 * each month one member takes the full pot (installment x members).
 * `members` is in turn order — members[0] takes the pot in startMonth,
 * members[1] the next month, and so on. The committee runs for exactly
 * members.length months.
 */
/** A family member sharing this device's hisaab (local profile only — no account, no sync). */
export interface FamilyMember {
  id: string
  name: string
  color: string
  createdAt: number
}

/** One part of the Salary Day split (e.g. Home 40%). */
export interface SalarySplitPart {
  id: string
  name: string
  kind: 'percent' | 'fixed'
  /** percent (0-100) when kind is 'percent', paisa when kind is 'fixed' */
  value: number
  /** applying the split sets this category's budget (optional) */
  categoryId?: string
  /** savings part: optionally move this amount into a savings goal on apply */
  goalId?: string
}

export interface Committee {
  id: string
  name: string
  /** monthly installment per member, in paisa */
  installment: number
  /** member names in turn (baari) order */
  members: string[]
  /** index into members of the user themselves */
  userMemberIndex: number
  /** first month of the committee, yyyy-mm */
  startMonth: string
  /** default wallet for installments and the pot */
  walletId: string
  createdAt: number
  payments: CommitteePayment[]
  receipts: CommitteeReceipt[]
}

/** One member of a money group (Group Money). Local name only — no account. */
export interface GroupMember {
  id: string
  name: string
}

/** One expense inside a money group. `shares` maps memberId -> paisa they owe for it. */
export interface GroupExpense {
  id: string
  /** who paid, memberId */
  paidBy: string
  /** total amount in paisa */
  amount: number
  note: string
  /** yyyy-mm-dd */
  date: string
  /** memberId -> share in paisa (adds up to amount) */
  shares: Record<string, number>
  createdAt: number
}

/** A settle-up payment inside a money group: `from` gave `amount` to `to`. */
export interface GroupSettle {
  id: string
  from: string
  to: string
  amount: number
  date: string
  createdAt: number
}

/** A money group (trip, party…) — local only in v1, no server sync. */
export interface MoneyGroup {
  id: string
  name: string
  members: GroupMember[]
  expenses: GroupExpense[]
  settles: GroupSettle[]
  createdAt: number
}

/** A big expense coming soon, written in advance ("Coming Big Expenses"). */
export interface ComingExpense {
  id: string
  name: string
  /** amount in paisa */
  amount: number
  /** expected date, yyyy-mm-dd */
  date: string
  note: string
  createdAt: number
}

/** A Monthly Fixed Expense rule: auto-creates one expense every month. */
export interface RecurringRule {
  id: string
  name: string
  /** amount in paisa */
  amount: number
  categoryId: string
  walletId: string
  /** day of month 1–28 (28 is safe for every month) */
  dayOfMonth: number
  /** first month, yyyy-mm */
  startMonth: string
  active: boolean
  /** months (yyyy-mm) already generated — deleting an entry never recreates it */
  generatedMonths: string[]
  createdAt: number
}

/** A medal earned by finishing a savings goal ("My Medals"). */
export interface Medal {
  id: string
  goalId: string
  goalName: string
  /** amount saved, paisa */
  amount: number
  /** yyyy-mm-dd the goal was finished */
  date: string
}

/** This phone's chat profile (the one online feature — see lib/chat.ts). */
export interface ChatProfile {
  /** server user id */
  userId: string
  /** normalized number, e.g. +923001234567 */
  phone: string
  displayName: string
  /** device token issued by the chat server at registration */
  token: string
}

export interface AppData {
  version: 4
  profileName: string
  /** monthly salary / income in paisa */
  salary: number
  /** cycle start day of month, 1-28 */
  cycleDay: number
  /** overall monthly budget in paisa */
  monthlyBudget: number
  wallets: Wallet[]
  categories: Category[]
  transactions: Transaction[]
  /** categoryId -> monthly limit in paisa */
  budgets: Record<string, number>
  /** Phase 2 collections (default empty for Phase 1 data) */
  people: Person[]
  bills: Bill[]
  goals: Goal[]
  /** Committees / BCs (default empty for older data) */
  committees: Committee[]
  /** Family member profiles on this device (first entry = main member) */
  familyMembers: FamilyMember[]
  /** Salary Day split rules */
  salarySplit: SalarySplitPart[]
  /** cycle-start date (yyyy-mm-dd) the split was last applied for */
  salarySplitAppliedFor?: string
  /** Qist (installment) plans */
  qists: QistPlan[]
  /** Last Price items (price book with history) */
  priceItems: PriceItem[]
  /** My Promise spending promises */
  promises: SpendingPromise[]
  /** Shop Mode: the shop's name (undefined = Shop Mode not set up yet) */
  shopName?: string
  /** Answer to "Do you run a shop?" — undefined = not asked yet */
  runsShop?: boolean
  /** Last news list fetched from the app website (offline copy) */
  newsCache?: NewsItem[]
  /** Ids of news items the user has already seen */
  newsSeenIds?: string[]
  /** Last finished month (yyyy-mm) whose month-end card was shown/dismissed */
  monthEndSeenFor?: string
  /** Group Money groups (local only) */
  groups: MoneyGroup[]
  /** Coming Big Expenses written in advance */
  comingExpenses: ComingExpense[]
  /** personId -> date (yyyy-mm-dd) until which the old-udhaar warning stays quiet */
  udhaarWarnSnooze?: Record<string, string>
  /** Daily Limit Alert: warn once when today's spending reaches Today's Limit */
  dailyAlarm?: { enabled: boolean; firedFor?: string }
  /** Chat profile (undefined = chat not set up on this phone) */
  chatProfile?: ChatProfile
  /** Savings Ladder: save a little more every month */
  savingsLadder?: { startAmount: number; stepAmount: number; startMonth: string }
  /** Date (yyyy-mm-dd) Today's Tip was dismissed for */
  tipSeenFor?: string
  /** Savings Day weekday (0 = Sunday … 6 = Saturday); undefined = off */
  savingsDay?: number
  /** Medals earned from finished savings goals */
  medals: Medal[]
  /** Monthly Fixed Expense rules (auto-entry every month) */
  recurringRules: RecurringRule[]
  /** Only Expenses Mode: clean minimal screen (big Add Expense, today's total, recent) */
  onlyExpensesMode?: boolean
  /** The user's own phone number for the Month Summary SMS */
  ownPhone?: string
  /** first-start intro screens seen (shown once, with Skip) */
  introSeen?: boolean
  /** Card Bill Money: the one active card bill being saved for */
  cardBill?: { amount: number; dueDate: string }
  /** when the 2-day free trial started (ms epoch); set on first launch */
  trialStartedAt?: number
  /** paid plan active until this date (yyyy-mm-dd, inclusive) */
  paidUntil?: string
  /** latest timestamp ever seen (clock-tamper guard for trial maths) */
  lastSeenAt?: number
  /** Round-Up Bachat settings (default: off) */
  roundUp?: RoundUpSettings
  /** Evening reminder: "Did you write today's expenses?" (default on, 9 PM) */
  eveningReminder?: { enabled: boolean; time: string }
  /** Budget snapshots per month (yyyy-mm) so last month's budget can be copied */
  budgetHistory?: Record<string, { monthlyBudget: number; budgets: Record<string, number> }>
  /** this install's invite code (generated once, stored in the vault) */
  referralCode?: string
  /** true once a friend's invite code has been redeemed on this install */
  referralRedeemed?: boolean
  /** extra trial days earned from an invite code */
  trialBonusDays?: number
  /** monthly savings target in paisa (0/unset = no target) */
  savingsTarget?: number
  /** ISO timestamp of the last successful backup export (undefined = never) */
  lastBackupAt?: string
  /** Automatic Drive backup on/off (undefined = on, once Drive is connected) */
  autoBackup?: boolean
  /** ISO timestamp of the last successful automatic Drive backup */
  lastAutoBackupAt?: string
  /** Backup PIN saved once (inside this encrypted vault) so auto backup can encrypt in device mode */
  driveBackupPin?: string
  /** Silent Drive sign-in failed — user needs one tap on Back Up to reconnect */
  driveNeedsTap?: boolean
  /** WhatsApp number the user sends backup files to */
  backupWhatsAppNumber?: string
  /** City for Namaz times (undefined = Hasilpur) */
  namazCity?: string
  /** Azan reminder while the app is open (undefined = on) */
  azanReminder?: boolean
}

/**
 * Fingerprint / Face unlock config, stored OUTSIDE the encrypted vault
 * (it must be readable while the app is locked). Holds a wrapped copy of
 * the PIN only — never the PIN itself.
 */
export interface BiometricConfig {
  /**
   * 'prf' = PIN wrapped with a key derived from the WebAuthn PRF extension
   * output (cryptographically bound to the authenticator).
   * 'device' = PIN wrapped with a random device key kept in IndexedDB;
   * a successful user-verification assertion gates unwrapping. This is a
   * convenience lock only — the PIN remains the root of security.
   */
  mode: 'prf' | 'device'
  /** base64 credential id */
  credentialId: string
  /** base64 PRF salt (prf mode only) */
  prfSalt?: string
  wrappedPin: { iv: string; ciphertext: string }
  /** device mode only: non-extractable AES-GCM key stored in IndexedDB */
  deviceKey?: CryptoKey
  createdAt: number
}

/** Full-screen feature views opened from Home / More (bottom nav stays 5 tabs + Add). */
export type FeatureView = 'khata' | 'committee' | 'bills' | 'goals' | 'zakat' | 'salary' | 'qist' | 'calendar' | 'reports' | 'insights' | 'prices' | 'promise' | 'monthcard' | 'shop' | 'asanai' | 'calculator' | 'gallery' | 'chat' | 'group' | 'coming' | 'gullak' | 'ladder' | 'daycard' | 'monthvideo' | 'yearcard' | 'monthpdf' | 'helper' | 'recurring' | 'cardbill' | 'weekcard' | 'excelfile' | 'allfeatures' | 'namaz' | 'rates' | 'cricket' | 'ideas'

export interface VaultRecord {
  salt: string
  iv: string
  ciphertext: string
  /**
   * How the vault key is obtained:
   * 'pin' = PBKDF2 key derived from the user's PIN (salt is used).
   * 'device' = random device key kept in IndexedDB (salt is empty).
   * Records written before PIN became optional have no mode — treat as 'pin'.
   */
  mode?: 'pin' | 'device'
}
