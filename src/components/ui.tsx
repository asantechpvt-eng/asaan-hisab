import type { ReactNode } from 'react'
import { Icon, type IconName } from './icons'

/** White content card: thin light border, generous padding, soft shadow, 20px radius. */
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-[20px] border border-[#e6ece9] bg-white p-5 card-shadow ${className}`}>{children}</div>
  )
}

/** Deep emerald gradient hero card with white text. */
export function HeroCard({ children, className = '', navy = false }: { children: ReactNode; className?: string; navy?: boolean }) {
  return (
    <div className={`rounded-[22px] p-5 text-white hero-shadow ${navy ? 'hero-gradient-navy' : 'hero-gradient'} ${className}`}>{children}</div>
  )
}

/** Translucent inner pill used inside hero cards. */
export function HeroPill({ label, value, icon }: { label: string; value: string; icon?: IconName }) {
  return (
    <div className="rounded-2xl bg-white/15 px-3.5 py-3 backdrop-blur-sm">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-white/75">
        {icon ? <Icon name={icon} size={13} /> : null}
        {label}
      </div>
      <div className="mt-0.5 truncate text-[15px] font-extrabold text-white">{value}</div>
    </div>
  )
}

/** Bold section title left, green "See All >" link right. */
export function SectionHeader({ title, actionLabel, onAction }: { title: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 px-0.5">
      <h2 className="text-[17px] font-extrabold tracking-tight text-[#222222]">{title}</h2>
      {actionLabel && onAction ? (
        <button type="button" onClick={onAction} className="flex shrink-0 items-center gap-0.5 text-sm font-bold text-[#007D51]">
          {actionLabel}
          <Icon name="chevronRight" size={15} strokeWidth={2.4} />
        </button>
      ) : null}
    </div>
  )
}

/** Colorful rounded-square icon tile. Solid = colored bg + white glyph; pastel = tinted bg + colored glyph. */
export function IconTile({
  icon,
  color,
  size = 44,
  iconSize = 21,
  pastel = false,
  className = '',
}: {
  icon: IconName
  color: string
  size?: number
  iconSize?: number
  pastel?: boolean
  className?: string
}) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-[14px] ${className}`}
      style={{
        width: size,
        height: size,
        backgroundColor: pastel ? `${color}1f` : color,
        color: pastel ? color : '#ffffff',
      }}
    >
      <Icon name={icon} size={iconSize} strokeWidth={2} />
    </span>
  )
}

/** Small pill badge. */
export function Pill({ children, tone = 'neutral', className = '' }: { children: ReactNode; tone?: 'green' | 'red' | 'amber' | 'navy' | 'neutral'; className?: string }) {
  const tones: Record<string, string> = {
    green: 'bg-emerald-100 text-emerald-800',
    red: 'bg-red-100 text-red-700',
    amber: 'bg-amber-100 text-amber-800',
    navy: 'bg-[#130B59]/10 text-[#130B59]',
    neutral: 'bg-gray-100 text-gray-600',
  }
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${tones[tone]} ${className}`}>{children}</span>
}

/** Personal ⇄ My Shop mode switch — always visible at the top of Home
 *  and Shop so the user always knows which mode they are in. */
export function ModeToggle({ mode, onChange }: { mode: 'personal' | 'shop'; onChange: (m: 'personal' | 'shop') => void }) {
  const btn = (m: 'personal' | 'shop', label: string) => (
    <button
      type="button"
      onClick={() => onChange(m)}
      aria-pressed={mode === m}
      className={`flex-1 rounded-full py-2.5 text-sm font-extrabold transition active:scale-[0.98] ${mode === m ? 'bg-[#007D51] text-white shadow-[0_6px_16px_rgba(0,125,81,0.35)]' : 'text-gray-500'}`}
    >
      {label}
    </button>
  )
  return (
    <div className="flex gap-1 rounded-full border border-[#e6ece9] bg-white p-1 card-shadow" role="group" aria-label="Mode">
      {btn('personal', 'Personal')}
      {btn('shop', 'My Shop')}
    </div>
  )
}

/** Tinted mini stat card (mint / soft-pink / light-blue family). */
export function MiniStat({
  icon,
  label,
  value,
  sub,
  bg,
  fg,
}: {
  icon: IconName
  label: string
  value: string
  sub?: string
  bg: string
  fg: string
}) {
  return (
    <div className="rounded-[18px] p-3.5" style={{ backgroundColor: bg }}>
      <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-white/70" style={{ color: fg }}>
        <Icon name={icon} size={17} strokeWidth={2.1} />
      </span>
      <div className="mt-2 text-[11px] font-bold uppercase tracking-wide" style={{ color: fg }}>{label}</div>
      <div className="truncate text-[15px] font-extrabold text-[#222222]">{value}</div>
      {sub ? <div className="truncate text-[11px] font-medium text-gray-500">{sub}</div> : null}
    </div>
  )
}

const AVATAR_COLORS = ['#007D51', '#130B59', '#e11d48', '#2563eb', '#7c3aed', '#d97706', '#0891b2', '#db2777', '#059669', '#4f46e5']

/** Round avatar with initials, color picked deterministically from the name. */
export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0
  const color = AVATAR_COLORS[hash % AVATAR_COLORS.length]
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('') || '?'
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full font-extrabold text-white"
      style={{ width: size, height: size, backgroundColor: color, fontSize: Math.round(size * 0.36) }}
      aria-hidden="true"
    >
      {initials}
    </span>
  )
}

