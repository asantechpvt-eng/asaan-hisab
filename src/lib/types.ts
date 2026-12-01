export type TxType = 'expense' | 'income' | 'transfer' | 'khata' | 'goal'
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
  /** true when this transfer/goal movement was created by Round-Up Bachat */
  roundUp?: boolean
  /** khata only: optional date the money should come back (yyyy-mm-dd) */
  dueDate?: string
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

export interface AppData {
  version: 3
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
export type FeatureView = 'khata' | 'committee' | 'bills' | 'goals' | 'zakat' | 'salary' | 'qist' | 'calendar' | 'reports' | 'insights'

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
