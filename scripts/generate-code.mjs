#!/usr/bin/env node
/**
 * Generate an Asaan Hisab activation code.
 *
 * Usage:
 *   node scripts/generate-code.mjs          → code valid 30 days from today
 *   node scripts/generate-code.mjs 30       → valid 30 days
 *   node scripts/generate-code.mjs 2027-01-31 → valid until that date
 *
 * The code format is AH-YYYYMMDD-XXXXXX where XXXXXX is a checksum made
 * with the app secret (same method as src/lib/plan.ts). Give the printed
 * code to the user after payment; they enter it in Settings → Plan.
 * On-device codes deter casual sharing, not determined crackers — v1.
 */
import { createHash } from 'node:crypto'

const CODE_SECRET = 'asaan-hisab-activation-v1'

function checksumFor(ymd) {
  const hex = createHash('sha256').update(`${CODE_SECRET}|${ymd}`).digest('hex')
  const n = parseInt(hex.slice(0, 8), 16)
  return n.toString(36).toUpperCase().padStart(6, '0').slice(-6)
}

function ymdOf(date) {
  const y = date.getFullYear()
  const m = `${date.getMonth() + 1}`.padStart(2, '0')
  const d = `${date.getDate()}`.padStart(2, '0')
  return `${y}${m}${d}`
}

const arg = process.argv[2] ?? '30'
let expiry
if (/^\d{4}-\d{2}-\d{2}$/.test(arg)) {
  expiry = arg.replace(/-/g, '')
} else {
  const days = Number(arg)
  if (!Number.isFinite(days) || days <= 0) {
    console.error('Give a number of days (e.g. 30) or a date (YYYY-MM-DD).')
    process.exit(1)
  }
  const d = new Date()
  d.setDate(d.getDate() + days)
  expiry = ymdOf(d)
}

const pretty = `${expiry.slice(0, 4)}-${expiry.slice(4, 6)}-${expiry.slice(6, 8)}`
console.log(`Activation code (valid till ${pretty}):`)
console.log(`AH-${expiry}-${checksumFor(expiry)}`)
