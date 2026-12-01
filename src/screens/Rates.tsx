import { useCallback, useEffect, useState } from 'react'
import { fetchRates, formatRateRs, readRatesCache, updatedLabel, type RatesData } from '../lib/rates'
import { formatDateLabel } from '../lib/format'
import { Card, EmptyState, HeroCard, IconTile } from '../components/ui'
import { Icon, type IconName } from '../components/icons'

/**
 * Today's Rates — Dollar, Gold (1 tola) and Petrol, from free sources.
 * Last good values stay on the phone for offline use, always with their
 * update time. Free for everyone.
 */
export function RatesScreen() {
  const [rates, setRates] = useState<RatesData | null>(() => readRatesCache())
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    const before = readRatesCache()?.fetchedAt
    const next = await fetchRates()
    setLoading(false)
    setRates(next)
    setFailed(next.fetchedAt === before)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const hasAny = !!rates && (rates.usdPkr || rates.goldTolaPkr || rates.petrolPkr)

  return (
    <div className="space-y-4">
      <HeroCard>
        <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">
          <Icon name="trend" size={14} />
          Today’s Rates
        </div>
        <div className="mt-2 text-[13px] font-semibold text-white/75">Dollar · Gold · Petrol</div>
        <div className="mt-0.5 text-[26px] font-extrabold leading-tight tracking-tight">
          {rates?.usdPkr ? `Dollar ${formatRateRs(rates.usdPkr, 2)}` : 'Rates will show here'}
        </div>
        <div className="mt-1.5 text-xs font-medium text-white/75">
          {rates ? updatedLabel(rates.fetchedAt) : 'Connect to the internet once to load rates.'}
        </div>
      </HeroCard>

      {hasAny && rates ? (
        <div className="space-y-3">
          <RateRow
            icon="cash"
            color="#007D51"
            title="Dollar (USD)"
            sub="1 dollar in rupees"
            value={rates.usdPkr ? formatRateRs(rates.usdPkr, 2) : '—'}
            note={updatedLabel(rates.usdUpdatedAt ?? rates.fetchedAt)}
          />
          <RateRow
            icon="spark"
            color="#d97706"
            title="Gold (1 tola)"
            sub="From world gold price and dollar rate"
            value={rates.goldTolaPkr ? formatRateRs(rates.goldTolaPkr) : '—'}
            note={updatedLabel(rates.goldUpdatedAt ?? rates.fetchedAt)}
          />
          <RateRow
            icon="fuel"
            color="#130B59"
            title="Petrol (1 litre)"
            sub={rates.dieselPkr ? `Diesel ${formatRateRs(rates.dieselPkr, 2)}` : 'OGRA notified price'}
            value={rates.petrolPkr ? formatRateRs(rates.petrolPkr, 2) : '—'}
            note={rates.fuelEffectiveDate ? `Price from ${formatDateLabel(rates.fuelEffectiveDate)}` : updatedLabel(rates.fetchedAt)}
          />
        </div>
      ) : !loading ? (
        <Card>
          <EmptyState
            icon="trend"
            title="No rates yet"
            body="Connect to the internet once — today’s dollar, gold and petrol rates will be saved on this phone."
          />
        </Card>
      ) : null}

      {hasAny && failed ? (
        <p className="px-1 text-center text-xs font-medium text-gray-400">
          Showing saved rates. Connect to the internet to update.
        </p>
      ) : null}

      <button
        type="button"
        onClick={() => void load()}
        disabled={loading}
        className="w-full rounded-full bg-[#007D51] px-4 py-3.5 text-sm font-extrabold text-white shadow-[0_10px_28px_rgba(0,125,81,0.35)] transition active:scale-[0.98] disabled:opacity-60"
      >
        {loading ? 'Updating…' : 'Update Rates'}
      </button>

      <p className="px-1 text-center text-[11px] leading-relaxed text-gray-400">
        Dollar: ExchangeRate-API · Gold: world spot price · Petrol: OGRA notified price via oilprices.pk
      </p>
    </div>
  )
}

function RateRow({
  icon,
  color,
  title,
  sub,
  value,
  note,
}: {
  icon: IconName
  color: string
  title: string
  sub: string
  value: string
  note: string
}) {
  return (
    <Card className="!p-4">
      <div className="flex items-center gap-3.5">
        <IconTile icon={icon} color={color} size={46} iconSize={21} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-extrabold text-[#222222]">{title}</div>
          <div className="mt-0.5 truncate text-[12px] font-medium text-gray-500">{sub}</div>
          {note ? <div className="mt-0.5 text-[11px] font-medium text-gray-400">{note}</div> : null}
        </div>
        <div className="shrink-0 text-right text-[17px] font-extrabold tracking-tight text-[#222222]">{value}</div>
      </div>
    </Card>
  )
}
