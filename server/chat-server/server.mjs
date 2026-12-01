/**
 * Asaan Hisab chat server — small and free. Node builtins only
 * (no npm packages), JSON file store. Runs on the owner's VPS.
 *
 * Owner's method, enforced HERE on the server:
 *   find a friend by phone number -> send a friend request ->
 *   chat opens ONLY after the other side accepts.
 * No message can be sent before acceptance (403). Blocked users
 * cannot message or send requests.
 *
 * Honest limits (also in README):
 * - No SMS code: there is no free SMS. A phone number is CLAIMED,
 *   not SMS-verified. The friend-request acceptance is the consent
 *   control: nobody can chat with you until you accept them.
 * - Messages pass through this server (TLS via Caddy). They are not
 *   end-to-end encrypted in v1. A device public key can be stored
 *   at registration for a future E2E upgrade.
 * - Retention: messages are deleted 30 days after sending, or 7
 *   days after the other side read them — whichever comes first.
 *   A cleanup sweep runs every hour.
 *
 * Run:  node server.mjs            (PORT env, default 8787)
 * Data: ./data.json  (DATA_FILE env to change)
 */
import http from 'node:http'
import { createHash, randomUUID, randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

const PORT = Number(process.env.PORT || 8787)
const DATA_FILE = process.env.DATA_FILE || new URL('./data.json', import.meta.url).pathname
const DAY_MS = 24 * 60 * 60 * 1000
const RETENTION_MS = 30 * DAY_MS
const READ_RETENTION_MS = 7 * DAY_MS

/* ---------------- store ---------------- */

function emptyStore() {
  return { users: {}, byPhone: {}, byHash: {}, requests: {}, messages: [] }
}

function loadStore() {
  try {
    if (existsSync(DATA_FILE)) {
      const parsed = JSON.parse(readFileSync(DATA_FILE, 'utf8'))
      if (parsed && typeof parsed === 'object') return { ...emptyStore(), ...parsed }
    }
  } catch {
    // start clean rather than crash
  }
  return emptyStore()
}

let store = loadStore()
let saveTimer = null
function saveStore() {
  if (saveTimer) return
  saveTimer = setTimeout(() => {
    saveTimer = null
    try {
      mkdirSync(dirname(DATA_FILE), { recursive: true })
      writeFileSync(DATA_FILE, JSON.stringify(store))
    } catch {
      // best effort — next change retries
    }
  }, 150)
}

/* ---------------- helpers ---------------- */

function sha256(text) {
  return createHash('sha256').update(text).digest('hex')
}

/** Normalize a Pakistani number to +923xxxxxxxxx. Returns '' when unusable. */
function normalizePhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '')
  if (!digits) return ''
  if (digits.startsWith('92') && digits.length === 12) return `+${digits}`
  if (digits.startsWith('0') && digits.length === 11) return `+92${digits.slice(1)}`
  if (digits.startsWith('3') && digits.length === 10) return `+92${digits}`
  return ''
}

function phoneHash(normalized) {
  return sha256(normalized)
}

// Owner privacy rule: other users NEVER see a phone number — name only.
// The phone is included only in self responses (/me, /register).
function publicUser(user) {
  return { id: user.id, name: user.name }
}

function selfUser(user) {
  return { id: user.id, phone: user.phone, name: user.name }
}

function areFriends(a, b) {
  const ua = store.users[a]
  return Boolean(ua && ua.friends.includes(b))
}

function isBlocked(byId, targetId) {
  const u = store.users[byId]
  return Boolean(u && u.blocked.includes(targetId))
}

function cleanup() {
  const now = Date.now()
  const before = store.messages.length
  store.messages = store.messages.filter((m) => {
    if (now - m.createdAt > RETENTION_MS) return false
    if (m.readAt && now - m.readAt > READ_RETENTION_MS) return false
    return true
  })
  if (store.messages.length !== before) saveStore()
}
setInterval(cleanup, 60 * 60 * 1000).unref?.()
cleanup()

/* ---------------- http ---------------- */

function send(res, status, body) {
  const text = JSON.stringify(body)
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  })
  res.end(text)
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = ''
    req.on('data', (chunk) => {
      data += chunk
      if (data.length > 1_000_000) req.destroy()
    })
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {})
      } catch {
        resolve({})
      }
    })
    req.on('error', () => resolve({}))
  })
}

