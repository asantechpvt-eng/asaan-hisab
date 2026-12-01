import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { dayCardData } from '../lib/cards'
import { canvasToBlob, downloadBlob, drawDayCard, shareImage } from '../lib/cardImage'
import { formatPKR, todayISO } from '../lib/format'
import { Card, EmptyState, PrimaryButton, GhostButton } from '../components/ui'

/** Today's Expenses as a shareable picture (same pattern as Month Card). */
export function DayCardScreen() {
  const { data } = useStore()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const today = todayISO()
  const card = useMemo(() => dayCardData(data, today), [data, today])

  useEffect(() => {
    if (canvasRef.current) drawDayCard(canvasRef.current, card)
  }, [card])

  async function getBlob(): Promise<Blob | null> {
    if (!canvasRef.current) return null
    drawDayCard(canvasRef.current, card)
    return canvasToBlob(canvasRef.current)
  }

  async function onDownload() {
    setBusy(true)
    try {
      const blob = await getBlob()
      if (blob) {
        downloadBlob(blob, `asaan-hisab-today-${today}.png`)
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
        const result = await shareImage(blob, `asaan-hisab-today-${today}.png`, `Today's expenses — Asaan Hisab`)
        setMessage(result === 'shared' ? 'Shared.' : 'Picture saved — share it from your gallery.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <p className="px-0.5 text-[13px] leading-relaxed text-gray-500">Today’s expenses in one picture. Save it or share it.</p>

      <Card className="!p-3">
        <canvas ref={canvasRef} className="mx-auto block h-auto w-full max-w-[320px] rounded-[18px]" aria-label="Today's expenses picture" />
      </Card>

      <Card>
        {card.items.length === 0 ? (
          <EmptyState icon="receipt" title="No expenses today yet" body="Add an expense and it will show in this picture." />
        ) : (
          <div className="space-y-2 text-[13px]">
            {card.items.map((item, i) => (
              <div key={i} className="flex justify-between gap-3">
                <span className="min-w-0 truncate text-gray-600">{item.name}</span>
                <span className="shrink-0 font-bold text-[#222222]">{formatPKR(item.amount)}</span>
              </div>
            ))}
            <div className="flex justify-between border-t border-gray-100 pt-2">
              <span className="font-bold text-[#222222]">Total</span>
              <span className="font-extrabold text-[#130B59]">{formatPKR(card.total)}</span>
            </div>
          </div>
        )}
      </Card>

      {message ? <div className="rounded-2xl bg-[#e2f4ec] px-3.5 py-2.5 text-sm font-semibold text-[#14532d]">{message}</div> : null}

      <PrimaryButton onClick={() => void onShare()} disabled={busy}>Share Picture</PrimaryButton>
      <GhostButton onClick={() => void onDownload()}>Save Picture</GhostButton>
    </div>
  )
}
