import type { ChatProfile } from './types'
import { APP_LINK } from './plan'

/**
 * Chat — the app's one online feature (friends + messages). It talks
 * to the AsanAI chat server (server/chat-server/). Everything else
 * in the app stays offline and encrypted on the phone; chat data
 * never touches the encrypted vault except the small profile
 * (number, name, token) saved in it.
 *
 * Owner's method: find by phone number -> friend request -> chat
 * only after accept. The server enforces this; the app only shows
 * what the server allows.
 *
 * Honest words shown in the app: messages pass through the AsanAI
 * server (not end-to-end encrypted in v1), the number is claimed
 * not SMS-verified, chat needs internet.
 */

/**
 * Chat server address. EMPTY = chat not switched on yet (the app
 * shows "Chat is not ready yet"). The owner/parent sets the real
 * VPS address here at deploy time, e.g. 'https://chat.asanaipos.com'.
 */
export const CHAT_SERVER_URL = 'https://asanaipos.com/chat-api'

export function chatReady(): boolean {
  return CHAT_SERVER_URL.trim().length > 0
}

/** Normalize a Pakistani number to +923xxxxxxxxx. Returns '' when unusable. */
export function normalizeChatPhone(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '')
  if (!digits) return ''
  if (digits.startsWith('92') && digits.length === 12) return `+${digits}`
  if (digits.startsWith('0') && digits.length === 11) return `+92${digits.slice(1)}`
  if (digits.startsWith('3') && digits.length === 10) return `+92${digits}`
  return ''
}

