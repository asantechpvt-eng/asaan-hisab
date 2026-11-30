/** Format paisa as PKR, e.g. 1250000 -> "Rs 12,500" (shows paisa only when non-zero). */
export function formatPKR(paisa: number): string {
  const rupees = paisa / 100
  const hasPaisa = Math.round(paisa) % 100 !== 0
  return (
    'Rs ' +
    rupees.toLocaleString('en-PK', {
      minimumFractionDigits: hasPaisa ? 2 : 0,
      maximumFractionDigits: hasPaisa ? 2 : 0,
    })
  )
}

/** Parse a user-entered rupee amount into paisa. Returns NaN when invalid. */
export function parseRupees(value: string): number {
  const cleaned = value.replace(/,/g, '').trim()
  if (!cleaned) return NaN
  const num = Number(cleaned)
  if (!Number.isFinite(num)) return NaN
  return Math.round(num * 100)
}

export function paisaToInput(paisa: number): string {
  if (!paisa) return ''
  return String(paisa / 100)
}

export function todayISO(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function formatDateLabel(iso: string): string {
  const d = new Date(`${iso}T00:00:00`)
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
}

export function monthOf(iso: string): string {
  return iso.slice(0, 7)
}
