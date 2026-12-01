import type { AppData, Transaction } from './types'
import { uid } from './defaults'
import { monthOf } from './format'

/**
 * Shop Mode — a small shop book inside the app (daily sale, shop
 * expenses, shop credit). It is NOT a full POS and has no stock system.
 *
 * Money model (one clean rule, documented):
 * - Shop money is kept SEPARATE from personal wallets. Shop entries
 *   never change personal wallet balances, pace or budgets.
 * - Shop cash = cash sales + credit money paid back − shop expenses.
 * - A credit (udhaar) sale gives goods on credit: no cash moves that
 *   day. When the customer pays back, cash comes in.
 * - Month sale counts cash sales AND credit sales. Profit = month
 *   sale − month shop expenses.
 *
 * Shop credit reuses the khata entries with a `shop` flag, so one
 * person list serves both — personal totals skip shop entries and
 * shop totals skip personal entries.
 */

/**
 * AsanAI WhatsApp number for shop software questions (923xx…).
 * Empty = no WhatsApp button is shown. The owner fills this in.
 */
export const SHOP_WHATSAPP = ''

/**
 * Video that shows how shop software works. Empty = the video card
 * shows "Video coming soon". The owner will add a YouTube link or an
 * mp4 link here later. Do not invent a link.
 */
export const POS_VIDEO_URL = ''

export const SHOP_EXPENSE_CATEGORIES = ['Stock', 'Rent', 'Electricity', 'Other'] as const

/** Shop credit balance for one person (shop entries only). Positive = they owe the shop. */
export function shopPersonBalance(data: AppData, personId: string): number {
  let balance = 0
  for (const t of data.transactions) {
    if (t.type !== 'khata' || !t.shop || t.khataPersonId !== personId) continue
    balance += t.khataDirection === 'received' ? -t.amount : t.amount
  }
  return balance
}

/** Shop credit entries for one person, newest first. */
export function shopKhataEntries(data: AppData, personId: string): Transaction[] {
  return data.transactions
    .filter((t) => t.type === 'khata' && t.shop && t.khataPersonId === personId)
    .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1))
}

/** Total shop credit still to get back, in paisa. */
export function shopUdhaarOutstanding(data: AppData): number {
  let total = 0
  for (const p of data.people) {
    const balance = shopPersonBalance(data, p.id)
    if (balance > 0) total += balance
  }
  return total
}

/** Cash in the shop right now: cash sales + credit paid back − shop expenses. */
export function shopCashBalance(data: AppData): number {
  let cash = 0
  for (const t of data.transactions) {
    if (t.type === 'shop' && t.shopKind === 'sale' && t.saleType === 'cash') cash += t.amount
    else if (t.type === 'shop' && t.shopKind === 'expense') cash -= t.amount
    else if (t.type === 'khata' && t.shop && t.khataDirection === 'received') cash += t.amount
  }
  return cash
}

export interface ShopSummary {
  /** sale today (cash + credit), paisa */
  todaySale: number
  /** sale in the month (cash + credit), paisa */
  monthSale: number
  /** shop expenses in the month, paisa */
  monthExpenses: number
  /** month sale − month expenses, paisa */
  profit: number
  /** shop credit still to get back, paisa */
  outstanding: number
  /** cash in the shop now, paisa */
  shopCash: number
}

export function shopSummary(data: AppData, ym: string, today: Date = new Date()): ShopSummary {
  const todayKey = `${today.getFullYear()}-${`${today.getMonth() + 1}`.padStart(2, '0')}-${`${today.getDate()}`.padStart(2, '0')}`
  let todaySale = 0
  let monthSale = 0
  let monthExpenses = 0
  for (const t of data.transactions) {
    if (t.type !== 'shop') continue
    if (t.shopKind === 'sale') {
      if (t.date === todayKey) todaySale += t.amount
      if (monthOf(t.date) === ym) monthSale += t.amount
    } else if (t.shopKind === 'expense' && monthOf(t.date) === ym) {
      monthExpenses += t.amount
    }
  }
  return {
    todaySale,
    monthSale,
    monthExpenses,
    profit: monthSale - monthExpenses,
    outstanding: shopUdhaarOutstanding(data),
    shopCash: shopCashBalance(data),
  }
}

