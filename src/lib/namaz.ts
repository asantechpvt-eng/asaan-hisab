/**
 * Namaz Times — free prayer times from the Aladhan API (no key, no cost).
 *
 * Source (verified live 1 Dec 2026):
 *   https://api.aladhan.com/v1/timingsByCity?city=Hasilpur&country=Pakistan&method=1
 * Method 1 = University of Islamic Sciences, Karachi (used in Pakistan).
 *
 * The last fetched day is kept on the phone (localStorage) so the times
 * still show offline, with an honest "Last updated" note. Times are never
 * invented — if nothing was ever fetched, the screen says so.
 */

export const PRAYERS = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const
export type PrayerName = (typeof PRAYERS)[number]

export interface NamazDay {
  /** yyyy-mm-dd the times are for */
  dateISO: string
  city: string
  /** "HH:MM" 24-hour times from the API */
  timings: Record<PrayerName, string>
  /** e.g. "21 Jumada al-akhirah 1448 AH" */
  hijriLabel: string
  /** e.g. "01 Dec 2026" */
  gregorianLabel: string
  /** ISO timestamp of when this copy was fetched */
  fetchedAt: string
}

export const PK_CITIES = [
  'Hasilpur',
  'Bahawalnagar',
  'Bahawalpur',
  'Rahim Yar Khan',
  'Multan',
  'Lahore',
  'Karachi',
  'Islamabad',
  'Rawalpindi',
  'Faisalabad',
  'Gujranwala',
  'Sialkot',
  'Peshawar',
  'Quetta',
  'Hyderabad',
  'Sukkur',
]

export const DEFAULT_CITY = 'Hasilpur'

const CACHE_KEY = 'asaan-hisab-namaz'

/** "05:23" -> "5:23 AM" */
export function formatTime12(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm)
  if (!m) return hhmm
  const h = Number(m[1])
  const min = m[2]
  const suffix = h >= 12 ? 'PM' : 'AM'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${min} ${suffix}`
}

function todayISODate(now = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Read a fetched Aladhan response into a clean NamazDay. Returns null on bad shape. */
export function parseNamazDay(raw: unknown, city: string): NamazDay | null {
  const data = (raw as { data?: unknown })?.data as
    | {
        timings?: Record<string, unknown>
        date?: {
          readable?: unknown
          hijri?: { day?: unknown; month?: { en?: unknown }; year?: unknown }
        }
      }
    | undefined
  const t = data?.timings
  if (!t) return null
  const timings = {} as Record<PrayerName, string>
  for (const p of PRAYERS) {
    const v = t[p]
    if (typeof v !== 'string' || !/^\d{1,2}:\d{2}/.test(v)) return null
    timings[p] = v.slice(0, 5)
  }
  const hijri = data?.date?.hijri
  const hijriLabel =
    typeof hijri?.day === 'string' && typeof hijri?.month?.en === 'string' && typeof hijri?.year === 'string'
      ? `${hijri.day} ${hijri.month.en} ${hijri.year} AH`
      : ''
  return {
    dateISO: todayISODate(),
    city,
    timings,
    hijriLabel,
    gregorianLabel: typeof data?.date?.readable === 'string' ? data.date.readable : '',
    fetchedAt: new Date().toISOString(),
  }
}

export function namazUrl(city: string): string {
  return `https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(city)}&country=Pakistan&method=1`
}

/** Fetch today's times for a city. Returns null when offline / API down. */
export async function fetchNamazDay(city: string, fetchFn: typeof fetch = fetch): Promise<NamazDay | null> {
  try {
    const res = await fetchFn(namazUrl(city), { cache: 'no-cache' })
    if (!res.ok) return null
    return parseNamazDay(await res.json(), city)
  } catch {
    return null
  }
}

export function readNamazCache(): NamazDay | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const day = JSON.parse(raw) as NamazDay
    if (!day || typeof day.dateISO !== 'string' || !day.timings) return null
    return day
  } catch {
    return null
  }
}

export function writeNamazCache(day: NamazDay): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(day))
  } catch {
    // storage full/blocked — times still show for this session
  }
}

/** Is this cached day for today and the chosen city? */
export function namazCacheFresh(day: NamazDay | null, city: string, now = new Date()): boolean {
  return !!day && day.dateISO === todayISODate(now) && day.city.toLowerCase() === city.toLowerCase()
}

function prayerDate(dateISO: string, hhmm: string): Date {
  return new Date(`${dateISO}T${hhmm}:00`)
}

export interface NextPrayer {
  name: PrayerName
  /** "HH:MM" */
  time: string
  at: Date
  /** true when the next prayer is tomorrow's Fajr */
  tomorrow: boolean
}

/** The next prayer from now. After Isha, it is tomorrow's Fajr (same times). */
export function nextPrayer(day: NamazDay, now = new Date()): NextPrayer {
  for (const p of PRAYERS) {
    const at = prayerDate(day.dateISO, day.timings[p])
    if (at.getTime() > now.getTime()) return { name: p, time: day.timings[p], at, tomorrow: false }
  }
  const fajr = prayerDate(day.dateISO, day.timings.Fajr)
  fajr.setDate(fajr.getDate() + 1)
  return { name: 'Fajr', time: day.timings.Fajr, at: fajr, tomorrow: true }
}

/** Which prayer time falls in the current minute (for the azan reminder)? */
export function prayerDueNow(day: NamazDay, now = new Date()): PrayerName | null {
  if (day.dateISO !== todayISODate(now)) return null
  for (const p of PRAYERS) {
    if (p === 'Sunrise') continue // azan reminder is for the 5 prayers
    const at = prayerDate(day.dateISO, day.timings[p])
    const diff = now.getTime() - at.getTime()
    if (diff >= 0 && diff < 60_000) return p
  }
  return null
}

/** "2h 15m" / "45m 10s" / "30s" */
export function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${s}s`
  return `${s}s`
}
