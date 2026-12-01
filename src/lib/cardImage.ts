import type { DayCardData, GoalCardData, MonthCardData, WeekCardData, YearCardData } from './cards'
import { formatPKR } from './format'

/**
 * Drawing shareable cards on a canvas (made on the phone, no server,
 * no outside library). Month Card is 1080×1920 (fits a WhatsApp
 * status), Goal Done card is 1080×1350.
 */

const GREEN = '#007D51'
const GREEN_DARK = '#005c3c'
const NAVY = '#130B59'
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function background(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const grad = ctx.createLinearGradient(0, 0, w, h)
  grad.addColorStop(0, NAVY)
  grad.addColorStop(0.55, '#0b3d5c')
  grad.addColorStop(1, GREEN_DARK)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)
  // soft glow circles
  ctx.fillStyle = 'rgba(255,255,255,0.07)'
  ctx.beginPath()
  ctx.arc(w * 0.92, h * 0.06, w * 0.42, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.05)'
  ctx.beginPath()
  ctx.arc(w * 0.05, h * 0.98, w * 0.5, 0, Math.PI * 2)
  ctx.fill()
}

function brandHeader(ctx: CanvasRenderingContext2D, w: number, y: number) {
  // Logo box with "A"
  const box = 92
  const x = (w - box) / 2
  roundRect(ctx, x, y, box, box, 24)
  ctx.fillStyle = 'rgba(255,255,255,0.18)'
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.font = `800 54px ${FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('A', w / 2, y + box / 2 + 2)
  ctx.font = `800 52px ${FONT}`
  ctx.fillText('Asaan Hisab', w / 2, y + box + 52)
  ctx.font = `500 30px ${FONT}`
  ctx.fillStyle = 'rgba(255,255,255,0.75)'
  ctx.fillText('by AsanAI', w / 2, y + box + 96)
}

function statCard(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, label: string, value: string) {
  roundRect(ctx, x, y, w, h, 32)
  ctx.fillStyle = 'rgba(255,255,255,0.13)'
  ctx.fill()
  ctx.textAlign = 'center'
  ctx.fillStyle = 'rgba(255,255,255,0.75)'
  ctx.font = `700 30px ${FONT}`
  ctx.fillText(label.toUpperCase(), x + w / 2, y + 52)
  ctx.fillStyle = '#ffffff'
  ctx.font = `800 56px ${FONT}`
  ctx.fillText(value, x + w / 2, y + 122)
}

/** Draw the Month Card (1080×1920) on the given canvas. */
export function drawMonthCard(canvas: HTMLCanvasElement, d: MonthCardData) {
  const W = 1080
  const H = 1920
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  background(ctx, W, H)
  brandHeader(ctx, W, 110)

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = 'rgba(255,255,255,0.8)'
  ctx.font = `700 36px ${FONT}`
  ctx.fillText('MY MONTH', W / 2, 470)
  ctx.fillStyle = '#ffffff'
  ctx.font = `800 92px ${FONT}`
  ctx.fillText(d.monthName, W / 2, 552)

  // Score circle
  const cy = 830
  const r = 150
  ctx.beginPath()
  ctx.arc(W / 2, cy, r, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'
  ctx.lineWidth = 22
  ctx.stroke()
  if (d.score != null) {
    ctx.beginPath()
    ctx.arc(W / 2, cy, r, -Math.PI / 2, -Math.PI / 2 + (Math.min(100, d.score) / 100) * Math.PI * 2)
    ctx.strokeStyle = '#ffffff'
    ctx.lineCap = 'round'
    ctx.stroke()
  }
  ctx.fillStyle = '#ffffff'
  ctx.font = `800 110px ${FONT}`
  ctx.fillText(d.score != null ? String(d.score) : '—', W / 2, cy - 18)
  ctx.font = `600 32px ${FONT}`
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.fillText(d.score != null ? `Monthly Result · Grade ${d.grade}` : 'Monthly Result', W / 2, cy + 62)

  // Stat cards 2×2
  const margin = 80
  const gap = 28
  const cardW = (W - margin * 2 - gap) / 2
  const cardH = 190
  const y1 = 1100
  const y2 = y1 + cardH + gap
  statCard(ctx, margin, y1, cardW, cardH, 'Spent', formatPKR(d.spent))
  statCard(ctx, margin + cardW + gap, y1, cardW, cardH, d.saved >= 0 ? 'Saved' : 'Over by', formatPKR(Math.abs(d.saved)))
  statCard(ctx, margin, y2, cardW, cardH, 'Top Spending', d.topCategoryName ?? '—')
  statCard(ctx, margin + cardW + gap, y2, cardW, cardH, 'Best Streak', `${d.streakBest} day${d.streakBest === 1 ? '' : 's'}`)

  if (d.topCategoryName && d.topCategoryAmount > 0) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)'
    ctx.font = `600 34px ${FONT}`
    ctx.fillText(`Most money went on ${d.topCategoryName} — ${formatPKR(d.topCategoryAmount)}`, W / 2, y2 + cardH + 70)
  }

  ctx.fillStyle = 'rgba(255,255,255,0.65)'
  ctx.font = `500 30px ${FONT}`
  ctx.fillText('Made with Asaan Hisab', W / 2, H - 90)
}

/** Draw the Goal Done card (1080×1350) on the given canvas. */
export function drawGoalCard(canvas: HTMLCanvasElement, d: GoalCardData) {
  const W = 1080
  const H = 1350
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  background(ctx, W, H)
  brandHeader(ctx, W, 90)

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  // Big check circle
  const cy = 560
  ctx.beginPath()
  ctx.arc(W / 2, cy, 110, 0, Math.PI * 2)
  ctx.fillStyle = GREEN
  ctx.fill()
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 18
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(W / 2 - 52, cy + 4)
  ctx.lineTo(W / 2 - 14, cy + 44)
  ctx.lineTo(W / 2 + 56, cy - 40)
  ctx.stroke()

  ctx.fillStyle = '#ffffff'
  ctx.font = `800 104px ${FONT}`
  ctx.fillText('Goal Done!', W / 2, 790)
  ctx.font = `700 54px ${FONT}`
  ctx.fillText(d.goalName, W / 2, 880)
  ctx.font = `800 84px ${FONT}`
  ctx.fillText(formatPKR(d.saved), W / 2, 985)
  ctx.font = `500 34px ${FONT}`
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.fillText(`Goal completed · ${d.dateLabel}`, W / 2, 1060)
  ctx.fillStyle = 'rgba(255,255,255,0.65)'
  ctx.font = `500 30px ${FONT}`
  ctx.fillText('Made with Asaan Hisab', W / 2, H - 80)
}

/** Draw the Today's Expenses card (1080×1350) on the given canvas. */
export function drawDayCard(canvas: HTMLCanvasElement, d: DayCardData) {
  const W = 1080
  const H = 1350
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  background(ctx, W, H)
  brandHeader(ctx, W, 70)

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = 'rgba(255,255,255,0.8)'
  ctx.font = `700 32px ${FONT}`
  ctx.fillText('TODAY’S EXPENSES', W / 2, 400)
  ctx.fillStyle = '#ffffff'
  ctx.font = `800 46px ${FONT}`
  ctx.fillText(d.dateLabel, W / 2, 462)

  // White list card
  const margin = 80
  const listY = 530
  const maxRows = 9
  const rows = d.items.slice(0, maxRows)
  const rowH = 64
  const listH = Math.max(120, rows.length * rowH + 40)
  roundRect(ctx, margin, listY, W - margin * 2, listH, 32)
  ctx.fillStyle = 'rgba(255,255,255,0.96)'
  ctx.fill()
  ctx.textBaseline = 'middle'
  if (rows.length === 0) {
    ctx.fillStyle = '#6b7280'
    ctx.font = `600 36px ${FONT}`
    ctx.textAlign = 'center'
    ctx.fillText('No expenses today yet.', W / 2, listY + 60)
  } else {
    rows.forEach((item, i) => {
      const y = listY + 20 + i * rowH + rowH / 2
      ctx.fillStyle = '#222222'
      ctx.font = `600 36px ${FONT}`
      ctx.textAlign = 'left'
      const name = item.name.length > 26 ? `${item.name.slice(0, 25)}…` : item.name
      ctx.fillText(name, margin + 36, y)
      ctx.textAlign = 'right'
      ctx.font = `800 36px ${FONT}`
      ctx.fillText(formatPKR(item.amount), W - margin - 36, y)
    })
    if (d.items.length > maxRows) {
      ctx.fillStyle = '#6b7280'
      ctx.font = `600 30px ${FONT}`
      ctx.textAlign = 'center'
      ctx.fillText(`…and ${d.items.length - maxRows} more`, W / 2, listY + listH - 28)
    }
  }

  ctx.textAlign = 'center'
  ctx.fillStyle = '#ffffff'
  ctx.font = `800 72px ${FONT}`
  ctx.fillText(`Total ${formatPKR(d.total)}`, W / 2, listY + listH + 90)
  ctx.fillStyle = 'rgba(255,255,255,0.65)'
  ctx.font = `500 30px ${FONT}`
  ctx.fillText('Made with Asaan Hisab', W / 2, H - 70)
}

/** Draw the Year Card (1080×1920) on the given canvas. */
export function drawYearCard(canvas: HTMLCanvasElement, d: YearCardData) {
  const W = 1080
  const H = 1920
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  background(ctx, W, H)
  brandHeader(ctx, W, 110)

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = 'rgba(255,255,255,0.8)'
  ctx.font = `700 36px ${FONT}`
  ctx.fillText('MY YEAR', W / 2, 470)
  ctx.fillStyle = '#ffffff'
  ctx.font = `800 120px ${FONT}`
  ctx.fillText(String(d.year), W / 2, 570)

  const margin = 80
  const gap = 28
  const cardW = (W - margin * 2 - gap) / 2
  const cardH = 190
  const y1 = 720
  const y2 = y1 + cardH + gap
  const y3 = y2 + cardH + gap
  statCard(ctx, margin, y1, cardW, cardH, 'Income', formatPKR(d.income))
  statCard(ctx, margin + cardW + gap, y1, cardW, cardH, 'Spent', formatPKR(d.spent))
  statCard(ctx, margin, y2, cardW, cardH, d.saved >= 0 ? 'Saved' : 'Over by', formatPKR(Math.abs(d.saved)))
  statCard(ctx, margin + cardW + gap, y2, cardW, cardH, 'Top Spending', d.topCategoryName ?? '—')
  statCard(ctx, margin, y3, cardW, cardH, 'Star Days', String(d.stars))
  statCard(ctx, margin + cardW + gap, y3, cardW, cardH, 'Medals', String(d.medals))

  if (d.bestMonthName && d.bestMonthSaved > 0) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)'
    ctx.font = `700 38px ${FONT}`
    ctx.fillText(`Best saving month: ${d.bestMonthName}`, W / 2, y3 + cardH + 80)
    ctx.font = `600 34px ${FONT}`
    ctx.fillStyle = 'rgba(255,255,255,0.8)'
    ctx.fillText(`Saved ${formatPKR(d.bestMonthSaved)} that month`, W / 2, y3 + cardH + 140)
  }

  ctx.fillStyle = 'rgba(255,255,255,0.65)'
  ctx.font = `500 30px ${FONT}`
  ctx.fillText('Made with Asaan Hisab', W / 2, H - 90)
}

export function drawWeekCard(canvas: HTMLCanvasElement, d: WeekCardData) {
  const W = 1080
  const H = 1350
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  background(ctx, W, H)
  brandHeader(ctx, W, 100)

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = 'rgba(255,255,255,0.8)'
  ctx.font = `700 34px ${FONT}`
  ctx.fillText('MY WEEK', W / 2, 340)
  ctx.fillStyle = '#ffffff'
  ctx.font = `800 64px ${FONT}`
  ctx.fillText(d.rangeLabel, W / 2, 420)
  ctx.font = `700 36px ${FONT}`
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.fillText(`Spent this week: ${formatPKR(d.total)}`, W / 2, 500)

  // Day bars
  const margin = 90
  const chartW = W - margin * 2
  const chartTop = 600
  const chartH = 320
  const maxDay = Math.max(1, ...d.days.map((x) => x.total))
  const slot = chartW / 7
  const barW = slot * 0.55
  d.days.forEach((day, i) => {
    const x = margin + i * slot + (slot - barW) / 2
    const h = Math.max(10, (day.total / maxDay) * chartH)
    const y = chartTop + chartH - h
    ctx.fillStyle = day.total === maxDay && day.total > 0 ? '#fbbf24' : '#ffffff'
    ctx.beginPath()
    ctx.roundRect(x, y, barW, h, 14)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.85)'
    ctx.font = `700 28px ${FONT}`
    ctx.fillText(day.label, x + barW / 2, chartTop + chartH + 45)
    if (day.total > 0) {
      ctx.font = `600 24px ${FONT}`
      ctx.fillText(formatPKR(day.total).replace('Rs ', ''), x + barW / 2, y - 28)
    }
  })

  ctx.fillStyle = '#ffffff'
  ctx.font = `700 38px ${FONT}`
  const lines: string[] = []
  if (d.topCategoryName) lines.push(`Most on: ${d.topCategoryName} (${formatPKR(d.topCategoryAmount)})`)
  if (d.biggestName) lines.push(`Biggest: ${d.biggestName} (${formatPKR(d.biggestAmount)})`)
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 1060 + i * 62))

  ctx.fillStyle = 'rgba(255,255,255,0.65)'
  ctx.font = `500 30px ${FONT}`
  ctx.fillText('Made with Asaan Hisab', W / 2, H - 80)
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

/**
 * Share an image with the phone's share sheet when the browser can do
 * it; otherwise download the image. Returns what happened.
 */
export async function shareImage(blob: Blob, filename: string, title: string): Promise<'shared' | 'downloaded'> {
  try {
    const file = new File([blob], filename, { type: 'image/png' })
    const nav = navigator as Navigator & { canShare?: (data: { files: File[] }) => boolean }
    if (typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file] })) {
      await nav.share({ files: [file], title })
      return 'shared'
    }
  } catch {
    // User closed the share sheet or sharing failed — fall back to download.
  }
  downloadBlob(blob, filename)
  return 'downloaded'
}