/** SHA-256 hex of a normalized number — contacts are matched by hash, never raw. */
export async function hashPhone(normalized: string): Promise<string> {
  const bytes = new TextEncoder().encode(normalized)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/* ---------------- invite (contacts without the app) ---------------- */

/** Simple invite words with the app link. Nothing auto-sends. */
export function inviteText(): string {
  return `I use Asaan Hisab to track my daily money. Try it free: ${APP_LINK}`
}

/** WhatsApp link that opens WhatsApp with the invite ready (user taps Send). */
export function inviteWhatsAppLink(phone: string): string {
  const normalized = normalizeChatPhone(phone)
  const digits = normalized.replace(/\D/g, '')
  return `https://wa.me/${digits}?text=${encodeURIComponent(inviteText())}`
}

/** SMS link that opens the messages app with the invite ready. */
export function inviteSmsLink(phone: string): string {
  const normalized = normalizeChatPhone(phone)
  return `sms:${normalized}?&body=${encodeURIComponent(inviteText())}`
}

/* ---------------- server types ---------------- */

export interface ChatUser {
  id: string
  phone: string
  name: string
}

export type FriendState = 'friends' | 'request_sent' | 'request_received' | 'blocked_by_me' | 'none'

export interface ChatRequest {
  id: string
  from: ChatUser
  to: ChatUser
  status: string
  createdAt: number
}

export interface ChatMessage {
  id: string
  fromMe: boolean
  type: 'text' | 'khata_reminder'
  text: string
  reminder: { amount: number; note: string; date: string } | null
  createdAt: number
  deliveredAt: number | null
  readAt: number | null
  deleted: boolean
}

export interface FriendRow {
  user: ChatUser
  unread: number
  lastMessage: { text: string; type: string; createdAt: number; fromMe: boolean; deleted: boolean } | null
}

export interface ContactMatch {
  hash: string
  user: ChatUser
  state: FriendState
}

export class ChatError extends Error {}

/* ---------------- api ---------------- */

async function api<T>(path: string, options: { method?: string; token?: string; body?: unknown } = {}): Promise<T> {
  if (!chatReady()) throw new ChatError('Chat is not ready yet. It will start when AsanAI turns it on.')
  let res: Response
  try {
    res = await fetch(`${CHAT_SERVER_URL.replace(/\/$/, '')}${path}`, {
      method: options.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    })
  } catch {
    throw new ChatError('No internet — chat needs internet.')
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string }
  if (!res.ok) throw new ChatError(data.error || 'Something went wrong. Please try again.')
  return data as T
}

export async function chatRegister(phone: string, name: string): Promise<ChatProfile> {
  const out = await api<{ userId: string; phone: string; name: string; token: string }>('/register', {
    method: 'POST',
    body: { phone, name },
  })
  return { userId: out.userId, phone: out.phone, displayName: out.name, token: out.token }
}

export async function chatFindByPhone(profile: ChatProfile, phone: string): Promise<{ user: ChatUser; state: FriendState }> {
  return api(`/find?phone=${encodeURIComponent(phone)}`, { token: profile.token })
}

export async function chatMatchContacts(profile: ChatProfile, hashes: string[]): Promise<ContactMatch[]> {
  const out = await api<{ matches: ContactMatch[] }>('/match-contacts', { method: 'POST', token: profile.token, body: { hashes } })
  return out.matches
}

export async function chatSendRequest(profile: ChatProfile, toUserId: string): Promise<void> {
  await api('/requests', { method: 'POST', token: profile.token, body: { toUserId } })
}

export async function chatRequests(profile: ChatProfile): Promise<{ incoming: ChatRequest[]; outgoing: ChatRequest[] }> {
  return api('/requests', { token: profile.token })
}

export async function chatRequestAction(profile: ChatProfile, requestId: string, action: 'accept' | 'decline' | 'cancel'): Promise<void> {
  await api(`/requests/${requestId}/${action}`, { method: 'POST', token: profile.token, body: {} })
}

export async function chatFriends(profile: ChatProfile): Promise<{ friends: FriendRow[]; totalUnread: number; pendingIncoming: number }> {
  return api('/friends', { token: profile.token })
}

export async function chatSendMessage(profile: ChatProfile, toUserId: string, text: string): Promise<ChatMessage> {
  const out = await api<{ message: ChatMessage }>('/messages', { method: 'POST', token: profile.token, body: { toUserId, text } })
  return out.message
}

export async function chatSendReminder(
  profile: ChatProfile,
  toUserId: string,
  reminder: { amount: number; note: string; date: string },
): Promise<ChatMessage> {
  const out = await api<{ message: ChatMessage }>('/messages', {
    method: 'POST',
    token: profile.token,
    body: { toUserId, type: 'khata_reminder', text: '', reminder },
  })
  return out.message
}

export async function chatThread(profile: ChatProfile, withUserId: string, since = 0): Promise<ChatMessage[]> {
  const out = await api<{ messages: ChatMessage[] }>(`/messages?with=${encodeURIComponent(withUserId)}&since=${since}`, { token: profile.token })
  return out.messages
}

export async function chatMarkRead(profile: ChatProfile, withUserId: string): Promise<void> {
  await api('/messages/read', { method: 'POST', token: profile.token, body: { withUserId } })
}

export async function chatDeleteMessage(profile: ChatProfile, messageId: string): Promise<void> {
  await api(`/messages/${messageId}/delete`, { method: 'POST', token: profile.token, body: {} })
}

export async function chatUnfriend(profile: ChatProfile, userId: string): Promise<void> {
  await api('/unfriend', { method: 'POST', token: profile.token, body: { userId } })
}

export async function chatBlock(profile: ChatProfile, userId: string): Promise<void> {
  await api('/block', { method: 'POST', token: profile.token, body: { userId } })
}

export async function chatUnblock(profile: ChatProfile, userId: string): Promise<void> {
  await api('/unblock', { method: 'POST', token: profile.token, body: { userId } })
}

export async function chatBlockedList(profile: ChatProfile): Promise<ChatUser[]> {
  const out = await api<{ blocked: ChatUser[] }>('/blocked', { token: profile.token })
  return out.blocked
}

export async function chatSetName(profile: ChatProfile, name: string): Promise<void> {
  await api('/me/name', { method: 'POST', token: profile.token, body: { name } })
}

/* ---------------- contacts picker ---------------- */

export interface PickedContact {
  name: string
  /** normalized +923… numbers */
  numbers: string[]
}

/**
 * Ask the user to pick contacts. Web: Contact Picker API
 * (navigator.contacts — the user picks, nothing is read silently).
 * Android app: the contacts plugin, also permission-based.
 * Returns null when neither is available (caller shows the honest
 * fallback + manual number entry).
 */
export async function pickContacts(): Promise<PickedContact[] | null> {
  // Web Contact Picker
  try {
    const nav = navigator as Navigator & {
      contacts?: { select: (props: string[], opts?: { multiple?: boolean }) => Promise<{ name?: string[]; tel?: string[] }[]> }
    }
    if (nav.contacts && typeof nav.contacts.select === 'function') {
      const picked = await nav.contacts.select(['name', 'tel'], { multiple: true })
      return picked
        .map((c) => ({
          name: (c.name?.[0] ?? '').trim(),
          numbers: (c.tel ?? []).map(normalizeChatPhone).filter(Boolean),
        }))
        .filter((c) => c.numbers.length > 0)
    }
  } catch {
    // user closed the picker or it is not allowed — fall through
  }
  // Capacitor (Android app)
  try {
    const mod = await import('@capacitor-community/contacts')
    const Contacts = (mod as { Contacts?: unknown }).Contacts as
      | {
          requestPermissions?: () => Promise<{ contacts?: string }>
          getContacts?: (opts: { projection: { name?: boolean; phones?: boolean } }) => Promise<{ contacts: { name?: { display?: string }; phones?: { number?: string }[] }[] }>
        }
      | undefined
    if (Contacts?.getContacts) {
      if (Contacts.requestPermissions) {
        const perm = await Contacts.requestPermissions()
        if (perm.contacts !== 'granted') return []
      }
      const result = await Contacts.getContacts({ projection: { name: true, phones: true } })
      return result.contacts
        .map((c) => ({
          name: (c.name?.display ?? '').trim(),
          numbers: (c.phones ?? []).map((p) => normalizeChatPhone(p.number ?? '')).filter(Boolean),
        }))
        .filter((c) => c.numbers.length > 0)
    }
  } catch {
    // plugin not available in this build — fall through
  }
  return null
}