export function EmptyState({ icon = 'receipt', title, body }: { icon?: IconName; title: string; body?: string }) {
  return (
    <div className="flex flex-col items-center px-4 py-7 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#007D51]/10 text-[#007D51] ring-8 ring-[#007D51]/[0.04]">
        <Icon name={icon} size={26} />
      </span>
      <div className="mt-3 text-[15px] font-extrabold text-[#222222]">{title}</div>
      {body ? <p className="mt-1 max-w-[260px] text-sm text-gray-500">{body}</p> : null}
    </div>
  )
}

export function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-gray-700">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-sm text-red-600">{error}</span> : null}
    </label>
  )
}

export const inputCls =
  'w-full rounded-2xl border border-[#e6ece9] bg-[#f8faf9] px-3.5 py-3 text-base text-[#222222] outline-none transition focus:border-[#007D51] focus:bg-white focus:ring-4 focus:ring-[#007D51]/15'

export function PrimaryButton({
  children,
  onClick,
  disabled,
  type = 'button',
}: {
  children: ReactNode
  onClick?: () => void
  disabled?: boolean
  type?: 'button' | 'submit'
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className="w-full rounded-full bg-[#007D51] px-5 py-3.5 text-base font-bold text-white shadow-[0_8px_20px_rgba(0,125,81,0.35)] transition active:scale-[0.99] disabled:opacity-50 disabled:shadow-none"
    >
      {children}
    </button>
  )
}

export function GhostButton({ children, onClick, danger }: { children: ReactNode; onClick?: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full rounded-full border px-5 py-3.5 text-base font-bold transition active:scale-[0.99] ${
        danger ? 'border-red-200 bg-red-50 text-red-700' : 'border-[#e6ece9] bg-white text-[#222222]'
      }`}
    >
      {children}
    </button>
  )
}

/** Small pill action button (used in card footers). */
export function SmallButton({
  children,
  onClick,
  tone = 'soft',
  disabled,
}: {
  children: ReactNode
  onClick?: () => void
  tone?: 'primary' | 'soft' | 'danger'
  disabled?: boolean
}) {
  const tones: Record<string, string> = {
    primary: 'bg-[#007D51] text-white',
    soft: 'bg-[#eef3f0] text-[#130B59]',
    danger: 'bg-red-50 text-red-700',
  }
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex min-h-[44px] items-center justify-center rounded-full px-3.5 py-2.5 text-xs font-bold transition active:scale-[0.97] disabled:opacity-40 ${tones[tone]}`}
    >
      {children}
    </button>
  )
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#0d0840]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onClick={onClose}>
      <div
        className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-[26px] bg-white p-5 shadow-2xl sm:rounded-[26px] rise-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-extrabold tracking-tight text-[#222222]">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-100 text-gray-600 transition active:scale-95">
            <Icon name="x" size={17} strokeWidth={2.2} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function PaceRing({
  pct,
  label,
  sub,
  size = 168,
  light = false,
}: {
  pct: number
  label: string
  sub: string
  size?: number
  light?: boolean
}) {
  const stroke = Math.max(10, Math.round(size * 0.085))
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const clamped = Math.min(100, Math.max(0, pct))
  const offset = c - (clamped / 100) * c
  const color = pct >= 100 ? '#dc2626' : pct >= 80 ? '#d97706' : light ? '#ffffff' : '#007D51'
  const track = light ? 'rgba(255,255,255,0.25)' : '#e8efec'
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
        <div className={`text-[28px] font-extrabold leading-none tracking-tight ${light ? 'text-white' : 'text-[#130B59]'}`}>{label}</div>
        <div className={`mt-1.5 text-[11px] font-medium leading-snug ${light ? 'text-white/80' : 'text-gray-500'}`}>{sub}</div>
      </div>
    </div>
  )
}

export function ProgressBar({ pct, color }: { pct: number; color?: string }) {
  const clamped = Math.min(100, Math.max(0, pct))
  const bg = color ?? (pct >= 100 ? '#dc2626' : pct >= 80 ? '#d97706' : '#007D51')
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#edf2ef]">
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${clamped}%`, backgroundColor: bg }} />
    </div>
  )
}

/** Clean locked state for Paid Plan features after the free trial. */
export function LockedFeature({ featureName, onOpenPlan }: { featureName: string; onOpenPlan: () => void }) {
  return (
    <Card>
      <div className="flex flex-col items-center px-2 py-6 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#130B59]/10 text-[#130B59]">
          <Icon name="lock" size={30} />
        </span>
        <div className="mt-4 text-lg font-extrabold text-[#222222]">{featureName} is a Paid Plan feature</div>
        <p className="mt-1.5 max-w-[300px] text-sm text-gray-500">
          Your free trial has ended. Unlock everything for Rs 2,000/month. Your data is safe and stays exactly as it is.
        </p>
        <div className="mt-5 w-full max-w-[300px] space-y-2.5">
          <PrimaryButton onClick={onOpenPlan}>Enter Activation Code</PrimaryButton>
          <GhostButton onClick={onOpenPlan}>How to Pay</GhostButton>
        </div>
      </div>
    </Card>
  )
}

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className={`flex h-11 w-11 items-center justify-center rounded-[14px] text-xl font-extrabold text-white ${light ? 'bg-white/20 backdrop-blur-sm' : 'hero-gradient'}`}>A</div>
      <div>
        <div className={`text-lg font-extrabold leading-tight tracking-tight ${light ? 'text-white' : 'text-[#130B59]'}`}>Asaan Hisab</div>
        <div className={`text-[11px] font-medium leading-tight ${light ? 'text-white/70' : 'text-gray-500'}`}>by AsanAI</div>
      </div>
    </div>
  )
}
