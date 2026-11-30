import { useState } from 'react'
import type { AppData } from '../lib/types'
import { defaultWallets, newAppData } from '../lib/defaults'
import { encryptData, isValidPin } from '../lib/crypto'
import { saveVault } from '../lib/db'
import { parseRupees } from '../lib/format'
import { Field, Logo, PrimaryButton, inputCls } from '../components/ui'
import { walletIcon, Icon } from '../components/icons'

export function Onboarding({ onDone }: { onDone: (data: AppData, pin: string, salt: string) => void }) {
  const [name, setName] = useState('')
  const [pin, setPin] = useState('')
  const [pin2, setPin2] = useState('')
  const [salary, setSalary] = useState('')
  const [cycleDay, setCycleDay] = useState('1')
  const [balances, setBalances] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const wallets = defaultWallets()

  async function submit() {
    setError('')
    if (!name.trim()) return setError('Please enter your name.')
    if (!isValidPin(pin)) return setError('PIN must be 4 to 6 digits.')
    if (pin !== pin2) return setError('PINs do not match. Please enter the same PIN again.')
    const salaryPaisa = parseRupees(salary)
    if (Number.isNaN(salaryPaisa) || salaryPaisa <= 0) return setError('Please enter a valid monthly salary or income amount.')
    const day = Number(cycleDay)
    if (!Number.isInteger(day) || day < 1 || day > 28) return setError('Salary cycle start day must be between 1 and 28.')
    const withBalances = wallets.map((w) => {
      const raw = balances[w.id] ?? ''
      const parsed = raw.trim() ? parseRupees(raw) : 0
      return { ...w, startingBalance: Number.isNaN(parsed) ? 0 : parsed }
    })
    setBusy(true)
    try {
      const data = newAppData({ profileName: name.trim(), salary: salaryPaisa, cycleDay: day, wallets: withBalances })
      const record = await encryptData(data, pin)
      await saveVault(record)
      onDone(data, pin, record.salt)
    } catch {
      setError('Setup failed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-gradient min-h-screen px-5 pb-10 pt-10">
      <div className="mx-auto w-full max-w-md">
        <Logo light />
        <h1 className="mt-7 text-[28px] font-extrabold leading-tight tracking-tight text-white">Welcome to Asaan Hisab</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-white/80">Set up your monthly budget in one minute. Your data stays encrypted on this device.</p>
        <div className="mt-6 space-y-4 rounded-[26px] bg-white p-5 shadow-2xl rise-in">
          <Field label="Your name">
            <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ahmed" autoComplete="name" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Create PIN (4-6 digits)">
              <input className={inputCls} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" type="password" placeholder="••••" />
            </Field>
            <Field label="Confirm PIN">
              <input className={inputCls} value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" type="password" placeholder="••••" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Monthly salary / income (Rs)">
              <input className={inputCls} value={salary} onChange={(e) => setSalary(e.target.value)} inputMode="decimal" placeholder="e.g. 80000" />
            </Field>
            <Field label="Salary cycle starts on day">
              <select className={inputCls} value={cycleDay} onChange={(e) => setCycleDay(e.target.value)}>
                {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </Field>
          </div>
          <div>
            <div className="mb-2.5 text-sm font-bold text-[#222222]">Starting wallet balances (Rs)</div>
            <div className="grid grid-cols-2 gap-3">
              {wallets.map((w) => (
                <div key={w.id}>
                  <div className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-gray-700">
                    <Icon name={walletIcon(w.kind)} size={15} /> {w.name}
                  </div>
                  <input
                    className={inputCls}
                    value={balances[w.id] ?? ''}
                    onChange={(e) => setBalances((b) => ({ ...b, [w.id]: e.target.value }))}
                    inputMode="decimal"
                    placeholder="0"
                    aria-label={`${w.name} starting balance`}
                  />
                </div>
              ))}
            </div>
          </div>
          {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}
          <PrimaryButton onClick={submit} disabled={busy}>{busy ? 'Creating…' : 'Create My Budget'}</PrimaryButton>
          <p className="flex items-center justify-center gap-1.5 text-center text-xs font-medium text-gray-400">
            <Icon name="shield" size={13} /> No account. No cloud. PIN-locked and encrypted on this device.
          </p>
        </div>
      </div>
    </div>
  )
}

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
