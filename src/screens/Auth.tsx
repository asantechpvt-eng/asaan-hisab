import { useState } from 'react'
import type { AppData } from '../lib/types'
import { defaultWallets, newAppData } from '../lib/defaults'
import { encryptData, isValidPin } from '../lib/crypto'
import { saveVault } from '../lib/db'
import { parseRupees } from '../lib/format'
import { Field, Logo, PrimaryButton, inputCls } from '../components/ui'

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
    <div className="min-h-screen bg-gradient-to-b from-[#130B59] to-[#007D51] px-4 py-8">
      <div className="mx-auto w-full max-w-md">
        <Logo light />
        <h1 className="mt-6 text-2xl font-extrabold text-white">Welcome to Asaan Hisab</h1>
        <p className="mt-1 text-sm text-white/80">Set up your monthly budget in one minute. Your data stays encrypted on this device.</p>
        <div className="mt-5 space-y-4 rounded-3xl bg-white p-5 shadow-xl">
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
            <div className="text-sm font-medium text-gray-700 mb-2">Starting wallet balances (Rs)</div>
            <div className="grid grid-cols-2 gap-3">
              {wallets.map((w) => (
                <Field key={w.id} label={w.name}>
                  <input
                    className={inputCls}
                    value={balances[w.id] ?? ''}
                    onChange={(e) => setBalances((b) => ({ ...b, [w.id]: e.target.value }))}
                    inputMode="decimal"
                    placeholder="0"
                  />
                </Field>
              ))}
            </div>
          </div>
          {error ? <div className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</div> : null}
          <PrimaryButton onClick={submit} disabled={busy}>{busy ? 'Creating…' : 'Create My Budget'}</PrimaryButton>
          <p className="text-center text-xs text-gray-500">No account. No cloud. PIN-locked and encrypted on this device.</p>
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
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-[#130B59] to-[#007D51] px-4 py-10">
      <Logo light />
      <h1 className="mt-6 text-xl font-extrabold text-white">Enter your PIN</h1>
      <p className="mt-1 text-sm text-white/75">Your budget is locked and encrypted.</p>
      <div className="mt-6 flex gap-2" aria-label="PIN progress">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className={`h-3.5 w-3.5 rounded-full ${i < pin.length ? 'bg-white' : 'bg-white/30'}`} />
        ))}
      </div>
      {error ? <div className="mt-4 rounded-xl bg-red-500/20 px-4 py-2 text-sm font-semibold text-red-100">{error}</div> : null}
      {biometricAvailable ? (
        <button
          type="button"
          onClick={() => void tryBiometric()}
          disabled={bioBusy || busy}
          className="mt-6 rounded-full bg-white px-7 py-3.5 text-base font-bold text-[#007D51] shadow-lg transition active:scale-95 disabled:opacity-50"
        >
          {bioBusy ? 'Checking…' : 'Use Fingerprint / Face Unlock'}
        </button>
      ) : null}
      <div className="mt-8 grid grid-cols-3 gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((k, idx) =>
          k === '' ? (
            <div key={idx} />
          ) : (
            <button
              key={idx}
              type="button"
              onClick={() => press(k)}
              disabled={busy}
              className="h-16 w-16 rounded-full bg-white/15 text-2xl font-bold text-white backdrop-blur transition active:bg-white/30 disabled:opacity-50"
            >
              {k === 'del' ? '⌫' : k}
            </button>
          ),
        )}
      </div>
      <button type="button" onClick={() => void tryUnlock(pin)} disabled={busy || pin.length < 4} className="mt-6 rounded-xl bg-white px-8 py-3 font-bold text-[#007D51] disabled:opacity-50">
        {busy ? 'Checking…' : 'Unlock'}
      </button>
    </div>
  )
}
