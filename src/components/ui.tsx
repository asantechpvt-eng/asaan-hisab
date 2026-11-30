import type { ReactNode } from 'react'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl bg-white shadow-sm border border-gray-100 p-4 ${className}`}>{children}</div>
}

export function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-gray-700 mb-1">{label}</span>
      {children}
      {error ? <span className="block text-sm text-red-600 mt-1">{error}</span> : null}
    </label>
  )
}

export const inputCls =
  'w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-base text-[#222222] outline-none focus:border-[#007D51] focus:ring-2 focus:ring-[#007D51]/20'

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
      className="w-full rounded-xl bg-[#007D51] px-4 py-3 text-base font-semibold text-white shadow-sm transition active:scale-[0.99] disabled:opacity-50"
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
      className={`w-full rounded-xl border px-4 py-3 text-base font-semibold transition active:scale-[0.99] ${
        danger ? 'border-red-200 bg-red-50 text-red-700' : 'border-gray-200 bg-white text-[#222222]'
      }`}
    >
      {children}
    </button>
  )
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4" onClick={onClose}>
      <div
        className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-[#222222]">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full bg-gray-100 px-3 py-1 text-sm font-semibold">
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function PaceRing({ pct, label, sub }: { pct: number; label: string; sub: string }) {
  const size = 168
  const stroke = 14
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const clamped = Math.min(100, Math.max(0, pct))
  const offset = c - (clamped / 100) * c
  const color = pct >= 100 ? '#dc2626' : pct >= 80 ? '#d97706' : '#007D51'
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e5e7eb" strokeWidth={stroke} />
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
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
        <div className="text-2xl font-extrabold text-[#130B59]">{label}</div>
        <div className="text-xs text-gray-500 mt-1">{sub}</div>
      </div>
    </div>
  )
}

export function ProgressBar({ pct }: { pct: number }) {
  const clamped = Math.min(100, Math.max(0, pct))
  const color = pct >= 100 ? 'bg-red-600' : pct >= 80 ? 'bg-amber-500' : 'bg-[#007D51]'
  return (
    <div className="h-2.5 w-full rounded-full bg-gray-100 overflow-hidden">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${clamped}%` }} />
    </div>
  )
}

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#007D51] text-xl font-extrabold text-white">A</div>
      <div>
        <div className={`text-lg font-extrabold leading-tight ${light ? 'text-white' : 'text-[#130B59]'}`}>Asaan Hisab</div>
        <div className={`text-[11px] leading-tight ${light ? 'text-white/70' : 'text-gray-500'}`}>by AsanAI</div>
      </div>
    </div>
  )
}
