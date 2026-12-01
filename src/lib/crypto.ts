import type { AppData, VaultRecord } from './types'

const PBKDF2_ITERATIONS = 150_000

export function toBase64(bytes: Uint8Array): string {
  let binary = ''
  bytes.forEach((b) => { binary += String.fromCharCode(b) })
  return btoa(binary)
}

export function fromBase64(value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

async function deriveKey(pin: string, salt: Uint8Array): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function encryptData(data: AppData, pin: string, existingSalt?: string): Promise<VaultRecord> {
  const salt = existingSalt ? fromBase64(existingSalt) : crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveKey(pin, salt)
  const plaintext = new TextEncoder().encode(JSON.stringify(data))
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, plaintext)
  return {
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(ciphertext)),
    mode: 'pin',
  }
}

/* ---------- PIN-less ("device") mode ----------
 * When the user has not set a PIN, the vault is encrypted with a random
 * 256-bit device key whose raw bytes live in a separate IndexedDB store
 * (see db.ts). This keeps data encrypted at rest without forcing a PIN
 * on first launch. Setting a PIN re-encrypts the vault with a
 * PIN-derived key; removing the PIN re-encrypts back with this key. */

export function generateDeviceKeyRaw(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(32))
}

export async function importDeviceKey(raw: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', raw as BufferSource, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export async function encryptDataWithDeviceKey(data: AppData, rawKey: Uint8Array): Promise<VaultRecord> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await importDeviceKey(rawKey)
  const plaintext = new TextEncoder().encode(JSON.stringify(data))
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, plaintext)
  return {
    salt: '',
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(ciphertext)),
    mode: 'device',
  }
}

export async function decryptDataWithDeviceKey(record: VaultRecord, rawKey: Uint8Array): Promise<AppData> {
  const key = await importDeviceKey(rawKey)
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(record.iv) as BufferSource },
    key,
    fromBase64(record.ciphertext) as BufferSource,
  )
  return JSON.parse(new TextDecoder().decode(plaintext)) as AppData
}

/** Throws if the PIN is wrong (AES-GCM authentication fails). */
export async function decryptData(record: VaultRecord, pin: string): Promise<AppData> {
  const key = await deriveKey(pin, fromBase64(record.salt))
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(record.iv) as BufferSource },
    key,
    fromBase64(record.ciphertext) as BufferSource,
  )
  return JSON.parse(new TextDecoder().decode(plaintext)) as AppData
}

export function isValidPin(pin: string): boolean {
  return /^\d{4,6}$/.test(pin)
}
