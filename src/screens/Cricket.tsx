import { useCallback, useEffect, useState } from 'react'
import { fetchCricket, readCricketCache, type CricketData, type CricketMatch } from '../lib/cricket'
import { Card, EmptyState, HeroCard, Pill } from '../components/ui'
import { Icon } from '../components/icons'

/**
 * Live Cricket — live scores from ESPN's free scoreboard feed.
 * Live matches first, auto-refresh every minute while this screen is
 * open. Scores are never invented. Free for everyone.
 */
export function CricketScreen() {
  const [data, setData] = useState<CricketData | null>(() => readCricketCache())
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    const next = await fetchCricket()
    setLoading(false)
    if (next) {
      setData(next)
      setFailed(false)
    } else {
      setFailed(true)
    }
  }, [])

  useEffect(() => {
    void load()
    const t = window.setInterval(() => void load(), 60_000)
    return () => window.clearInterval(t)
  }, [load])

  const live = data?.matches.filter((m) => m.status === 'live') ?? []
  const upcoming = data?.matches.filter((m) => m.status === 'upcoming') ?? []
  const results = data?.matches.filter((m) => m.status === 'result') ?? []
  const updatedTime = data
    ? new Date(data.fetchedAt).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' })
    : ''

  return (
    <div className="space-y-4">
      <HeroCard>
        <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">
          <Icon name="ball" size={14} />
          Live Cricket
        </div>
        <div className="mt-2 text-[26px] font-extrabold leading-tight tracking-tight">
          {live.length > 0 ? `${live.length} live match${live.length === 1 ? '' : 'es'}` : 'No live match right now'}
        </div>
        <div className="mt-1.5 text-xs font-medium text-white/75">
          {data ? `Updated ${updatedTime} · refreshes every minute` : 'Connect to the internet to load scores.'}
        </div>
      </HeroCard>

      {failed && data ? (
        <p className="px-1 text-center text-xs font-medium text-gray-400">
          Showing saved scores. Connect to the internet to update.
        </p>
      ) : null}

      {data && data.matches.length === 0 && !loading ? (
        <Card><EmptyState icon="ball" title="No live match right now" body="When a match starts, its score will show here." /></Card>
      ) : null}

      {live.length > 0 ? (
        <MatchGroup title="Live now" matches={live} />
      ) : null}
      {upcoming.length > 0 ? <MatchGroup title="Coming up" matches={upcoming} /> : null}
      {results.length > 0 ? <MatchGroup title="Results" matches={results} /> : null}

      {!data && !loading ? (
        <Card>
          <EmptyState
            icon="ball"
            title="No scores yet"
            body="Connect to the internet once — live cricket scores will show here."
          />
        </Card>
      ) : null}

      <button
        type="button"
        onClick={() => void load()}
        disabled={loading}
        className="w-full rounded-full bg-[#007D51] px-4 py-3.5 text-sm font-extrabold text-white shadow-[0_10px_28px_rgba(0,125,81,0.35)] transition active:scale-[0.98] disabled:opacity-60"
      >
        {loading ? 'Updating…' : 'Update Scores'}
      </button>

      <p className="px-1 text-center text-[11px] font-medium text-gray-400">Scores by ESPNcricinfo</p>
    </div>
  )
}

function MatchGroup({ title, matches }: { title: string; matches: CricketMatch[] }) {
  return (
    <div>
      <p className="px-1 text-[12px] font-extrabold uppercase tracking-[0.08em] text-gray-400">{title}</p>
      <div className="mt-2 space-y-3">
        {matches.map((m) => (
          <MatchCard key={m.id} match={m} />
        ))}
      </div>
    </div>
  )
}

function MatchCard({ match }: { match: CricketMatch }) {
  const when = match.dateISO
    ? new Date(match.dateISO).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
    : ''
  return (
    <Card className="!p-4">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-[11px] font-bold uppercase tracking-wide text-gray-400">{match.league}</span>
        {match.status === 'live' ? (
          <Pill tone="red">Live</Pill>
        ) : match.status === 'result' ? (
          <Pill tone="neutral">Result</Pill>
        ) : (
          <Pill tone="navy">{when || 'Coming up'}</Pill>
        )}
      </div>
      <div className="mt-2.5 space-y-1.5">
        {match.teams.length >= 2 ? (
          match.teams.map((t) => (
            <div key={t.name} className="flex items-baseline gap-3">
              <span className="min-w-0 flex-1 truncate text-[15px] font-bold text-[#222222]">{t.name}</span>
              <span className="shrink-0 text-[15px] font-extrabold text-[#222222]">{t.score || '—'}</span>
            </div>
          ))
        ) : (
          <div className="truncate text-[15px] font-bold text-[#222222]">{match.name}</div>
        )}
      </div>
      {match.statusText ? (
        <p className={`mt-2 text-[13px] font-semibold ${match.status === 'live' ? 'text-[#007D51]' : 'text-gray-500'}`}>{match.statusText}</p>
      ) : null}
      {match.description ? <p className="mt-1 truncate text-[12px] font-medium text-gray-400">{match.description}</p> : null}
    </Card>
  )
}
