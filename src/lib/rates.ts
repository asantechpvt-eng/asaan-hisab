/**
 * Today's Rates — Dollar, Gold and Petrol, from free sources (no keys).
 *
 * Sources (all verified live 1 Dec 2026, CORS open):
 * - Dollar (USD -> PKR): https://open.er-api.com/v6/latest/USD  (rates.PKR)
 * - Gold spot (USD per troy ounce): https://api.gold-api.com/price/XAU
 *   Gold per tola in PKR = spot x USD/PKR x (11.664 g / 31.1035 g).
 * - Petrol/Diesel (OGRA notified, PKR/litre):
 *   primary  https://oilprices.pk/api/latest        (CC BY 4.0 — credit shown)
 *   fallback https://api2.autoones.com/api/fuel-prices
 *
 * Each source is fetched on its own: if one fails, the others still show.
 * The last good values stay on the phone (localStorage) for offline use,
 * always with their update time. Rates are never invented.
 */

export interface RatesData {
  /** PKR per 1 USD */
  usdPkr?: number
  /** when the dollar rate was last updated by its source (ISO) */
  usdUpdatedAt?: string
  /** gold spot, USD per troy ounce */
  goldUsdOz?: number
  /** gold in PKR per tola (computed from spot x dollar rate) */
  goldTolaPkr?: number
  /** when the gold spot was last updated by its source (ISO) */
  goldUpdatedAt?: string
  /** petrol, PKR per litre (OGRA notified) */
  petrolPkr?: number
  /** diesel, PKR per litre (OGRA notified) */
  dieselPkr?: number
  /** date the petrol/diesel price took effect (yyyy-mm-dd) */
  fuelEffectiveDate?: string
  /** ISO timestamp of the last successful fetch of any part */
  fetchedAt: string
}

const CACHE_KEY = 'asaan-hisab-rates'
const GRAMS_PER_TOLA = 11.664
const GRAMS_PER_TROY_OZ = 31.1035

export const RATES_URLS = {
  dollar: 'https://open.er-api.com/v6/latest/USD',
  gold: 'https://api.gold-api.com/price/XAU',
  petrol: 'https://oilprices.pk/api/latest',
  petrolFallback: 'https://api2.autoones.com/api/fuel-prices',
}

/** Gold PKR per tola from spot USD/oz and the USD/PKR rate. */
export function goldTolaFromSpot(goldUsdOz: number, usdPkr: number): number {
  return (goldUsdOz * usdPkr * GRAMS_PER_TOLA) / GRAMS_PER_TROY_OZ
}

export function parseDollar(raw: unknown): { usdPkr: number; updatedAt?: string } | null {
  const r = raw as { rates?: Record<string, unknown>; time_last_update_utc?: unknown }
  const pkr = r?.rates?.PKR
  if (typeof pkr !== 'number' || !(pkr > 0)) return null
  const updatedAt =
    typeof r.time_last_update_utc === 'string' && !Number.isNaN(Date.parse(r.time_last_update_utc))
      ? new Date(r.time_last_update_utc).toISOString()
      : undefined
  return { usdPkr: pkr, updatedAt }
}

export function parseGold(raw: unknown): { goldUsdOz: number; updatedAt?: string } | null {
  const r = raw as { price?: unknown; updatedAt?: unknown }
  if (typeof r?.price !== 'number' || !(r.price > 0)) return null
  return {
    goldUsdOz: r.price,
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : undefined,
  }
}

export function parsePetrolPrimary(raw: unknown): { petrolPkr?: number; dieselPkr?: number; effectiveDate?: string } | null {
  const r = raw as { effectiveDate?: unknown; products?: { product?: unknown; pricePkr?: unknown }[] }
  if (!Array.isArray(r?.products)) return null
  let petrolPkr: number | undefined
  let dieselPkr: number | undefined
  for (const p of r.products) {
    if (typeof p?.pricePkr !== 'number') continue
    const name = typeof p.product === 'string' ? p.product.toLowerCase() : ''
    if (name.includes('petrol')) petrolPkr = p.pricePkr
    if (name.includes('diesel')) dieselPkr = p.pricePkr
  }
  if (petrolPkr === undefined && dieselPkr === undefined) return null
  return {
    petrolPkr,
    dieselPkr,
    effectiveDate: typeof r.effectiveDate === 'string' ? r.effectiveDate : undefined,
  }
}

