import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { monthVideoFrames } from '../lib/cards'
import { recordMonthVideo, shareVideo, videoSupported } from '../lib/monthVideo'
import { currentMonth, monthLabel, shiftMonth } from '../lib/features'
import { Card, GhostButton, PrimaryButton } from '../components/ui'
import { Icon } from '../components/icons'

/**
 * Month Video — a short video of the month, made on the phone.
 * When the browser cannot record video, we say so honestly and
 * point to the Month Card picture.
 */
export function MonthVideoScreen({ onOpenMonthCard }: { onOpenMonthCard: () => void }) {
  const { data } = useStore()
  const [ym, setYm] = useState(currentMonth())
  const [busy, setBusy] = useState(false)
  const [videoUrl, setVideoUrl] = useState<string | null>(null)
  const [videoBlob, setVideoBlob] = useState<Blob | null>(null)
  const [message, setMessage] = useState('')
  const supported = videoSupported()
  const frames = useMemo(() => monthVideoFrames(data, ym), [data, ym])
  const isCurrent = ym === currentMonth()

  async function makeVideo() {
    setBusy(true)
    setMessage('Making your video… this takes a few seconds.')
    try {
      const blob = await recordMonthVideo(frames)
      if (videoUrl) URL.revokeObjectURL(videoUrl)
      setVideoBlob(blob)
      setVideoUrl(URL.createObjectURL(blob))
      setMessage('Your video is ready. Watch it, then save or share it.')
    } catch {
      setMessage('Video could not be made on this browser. You can still make a Month Card picture.')
    } finally {
      setBusy(false)
    }
  }

  async function onShare() {
    if (!videoBlob) return
    const ext = videoBlob.type.includes('mp4') ? 'mp4' : 'webm'
    const result = await shareVideo(videoBlob, `asaan-hisab-${ym}.${ext}`, `My ${monthLabel(ym)} — Asaan Hisab`)
    setMessage(result === 'shared' ? 'Shared.' : 'Video saved — share it from your gallery.')
  }

  return (
    <div className="space-y-5">
      <p className="px-0.5 text-[13px] leading-relaxed text-gray-500">A short video of your month — income, spending and your result. Made on your phone.</p>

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
          <div className="truncate text-[15px] font-extrabold text-[#222222]">{monthLabel(ym)}</div>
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

      {!supported ? (
        <Card>
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-amber-100 text-amber-700">
              <Icon name="info" size={21} />
            </span>
            <div className="min-w-0">
              <div className="text-[15px] font-extrabold text-[#222222]">Video is not supported here</div>
              <p className="mt-0.5 text-[13px] leading-relaxed text-gray-600">This browser cannot make videos. You can still make a Month Card picture of the same month.</p>
            </div>
          </div>
          <div className="mt-4">
            <PrimaryButton onClick={onOpenMonthCard}>Make Month Card Instead</PrimaryButton>
          </div>
        </Card>
      ) : (
        <>
          {videoUrl ? (
            <Card className="!p-3">
              <video src={videoUrl} controls className="mx-auto block w-full max-w-[320px] rounded-[18px]" aria-label="Your month video" />
            </Card>
          ) : (
            <Card>
              <div className="text-[15px] font-extrabold text-[#222222]">What will be in the video</div>
              <div className="mt-3 space-y-2.5">
                {frames.map((f, i) => (
                  <div key={i} className="min-w-0 rounded-2xl bg-[#f8faf9] px-3.5 py-2.5">
                    <div className="truncate text-[13px] font-bold text-[#222222]">{f.title}</div>
                    {f.lines.filter(Boolean).map((line, j) => (
                      <div key={j} className="truncate text-xs text-gray-500">{line}</div>
                    ))}
                  </div>
                ))}
              </div>
            </Card>
          )}

          {message ? <div className="rounded-2xl bg-[#e2f4ec] px-3.5 py-2.5 text-sm font-semibold text-[#14532d]">{message}</div> : null}

          {!videoBlob ? (
            <PrimaryButton onClick={() => void makeVideo()} disabled={busy}>{busy ? 'Making…' : 'Make Video'}</PrimaryButton>
          ) : (
            <>
              <PrimaryButton onClick={() => void onShare()}>Share Video</PrimaryButton>
              <GhostButton onClick={() => void makeVideo()}>Make Again</GhostButton>
            </>
          )}
        </>
      )}
    </div>
  )
}
