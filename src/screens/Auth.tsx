import { useState } from 'react'
import { isValidPin } from '../lib/crypto'
import { Logo } from '../components/ui'
import { Icon } from '../components/icons'

export function LockScreen({
  onUnlock,
  biometricAvailable = false,
  onBiometricUnlock,
}: {
  onUnlock: (pin: string) => Promise<boolean>
  biometricAvailable?: boolean
  onBiometricUnlock?: () => Promise<boolean>
}) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [bioBusy, setBioBusy] = useState(false)

  async function tryBiometric() {
    if (!onBiometricUnlock || bioBusy) return
    setBioBusy(true)
    setError('')
    const ok = await onBiometricUnlock()
    if (!ok) setError('Fingerprint unlock failed. Please use your PIN.')
    setBioBusy(false)
  }

  async function tryUnlock(value: string) {
    if (!isValidPin(value) || busy) return
    setBusy(true)
    setError('')
    const ok = await onUnlock(value)
    if (!ok) {
      setError('Incorrect PIN. Please try again.')
      setPin('')
    }
    setBusy(false)
  }

  function press(key: string) {
    if (key === 'del') {
      setPin((p) => p.slice(0, -1))
      return
    }
    const next = (pin + key).slice(0, 6)
    setPin(next)
    if (next.length >= 4) void tryUnlock(next)
  }

  return (
    <div className="auth-gradient flex min-h-screen flex-col items-center justify-center px-5 py-10">
      <div className="flex h-[72px] w-[72px] items-center justify-center rounded-[22px] bg-white/15 text-white backdrop-blur-sm">
        <Icon name="lock" size={34} strokeWidth={1.8} />
      </div>
      <div className="mt-5">
        <Logo light />
      </div>
      <h1 className="mt-5 text-[22px] font-extrabold tracking-tight text-white">Enter your PIN</h1>
      <p className="mt-1 text-sm text-white/75">Your budget is locked and encrypted.</p>
      <div className="mt-6 flex gap-2.5" aria-label="PIN progress">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className={`h-3.5 w-3.5 rounded-full transition ${i < pin.length ? 'scale-110 bg-white' : 'bg-white/30'}`} />
        ))}
      </div>
      {error ? <div className="mt-4 rounded-full bg-red-500/25 px-4 py-2 text-sm font-semibold text-red-50">{error}</div> : null}
      {biometricAvailable ? (
        <button
          type="button"
          onClick={() => void tryBiometric()}
          disabled={bioBusy || busy}
          className="mt-6 flex items-center gap-2.5 rounded-full bg-white px-7 py-3.5 text-base font-extrabold text-[#007D51] shadow-[0_10px_28px_rgba(0,0,0,0.3)] transition active:scale-95 disabled:opacity-50"
        >
          <Icon name="fingerprint" size={21} strokeWidth={2} />
          {bioBusy ? 'Checking…' : 'Use Fingerprint / Face Unlock'}
        </button>
      ) : null}
      <div className="mt-8 grid grid-cols-3 gap-3.5">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((k, idx) =>
          k === '' ? (
            <div key={idx} />
          ) : (
            <button
              key={idx}
              type="button"
              onClick={() => press(k)}
              disabled={busy}
              aria-label={k === 'del' ? 'Delete digit' : `Digit ${k}`}
              className="flex h-[68px] w-[68px] items-center justify-center rounded-full bg-white/15 text-[26px] font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] backdrop-blur transition active:bg-white/35 disabled:opacity-50"
            >
              {k === 'del' ? <Icon name="back" size={24} strokeWidth={2.1} /> : k}
            </button>
          ),
        )}
      </div>
      <button type="button" onClick={() => void tryUnlock(pin)} disabled={busy || pin.length < 4} className="mt-7 rounded-full bg-white px-10 py-3.5 font-extrabold text-[#007D51] shadow-[0_10px_28px_rgba(0,0,0,0.3)] transition active:scale-95 disabled:opacity-50">
        {busy ? 'Checking…' : 'Unlock'}
      </button>
      <p className="mt-6 flex items-center gap-1.5 text-xs font-medium text-white/60">
        <Icon name="shield" size={13} /> AES-256 encrypted · Works fully offline
      </p>
    </div>
  )
}
