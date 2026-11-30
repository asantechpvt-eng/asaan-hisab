import type { BiometricConfig } from './types'
import { fromBase64, toBase64 } from './crypto'
import { deleteBiometricConfig, loadBiometricConfig, saveBiometricConfig } from './db'

/**
 * Fingerprint / Face unlock via WebAuthn (platform authenticator).
 *
 * How it works: the PIN itself is never stored. A wrapped (AES-GCM
 * encrypted) copy of the PIN is kept in IndexedDB, outside the vault.
 *
 * - PRF mode (preferred): the wrapping key is derived with HKDF from the
 *   WebAuthn PRF extension output, which only the registered
 *   authenticator can produce after user verification. The wrapped PIN
 *   is cryptographically bound to that authenticator.
 * - Device mode (fallback when PRF is unavailable): the wrapping key is
 *   a random, non-extractable device key stored in IndexedDB, and a
 *   successful user-verification assertion gates unwrapping. This is a
 *   convenience lock for this device only — it does not add
 *   cryptographic strength beyond the biometric check, and the PIN
 *   remains the root of security for the vault.
 */

const RP_NAME = 'Asaan Hisab'
const HKDF_INFO = 'asaan-hisab-pin-wrap'

interface PrfResults {
  enabled?: boolean
  results?: { first?: ArrayBuffer }
}

function prfOf(cred: PublicKeyCredential): PrfResults | undefined {
  const ext = cred.getClientExtensionResults() as unknown as { prf?: PrfResults }
  return ext.prf
}

function randomBytes(n: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(n))
}

async function deriveWrapKeyFromPrf(prfOutput: ArrayBuffer, salt: Uint8Array): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', prfOutput, 'HKDF', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: salt as BufferSource, info: new TextEncoder().encode(HKDF_INFO) },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

async function wrapPin(pin: string, key: CryptoKey): Promise<{ iv: string; ciphertext: string }> {
  const iv = randomBytes(12)
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, new TextEncoder().encode(pin))
  return { iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(ct)) }
}

async function unwrapPin(wrapped: { iv: string; ciphertext: string }, key: CryptoKey): Promise<string> {
  const pt = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(wrapped.iv) as BufferSource },
    key,
    fromBase64(wrapped.ciphertext) as BufferSource,
  )
  return new TextDecoder().decode(pt)
}

/** True when this browser/device has a user-verifying platform authenticator. */
export async function isBiometricSupported(): Promise<boolean> {
  try {
    if (typeof window === 'undefined' || !('PublicKeyCredential' in window)) return false
    if (typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function') return false
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
  } catch {
    return false
  }
}

export async function getBiometricConfig(): Promise<BiometricConfig | undefined> {
  try {
    return await loadBiometricConfig()
  } catch {
    return undefined
  }
}

async function prfAssertion(credentialId: Uint8Array, prfSalt: Uint8Array): Promise<ArrayBuffer | undefined> {
  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge: randomBytes(32) as BufferSource,
      allowCredentials: [{ id: credentialId as BufferSource, type: 'public-key' }],
      userVerification: 'required',
      timeout: 60_000,
      extensions: { prf: { eval: { first: prfSalt as BufferSource } } } as AuthenticationExtensionsClientInputs,
    },
  })) as PublicKeyCredential | null
  if (!assertion) return undefined
  return prfOf(assertion)?.results?.first
}

/**
 * Register a platform credential and store a wrapped copy of the PIN.
 * The caller must have verified the PIN first. Returns the mode used.
 */
export async function enableBiometric(pin: string, userName: string): Promise<'prf' | 'device'> {
  const prfSalt = randomBytes(32)
  const created = (await navigator.credentials.create({
    publicKey: {
      challenge: randomBytes(32) as BufferSource,
      rp: { name: RP_NAME },
      user: {
        id: randomBytes(16) as BufferSource,
        name: userName || 'Asaan Hisab user',
        displayName: userName || 'Asaan Hisab user',
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'preferred',
      },
      timeout: 60_000,
      extensions: { prf: { eval: { first: prfSalt as BufferSource } } } as AuthenticationExtensionsClientInputs,
    },
  })) as PublicKeyCredential | null
  if (!created) throw new Error('Fingerprint setup was cancelled.')

  const credentialId = new Uint8Array(created.rawId)

  // Prefer PRF: output may come from create(), otherwise ask via an assertion.
  let prfOutput = prfOf(created)?.results?.first
  if (!prfOutput) {
    try {
      prfOutput = await prfAssertion(credentialId, prfSalt)
    } catch {
      prfOutput = undefined
    }
  }

  if (prfOutput) {
    const key = await deriveWrapKeyFromPrf(prfOutput, prfSalt)
    await saveBiometricConfig({
      mode: 'prf',
      credentialId: toBase64(credentialId),
      prfSalt: toBase64(prfSalt),
      wrappedPin: await wrapPin(pin, key),
      createdAt: Date.now(),
    })
    return 'prf'
  }

  // Fallback: device key + user-verification gate (convenience lock).
  const deviceKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
  await saveBiometricConfig({
    mode: 'device',
    credentialId: toBase64(credentialId),
    wrappedPin: await wrapPin(pin, deviceKey),
    deviceKey,
    createdAt: Date.now(),
  })
  return 'device'
}

/** Run a user-verification assertion and return the unwrapped PIN. Throws on failure/cancel. */
export async function unlockWithBiometric(): Promise<string> {
  const config = await loadBiometricConfig()
  if (!config) throw new Error('Fingerprint unlock is not set up.')
  const credentialId = fromBase64(config.credentialId)

  if (config.mode === 'prf') {
    if (!config.prfSalt) throw new Error('Fingerprint unlock data is incomplete. Please use your PIN.')
    const prfSalt = fromBase64(config.prfSalt)
    const output = await prfAssertion(credentialId, prfSalt)
    if (!output) throw new Error('Fingerprint unlock is not available on this browser anymore. Please use your PIN.')
    const key = await deriveWrapKeyFromPrf(output, prfSalt)
    return unwrapPin(config.wrappedPin, key)
  }

  // Device mode: assertion first (user verification), then unwrap with the device key.
  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge: randomBytes(32) as BufferSource,
      allowCredentials: [{ id: credentialId as BufferSource, type: 'public-key' }],
      userVerification: 'required',
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null
  if (!assertion) throw new Error('Fingerprint check was cancelled.')
  if (!config.deviceKey) throw new Error('Fingerprint unlock data is incomplete. Please use your PIN.')
  return unwrapPin(config.wrappedPin, config.deviceKey)
}

export async function disableBiometric(): Promise<void> {
  await deleteBiometricConfig()
}
