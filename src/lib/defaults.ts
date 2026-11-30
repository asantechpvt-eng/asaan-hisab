import type { AppData, Category, Wallet } from './types'

export function uid(): string {
  return crypto.randomUUID()
}

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat-food', name: 'Food', color: '#e11d48', custom: false },
  { id: 'cat-grocery', name: 'Grocery', color: '#007D51', custom: false },
  { id: 'cat-transport', name: 'Transport', color: '#2563eb', custom: false },
  { id: 'cat-fuel', name: 'Fuel', color: '#d97706', custom: false },
  { id: 'cat-utilities', name: 'Utilities', color: '#7c3aed', custom: false },
  { id: 'cat-rent', name: 'Rent', color: '#130B59', custom: false },
  { id: 'cat-mobile', name: 'Mobile & Internet', color: '#0891b2', custom: false },
  { id: 'cat-health', name: 'Health', color: '#dc2626', custom: false },
  { id: 'cat-education', name: 'Education', color: '#4f46e5', custom: false },
  { id: 'cat-shopping', name: 'Shopping', color: '#db2777', custom: false },
  { id: 'cat-family', name: 'Family', color: '#059669', custom: false },
  { id: 'cat-other', name: 'Other', color: '#6b7280', custom: false },
]

export function defaultWallets(): Wallet[] {
  return [
    { id: 'wallet-cash', name: 'Cash', kind: 'cash', startingBalance: 0 },
    { id: 'wallet-bank', name: 'Bank', kind: 'bank', startingBalance: 0 },
    { id: 'wallet-easypaisa', name: 'Easypaisa', kind: 'easypaisa', startingBalance: 0 },
    { id: 'wallet-jazzcash', name: 'JazzCash', kind: 'jazzcash', startingBalance: 0 },
  ]
}

export function newAppData(input: {
  profileName: string
  salary: number
  cycleDay: number
  wallets: Wallet[]
}): AppData {
  return {
    version: 1,
    profileName: input.profileName,
    salary: input.salary,
    cycleDay: input.cycleDay,
    monthlyBudget: input.salary,
    wallets: input.wallets,
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    transactions: [],
    budgets: {},
  }
}
