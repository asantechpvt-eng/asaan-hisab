import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { weekCardData } from '../lib/cards'
import { canvasToBlob, downloadBlob, drawWeekCard, shareImage } from '../lib/cardImage'
import { formatPKR, todayISO } from '../lib/format'
import { Card, GhostButton, PrimaryButton } from '../components/ui'

/** Week Card — the last 7 days in one shareable picture. */
export function WeekCardScreen() {
  const { data } = useStore()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const today = todayISO()
  const card = useMemo(() => weekCardData(data), [data])

  useEffect(() => {
    if (canvasRef.current) drawWeekCard(canvasRef.current, card)
  }, [card])

  async function getBlob(): Promise<Blob | null> {
    if (!canvasRef.current) return null
    drawWeekCard(canvasRef.current, card)
    return canvasToBlob(canvasRef.current)
  }

  async function onDownload() {
    setBusy(true)
    try {
      const blob = await getBlob()
      if (blob) {
        downloadBlob(blob, `asaan-hisab-week-${today}.png`)
        setMessage('Picture saved.')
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
        const result = await shareImage(blob, `asaan-hisab-week-${today}.png`, 'My week — Asaan Hisab')
        setMessage(result === 'shared' ? 'Shared.' : 'Picture saved — share it from your gallery.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <p className="px-0.5 text-[13px] leading-relaxed text-gray-500">Your last 7 days in one picture. Save it or share it.</p>

      <Card className="!p-3">
        <canvas ref={canvasRef} className="mx-auto block h-auto w-full max-w-[320px] rounded-[18px]" aria-label="Week picture" />
      </Card>

      <Card>
        <div className="space-y-2 text-[13px]">
          <div className="flex justify-between gap-3"><span className="shrink-0 text-gray-600">Week</span><span className="min-w-0 truncate text-right font-bold text-[#222222]">{card.rangeLabel}</span></div>
          <div className="flex justify-between gap-3"><span className="shrink-0 text-gray-600">Spent this week</span><span className="min-w-0 truncate font-extrabold text-[#130B59]">{formatPKR(card.total)}</span></div>
          {card.topCategoryName ? <div className="flex justify-between gap-3"><span className="shrink-0 text-gray-600">Most on</span><span className="min-w-0 truncate text-right font-bold text-[#222222]">{card.topCategoryName} ({formatPKR(card.topCategoryAmount)})</span></div> : null}
          {card.biggestName ? <div className="flex justify-between gap-3"><span className="shrink-0 text-gray-600">Biggest purchase</span><span className="min-w-0 truncate text-right font-bold text-[#222222]">{card.biggestName} ({formatPKR(card.biggestAmount)})</span></div> : null}
          {card.total === 0 ? <p className="text-[13px] text-gray-600">No expenses in the last 7 days yet.</p> : null}
        </div>
      </Card>

      {message ? <div className="rounded-2xl bg-[#e2f4ec] px-3.5 py-2.5 text-sm font-semibold text-[#14532d]">{message}</div> : null}

      <PrimaryButton onClick={() => void onShare()} disabled={busy}>Share Picture</PrimaryButton>
      <GhostButton onClick={() => void onDownload()}>Save Picture</GhostButton>
    </div>
  )
}
