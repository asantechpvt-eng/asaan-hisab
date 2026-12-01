/**
 * Write Amount on Photo — stamps the expense amount, category and date
 * onto the expense photo (clean band at the bottom) so the photo itself
 * tells the story. The stamped copy becomes the expense photo; the
 * original file on the phone is not changed.
 */
import { formatPKR } from './format'

/** The exact text lines drawn on the photo (pure — unit-tested). */
export function stampTextLines(amountPaisa: number, categoryName: string, dateLabel: string): string[] {
  return [formatPKR(amountPaisa), `${categoryName} · ${dateLabel}`, 'Asaan Hisab']
}

/** Draw the stamp onto a photo blob; returns a new JPEG blob. */
export async function stampPhoto(blob: Blob, amountPaisa: number, categoryName: string, dateLabel: string): Promise<Blob> {
  const bitmap = await createImageBitmap(blob)
  const maxSide = 1600
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const w = Math.round(bitmap.width * scale)
  const h = Math.round(bitmap.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is not available on this device.')
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()

  const [amountLine, subLine, brandLine] = stampTextLines(amountPaisa, categoryName, dateLabel)
  const bandH = Math.max(72, Math.round(h * 0.16))
  ctx.fillStyle = 'rgba(19, 11, 89, 0.88)'
  ctx.fillRect(0, h - bandH, w, bandH)
  ctx.fillStyle = '#ffffff'
  ctx.textBaseline = 'middle'
  const pad = Math.round(w * 0.04)
  const amountSize = Math.max(28, Math.round(bandH * 0.38))
  ctx.font = `800 ${amountSize}px system-ui, sans-serif`
  ctx.fillText(amountLine, pad, h - bandH + bandH * 0.34)
  const subSize = Math.max(16, Math.round(bandH * 0.2))
  ctx.font = `600 ${subSize}px system-ui, sans-serif`
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.fillText(subLine, pad, h - bandH + bandH * 0.72)
  ctx.textAlign = 'right'
  ctx.fillText(brandLine, w - pad, h - bandH + bandH * 0.72)
  ctx.textAlign = 'left'

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not make the stamped photo.'))), 'image/jpeg', 0.9)
  })
}
