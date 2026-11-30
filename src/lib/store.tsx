import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import type { AppData, VaultRecord } from './types'
import { decryptData, encryptData } from './crypto'
import { loadVault, saveVault } from './db'

interface StoreState {
  data: AppData
  /** Persist a mutated copy of the data (re-encrypts the whole vault). */
  update: (next: AppData) => Promise<void>
  changePin: (newPin: string) => Promise<void>
  /** True when the given PIN decrypts the current vault (used before sensitive settings changes). */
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
  pin: string
  salt: string
  onLock: () => void
  children: ReactNode
}

export function StoreProvider({ initialData, pin, salt, onLock, children }: Props) {
  const [data, setData] = useState<AppData>(initialData)
  const pinRef = useRef(pin)
  const saltRef = useRef(salt)

  const update = useCallback(async (next: AppData) => {
    setData(next)
    const record = await encryptData(next, pinRef.current, saltRef.current)
    saltRef.current = record.salt
    await saveVault(record)
  }, [])

  const changePin = useCallback(async (newPin: string) => {
    const record = await encryptData(data, newPin)
    pinRef.current = newPin
    saltRef.current = record.salt
    await saveVault(record)
  }, [data])

  const verifyPin = useCallback(async (pin: string) => {
    if (pin === pinRef.current) return true
    try {
      const record = await loadVault()
      if (!record) return false
      await decryptData(record, pin)
      return true
    } catch {
      return false
    }
  }, [])

  const exportBackup = useCallback(async () => {
    const record = await loadVault()
    if (!record) throw new Error('No backup data found.')
    return record
  }, [])

  const value = useMemo<StoreState>(
    () => ({ data, update, changePin, verifyPin, exportBackup, lock: onLock }),
    [data, update, changePin, verifyPin, exportBackup, onLock],
  )

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export { decryptData }
