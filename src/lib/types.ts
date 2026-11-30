export type TxType = 'expense' | 'income' | 'transfer'
export type WalletKind = 'cash' | 'bank' | 'easypaisa' | 'jazzcash' | 'custom'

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
}

export interface AppData {
  version: 1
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
}

export interface VaultRecord {
  salt: string
  iv: string
  ciphertext: string
}
