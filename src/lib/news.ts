import type { NewsItem } from './types'

/**
 * AsanAI News — short news lines from AsanAI, shown in the app.
 *
 * How news goes out (owner-controlled, no server of ours):
 * - The news list lives in `public/news.json` in this repo. It is
 *   published with the app website (GitHub Pages). The owner tells us
 *   the news, we edit news.json and push — users get it next time
 *   they open the app with internet.
 * - The app fetches news.json on open (a plain GET of a public file —
 *   no user data is sent), saves a copy on the phone, and shows the
 *   saved copy when offline.
 * - When a NEW approved item appears, the app shows a "New" badge and
 *   (if notifications are on) one alert when the app opens. There is
 *   no background push — alerts appear when the app opens.
 *
 * OWNER RULE: news must NEVER go out without the owner's permission.
 * Do not set approved:true without owner's permission.
 * The app shows ONLY items with approved: true.
 */

/** The app website where news.json is published. */
export const NEWS_SITE_URL = 'https://asantechpvt-eng.github.io/asaan-hisab/'

/**
 * Built-in fallback list, used only when nothing was ever fetched.
 * All items ship unapproved, so nothing shows by default.
 */
export const DEFAULT_NEWS: NewsItem[] = [
  {
    id: 'news-2026-12-01-hisab',
    text: 'Asaan Hisab is here — track your daily money on your phone.',
    date: '2026-12-01',
    approved: false,
  },
  {
    id: 'news-2026-12-01-pos',
    text: 'AsanAI POS is ready for shops — billing, stock and reports.',
    date: '2026-12-01',
    approved: false,
  },
]

/** Where to fetch news from: the app's own site first, then the public site. */
export function newsUrls(): string[] {
  const urls: string[] = []
  try {
    const base = import.meta.env.BASE_URL || '/'
    urls.push(`${base}news.json`)
  } catch {
    // import.meta not available (tests) — the public URL below still works
  }
  urls.push(`${NEWS_SITE_URL}news.json`)
  return [...new Set(urls)]
}

/** Read a fetched news.json (any shape) into clean items. Bad rows are dropped. */
export function parseNewsFeed(raw: unknown): NewsItem[] {
  const list = Array.isArray(raw) ? raw : (raw as { items?: unknown })?.items
  if (!Array.isArray(list)) return []
  const items: NewsItem[] = []
  for (const row of list) {
    const r = row as Partial<NewsItem>
    if (!r || typeof r.id !== 'string' || typeof r.text !== 'string' || typeof r.date !== 'string') continue
    items.push({ id: r.id, text: r.text, date: r.date, approved: r.approved === true })
  }
  return items
}

/** Only owner-approved news, newest first. */
export function approvedNews(items: NewsItem[]): NewsItem[] {
  return items.filter((n) => n.approved).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
}

/** Approved items the user has not seen yet (for the "New" badge + alert). */
export function unseenNews(items: NewsItem[], seenIds: string[] | undefined): NewsItem[] {
  const seen = new Set(seenIds ?? [])
  return approvedNews(items).filter((n) => !seen.has(n.id))
}

/**
 * Fetch the news list. Tries each address in order; returns null when
 * nothing could be fetched (offline) so the caller keeps its saved copy.
 */
export async function fetchNews(fetchFn: typeof fetch = fetch): Promise<NewsItem[] | null> {
  for (const url of newsUrls()) {
    try {
      const res = await fetchFn(url, { cache: 'no-cache' })
      if (!res.ok) continue
      const items = parseNewsFeed(await res.json())
      return items
    } catch {
      // try the next address
    }
  }
  return null
}
