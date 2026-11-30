import { openDB, type IDBPDatabase } from 'idb'
import type { BiometricConfig, VaultRecord } from './types'

const DB_NAME = 'asaan-hisab'
const VAULT_STORE = 'vault'
const RECEIPT_STORE = 'receipts'
const BIOMETRIC_STORE = 'biometric'
const VAULT_KEY = 'data'
const BIOMETRIC_KEY = 'config'

let dbPromise: Promise<IDBPDatabase> | null = null

function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, 2, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          db.createObjectStore(VAULT_STORE)
          db.createObjectStore(RECEIPT_STORE)
        }
        if (oldVersion < 2) {
          db.createObjectStore(BIOMETRIC_STORE)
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