function authUser(req) {
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  if (!token) return null
  const hash = sha256(token)
  for (const user of Object.values(store.users)) {
    if (user.tokenHash === hash) return user
  }
  return null
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://localhost')
  const path = url.pathname
  if (req.method === 'OPTIONS') return send(res, 204, {})

  try {
    if (req.method === 'GET' && path === '/health') {
      return send(res, 200, { ok: true, service: 'asaan-hisab-chat', users: Object.keys(store.users).length })
    }

    if (req.method === 'POST' && path === '/register') {
      const body = await readBody(req)
      const phone = normalizePhone(body.phone)
      const name = String(body.name || '').trim().slice(0, 60)
      if (!phone) return send(res, 400, { error: 'Please enter a correct mobile number, like 0300 1234567.' })
      if (!name) return send(res, 400, { error: 'Please enter your name.' })
      if (store.byPhone[phone]) return send(res, 409, { error: 'This number is already registered. If this is your number, it may already be set up on another phone.' })
      const token = randomBytes(32).toString('hex')
      const user = {
        id: randomUUID(),
        phone,
        name,
        publicKey: typeof body.publicKey === 'string' ? body.publicKey.slice(0, 4000) : '',
        tokenHash: sha256(token),
        friends: [],
        blocked: [],
        createdAt: Date.now(),
      }
      store.users[user.id] = user
      store.byPhone[phone] = user.id
      store.byHash[phoneHash(phone)] = user.id
      saveStore()
      return send(res, 200, { userId: user.id, phone, name, token })
    }

    const me = authUser(req)
    if (!me) return send(res, 401, { error: 'Please set up chat again on this phone.' })

    if (req.method === 'GET' && path === '/me') {
      return send(res, 200, { user: selfUser(me) })
    }

    if (req.method === 'POST' && path === '/me/name') {
      const body = await readBody(req)
      const name = String(body.name || '').trim().slice(0, 60)
      if (!name) return send(res, 400, { error: 'Please enter your name.' })
      me.name = name
      saveStore()
      return send(res, 200, { user: selfUser(me) })
    }

    if (req.method === 'GET' && path === '/find') {
      const phone = normalizePhone(url.searchParams.get('phone') || '')
      if (!phone) return send(res, 400, { error: 'Please enter a correct mobile number.' })
      const id = store.byPhone[phone]
      if (!id || id === me.id) return send(res, 404, { error: 'No Asaan Hisab user found with this number.' })
      const target = store.users[id]
      return send(res, 200, { user: publicUser(target), state: friendState(me, target) })
    }

    if (req.method === 'POST' && path === '/match-contacts') {
      const body = await readBody(req)
      const hashes = Array.isArray(body.hashes) ? body.hashes.filter((h) => typeof h === 'string').slice(0, 2000) : []
      const matches = []
      for (const hash of hashes) {
        const id = store.byHash[hash]
        if (!id || id === me.id) continue
        const target = store.users[id]
        if (!target) continue
        matches.push({ hash, user: publicUser(target), state: friendState(me, target) })
      }
      return send(res, 200, { matches })
    }

    if (req.method === 'POST' && path === '/requests') {
      const body = await readBody(req)
      const target = store.users[String(body.toUserId || '')]
      if (!target || target.id === me.id) return send(res, 404, { error: 'User not found.' })
      if (isBlocked(target.id, me.id)) return send(res, 403, { error: 'You cannot send a request to this person.' })
      if (isBlocked(me.id, target.id)) return send(res, 403, { error: 'You have blocked this person. Unblock them first.' })
      if (areFriends(me.id, target.id)) return send(res, 409, { error: 'You are already friends.' })
      const existing = Object.values(store.requests).find(
        (r) => r.status === 'pending' && ((r.from === me.id && r.to === target.id) || (r.from === target.id && r.to === me.id)),
      )
      if (existing) return send(res, 409, { error: 'A request is already waiting between you two.' })
      const request = { id: randomUUID(), from: me.id, to: target.id, status: 'pending', createdAt: Date.now() }
      store.requests[request.id] = request
      saveStore()
      return send(res, 200, { request: publicRequest(request) })
    }

    if (req.method === 'GET' && path === '/requests') {
      const incoming = []
      const outgoing = []
      for (const r of Object.values(store.requests)) {
        if (r.status !== 'pending') continue
        if (r.to === me.id) incoming.push(publicRequest(r))
        else if (r.from === me.id) outgoing.push(publicRequest(r))
      }
      incoming.sort((a, b) => b.createdAt - a.createdAt)
      outgoing.sort((a, b) => b.createdAt - a.createdAt)
      return send(res, 200, { incoming, outgoing })
    }

    const reqAction = /^\/requests\/([^/]+)\/(accept|decline|cancel)$/.exec(path)
    if (req.method === 'POST' && reqAction) {
      const request = store.requests[reqAction[1]]
      const action = reqAction[2]
      if (!request || request.status !== 'pending') return send(res, 404, { error: 'Request not found.' })
      if (action === 'accept') {
        if (request.to !== me.id) return send(res, 403, { error: 'Only the other person can accept this request.' })
        request.status = 'accepted'
        const from = store.users[request.from]
        if (from && !from.friends.includes(me.id)) from.friends.push(me.id)
        if (!me.friends.includes(request.from)) me.friends.push(request.from)
      } else if (action === 'decline') {
        if (request.to !== me.id) return send(res, 403, { error: 'Only the other person can decline this request.' })
        request.status = 'declined'
      } else {
        if (request.from !== me.id) return send(res, 403, { error: 'Only the sender can cancel this request.' })
        request.status = 'cancelled'
      }
      saveStore()
      return send(res, 200, { request: publicRequest(request) })
    }

    if (req.method === 'GET' && path === '/friends') {
      const friends = me.friends
        .map((id) => store.users[id])
        .filter(Boolean)
        .map((u) => {
          const unread = store.messages.filter((m) => m.to === me.id && m.from === u.id && !m.readAt && !m.deleted).length
          const thread = store.messages.filter((m) => (m.from === me.id && m.to === u.id) || (m.from === u.id && m.to === me.id))
          const last = thread[thread.length - 1]
          return {
            user: publicUser(u),
            unread,
            lastMessage: last ? { text: last.deleted ? '' : last.text, type: last.type, createdAt: last.createdAt, fromMe: last.from === me.id, deleted: Boolean(last.deleted) } : null,
          }
        })
        .sort((a, b) => (b.lastMessage?.createdAt ?? 0) - (a.lastMessage?.createdAt ?? 0))
      const totalUnread = friends.reduce((s, f) => s + f.unread, 0)
      const pendingIncoming = Object.values(store.requests).filter((r) => r.status === 'pending' && r.to === me.id).length
      return send(res, 200, { friends, totalUnread, pendingIncoming })
    }

    if (req.method === 'POST' && path === '/messages') {
      const body = await readBody(req)
      const target = store.users[String(body.toUserId || '')]
      if (!target || target.id === me.id) return send(res, 404, { error: 'User not found.' })
      if (!areFriends(me.id, target.id)) return send(res, 403, { error: 'You can chat only after your friend request is accepted.' })
      if (isBlocked(target.id, me.id) || isBlocked(me.id, target.id)) return send(res, 403, { error: 'You cannot message this person.' })
      const type = body.type === 'khata_reminder' ? 'khata_reminder' : 'text'
      const text = String(body.text || '').trim().slice(0, 2000)
      if (type === 'text' && !text) return send(res, 400, { error: 'Please write a message.' })
      let reminder = null
      if (type === 'khata_reminder') {
        const amount = Number(body.reminder?.amount)
        if (!Number.isFinite(amount) || amount <= 0) return send(res, 400, { error: 'Reminder amount is not correct.' })
        reminder = {
          amount: Math.round(amount),
          note: String(body.reminder?.note || '').slice(0, 300),
          date: String(body.reminder?.date || '').slice(0, 10),
        }
      }
      const message = {
        id: randomUUID(),
        from: me.id,
        to: target.id,
        type,
        text,
        reminder,
        createdAt: Date.now(),
        deliveredAt: null,
        readAt: null,
        deleted: false,
      }
      store.messages.push(message)
      saveStore()
      return send(res, 200, { message: publicMessage(message, me.id) })
    }

    if (req.method === 'GET' && path === '/messages') {
      const withId = url.searchParams.get('with') || ''
      const since = Number(url.searchParams.get('since') || 0)
      if (!store.users[withId]) return send(res, 404, { error: 'User not found.' })
      if (!areFriends(me.id, withId)) return send(res, 403, { error: 'You can chat only after your friend request is accepted.' })
      const now = Date.now()
      const thread = store.messages.filter(
        (m) => ((m.from === me.id && m.to === withId) || (m.from === withId && m.to === me.id)) && m.createdAt > since,
      )
      // Fetching = delivered for messages sent to me.
      for (const m of thread) {
        if (m.to === me.id && !m.deliveredAt) m.deliveredAt = now
      }
      saveStore()
      return send(res, 200, { messages: thread.map((m) => publicMessage(m, me.id)), serverTime: now })
    }

    if (req.method === 'POST' && path === '/messages/read') {
      const body = await readBody(req)
      const withId = String(body.withUserId || '')
      const now = Date.now()
      for (const m of store.messages) {
        if (m.to === me.id && m.from === withId && !m.readAt) {
          m.readAt = now
          if (!m.deliveredAt) m.deliveredAt = now
        }
      }
      saveStore()
      return send(res, 200, { ok: true })
    }

    const delMatch = /^\/messages\/([^/]+)\/delete$/.exec(path)
    if (req.method === 'POST' && delMatch) {
      const message = store.messages.find((m) => m.id === delMatch[1])
      if (!message) return send(res, 404, { error: 'Message not found.' })
      if (message.from !== me.id) return send(res, 403, { error: 'You can delete only your own messages for everyone.' })
      message.deleted = true
      message.text = ''
      message.reminder = null
      saveStore()
      return send(res, 200, { ok: true })
    }

    if (req.method === 'POST' && path === '/unfriend') {
      const body = await readBody(req)
      const targetId = String(body.userId || '')
      me.friends = me.friends.filter((id) => id !== targetId)
      const target = store.users[targetId]
      if (target) target.friends = target.friends.filter((id) => id !== me.id)
      saveStore()
      return send(res, 200, { ok: true })
    }

    if (req.method === 'POST' && path === '/block') {
      const body = await readBody(req)
      const targetId = String(body.userId || '')
      if (!store.users[targetId]) return send(res, 404, { error: 'User not found.' })
      if (!me.blocked.includes(targetId)) me.blocked.push(targetId)
      me.friends = me.friends.filter((id) => id !== targetId)
      const target = store.users[targetId]
      if (target) target.friends = target.friends.filter((id) => id !== me.id)
      // Cancel any waiting requests between the two.
      for (const r of Object.values(store.requests)) {
        if (r.status === 'pending' && ((r.from === me.id && r.to === targetId) || (r.from === targetId && r.to === me.id))) {
          r.status = 'cancelled'
        }
      }
      saveStore()
      return send(res, 200, { ok: true })
    }

    if (req.method === 'POST' && path === '/unblock') {
      const body = await readBody(req)
      const targetId = String(body.userId || '')
      me.blocked = me.blocked.filter((id) => id !== targetId)
      saveStore()
      return send(res, 200, { ok: true })
    }

    if (req.method === 'GET' && path === '/blocked') {
      const blocked = me.blocked.map((id) => store.users[id]).filter(Boolean).map(publicUser)
      return send(res, 200, { blocked })
    }

    return send(res, 404, { error: 'Not found.' })
  } catch (err) {
    return send(res, 500, { error: 'Server problem. Please try again.' })
  }
})

