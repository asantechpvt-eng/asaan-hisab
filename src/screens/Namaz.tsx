import { useCallback, useEffect, useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import {
  DEFAULT_CITY,
  PRAYERS,
  PK_CITIES,
  fetchNamazDay,
  formatCountdown,
  formatTime12,
  namazCacheFresh,
  nextPrayer,
  readNamazCache,
  writeNamazCache,
  type NamazDay,
} from '../lib/namaz'
import { todayISO } from '../lib/format'
import { Card, EmptyState, HeroCard, IconTile, Pill, inputCls } from '../components/ui'
import { Icon } from '../components/icons'

/**
 * Namaz Times — today's prayer times for your city (free Aladhan source),
 * next prayer with a live countdown, and an azan reminder that works
 * while the app is open. Free for everyone.
 */
export function NamazScreen() {
  const { data, update } = useStore()
  const city = data.namazCity || DEFAULT_CITY
  const reminderOn = data.azanReminder !== false
  const [day, setDay] = useState<NamazDay | null>(() => readNamazCache())
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [now, setNow] = useState(() => new Date())
  const [customCity, setCustomCity] = useState('')

  const load = useCallback(async (forCity: string) => {
    setLoading(true)
    const fetched = await fetchNamazDay(forCity)
    setLoading(false)
    if (fetched) {
      writeNamazCache(fetched)
      setDay(fetched)
      setFailed(false)
    } else {
      setFailed(true)
    }
  }, [])

  useEffect(() => {
    const cached = readNamazCache()
    if (namazCacheFresh(cached, city)) {
      setDay(cached)
    } else {
      void load(city)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city])

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(t)
  }, [])

  const next = useMemo(() => (day ? nextPrayer(day, now) : null), [day, now])
  const stale = !!day && day.dateISO !== todayISO()
  const wrongCity = !!day && day.city.toLowerCase() !== city.toLowerCase()

  async function pickCity(nextCity: string) {
    const clean = nextCity.trim()
    if (!clean) return
    await update({ ...data, namazCity: clean })
    setCustomCity('')
  }

  async function toggleReminder() {
    const turningOn = !reminderOn
    await update({ ...data, azanReminder: turningOn })
    if (turningOn) {
      try {
        if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
          void Notification.requestPermission()
        }
      } catch {
        // notifications are best-effort
      }
    }
  }

  return (
    <div className="space-y-4">
      <HeroCard>
        <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">
          <Icon name="moon" size={14} />
          Namaz Times · {city}
        </div>
        {day && next ? (
          <>
            <div className="mt-2 text-[13px] font-semibold text-white/75">
              Next: {next.name}
              {next.tomorrow ? ' (tomorrow)' : ''}
            </div>
            <div className="mt-0.5 text-[34px] font-extrabold leading-none tracking-tight">{formatTime12(next.time)}</div>
            <div className="mt-2 text-[13px] font-semibold text-white/85">
              Starts in {formatCountdown(next.at.getTime() - now.getTime())}
            </div>
            {day.hijriLabel ? <div className="mt-1 text-xs font-medium text-white/70">{day.hijriLabel}</div> : null}
          </>
        ) : (
          <div className="mt-2 text-[15px] font-semibold text-white/85">
            {loading ? 'Getting today’s times…' : 'Times will show here when internet is on.'}
          </div>
        )}
      </HeroCard>

      {day ? (
        <Card className="!p-1.5">
          <div className="divide-y divide-[#f0f4f1]">
            {PRAYERS.map((p) => {
              const isNext = next?.name === p && !next.tomorrow
              return (
                <div key={p} className={`flex min-h-[52px] items-center gap-3 px-3 py-2 ${isNext ? 'rounded-2xl bg-[#e2f4ec]' : ''}`}>
                  <IconTile icon={p === 'Sunrise' ? 'spark' : 'moon'} color={isNext ? '#007D51' : '#130B59'} size={36} iconSize={17} />
                  <span className={`min-w-0 flex-1 truncate text-[15px] ${isNext ? 'font-extrabold text-[#14532d]' : 'font-bold text-[#222222]'}`}>{p}</span>
                  {isNext ? <Pill tone="green">Next</Pill> : null}
                  <span className={`text-[15px] font-extrabold ${isNext ? 'text-[#14532d]' : 'text-[#222222]'}`}>{formatTime12(day.timings[p])}</span>
                </div>
              )
            })}
          </div>
        </Card>
      ) : !loading ? (
        <Card>
          <EmptyState
            icon="moon"
            title="No times yet"
            body="Connect to the internet once — today’s namaz times will be saved on this phone."
          />
        </Card>
      ) : null}

      {day && (stale || wrongCity || failed) ? (
        <p className="px-1 text-center text-xs font-medium text-gray-400">
          {wrongCity
            ? `Showing saved times for ${day.city}. Connect to the internet to load ${city}.`
            : stale
              ? 'Showing saved times from an earlier day. Connect to the internet to update.'
              : 'Showing saved times. Connect to the internet to update.'}
        </p>
      ) : null}

      <Card>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[15px] font-extrabold text-[#222222]">Azan reminder</div>
            <p className="mt-0.5 text-[13px] leading-relaxed text-gray-500">
              Reminds you at prayer time while the app is open.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void toggleReminder()}
            aria-label="Azan reminder on or off"
            className={`relative h-9 w-[56px] shrink-0 rounded-full transition ${reminderOn ? 'bg-[#007D51]' : 'bg-gray-200'}`}
          >
            <span className={`absolute top-1 h-7 w-7 rounded-full bg-white shadow transition-all ${reminderOn ? 'left-[25px]' : 'left-1'}`} />
          </button>
        </div>
        <div className="mt-4 border-t border-[#e6ece9] pt-4">
          <div className="text-[13px] font-bold text-[#222222]">Your city</div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {PK_CITIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => void pickCity(c)}
                className={`flex min-h-[40px] items-center rounded-full px-3.5 py-2 text-[13px] font-bold transition active:scale-95 ${
                  c.toLowerCase() === city.toLowerCase() ? 'bg-[#007D51] text-white' : 'bg-[#eef3f0] text-[#130B59]'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <input
              className={`${inputCls} min-w-0 flex-1`}
              value={customCity}
              onChange={(e) => setCustomCity(e.target.value)}
              placeholder="Another city name"
            />
            <button
              type="button"
              onClick={() => void pickCity(customCity)}
              className="shrink-0 rounded-full bg-[#130B59] px-4 py-2.5 text-sm font-extrabold text-white transition active:scale-95"
            >
              Set
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void load(city)}
          disabled={loading}
          className="mt-4 w-full rounded-full bg-[#eef3f0] px-4 py-3 text-sm font-extrabold text-[#130B59] transition active:scale-[0.98] disabled:opacity-60"
        >
          {loading ? 'Updating…' : 'Update Times'}
        </button>
        {day ? (
          <p className="mt-3 text-center text-[11px] font-medium text-gray-400">
            Times by Aladhan (Karachi method) · Saved {new Date(day.fetchedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
          </p>
        ) : null}
      </Card>
    </div>
  )
}
