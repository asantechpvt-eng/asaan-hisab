/**
 * Live Cricket — free live scores, no key, no cost.
 *
 * Source (verified live 1 Dec 2026, CORS open):
 *   https://site.web.api.espn.com/apis/v2/scoreboard/header?sport=cricket&region=us&lang=en&contentorigin=espn
 * This is ESPN's public scoreboard feed (the same data behind
 * ESPNcricinfo). The classic ESPNcricinfo RSS feed
 * (https://www.espncricinfo.com/rss/livescores.xml) has no CORS header,
 * so a browser app cannot read it — this JSON feed can.
 *
 * Scores are never invented: if the feed is down or empty, the screen
 * shows the last saved copy with its time, or a clean empty state.
 */

export type CricketStatus = 'live' | 'upcoming' | 'result'

export interface CricketTeam {
  name: string
  /** e.g. "356 & 307/5d" — empty when not started */
  score: string
}

export interface CricketMatch {
  id: string
  league: string
  name: string
  description: string
  status: CricketStatus
  /** short status line, e.g. "Live", "Match drawn", "Scheduled" */
  statusText: string
  teams: CricketTeam[]
  location: string
  /** ISO start time */
  dateISO: string
}

export interface CricketData {
  matches: CricketMatch[]
  /** ISO timestamp of when this copy was fetched */
  fetchedAt: string
}

export const CRICKET_URL =
  'https://site.web.api.espn.com/apis/v2/scoreboard/header?sport=cricket&region=us&lang=en&contentorigin=espn'

const CACHE_KEY = 'asaan-hisab-cricket'

function statusOf(raw: unknown): CricketStatus {
  if (raw === 'in') return 'live'
  if (raw === 'post') return 'result'
  return 'upcoming'
}

/** Read the ESPN scoreboard feed into clean matches. Bad rows are dropped. */
export function parseCricket(raw: unknown): CricketMatch[] {
  const sports = (raw as { sports?: unknown })?.sports
  if (!Array.isArray(sports)) return []
  const matches: CricketMatch[] = []
  for (const sport of sports) {
    const leagues = (sport as { leagues?: unknown })?.leagues
    if (!Array.isArray(leagues)) continue
    for (const league of leagues) {
      const lg = league as { name?: unknown; events?: unknown }
      const leagueName = typeof lg.name === 'string' ? lg.name : ''
      if (!Array.isArray(lg.events)) continue
      for (const ev of lg.events) {
        const e = ev as Record<string, unknown>
        const id = typeof e.id === 'string' ? e.id : ''
        const name = typeof e.name === 'string' ? e.name : ''
        if (!id || !name) continue
        const fullStatus = e.fullStatus as { longSummary?: unknown; summary?: unknown } | undefined
        const statusText =
          typeof fullStatus?.longSummary === 'string' && fullStatus.longSummary
            ? fullStatus.longSummary
            : typeof e.summary === 'string'
              ? e.summary
              : ''
        const teams: CricketTeam[] = []
        if (Array.isArray(e.competitors)) {
          for (const c of e.competitors) {
            const comp = c as { displayName?: unknown; name?: unknown; score?: unknown }
            const teamName =
              typeof comp.displayName === 'string' ? comp.displayName : typeof comp.name === 'string' ? comp.name : ''
            if (!teamName) continue
            teams.push({ name: teamName, score: typeof comp.score === 'string' ? comp.score : '' })
          }
        }
        matches.push({
          id,
          league: leagueName,
          name,
          description: typeof e.description === 'string' ? e.description : '',
          status: statusOf(e.status),
          statusText,
          teams,
          location: typeof e.location === 'string' ? e.location : '',
          dateISO: typeof e.date === 'string' ? e.date : '',
        })
      }
    }
  }
  const rank: Record<CricketStatus, number> = { live: 0, upcoming: 1, result: 2 }
  return matches.sort((a, b) => {
    if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status]
    return a.dateISO < b.dateISO ? -1 : a.dateISO > b.dateISO ? 1 : 0
  })
}

/** Fetch live scores. Returns null when offline / feed down. */
export async function fetchCricket(fetchFn: typeof fetch = fetch): Promise<CricketData | null> {
  try {
    const res = await fetchFn(CRICKET_URL, { cache: 'no-cache' })
    if (!res.ok) return null
    const matches = parseCricket(await res.json())
    const data: CricketData = { matches, fetchedAt: new Date().toISOString() }
    writeCricketCache(data)
    return data
  } catch {
    return null
  }
}

export function readCricketCache(): CricketData | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const data = JSON.parse(raw) as CricketData
    if (!data || !Array.isArray(data.matches) || typeof data.fetchedAt !== 'string') return null
    return data
  } catch {
    return null
  }
}

export function writeCricketCache(data: CricketData): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(data))
  } catch {
    // storage full/blocked — scores still show for this session
  }
}

/** One-line score for the Home card, e.g. "NZ 356 & 307/5d v IND 150/1". */
export function matchScoreLine(match: CricketMatch): string {
  if (match.teams.length >= 2) {
    const [a, b] = match.teams
    const left = a.score ? `${a.name} ${a.score}` : a.name
    const right = b.score ? `${b.name} ${b.score}` : b.name
    return `${left} v ${right}`
  }
  return match.name
}
