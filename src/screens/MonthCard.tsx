import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { monthCardData } from '../lib/cards'
import { canvasToBlob, downloadBlob, drawMonthCard, shareImage } from '../lib/cardImage'
import { currentMonth, shiftMonth } from '../lib/features'
import { formatPKR } from '../lib/format'
import { Card, PrimaryButton, GhostButton } from '../components/ui'
import { Icon } from '../components/icons'

export function MonthCardScreen() {
  const { data } = useStore()
  const [ym, setYm] = useState(currentMonth())
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const card = useMemo(() => monthCardData(data, ym), [data, ym])

  useEffect(() => {
    if (canvasRef.current) drawMonthCard(canvasRef.current, card)
  }, [card])

  const isCurrent = ym === currentMonth()

  async function getBlob(): Promise<Blob | null> {
    if (!canvasRef.current) return null
    drawMonthCard(canvasRef.current, card)
    return canvasToBlob(canvasRef.current)
  }

  async function onDownload() {
    setBusy(true)
    try {
      const blob = await getBlob()
      if (blob) {
        downloadBlob(blob, `asaan-hisab-${ym}.png`)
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
        const result = await shareImage(blob, `asaan-hisab-${ym}.png`, `My ${card.monthName} — Asaan Hisab`)
        setMessage(result === 'shared' ? 'Shared.' : 'Picture saved — share it from your gallery.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <p className="px-0.5 text-[13px] leading-relaxed text-gray-500">
        A picture of your month — spent, saved and your Monthly Result. Save it or share it on WhatsApp status.
      </p>

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setYm(shiftMonth(ym, -1))}
          aria-label="Last month"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#e6ece9] bg-white text-[#130B59] card-shadow transition active:scale-95"
        >
          <Icon name="back" size={18} strokeWidth={2.2} />
        </button>
        <div className="min-w-0 text-center">
          <div className="truncate text-[15px] font-extrabold text-[#222222]">{card.monthName}</div>
          <div className="text-xs text-gray-400">{isCurrent ? 'This month so far' : 'Past month'}</div>
        </div>
        <button
          type="button"
          onClick={() => setYm(shiftMonth(ym, 1))}
          disabled={isCurrent}
          aria-label="Next month"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#e6ece9] bg-white text-[#130B59] card-shadow transition active:scale-95 disabled:opacity-40"
        >
          <Icon name="chevronRight" size={18} strokeWidth={2.2} />
        </button>
      </div>

      <Card className="!p-3">
        <canvas ref={canvasRef} className="mx-auto block h-auto w-full max-w-[320px] rounded-[18px]" aria-label={`Month card picture for ${card.monthName}`} />
      </Card>

      <Card>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
          <div className="flex min-w-0 justify-between gap-2"><span className="shrink-0 text-gray-500">Spent</span><span className="min-w-0 truncate font-bold text-[#222222]">{formatPKR(card.spent)}</span></div>
          <div className="flex min-w-0 justify-between gap-2"><span className="shrink-0 text-gray-500">{card.saved >= 0 ? 'Saved' : 'Over by'}</span><span className="min-w-0 truncate font-bold text-[#222222]">{formatPKR(Math.abs(card.saved))}</span></div>
          <div className="flex min-w-0 justify-between gap-2"><span className="shrink-0 text-gray-500">Monthly Result</span><span className="min-w-0 truncate font-bold text-[#222222]">{card.score != null ? `${card.score} (${card.grade})` : '—'}</span></div>
          <div className="flex min-w-0 justify-between gap-2"><span className="shrink-0 text-gray-500">Best streak</span><span className="min-w-0 truncate font-bold text-[#222222]">{card.streakBest} day{card.streakBest === 1 ? '' : 's'}</span></div>
        </div>
        {card.topCategoryName ? (
          <p className="mt-3 text-[13px] leading-relaxed text-gray-600">Most money went on <span className="font-bold text-[#222222]">{card.topCategoryName}</span> — {formatPKR(card.topCategoryAmount)}.</p>
        ) : (
          <p className="mt-3 text-[13px] text-gray-600">No spending this month yet.</p>
        )}
      </Card>

      {message ? <div className="rounded-2xl bg-[#e2f4ec] px-3.5 py-2.5 text-sm font-semibold text-[#14532d]">{message}</div> : null}

      <PrimaryButton onClick={() => void onShare()} disabled={busy}>Share Picture</PrimaryButton>
      <GhostButton onClick={() => void onDownload()}>Save Picture</GhostButton>
    </div>
  )
}