/** Recent shop entries (sales, expenses and shop credit), newest first. */
export function shopRecentEntries(data: AppData, limit = 10): Transaction[] {
  return data.transactions
    .filter((t) => t.type === 'shop' || (t.type === 'khata' && t.shop))
    .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1))
    .slice(0, limit)
}

export interface ShopSaleInput {
  amount: number
  date: string
  note: string
  saleType: 'cash' | 'udhaar'
  /** required for a credit sale: who took the goods */
  personId?: string
}

/**
 * Build the entries for a shop sale. A credit sale also makes a shop
 * khata entry ("gave") so the person owes the shop. Pure — the caller
 * saves the returned entries.
 */
export function buildShopSale(data: AppData, input: ShopSaleInput): Transaction[] {
  const sale: Transaction = {
    id: uid(),
    type: 'shop',
    amount: input.amount,
    walletId: data.wallets[0]?.id ?? '',
    date: input.date,
    note: input.note,
    tags: ['shop', 'sale'],
    createdAt: Date.now(),
    shop: true,
    shopKind: 'sale',
    saleType: input.saleType,
    khataPersonId: input.saleType === 'udhaar' ? input.personId : undefined,
  }
  if (input.saleType !== 'udhaar' || !input.personId) return [sale]
  const credit: Transaction = {
    id: uid(),
    type: 'khata',
    amount: input.amount,
    walletId: data.wallets[0]?.id ?? '',
    date: input.date,
    note: input.note ? `Shop sale — ${input.note}` : 'Shop sale',
    tags: ['shop', 'khata'],
    createdAt: Date.now(),
    shop: true,
    khataPersonId: input.personId,
    khataDirection: 'gave',
    shopSaleId: sale.id,
  }
  return [sale, credit]
}

/** Build a shop expense entry. Pure. */
export function buildShopExpense(data: AppData, input: { amount: number; date: string; note: string; category: string }): Transaction {
  return {
    id: uid(),
    type: 'shop',
    amount: input.amount,
    walletId: data.wallets[0]?.id ?? '',
    date: input.date,
    note: input.note,
    tags: ['shop', 'expense'],
    createdAt: Date.now(),
    shop: true,
    shopKind: 'expense',
    shopCategory: input.category,
  }
}

/** Build a shop credit entry by hand (goods given on credit, or money paid back). Pure. */
export function buildShopCredit(data: AppData, input: { personId: string; direction: 'gave' | 'received'; amount: number; date: string; note: string }): Transaction {
  return {
    id: uid(),
    type: 'khata',
    amount: input.amount,
    walletId: data.wallets[0]?.id ?? '',
    date: input.date,
    note: input.note,
    tags: ['shop', 'khata'],
    createdAt: Date.now(),
    shop: true,
    khataPersonId: input.personId,
    khataDirection: input.direction,
  }
}

/**
 * What kind of video link is this? 'youtube' (embed), 'file' (mp4 etc.),
 * or null when there is no usable link yet.
 */
export function videoKind(url: string): 'youtube' | 'file' | null {
  const u = url.trim()
  if (!u) return null
  if (/youtube\.com|youtu\.be/.test(u)) return 'youtube'
  if (/^https?:\/\//.test(u)) return 'file'
  return null
}

/** Turn a YouTube watch/share link into an embed link. Null when not a YouTube link. */
export function youtubeEmbedUrl(url: string): string | null {
  const u = url.trim()
  const watch = /[?&]v=([A-Za-z0-9_-]{6,})/.exec(u)
  if (watch) return `https://www.youtube.com/embed/${watch[1]}`
  const short = /youtu\.be\/([A-Za-z0-9_-]{6,})/.exec(u)
  if (short) return `https://www.youtube.com/embed/${short[1]}`
  if (/youtube\.com\/embed\//.test(u)) return u
  return null
}
