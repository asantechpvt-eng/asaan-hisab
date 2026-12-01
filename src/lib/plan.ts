import type { AppData } from './types'

/**
 * Freemium plan: 2-day free trial (everything unlocked) → Rs 2,000/month
 * paid plan. Free forever: manual income/expense entry, balance, wallets,
 * History list + basic totals, streak, basic bill list (due strip).
 * Everything else locks after the trial unless a paid activation code
 * is active.
 *
 * Activation codes are verified on-device: a code carries its expiry
 * date plus a checksum made with an app secret. This deters casual
 * sharing; it cannot stop a determined cracker — accepted for v1
 * (server accounts can replace it later). The owner generates codes
 * with scripts/generate-code.mjs.
 */

/** Owner fills this with the AsanAI WhatsApp number (923xx…). Empty = hide button. */
export const ACTIVATION_WHATSAPP = ''

export const PLAN_PRICE_RS = 2000
export const TRIAL_HOURS = 48
const CODE_SECRET = 'asaan-hisab-activation-v1'

export type PlanStatus = 'trial' | 'paid' | 'free'

export interface PlanInfo {
  status: PlanStatus
  /** paid features usable right now */
  unlocked: boolean
  trialEndsAt: number | null
  /** whole hours of trial left (only during trial) */
  trialHoursLeft: number
  paidUntil: string | null
}

function dateKeyOf(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, '0')}-${`${d.getDate()}`.padStart(2, '0')}`
}

/**
 * Effective "now" for plan maths: never earlier than the latest timestamp
 * the app has ever seen, so turning the clock back cannot extend a trial.
 */
export function effectiveNow(data: AppData, now: number = Date.now()): number {
  return Math.max(now, data.lastSeenAt ?? 0)
}

export function getPlanInfo(data: AppData, now: number = Date.now()): PlanInfo {
  const eff = effectiveNow(data, now)
  const paidUntil = data.paidUntil ?? null
  if (paidUntil && paidUntil >= dateKeyOf(eff)) {
    return { status: 'paid', unlocked: true, trialEndsAt: null, trialHoursLeft: 0, paidUntil }
  }
  const trialStart = data.trialStartedAt ?? null
  if (trialStart != null) {
    const bonusMs = (data.trialBonusDays ?? 0) * 24 * 60 * 60 * 1000
    const trialEndsAt = trialStart + TRIAL_HOURS * 60 * 60 * 1000 + bonusMs
    if (eff < trialEndsAt) {
      return {
        status: 'trial',
        unlocked: true,
        trialEndsAt,
        trialHoursLeft: Math.ceil((trialEndsAt - eff) / (60 * 60 * 1000)),
        paidUntil,
      }
    }
    return { status: 'free', unlocked: false, trialEndsAt, trialHoursLeft: 0, paidUntil }
  }
  // No trial recorded yet (brand-new data) — treat as trial starting now.
  return { status: 'trial', unlocked: true, trialEndsAt: eff + TRIAL_HOURS * 3600_000, trialHoursLeft: TRIAL_HOURS, paidUntil }
}

/** Single gate used by screens: are paid features unlocked? */
export function paidUnlocked(data: AppData, now: number = Date.now()): boolean {
  return getPlanInfo(data, now).unlocked
}

/**
 * Ads rule (owner decision Dec 1, 2026): if ads are ever added, they show
 * ONLY on the free plan. Paid plan and the 2-day trial are ad-free.
 * Any future ad placement must check this first.
 */
export function adsAllowed(data: AppData, now: number = Date.now()): boolean {
  return getPlanInfo(data, now).status === 'free'
}

// ---------------------------------------------------------------------------
// Activation codes: AH-YYYYMMDD-XXXXXX
// XXXXXX = first 6 base36 chars of SHA-256(secret | expiry).
// ---------------------------------------------------------------------------

async function checksumFor(expiryYmd: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${CODE_SECRET}|${expiryYmd}`)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
  // Convert the first 8 hex chars to a 6-char base36 string.
  const n = parseInt(hex.slice(0, 8), 16)
  return n.toString(36).toUpperCase().padStart(6, '0').slice(-6)
}

export interface CodeCheck {
  ok: boolean
  expiry?: string
  error?: string
}

// ---------------------------------------------------------------------------
// Invite (referral) codes: AH-XXXXXX, one per install.
// Entering a friend's code gives the ENTERER +2 trial days, once.
// The inviter's bonus cannot auto-verify without a server — the owner
// grants it with a normal activation code. Nothing is faked.
// ---------------------------------------------------------------------------

export const APP_LINK = 'https://asantechpvt-eng.github.io/asaan-hisab/'
export const REFERRAL_BONUS_DAYS = 2

/** Make a fresh invite code for this install. */
export function generateReferralCode(): string {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
  let out = ''
  const buf = new Uint8Array(6)
  crypto.getRandomValues(buf)
  for (const b of buf) out += chars[b % chars.length]
  return `AH-${out}`
}

export function isValidReferralFormat(raw: string): boolean {
  return /^AH-[A-Z0-9]{6}$/.test(raw.trim().toUpperCase())
}

export interface ReferralCheck {
  ok: boolean
  error?: string
}

/** Pure check: can this install redeem this invite code? */
export function checkReferralRedeem(data: AppData, raw: string): ReferralCheck {
  const code = raw.trim().toUpperCase()
  if (!isValidReferralFormat(code)) return { ok: false, error: 'This invite code does not look right. It should look like AH-XXXXXX.' }
  if (data.referralCode && code === data.referralCode.toUpperCase()) return { ok: false, error: 'This is your own invite code. Enter a friend\'s code instead.' }
  if (data.referralRedeemed) return { ok: false, error: 'You have already used an invite code on this phone.' }
  return { ok: true }
}

export async function verifyActivationCode(raw: string, now: number = Date.now()): Promise<CodeCheck> {
  const code = raw.trim().toUpperCase().replace(/\s+/g, '')
  const m = /^AH-(\d{8})-([0-9A-Z]{6})$/.exec(code)
  if (!m) return { ok: false, error: 'This code does not look right. Please check and try again.' }
  const ymd = m[1]
  const expiry = `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`
  const expected = await checksumFor(ymd)
  if (expected !== m[2]) return { ok: false, error: 'This code is not valid. Please check and try again.' }
  if (expiry < dateKeyOf(now)) return { ok: false, error: 'This code has expired. Please contact AsanAI for a new code.' }
  return { ok: true, expiry }
}
