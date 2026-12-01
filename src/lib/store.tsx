import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { AppData, VaultRecord } from './types'
import { decryptData, encryptData, encryptDataWithDeviceKey } from './crypto'
import { ensureDeviceKeyRaw, loadVault, saveVault } from './db'
import { generateReferralCode } from './plan'

export type VaultMode = 'device' | 'pin'

interface StoreState {
  data: AppData
  /** 'device' = no PIN set (vault encrypted with the device key); 'pin' = PIN lock active. */
  vaultMode: VaultMode
  /** Persist a mutated copy of the data (re-encrypts the whole vault). */
  update: (next: AppData) => Promise<void>
  /** Set a PIN for the first time (device mode -> pin mode). */
  setPin: (newPin: string) => Promise<void>
  /** Change the PIN (pin mode only; caller verifies the current PIN first). */
  changePin: (newPin: string) => Promise<void>
  /** Remove the PIN (pin mode -> device mode). Returns false if the PIN is wrong. */
  removePin: (currentPin: string) => Promise<boolean>
  /** True when the given PIN decrypts the current vault (pin mode only). */
  verifyPin: (pin: string) => Promise<boolean>
  exportBackup: () => Promise<VaultRecord>
  lock: () => void
}

const StoreContext = createContext<StoreState | null>(null)

export function useStore(): StoreState {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used inside StoreProvider')
  return ctx
}

interface Props {
  initialData: AppData
  initialMode: VaultMode
  /** Present in pin mode. */
  pin?: string
  salt?: string
  /** Present in device mode. */
  deviceKeyRaw?: Uint8Array
  onLock: () => void
  children: ReactNode
}

export function StoreProvider({ initialData, initialMode, pin, salt, deviceKeyRaw, onLock, children }: Props) {
  const [data, setData] = useState<AppData>(initialData)
  const [vaultMode, setVaultMode] = useState<VaultMode>(initialMode)
  const modeRef = useRef<VaultMode>(initialMode)
  const pinRef = useRef(pin ?? '')
  const saltRef = useRef(salt ?? '')
  const deviceKeyRef = useRef<Uint8Array | undefined>(deviceKeyRaw)

  const encryptCurrent = useCallback(async (next: AppData): Promise<VaultRecord> => {
    if (modeRef.current === 'pin') {
      const record = await encryptData(next, pinRef.current, saltRef.current || undefined)
      saltRef.current = record.salt
      return record
    }
    if (!deviceKeyRef.current) deviceKeyRef.current = await ensureDeviceKeyRaw()
    return encryptDataWithDeviceKey(next, deviceKeyRef.current)
  }, [])

  const update = useCallback(async (next: AppData) => {
    // Plan clock guard: trial starts on first save; lastSeenAt only moves
    // forward, so turning the device clock back cannot extend the trial.
    const now = Date.now()
    const stamped: AppData = {
      ...next,
      trialStartedAt: next.trialStartedAt ?? now,
      lastSeenAt: Math.max(next.lastSeenAt ?? 0, now),
      referralCode: next.referralCode ?? generateReferralCode(),
    }
    setData(stamped)
    const record = await encryptCurrent(stamped)
    await saveVault(record)
  }, [encryptCurrent])

  // Persist the trial start on first launch so it survives reloads.
  useEffect(() => {
    if (initialData.trialStartedAt == null) {
      void update(initialData)
    } else if ((initialData.lastSeenAt ?? 0) < Date.now()) {
      void update(initialData)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const setPin = useCallback(async (newPin: string) => {
    const record = await encryptData(data, newPin)
    pinRef.current = newPin
    saltRef.current = record.salt
    modeRef.current = 'pin'
    setVaultMode('pin')
    await saveVault(record)
  }, [data])

  const changePin = useCallback(async (newPin: string) => {
    const record = await encryptData(data, newPin)
    pinRef.current = newPin
    saltRef.current = record.salt
    modeRef.current = 'pin'
    setVaultMode('pin')
    await saveVault(record)
  }, [data])

  const verifyPin = useCallback(async (candidate: string) => {
    if (modeRef.current !== 'pin') return false
    if (candidate === pinRef.current) return true
    try {
      const record = await loadVault()
      if (!record || record.mode === 'device') return false
      await decryptData(record, candidate)
      return true
    } catch {
      return false
    }
  }, [])

  const removePin = useCallback(async (currentPin: string) => {
    if (!(await verifyPin(currentPin))) return false
    const raw = deviceKeyRef.current ?? (await ensureDeviceKeyRaw())
    deviceKeyRef.current = raw
    const record = await encryptDataWithDeviceKey(data, raw)
    modeRef.current = 'device'
    pinRef.current = ''
    saltRef.current = ''
    setVaultMode('device')
    await saveVault(record)
    return true
  }, [data, verifyPin])

  const exportBackup = useCallback(async () => {
    const record = await loadVault()
    if (!record) throw new Error('No backup data found.')
    return record
  }, [])

  const value = useMemo<StoreState>(
    () => ({ data, vaultMode, update, setPin, changePin, removePin, verifyPin, exportBackup, lock: onLock }),
    [data, vaultMode, update, setPin, changePin, removePin, verifyPin, exportBackup, onLock],
  )

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export { decryptData }
