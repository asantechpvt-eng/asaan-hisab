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

export interface Goal {
  id: string
  name: string
  /** target amount in paisa */
  targetAmount: number
  /** optional target date, yyyy-mm-dd */
  targetDate?: string
  color: string
  createdAt: number
}

export interface AppData {
  version: 2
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
export type FeatureView = 'khata' | 'bills' | 'goals' | 'reports' | 'insights'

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
