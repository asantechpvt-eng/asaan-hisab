import type { AppData, PriceEntry, PriceItem } from './types'
import { uid } from './defaults'
import { formatPKR } from './format'

/**
 * Last Price — a small price book. The user writes down what an item
 * cost (e.g. "Sugar 1kg — Rs 180"). Next time, the app shows the last
 * price and how much the price went up or down.
 *
 * Items are matched by name, ignoring capital letters and extra
 * spaces, so "sugar 1kg" and "Sugar  1kg" are the same item.
 * All amounts are paisa.
 */

/** Name key used to match items: trimmed, single spaces, lower case. */
export function normalizePriceName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase()
}

/** Find an item by name (capital letters and extra spaces do not matter). */
export function findPriceItem(data: AppData, name: string): PriceItem | undefined {
  const key = normalizePriceName(name)
  if (!key) return undefined
  return data.priceItems.find((p) => normalizePriceName(p.name) === key)
}

/** Entries in time order: by date, then by the time they were written. */
export function sortedPriceEntries(item: PriceItem): PriceEntry[] {
  return [...item.entries].sort((a, b) => (a.date === b.date ? a.createdAt - b.createdAt : a.date < b.date ? -1 : 1))
}

export function latestPriceEntry(item: PriceItem): PriceEntry | undefined {
  const entries = sortedPriceEntries(item)
  return entries[entries.length - 1]
}

export function previousPriceEntry(item: PriceItem): PriceEntry | undefined {
  const entries = sortedPriceEntries(item)
  return entries[entries.length - 2]
}

export interface PriceChange {
  /** latest price minus the price before it, in paisa (positive = costlier) */
  diff: number
  /** change in percent, one decimal (e.g. 12.5 means 12.5% up) */
  pct: number
}

/** How the newest price compares with the one before it. Null with fewer than 2 entries. */
export function priceChange(item: PriceItem): PriceChange | null {
  const latest = latestPriceEntry(item)
  const previous = previousPriceEntry(item)
  if (!latest || !previous || previous.price <= 0) return null
  const diff = latest.price - previous.price
  const pct = Math.round((diff / previous.price) * 1000) / 10
  return { diff, pct }
}

/**
 * Simple words for a price change, e.g.
 * "Last time Rs 160 — now Rs 180. Rs 20 more."
 */
export function compareText(newPrice: number, lastPrice: number): string {
  const diff = newPrice - lastPrice
  if (diff === 0) return `Last time ${formatPKR(lastPrice)} — now ${formatPKR(newPrice)}. Same price.`
  if (diff > 0) return `Last time ${formatPKR(lastPrice)} — now ${formatPKR(newPrice)}. ${formatPKR(diff)} more.`
  return `Last time ${formatPKR(lastPrice)} — now ${formatPKR(newPrice)}. ${formatPKR(-diff)} less.`
}

export interface AddPriceResult {
  data: AppData
  item: PriceItem
  /** true when this name was not in the price book before */
  created: boolean
  /** the price that was newest before this entry was added (null for a new item) */
  lastPriceBefore: number | null
}

/**
 * Add a price to the book. If the item name is new, a new item is made.
 * Pure: returns a new AppData, the old one is not changed.
 */
export function addPriceEntry(data: AppData, name: string, pricePaisa: number, date: string, now: number = Date.now()): AddPriceResult {
  const cleanName = name.trim().replace(/\s+/g, ' ')
  const entry: PriceEntry = { id: uid(), price: pricePaisa, date, createdAt: now }
  const existing = findPriceItem(data, cleanName)
  if (existing) {
    const lastPriceBefore = latestPriceEntry(existing)?.price ?? null
    const item: PriceItem = { ...existing, entries: [...existing.entries, entry] }
    return {
      data: { ...data, priceItems: data.priceItems.map((p) => (p.id === existing.id ? item : p)) },
      item,
      created: false,
      lastPriceBefore,
    }
  }
  const item: PriceItem = { id: uid(), name: cleanName, createdAt: now, entries: [entry] }
  return {
    data: { ...data, priceItems: [...data.priceItems, item] },
    item,
    created: true,
    lastPriceBefore: null,
  }
}

/** Items whose name contains the search words (simple, case-insensitive). */
export function searchPriceItems(data: AppData, query: string): PriceItem[] {
  const q = normalizePriceName(query)
  const items = [...data.priceItems].sort((a, b) => a.name.localeCompare(b.name))
  if (!q) return items
  return items.filter((p) => normalizePriceName(p.name).includes(q))
}