function friendState(me, target) {
  if (areFriends(me.id, target.id)) return 'friends'
  if (isBlocked(me.id, target.id)) return 'blocked_by_me'
  const pending = Object.values(store.requests).find(
    (r) => r.status === 'pending' && ((r.from === me.id && r.to === target.id) || (r.from === target.id && r.to === me.id)),
  )
  if (pending) return pending.from === me.id ? 'request_sent' : 'request_received'
  return 'none'
}

function publicRequest(r) {
  const from = store.users[r.from]
  const to = store.users[r.to]
  return {
    id: r.id,
    from: from ? publicUser(from) : { id: r.from, name: 'Unknown' },
    to: to ? publicUser(to) : { id: r.to, name: 'Unknown' },
    status: r.status,
    createdAt: r.createdAt,
  }
}

function publicMessage(m, viewerId) {
  return {
    id: m.id,
    fromMe: m.from === viewerId,
    type: m.type,
    text: m.deleted ? '' : m.text,
    reminder: m.deleted ? null : m.reminder,
    createdAt: m.createdAt,
    deliveredAt: m.deliveredAt,
    readAt: m.readAt,
    deleted: Boolean(m.deleted),
  }
}

server.listen(PORT, () => {
  console.log(`Asaan Hisab chat server listening on port ${PORT} (data: ${DATA_FILE})`)
})
