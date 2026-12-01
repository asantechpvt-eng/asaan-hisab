import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { yearCardData } from '../lib/cards'
import { canvasToBlob, downloadBlob, drawYearCard, shareImage } from '../lib/cardImage'
import { formatPKR } from '../lib/format'
import { Card, PrimaryButton, GhostButton } from '../components/ui'
import { Icon } from '../components/icons'

/** Year Card — the whole year in one picture. Works any time (year so far). */
export function YearCardScreen() {
  const { data } = useStore()
  const currentYear = new Date().getFullYear()
  const [year, setYear] = useState(currentYear)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const card = useMemo(() => yearCardData(data, year), [data, year])

  useEffect(() => {
    if (canvasRef.current) drawYearCard(canvasRef.current, card)
  }, [card])

  async function getBlob(): Promise<Blob | null> {
    if (!canvasRef.current) return null
    drawYearCard(canvasRef.current, card)
    return canvasToBlob(canvasRef.current)
  }

  async function onDownload() {
    setBusy(true)
    try {
      const blob = await getBlob()
      if (blob) {
        downloadBlob(blob, `asaan-hisab-year-${year}.png`)
        setMessage('Picture saved. You can put it on your WhatsApp status.')
      }
    } finally {
      setBusy(false)
    }
  }

  async function onShare() {
    setBusy(true)
    try {
      const blob = await getBlob()
      if (blob) {
        const result = await shareImage(blob, `asaan-hisab-year-${year}.png`, `My year ${year} — Asaan Hisab`)
        setMessage(result === 'shared' ? 'Shared.' : 'Picture saved — share it from your gallery.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <p className="px-0.5 text-[13px] leading-relaxed text-gray-500">Your whole year in one picture — income, spent, saved, star days and medals.</p>

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setYear(year - 1)}
          aria-label="Last year"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#e6ece9] bg-white text-[#130B59] card-shadow transition active:scale-95"
        >
          <Icon name="back" size={18} strokeWidth={2.2} />
        </button>
        <div className="min-w-0 text-center">
          <div className="truncate text-[15px] font-extrabold text-[#222222]">{year}</div>
          <div className="text-xs text-gray-400">{year === currentYear ? 'This year so far' : 'Past year'}</div>
        </div>
        <button
          type="button"
          onClick={() => setYear(year + 1)}
          disabled={year >= currentYear}
          aria-label="Next year"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#e6ece9] bg-white text-[#130B59] card-shadow transition active:scale-95 disabled:opacity-40"
        >
          <Icon name="chevronRight" size={18} strokeWidth={2.2} />
        </button>
      </div>

      <Card className="!p-3">
        <canvas ref={canvasRef} className="mx-auto block h-auto w-full max-w-[320px] rounded-[18px]" aria-label={`Year card picture for ${year}`} />
      </Card>

      <Card>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
          <div className="flex min-w-0 justify-between gap-2"><span className="shrink-0 text-gray-500">Income</span><span className="min-w-0 truncate font-bold text-[#222222]">{formatPKR(card.income)}</span></div>
          <div className="flex min-w-0 justify-between gap-2"><span className="shrink-0 text-gray-500">Spent</span><span className="min-w-0 truncate font-bold text-[#222222]">{formatPKR(card.spent)}</span></div>
          <div className="flex min-w-0 justify-between gap-2"><span className="shrink-0 text-gray-500">{card.saved >= 0 ? 'Saved' : 'Over by'}</span><span className="min-w-0 truncate font-bold text-[#222222]">{formatPKR(Math.abs(card.saved))}</span></div>
          <div className="flex min-w-0 justify-between gap-2"><span className="shrink-0 text-gray-500">Star days</span><span className="min-w-0 truncate font-bold text-[#222222]">{card.stars}</span></div>
          <div className="flex min-w-0 justify-between gap-2"><span className="shrink-0 text-gray-500">Medals</span><span className="min-w-0 truncate font-bold text-[#222222]">{card.medals}</span></div>
          <div className="flex min-w-0 justify-between gap-2"><span className="shrink-0 text-gray-500">Top spending</span><span className="min-w-0 truncate font-bold text-[#222222]">{card.topCategoryName ?? '—'}</span></div>
        </div>
        {card.bestMonthName && card.bestMonthSaved > 0 ? (
          <p className="mt-3 text-[13px] leading-relaxed text-gray-600">Best saving month: <span className="font-bold text-[#222222]">{card.bestMonthName}</span> — saved {formatPKR(card.bestMonthSaved)}.</p>
        ) : null}
      </Card>

      {message ? <div className="rounded-2xl bg-[#e2f4ec] px-3.5 py-2.5 text-sm font-semibold text-[#14532d]">{message}</div> : null}

      <PrimaryButton onClick={() => void onShare()} disabled={busy}>Share Picture</PrimaryButton>
      <GhostButton onClick={() => void onDownload()}>Save Picture</GhostButton>
    </div>
  )
}
