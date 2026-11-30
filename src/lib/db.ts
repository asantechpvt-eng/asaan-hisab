import { openDB, type IDBPDatabase } from 'idb'
import type { VaultRecord } from './types'

const DB_NAME = 'asaan-hisab'
const VAULT_STORE = 'vault'
const RECEIPT_STORE = 'receipts'
const VAULT_KEY = 'data'

let dbPromise: Promise<IDBPDatabase> | null = null

function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, 1, {
      upgrade(db) {
        db.createObjectStore(VAULT_STORE)
        db.createObjectStore(RECEIPT_STORE)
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
