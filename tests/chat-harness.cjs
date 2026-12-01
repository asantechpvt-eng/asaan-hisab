/**
 * Chat server harness — runs server/chat-server/server.mjs locally and
 * proves the full friend/chat flow end to end.
 *
 * Run: node tests/chat-harness.cjs
 */
const { spawn } = require('node:child_process')
const { createHash } = require('node:crypto')
const path = require('node:path')

const PORT = 8799
const BASE = `http://127.0.0.1:${PORT}`
const DATA_FILE = '/tmp/ah-chat-harness-data.json'

let passed = 0
let failed = 0
function check(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  PASS ${name}`) }
  else { failed++; console.log(`  FAIL ${name} ${extra}`) }
}
function eq(name, actual, expected) {
  check(name, actual === expected, `(got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)})`)
}

async function call(method, url, { token, body } = {}) {
  const res = await fetch(`${BASE}${url}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  let json = null
  try { json = await res.json() } catch { /* empty */ }
  return { status: res.status, json }
}

async function main() {
  const server = spawn('node', [path.join(__dirname, '..', 'server', 'chat-server', 'server.mjs')], {
    env: { ...process.env, PORT: String(PORT), DATA_FILE },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  try {
    // wait for health
    for (let i = 0; i < 50; i++) {
      try {
        const h = await call('GET', '/health')
        if (h.status === 200) break
      } catch { /* not up yet */ }
      await new Promise((r) => setTimeout(r, 200))
    }

    console.log('== Register ==')
    const a = await call('POST', '/register', { body: { phone: '0300 1111111', name: 'Ahmed' } })
    eq('register A 200', a.status, 200)
    eq('register A normalized', a.json.phone, '+923001111111')
    const b = await call('POST', '/register', { body: { phone: '+92 300 2222222', name: 'Bilal' } })
    eq('register B 200', b.status, 200)
    const dup = await call('POST', '/register', { body: { phone: '03001111111', name: 'Copy' } })
    eq('duplicate register 409', dup.status, 409)
    const badPhone = await call('POST', '/register', { body: { phone: '123', name: 'X' } })
    eq('bad phone rejected', badPhone.status >= 400, true)

    const tokenA = a.json.token
    const tokenB = b.json.token
    const idA = a.json.userId
    const idB = b.json.userId

    console.log('== Auth ==')
    const badToken = await call('GET', '/friends', { token: 'wrong-token' })
    eq('bad token 401', badToken.status, 401)
    const noToken = await call('GET', '/friends')
    eq('no token 401', noToken.status, 401)

    console.log('== Find + request gate ==')
    const found = await call('GET', '/find?phone=03002222222', { token: tokenA })
    eq('find B 200', found.status, 200)
    eq('find state none', found.json.state, 'none')
    const msgBefore = await call('POST', '/messages', { token: tokenA, body: { toUserId: idB, text: 'hi' } })
    eq('message before accept 403', msgBefore.status, 403)
    const req = await call('POST', '/requests', { token: tokenA, body: { toUserId: idB } })
    eq('request sent', req.status, 200)
    const msgPending = await call('POST', '/messages', { token: tokenA, body: { toUserId: idB, text: 'hi' } })
    eq('message while pending 403', msgPending.status, 403)
    const inbox = await call('GET', '/requests', { token: tokenB })
    eq('B inbox has 1', inbox.json.incoming.length, 1)

    console.log('== Accept + messages + ticks ==')
    const accept = await call('POST', `/requests/${req.json.request.id}/accept`, { token: tokenB })
    eq('accept 200', accept.status, 200)
    const sent = await call('POST', '/messages', { token: tokenA, body: { toUserId: idB, text: 'Salam Bilal' } })
    eq('send after accept 200', sent.status, 200)
    const friendsB = await call('GET', '/friends', { token: tokenB })
    eq('B unread 1', friendsB.json.friends[0].unread, 1)
    eq('B total unread 1', friendsB.json.totalUnread, 1)
    const threadB = await call('GET', `/messages?with=${idA}`, { token: tokenB })
    eq('B thread has message', threadB.json.messages.length, 1)
    eq('message text exact', threadB.json.messages[0].text, 'Salam Bilal')
    eq('delivered tick set on fetch', Boolean(threadB.json.messages[0].deliveredAt), true)
    const read = await call('POST', '/messages/read', { token: tokenB, body: { withUserId: idA } })
    eq('mark read 200', read.status, 200)
    const threadA = await call('GET', `/messages?with=${idB}`, { token: tokenA })
    eq('A sees read tick', Boolean(threadA.json.messages[0].readAt), true)

    console.log('== Khata reminder card ==')
    const reminder = await call('POST', '/messages', {
      token: tokenA,
      body: { toUserId: idB, type: 'khata_reminder', text: '', reminder: { amount: 500000, note: 'Money pending between us', date: '2026-12-01' } },
    })
    eq('reminder sent 200', reminder.status, 200)
    const threadB2 = await call('GET', `/messages?with=${idA}&since=${threadB.json.serverTime}`, { token: tokenB })
    eq('reminder arrives', threadB2.json.messages.length, 1)
    eq('reminder type', threadB2.json.messages[0].type, 'khata_reminder')
    eq('reminder amount exact', threadB2.json.messages[0].reminder.amount, 500000)

    console.log('== Delete ==')
    const del = await call('POST', `/messages/${sent.json.message.id}/delete`, { token: tokenA })
    eq('delete own 200', del.status, 200)
    const threadB3 = await call('GET', `/messages?with=${idA}`, { token: tokenB })
    eq('deleted flag set', threadB3.json.messages[0].deleted, true)
    eq('deleted text cleared', threadB3.json.messages[0].text, '')
    const delOthers = await call('POST', `/messages/${reminder.json.message.id}/delete`, { token: tokenB })
    eq('delete others message rejected', delOthers.status >= 400, true)

    console.log('== Contacts match (hashes) ==')
    const hashB = createHash('sha256').update('+923002222222').digest('hex')
    const hashUnknown = createHash('sha256').update('+923009999999').digest('hex')
    const match = await call('POST', '/match-contacts', { token: tokenA, body: { hashes: [hashB, hashUnknown] } })
    eq('match found registered only', match.json.matches.length, 1)
    eq('match is B', match.json.matches[0].user.id, idB)

    console.log('== Decline / block / unfriend ==')
    const c = await call('POST', '/register', { body: { phone: '0300 3333333', name: 'Chand' } })
    const tokenC = c.json.token
    const idC = c.json.userId
    const reqC = await call('POST', '/requests', { token: tokenA, body: { toUserId: idC } })
    const decline = await call('POST', `/requests/${reqC.json.request.id}/decline`, { token: tokenC })
    eq('decline 200', decline.status, 200)
    const msgAfterDecline = await call('POST', '/messages', { token: tokenA, body: { toUserId: idC, text: 'hi' } })
    eq('message after decline 403', msgAfterDecline.status, 403)
    const reminderNonFriend = await call('POST', '/messages', {
      token: tokenA,
      body: { toUserId: idC, type: 'khata_reminder', text: '', reminder: { amount: 1000, note: 'x', date: '2026-12-01' } },
    })
    eq('reminder to non-friend 403', reminderNonFriend.status, 403)
    const block = await call('POST', '/block', { token: tokenB, body: { userId: idA } })
    eq('block 200', block.status, 200)
    const msgAfterBlock = await call('POST', '/messages', { token: tokenA, body: { toUserId: idB, text: 'hi' } })
    eq('message after block 403', msgAfterBlock.status, 403)
    const reqAfterBlock = await call('POST', '/requests', { token: tokenA, body: { toUserId: idB } })
    eq('request after block 403', reqAfterBlock.status, 403)
    const unblock = await call('POST', '/unblock', { token: tokenB, body: { userId: idA } })
    eq('unblock 200', unblock.status, 200)
    const unfriend = await call('POST', '/unfriend', { token: tokenA, body: { userId: idB } })
    eq('unfriend 200', unfriend.status, 200)
    const msgAfterUnfriend = await call('POST', '/messages', { token: tokenA, body: { toUserId: idB, text: 'hi' } })
    eq('message after unfriend 403', msgAfterUnfriend.status, 403)

    console.log(`\nRESULT: ${passed} passed, ${failed} failed`)
    process.exitCode = failed > 0 ? 1 : 0
  } finally {
    server.kill('SIGTERM')
  }
}

main().catch((e) => { console.error(e); process.exit(1) })
