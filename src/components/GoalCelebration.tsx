import { useEffect, useMemo, useRef, useState } from 'react'
import type { Goal } from '../lib/types'
import { useStore } from '../lib/store'
import { goalCardData, markGoalCelebrated } from '../lib/cards'
import { canvasToBlob, downloadBlob, drawGoalCard, shareImage } from '../lib/cardImage'
import { formatPKR } from '../lib/format'
import { GhostButton, Modal, PrimaryButton } from './ui'
import { Icon } from './icons'

const CONFETTI_COLORS = ['#007D51', '#130B59', '#e11d48', '#d97706', '#2563eb', '#db2777', '#0891b2']

function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 42 }, (_, i) => ({
        id: i,
        left: Math.random() * 100,
        delay: Math.random() * 1.2,
        duration: 2.4 + Math.random() * 1.8,
        size: 7 + Math.random() * 7,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        round: Math.random() > 0.5,
      })),
    [],
  )
  return (
    <div className="confetti-wrap" aria-hidden="true">
      {pieces.map((p) => (
        <span
          key={p.id}
          className="confetti-piece"
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.round ? p.size : p.size * 0.45,
            backgroundColor: p.color,
            borderRadius: p.round ? '50%' : 2,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
          }}
        />
      ))}
    </div>
  )
}

/**
 * "Goal Done!" celebration — shown once when a savings goal reaches
 * 100%. Closing it marks the goal as celebrated so it never pops up
 * again. The picture can be saved or shared.
 */
export function GoalCelebration({ goal, onClose }: { goal: Goal; onClose: () => void }) {
  const { data, update } = useStore()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const card = useMemo(() => goalCardData(data, goal), [data, goal])

  useEffect(() => {
    if (canvasRef.current) drawGoalCard(canvasRef.current, card)
  }, [card])

  async function close() {
    await update(markGoalCelebrated(data, goal.id))
    onClose()
  }

  async function getBlob(): Promise<Blob | null> {
    if (!canvasRef.current) return null
    drawGoalCard(canvasRef.current, card)
    return canvasToBlob(canvasRef.current)
  }

  async function onDownload() {
    setBusy(true)
    try {
      const blob = await getBlob()
      if (blob) {
        downloadBlob(blob, 'asaan-hisab-goal-done.png')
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
        const result = await shareImage(blob, 'asaan-hisab-goal-done.png', `Goal done: ${goal.name}`)
        setMessage(result === 'shared' ? 'Shared.' : 'Picture saved — share it from your gallery.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Goal Done!" onClose={() => void close()}>
      <div className="relative space-y-4">
        <Confetti />
        <div className="flex flex-col items-center pt-1 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#007D51] text-white shadow-[0_10px_24px_rgba(0,125,81,0.4)]">
            <Icon name="trophy" size={30} strokeWidth={2} />
          </span>
          <div className="mt-3 text-xl font-extrabold text-[#222222]">Well done!</div>
          <p className="mt-1 text-sm text-gray-600">
            You saved <span className="font-extrabold text-[#007D51]">{formatPKR(card.saved)}</span> for “{goal.name}”. Goal complete!
          </p>
        </div>
        <canvas ref={canvasRef} className="mx-auto block h-auto w-full max-w-[280px] rounded-[18px] border border-[#e6ece9]" aria-label={`Goal done picture for ${goal.name}`} />
        {message ? <div className="rounded-2xl bg-[#e2f4ec] px-3.5 py-2.5 text-sm font-semibold text-[#14532d]">{message}</div> : null}
        <PrimaryButton onClick={() => void onShare()} disabled={busy}>Share Picture</PrimaryButton>
        <GhostButton onClick={() => void onDownload()}>Save Picture</GhostButton>
        <GhostButton onClick={() => void close()}>Close</GhostButton>
      </div>
    </Modal>
  )
}