export function parsePetrolFallback(raw: unknown): { petrolPkr?: number; dieselPkr?: number; effectiveDate?: string } | null {
  const r = raw as { prices?: { slug?: unknown; price_pkr?: unknown; effective_date?: unknown }[] }
  if (!Array.isArray(r?.prices)) return null
  let petrolPkr: number | undefined
  let dieselPkr: number | undefined
  let effectiveDate: string | undefined
  for (const p of r.prices) {
    const price = typeof p?.price_pkr === 'number' ? p.price_pkr : Number(p?.price_pkr)
    if (!Number.isFinite(price) || price <= 0) continue
    if (p.slug === 'petrol') petrolPkr = price
    if (p.slug === 'diesel') dieselPkr = price
    if (typeof p.effective_date === 'string') effectiveDate = p.effective_date
  }
  if (petrolPkr === undefined && dieselPkr === undefined) return null
  return { petrolPkr, dieselPkr, effectiveDate }
}

async function getJson(url: string, fetchFn: typeof fetch): Promise<unknown | null> {
  try {
    const res = await fetchFn(url, { cache: 'no-cache' })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  }
}

/**
 * Fetch all rates. Sources are independent — a failed one keeps its last
 * cached value. Returns the merged result (also saved to the phone).
 */
export async function fetchRates(fetchFn: typeof fetch = fetch): Promise<RatesData> {
  const prev = readRatesCache()
  const next: RatesData = { ...(prev ?? {}), fetchedAt: prev?.fetchedAt ?? new Date().toISOString() }
  let anyFresh = false

  const [dollarRaw, goldRaw, petrolRaw] = await Promise.all([
    getJson(RATES_URLS.dollar, fetchFn),
    getJson(RATES_URLS.gold, fetchFn),
    getJson(RATES_URLS.petrol, fetchFn),
  ])

  const dollar = dollarRaw ? parseDollar(dollarRaw) : null
  if (dollar) {
    next.usdPkr = dollar.usdPkr
    next.usdUpdatedAt = dollar.updatedAt
    anyFresh = true
  }

  const gold = goldRaw ? parseGold(goldRaw) : null
  if (gold) {
    next.goldUsdOz = gold.goldUsdOz
    next.goldUpdatedAt = gold.updatedAt
    anyFresh = true
  }

  let petrol = petrolRaw ? parsePetrolPrimary(petrolRaw) : null
  if (!petrol) {
    const fallbackRaw = await getJson(RATES_URLS.petrolFallback, fetchFn)
    petrol = fallbackRaw ? parsePetrolFallback(fallbackRaw) : null
  }
  if (petrol) {
    if (petrol.petrolPkr !== undefined) next.petrolPkr = petrol.petrolPkr
    if (petrol.dieselPkr !== undefined) next.dieselPkr = petrol.dieselPkr
    if (petrol.effectiveDate) next.fuelEffectiveDate = petrol.effectiveDate
    anyFresh = true
  }

  if (next.goldUsdOz && next.usdPkr) {
    next.goldTolaPkr = goldTolaFromSpot(next.goldUsdOz, next.usdPkr)
  }

  if (anyFresh) {
    next.fetchedAt = new Date().toISOString()
    writeRatesCache(next)
  }
  return next
}

export function readRatesCache(): RatesData | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const data = JSON.parse(raw) as RatesData
    if (!data || typeof data.fetchedAt !== 'string') return null
    return data
  } catch {
    return null
  }
}

export function writeRatesCache(data: RatesData): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(data))
  } catch {
    // storage full/blocked — rates still show for this session
  }
}

/** "Rs 4,32,150" style whole-rupee label for a rate value. */
export function formatRateRs(value: number, decimals = 0): string {
  return (
    'Rs ' +
    value.toLocaleString('en-PK', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
  )
}

/** "Updated today 8:05 AM" / "Updated 30 Nov, 8:05 AM" for an ISO time. */
export function updatedLabel(iso: string | undefined, now = new Date()): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const time = d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' })
  const sameDay = d.toDateString() === now.toDateString()
  if (sameDay) return `Updated today ${time}`
  const date = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  return `Updated ${date}, ${time}`
}
