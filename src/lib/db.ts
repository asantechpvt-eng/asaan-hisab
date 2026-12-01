import { openDB, type IDBPDatabase } from 'idb'
import type { BiometricConfig, VaultRecord } from './types'
import { generateDeviceKeyRaw } from './crypto'

const DB_NAME = 'asaan-hisab'
const VAULT_STORE = 'vault'
const RECEIPT_STORE = 'receipts'
const BIOMETRIC_STORE = 'biometric'
const DEVICEKEY_STORE = 'devicekey'
const VAULT_KEY = 'data'
const BIOMETRIC_KEY = 'config'
const DEVICEKEY_KEY = 'raw'

let dbPromise: Promise<IDBPDatabase> | null = null

function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, 3, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          db.createObjectStore(VAULT_STORE)
          db.createObjectStore(RECEIPT_STORE)
        }
        if (oldVersion < 2) {
          db.createObjectStore(BIOMETRIC_STORE)
        }
        if (oldVersion < 3) {
          db.createObjectStore(DEVICEKEY_STORE)
        }
      },
    })
  }
  return dbPromise
}

export async function loadVault(): Promise<VaultRecord | undefined> {
  const db = await getDb()
  return (await db.get(VAULT_STORE, VAULT_KEY)) as VaultRecord | undefined
}

export async function saveVault(record: VaultRecord): Promise<void> {
  const db = await getDb()
  await db.put(VAULT_STORE, record, VAULT_KEY)
}

export async function deleteVault(): Promise<void> {
  const db = await getDb()
  await db.delete(VAULT_STORE, VAULT_KEY)
}

/** Raw bytes of the PIN-less device key (stored separately from the vault). */
export async function loadDeviceKeyRaw(): Promise<Uint8Array | undefined> {
  const db = await getDb()
  const value = (await db.get(DEVICEKEY_STORE, DEVICEKEY_KEY)) as Uint8Array | ArrayBuffer | undefined
  if (!value) return undefined
  return value instanceof Uint8Array ? value : new Uint8Array(value)
}

export async function saveDeviceKeyRaw(raw: Uint8Array): Promise<void> {
  const db = await getDb()
  await db.put(DEVICEKEY_STORE, raw, DEVICEKEY_KEY)
}

/** Returns the device key, generating and storing one on first use. */
export async function ensureDeviceKeyRaw(): Promise<Uint8Array> {
  const existing = await loadDeviceKeyRaw()
  if (existing) return existing
  const raw = generateDeviceKeyRaw()
  await saveDeviceKeyRaw(raw)
  return raw
}

export async function saveReceipt(id: string, blob: Blob): Promise<void> {
  const db = await getDb()
  await db.put(RECEIPT_STORE, blob, id)
}

export async function loadReceipt(id: string): Promise<Blob | undefined> {
  const db = await getDb()
  return (await db.get(RECEIPT_STORE, id)) as Blob | undefined
}

export async function deleteReceipt(id: string): Promise<void> {
  const db = await getDb()
  await db.delete(RECEIPT_STORE, id)
}

export async function loadBiometricConfig(): Promise<BiometricConfig | undefined> {
  const db = await getDb()
  return (await db.get(BIOMETRIC_STORE, BIOMETRIC_KEY)) as BiometricConfig | undefined
}

export async function saveBiometricConfig(config: BiometricConfig): Promise<void> {
  const db = await getDb()
  await db.put(BIOMETRIC_STORE, config, BIOMETRIC_KEY)
}

export async function deleteBiometricConfig(): Promise<void> {
  const db = await getDb()
  await db.delete(BIOMETRIC_STORE, BIOMETRIC_KEY)
}
