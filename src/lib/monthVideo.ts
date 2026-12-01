import type { VideoFrame } from './cards'

/**
 * Month Video — a short video of the month, made on the phone.
 * Scenes (frames) are drawn on a canvas one after another and
 * recorded with MediaRecorder into a WebM file (~3 seconds per
 * scene). Free, no server, no library.
 *
 * Honest limit: some browsers cannot record video (no
 * MediaRecorder). Then `videoSupported()` is false and the app
 * says so and offers the Month Card picture instead.
 */

const GREEN_DARK = '#005c3c'
const NAVY = '#130B59'
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
const W = 720
const H = 1280
const FRAME_MS = 3000

export function videoSupported(): boolean {
  try {
    return typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype
  } catch {
    return false
  }
}

function pickMimeType(): string {
  const candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4']
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c)) return c
    } catch {
      // try the next one
    }
  }
  return ''
}

function drawFrame(ctx: CanvasRenderingContext2D, frame: VideoFrame, index: number, total: number) {
  const grad = ctx.createLinearGradient(0, 0, W, H)
  grad.addColorStop(0, NAVY)
  grad.addColorStop(0.55, '#0b3d5c')
  grad.addColorStop(1, GREEN_DARK)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = 'rgba(255,255,255,0.07)'
  ctx.beginPath()
  ctx.arc(W * 0.92, H * 0.06, W * 0.42, 0, Math.PI * 2)
  ctx.fill()

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = 'rgba(255,255,255,0.75)'
  ctx.font = `700 26px ${FONT}`
  ctx.fillText('ASAAN HISAB', W / 2, 120)

  ctx.fillStyle = '#ffffff'
  ctx.font = `800 58px ${FONT}`
  ctx.fillText(frame.title, W / 2, H / 2 - 90)

  ctx.font = `600 40px ${FONT}`
  frame.lines.forEach((line, i) => {
    if (!line) return
    ctx.fillStyle = i === 0 ? '#ffffff' : 'rgba(255,255,255,0.85)'
    ctx.fillText(line, W / 2, H / 2 + 10 + i * 64)
  })

  // progress dots
  const dotY = H - 120
  const gap = 26
  const startX = W / 2 - ((total - 1) * gap) / 2
  for (let i = 0; i < total; i++) {
    ctx.beginPath()
    ctx.arc(startX + i * gap, dotY, i === index ? 8 : 5, 0, Math.PI * 2)
    ctx.fillStyle = i === index ? '#ffffff' : 'rgba(255,255,255,0.4)'
    ctx.fill()
  }
}

/**
 * Record the frames into a video file. Each scene shows for ~3s.
 * Returns the video blob (WebM, or MP4 where that is what the
 * browser records). Throws when recording is not supported.
 */
export async function recordMonthVideo(frames: VideoFrame[]): Promise<Blob> {
  if (!videoSupported() || frames.length === 0) throw new Error('Video is not supported on this browser.')
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Video is not supported on this browser.')
  const stream = canvas.captureStream(30)
  const mimeType = pickMimeType()
  const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
  const chunks: BlobPart[] = []
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data)
  }
  const done = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || 'video/webm' }))
    recorder.onerror = () => reject(new Error('Video recording failed.'))
  })
  recorder.start(250)
  for (let i = 0; i < frames.length; i++) {
    drawFrame(ctx, frames[i], i, frames.length)
    await new Promise((r) => setTimeout(r, FRAME_MS))
  }
  recorder.stop()
  return done
}

/** Share a video file when the browser can, else download it. */
export async function shareVideo(blob: Blob, filename: string, title: string): Promise<'shared' | 'downloaded'> {
  try {
    const file = new File([blob], filename, { type: blob.type || 'video/webm' })
    const nav = navigator as Navigator & { canShare?: (data: { files: File[] }) => boolean }
    if (typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file] })) {
      await nav.share({ files: [file], title })
      return 'shared'
    }
  } catch {
    // fall back to download
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
  return 'downloaded'
}
