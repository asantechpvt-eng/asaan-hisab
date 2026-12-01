import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ChatProfile } from '../lib/types'
import { useStore } from '../lib/store'
import {
  ChatError,
  chatBlock,
  chatBlockedList,
  chatDeleteMessage,
  chatFindByPhone,
  chatFriends,
  chatMarkRead,
  chatMatchContacts,
  chatReady,
  chatRegister,
  chatRequestAction,
  chatRequests,
  chatSendMessage,
  chatSendRequest,
  chatSetName,
  chatThread,
  chatUnblock,
  chatUnfriend,
  hashPhone,
  inviteSmsLink,
  inviteWhatsAppLink,
  normalizeChatPhone,
  pickContacts,
  type ChatMessage,
  type ChatRequest,
  type ChatUser,
  type FriendRow,
  type PickedContact,
} from '../lib/chat'
import { formatDateLabel, formatPKR } from '../lib/format'
import { Avatar, Card, EmptyState, Field, GhostButton, Modal, Pill, PrimaryButton, SmallButton, inputCls } from '../components/ui'
import { Icon } from '../components/icons'

/**
 * Chat — friends + messages (the app's one online feature).
 * Owner's method: find by number -> request -> chat after accept.
 * Honest copy everywhere: needs internet, messages pass through
 * the AsanAI server, number is claimed not SMS-verified.
 */

type Tab = 'chats' | 'find' | 'requests'

function errText(e: unknown): string {
  if (e instanceof ChatError) return e.message
  return 'Something went wrong. Please try again.'
}

function timeLabel(ts: number): string {
  return new Date(ts).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' })
}

function dayLabel(ts: number): string {
  const d = new Date(ts)
  const today = new Date()
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)
  if (d.toDateString() === today.toDateString()) return 'Today'
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return formatDateLabel(`${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, '0')}-${`${d.getDate()}`.padStart(2, '0')}`)
}

export function ChatScreen() {
  const { data, update } = useStore()
  const profile = data.chatProfile

  if (!chatReady()) {
    return (
      <div className="space-y-5">
        <Card>
          <EmptyState icon="chat" title="Chat is not ready yet" body="AsanAI is setting up the chat server. Chat will start in a coming update — your money record stays safe on this phone." />
        </Card>
      </div>
    )
  }
  if (!profile) return <ChatSetup onDone={(p) => void update({ ...data, chatProfile: p })} />
  return <ChatHome profile={profile} />
}

function ChatSetup({ onDone }: { onDone: (p: ChatProfile) => void }) {
  const { data } = useStore()
  const [phone, setPhone] = useState('')
  const [name, setName] = useState(data.profileName || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function setup() {
    if (!normalizeChatPhone(phone)) return setError('Please enter a correct mobile number, like 0300 1234567.')
    if (!name.trim()) return setError('Please enter your name.')
    setBusy(true)
    try {
      const profile = await chatRegister(phone, name.trim())
      onDone(profile)
    } catch (e) {
      setError(errText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <Card>
        <div className="space-y-3.5">
          <Field label="Your mobile number">
            <input className={inputCls} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0300 1234567" />
          </Field>
          <Field label="Your name">
            <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
          </Field>
          {error ? <p className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</p> : null}
          <PrimaryButton onClick={() => void setup()} disabled={busy}>{busy ? 'Setting up…' : 'Start Chat'}</PrimaryButton>
        </div>
      </Card>
    </div>
  )
}

function SearchField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="flex items-center gap-2 rounded-full border border-[#e2e8e4] bg-[#f8faf9] px-3.5 transition focus-within:border-[#007D51] focus-within:bg-white focus-within:ring-4 focus-within:ring-[#007D51]/15">
      <Icon name="search" size={16} className="shrink-0 text-gray-400" strokeWidth={2.2} />
      <input
        className="w-full min-w-0 flex-1 bg-transparent py-2.5 text-sm text-[#222222] outline-none placeholder:text-gray-400"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
      {value ? (
        <button type="button" onClick={() => onChange('')} aria-label="Clear search" className="shrink-0 text-gray-400 transition active:scale-90">
          <Icon name="x" size={15} strokeWidth={2.4} />
        </button>
      ) : null}
    </div>
  )
}

function ChatHome({ profile }: { profile: ChatProfile }) {
  const [tab, setTab] = useState<Tab>('chats')
  const [openFriend, setOpenFriend] = useState<ChatUser | null>(null)
  const [friends, setFriends] = useState<FriendRow[]>([])
  const [totalUnread, setTotalUnread] = useState(0)
  const [pendingIncoming, setPendingIncoming] = useState(0)
  const [error, setError] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [query, setQuery] = useState('')

  const refresh = useCallback(async () => {
    try {
      const out = await chatFriends(profile)
      setFriends(out.friends)
      setTotalUnread(out.totalUnread)
      setPendingIncoming(out.pendingIncoming)
      setError('')
    } catch (e) {
      setError(errText(e))
    } finally {
      setLoaded(true)
    }
  }, [profile])

  useEffect(() => {
    void refresh()
    const timer = window.setInterval(() => void refresh(), 5000)
    return () => window.clearInterval(timer)
  }, [refresh])

  if (openFriend) {
    return <ChatThread profile={profile} friend={openFriend} onBack={() => { setOpenFriend(null); void refresh() }} />
  }

  const shownFriends = query.trim()
    ? friends.filter((f) => f.user.name.toLowerCase().includes(query.trim().toLowerCase()))
    : friends

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-1 rounded-full bg-[#e9efec] p-1">
        {([
          { id: 'chats' as Tab, label: 'Chats', badge: totalUnread },
          { id: 'find' as Tab, label: 'Find Friends', badge: 0 },
          { id: 'requests' as Tab, label: 'Requests', badge: pendingIncoming },
        ]).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`relative rounded-full py-2.5 text-[13px] font-extrabold transition active:scale-[0.98] ${tab === t.id ? 'bg-white text-[#007D51] shadow-[0_2px_8px_rgba(19,11,89,0.10)]' : 'text-gray-500'}`}
          >
            {t.label}
            {t.badge > 0 ? (
              <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#e11d48] px-1 text-[11px] font-extrabold text-white">{t.badge}</span>
            ) : null}
          </button>
        ))}
      </div>

      {error ? <div className="rounded-2xl bg-amber-50 px-3.5 py-2.5 text-sm font-semibold text-amber-800">{error}</div> : null}

      {tab === 'chats' ? (
        friends.length === 0 ? (
          <Card>
            <EmptyState icon="chat" title={loaded ? 'No chats yet' : 'Loading…'} body={loaded ? 'Add a friend by number or from your contacts, then chat here.' : undefined} />
            {loaded ? (
              <div className="px-4 pb-5">
                <PrimaryButton onClick={() => setTab('find')}>Find Friends</PrimaryButton>
              </div>
            ) : null}
          </Card>
        ) : (
          <div className="space-y-3">
            <SearchField value={query} onChange={setQuery} placeholder="Search chats" />
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-gray-400">All chats</span>
              <span className="text-[11px] font-bold text-gray-400">{shownFriends.length}</span>
            </div>
            {shownFriends.length === 0 ? (
              <p className="rounded-2xl bg-[#f8faf9] px-3.5 py-3 text-center text-[13px] text-gray-500">No chats match your search.</p>
            ) : (
              <Card className="!p-1.5">
                <div className="divide-y divide-[#eef2f0]">
                  {shownFriends.map((f) => (
                    <button key={f.user.id} type="button" onClick={() => setOpenFriend(f.user)} className="flex w-full items-center gap-3 px-2.5 py-3 text-left transition active:opacity-70">
                      <Avatar name={f.user.name} size={46} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[15px] font-bold leading-snug text-[#222222]">{f.user.name}</div>
                        <div className={`mt-0.5 truncate text-[13px] leading-snug ${f.unread > 0 ? 'font-semibold text-[#222222]' : 'text-gray-500'}`}>
                          {f.lastMessage
                            ? f.lastMessage.deleted
                              ? 'Message deleted'
                              : f.lastMessage.type === 'khata_reminder'
                                ? 'Money reminder'
                                : `${f.lastMessage.fromMe ? 'You: ' : ''}${f.lastMessage.text}`
                            : 'Say hello'}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        {f.lastMessage ? <span className={`text-[11px] ${f.unread > 0 ? 'font-bold text-[#007D51]' : 'text-gray-400'}`}>{timeLabel(f.lastMessage.createdAt)}</span> : null}
                        {f.unread > 0 ? (
                          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#007D51] px-1.5 text-[11px] font-extrabold text-white">{f.unread}</span>
                        ) : null}
                      </div>
                    </button>
                  ))}
                </div>
              </Card>
            )}
          </div>
        )
      ) : null}

      {tab === 'find' ? <FindFriends profile={profile} onChanged={() => void refresh()} /> : null}
      {tab === 'requests' ? <RequestsTab profile={profile} onChanged={() => void refresh()} /> : null}

      <ProfileCard profile={profile} />
    </div>
  )
}

function ProfileCard({ profile }: { profile: ChatProfile }) {
  const { data, update } = useStore()
  const [name, setName] = useState(profile.displayName)
  const [blocked, setBlocked] = useState<ChatUser[]>([])
  const [message, setMessage] = useState('')

  useEffect(() => {
    void chatBlockedList(profile).then(setBlocked).catch(() => undefined)
  }, [profile])

  async function saveName() {
    if (!name.trim()) return
    try {
      await chatSetName(profile, name.trim())
      await update({ ...data, chatProfile: { ...profile, displayName: name.trim() } })
      setMessage('Name saved.')
    } catch (e) {
      setMessage(errText(e))
    }
  }

  async function unblock(userId: string) {
    try {
      await chatUnblock(profile, userId)
      setBlocked(blocked.filter((b) => b.id !== userId))
    } catch (e) {
      setMessage(errText(e))
    }
  }

  return (
    <Card>
      <div className="flex items-center gap-3">
        <Avatar name={profile.displayName} size={48} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-extrabold leading-snug text-[#222222]">{profile.displayName}</div>
          <div className="mt-0.5 text-[12px] text-gray-400">My Chat Profile</div>
        </div>
      </div>
      <div className="mt-4 space-y-3.5 border-t border-[#eef2f0] pt-4">
        <Field label="Display name">
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <GhostButton onClick={() => void saveName()}>Save Name</GhostButton>
        {blocked.length > 0 ? (
          <div>
            <div className="text-[13px] font-bold text-[#222222]">Blocked people</div>
            <div className="mt-2 space-y-2">
              {blocked.map((b) => (
                <div key={b.id} className="flex items-center gap-3 rounded-2xl bg-[#f8faf9] px-3.5 py-2.5">
                  <Avatar name={b.name} size={34} />
                  <span className="min-w-0 flex-1 truncate text-sm font-bold text-[#222222]">{b.name}</span>
                  <SmallButton onClick={() => void unblock(b.id)}>Unblock</SmallButton>
                </div>
              ))}
            </div>
          </div>
        ) : null}
        {message ? <p className="text-sm font-semibold text-[#14532d]">{message}</p> : null}
        <p className="text-xs leading-relaxed text-gray-400">Messages pass through the AsanAI server and are deleted after 30 days, or 7 days after being read.</p>
      </div>
    </Card>
  )
}

function FindFriends({ profile, onChanged }: { profile: ChatProfile; onChanged: () => void }) {
  const [phone, setPhone] = useState('')
  const [found, setFound] = useState<{ user: ChatUser; state: string } | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [contacts, setContacts] = useState<PickedContact[] | null>(null)
  const [matches, setMatches] = useState<Map<string, { user: ChatUser; state: string }>>(new Map())
  const [contactsBusy, setContactsBusy] = useState(false)

  async function find() {
    setBusy(true)
    setError('')
    setFound(null)
    try {
      const out = await chatFindByPhone(profile, phone)
      setFound(out)
    } catch (e) {
      setError(errText(e))
    } finally {
      setBusy(false)
    }
  }

  async function addFriend(userId: string) {
    try {
      await chatSendRequest(profile, userId)
      setError('')
      if (found?.user.id === userId) setFound({ ...found, state: 'request_sent' })
      setMatches((prev) => {
        const next = new Map(prev)
        for (const [k, v] of next) if (v.user.id === userId) next.set(k, { ...v, state: 'request_sent' })
        return next
      })
      onChanged()
    } catch (e) {
      setError(errText(e))
    }
  }

  async function loadContacts() {
    setContactsBusy(true)
    setError('')
    try {
      const picked = await pickContacts()
      if (picked === null) {
        setError('Contacts cannot be opened here. You can still find a friend by number above.')
        return
      }
      setContacts(picked)
      const hashToNumber = new Map<string, string>()
      for (const c of picked) {
        for (const n of c.numbers) hashToNumber.set(await hashPhone(n), n)
      }
      const foundMatches = await chatMatchContacts(profile, [...hashToNumber.keys()])
      const map = new Map<string, { user: ChatUser; state: string }>()
      for (const m of foundMatches) {
        const number = hashToNumber.get(m.hash)
        if (number) map.set(number, { user: m.user, state: m.state })
      }
      setMatches(map)
    } catch (e) {
      setError(errText(e))
    } finally {
      setContactsBusy(false)
    }
  }

  const withApp = useMemo(() => {
    if (!contacts) return []
    return contacts
      .map((c) => ({ contact: c, match: c.numbers.map((n) => matches.get(n)).find(Boolean) }))
      .filter((x) => x.match)
  }, [contacts, matches])

  const withoutApp = useMemo(() => {
    if (!contacts) return []
    return contacts.filter((c) => !c.numbers.some((n) => matches.has(n)))
  }, [contacts, matches])

  function stateButton(user: ChatUser, state: string) {
    if (state === 'friends') return <Pill tone="green">Friends</Pill>
    if (state === 'request_sent') return <Pill tone="amber">Request sent</Pill>
    if (state === 'request_received') return <Pill tone="amber">They sent you a request</Pill>
    if (state === 'blocked_by_me') return <Pill tone="red">Blocked</Pill>
    return <SmallButton onClick={() => void addFriend(user.id)}>Add Friend</SmallButton>
  }

  return (
    <div className="space-y-5">
      <Card>
        <div className="text-[15px] font-extrabold text-[#222222]">Find by Number</div>
        <div className="mt-3.5 space-y-3.5">
          <Field label="Mobile number">
            <input className={inputCls} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0300 1234567" />
          </Field>
          <PrimaryButton onClick={() => void find()} disabled={busy}>{busy ? 'Searching…' : 'Search'}</PrimaryButton>
          {found ? (
            <div className="flex items-center gap-3 rounded-2xl bg-[#f8faf9] px-3.5 py-3">
              <Avatar name={found.user.name} size={42} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-extrabold text-[#222222]">{found.user.name}</div>
              </div>
              {stateButton(found.user, found.state)}
            </div>
          ) : null}
        </div>
      </Card>

      <Card>
        <div className="text-[15px] font-extrabold text-[#222222]">Friends from Contacts</div>
        <p className="mt-1 text-sm text-gray-500">See which of your saved contacts already use Asaan Hisab. Numbers are checked as secret codes (hashes) — your contact list never leaves this phone.</p>
        <div className="mt-3.5">
          <PrimaryButton onClick={() => void loadContacts()} disabled={contactsBusy}>{contactsBusy ? 'Checking…' : 'Find Friends from Contacts'}</PrimaryButton>
        </div>

        {contacts !== null && withApp.length === 0 && withoutApp.length === 0 ? (
          <p className="mt-3 text-sm text-gray-500">No contacts picked.</p>
        ) : null}

        {withApp.length > 0 ? (
          <div className="mt-4 space-y-2">
            <div className="text-sm font-bold text-[#222222]">Friends on Asaan Hisab</div>
            {withApp.map(({ contact, match }) => (
              <div key={contact.numbers[0]} className="flex items-center gap-3 rounded-2xl bg-[#f8faf9] px-3.5 py-2.5">
                <Avatar name={contact.name || match!.user.name} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-[#222222]">{contact.name || match!.user.name}</div>
                  <div className="truncate text-xs text-gray-400">On Asaan Hisab as {match!.user.name}</div>
                </div>
                {stateButton(match!.user, match!.state)}
              </div>
            ))}
          </div>
        ) : null}

        {withoutApp.length > 0 ? (
          <div className="mt-4 space-y-2">
            <div className="text-sm font-bold text-[#222222]">Invite Friends</div>
            <p className="text-xs text-gray-400">These contacts do not have the app yet. Invite opens WhatsApp or SMS with a ready message — nothing sends by itself.</p>
            {withoutApp.map((c) => (
              <div key={c.numbers[0]} className="flex items-center gap-3 rounded-2xl bg-[#f8faf9] px-3.5 py-2.5">
                <Avatar name={c.name} size={42} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-[#222222]">{c.name}</div>
                  <div className="text-xs text-gray-400">Not on Asaan Hisab yet</div>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <a href={inviteWhatsAppLink(c.numbers[0])} target="_blank" rel="noreferrer" className="rounded-full bg-[#007D51] px-3.5 py-2 text-xs font-extrabold text-white transition active:scale-95">WhatsApp</a>
                  <a href={inviteSmsLink(c.numbers[0])} className="rounded-full bg-[#eef3f0] px-3.5 py-2 text-xs font-extrabold text-[#130B59] transition active:scale-95">SMS</a>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </Card>

      {error ? <div className="rounded-2xl bg-amber-50 px-3.5 py-2.5 text-sm font-semibold text-amber-800">{error}</div> : null}
    </div>
  )
}

function RequestsTab({ profile, onChanged }: { profile: ChatProfile; onChanged: () => void }) {
  const [incoming, setIncoming] = useState<ChatRequest[]>([])
  const [outgoing, setOutgoing] = useState<ChatRequest[]>([])
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const out = await chatRequests(profile)
      setIncoming(out.incoming)
      setOutgoing(out.outgoing)
      setError('')
    } catch (e) {
      setError(errText(e))
    }
  }, [profile])

  useEffect(() => {
    void load()
    const timer = window.setInterval(() => void load(), 5000)
    return () => window.clearInterval(timer)
  }, [load])

  async function act(id: string, action: 'accept' | 'decline' | 'cancel') {
    try {
      await chatRequestAction(profile, id, action)
      await load()
      onChanged()
    } catch (e) {
      setError(errText(e))
    }
  }

  return (
    <div className="space-y-5">
      {error ? <div className="rounded-2xl bg-amber-50 px-3.5 py-2.5 text-sm font-semibold text-amber-800">{error}</div> : null}
      <Card>
        <div className="text-[15px] font-extrabold text-[#222222]">Requests for You</div>
        {incoming.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-[#f8faf9] px-3.5 py-3 text-center text-[13px] text-gray-500">No new requests.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {incoming.map((r) => (
              <div key={r.id} className="flex items-center gap-3 rounded-2xl bg-[#f8faf9] px-3.5 py-2.5">
                <Avatar name={r.from.name} size={42} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-[#222222]">{r.from.name}</div>
                  <div className="text-xs text-gray-400">Wants to chat with you</div>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <SmallButton tone="primary" onClick={() => void act(r.id, 'accept')}>Accept</SmallButton>
                  <SmallButton tone="danger" onClick={() => void act(r.id, 'decline')}>Decline</SmallButton>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
      <Card>
        <div className="text-[15px] font-extrabold text-[#222222]">Requests You Sent</div>
        {outgoing.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-[#f8faf9] px-3.5 py-3 text-center text-[13px] text-gray-500">No waiting requests.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {outgoing.map((r) => (
              <div key={r.id} className="flex items-center gap-3 rounded-2xl bg-[#f8faf9] px-3.5 py-2.5">
                <Avatar name={r.to.name} size={42} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-[#222222]">{r.to.name}</div>
                  <div className="text-xs text-gray-400">Waiting for accept</div>
                </div>
                <SmallButton tone="danger" onClick={() => void act(r.id, 'cancel')}>Cancel</SmallButton>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}

function ChatThread({ profile, friend, onBack }: { profile: ChatProfile; friend: ChatUser; onBack: () => void }) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [showMenu, setShowMenu] = useState(false)
  const [confirmBlock, setConfirmBlock] = useState(false)
  const [confirmUnfriend, setConfirmUnfriend] = useState(false)
  const [hiddenIds, setHiddenIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(`asaan-hisab-chat-hidden-${friend.id}`) ?? '[]') as string[]
    } catch {
      return []
    }
  })
  const bottomRef = useRef<HTMLDivElement>(null)
  const lastSeenRef = useRef(0)

  const load = useCallback(async () => {
    try {
      const fresh = await chatThread(profile, friend.id, lastSeenRef.current)
      if (fresh.length > 0) {
        lastSeenRef.current = Math.max(lastSeenRef.current, ...fresh.map((m) => m.createdAt))
        setMessages((prev) => {
          const byId = new Map(prev.map((m) => [m.id, m]))
          for (const m of fresh) byId.set(m.id, m)
          return [...byId.values()].sort((a, b) => a.createdAt - b.createdAt)
        })
        void chatMarkRead(profile, friend.id).catch(() => undefined)
      }
      setError('')
    } catch (e) {
      setError(errText(e))
    }
  }, [profile, friend.id])

  useEffect(() => {
    lastSeenRef.current = 0
    setMessages([])
    void load()
    const timer = window.setInterval(() => void load(), 5000)
    return () => window.clearInterval(timer)
  }, [load])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length])

  async function send() {
    const text = draft.trim()
    if (!text) return
    setDraft('')
    try {
      const message = await chatSendMessage(profile, friend.id, text)
      lastSeenRef.current = Math.max(lastSeenRef.current, message.createdAt)
      setMessages((prev) => [...prev, message])
    } catch (e) {
      setError(errText(e))
      setDraft(text)
    }
  }

  async function deleteForEveryone(id: string) {
    try {
      await chatDeleteMessage(profile, id)
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, deleted: true, text: '', reminder: null } : m)))
    } catch (e) {
      setError(errText(e))
    }
  }

  function deleteForMe(id: string) {
    const next = [...hiddenIds, id]
    setHiddenIds(next)
    try {
      localStorage.setItem(`asaan-hisab-chat-hidden-${friend.id}`, JSON.stringify(next))
    } catch {
      // storage full — hiding still works for this visit
    }
  }

  async function doBlock() {
    try {
      await chatBlock(profile, friend.id)
      onBack()
    } catch (e) {
      setError(errText(e))
    }
  }

  async function doUnfriend() {
    try {
      await chatUnfriend(profile, friend.id)
      onBack()
    } catch (e) {
      setError(errText(e))
    }
  }

  const visible = useMemo(() => {
    const list = messages.filter((m) => !hiddenIds.includes(m.id))
    if (!search.trim()) return list
    const q = search.trim().toLowerCase()
    return list.filter((m) => m.text.toLowerCase().includes(q) || (m.reminder?.note ?? '').toLowerCase().includes(q))
  }, [messages, hiddenIds, search])

  let lastDay = ''

  return (
    <div className="flex min-h-[70vh] flex-col space-y-4">
      <div className="flex items-center gap-3">
        <button type="button" onClick={onBack} aria-label="Back" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e6ece9] bg-white text-[#130B59] card-shadow transition active:scale-95">
          <Icon name="back" size={19} strokeWidth={2.2} />
        </button>
        <Avatar name={friend.name} size={42} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-bold leading-snug text-[#222222]">{friend.name}</div>
        </div>
        <button type="button" onClick={() => setShowMenu(!showMenu)} aria-label="Chat options" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e6ece9] bg-white text-[#130B59] card-shadow transition active:scale-95">
          <Icon name="dots" size={19} strokeWidth={2.2} />
        </button>
      </div>

      {showMenu ? (
        <Card className="!p-3">
          <div className="space-y-2">
            <GhostButton onClick={() => setConfirmUnfriend(true)}>Remove Friend</GhostButton>
            <GhostButton danger onClick={() => setConfirmBlock(true)}>Block</GhostButton>
          </div>
        </Card>
      ) : null}

      <SearchField value={search} onChange={setSearch} placeholder="Search in this chat" />

      {error ? <div className="rounded-2xl bg-amber-50 px-3.5 py-2.5 text-sm font-semibold text-amber-800">{error}</div> : null}

      <div className="flex-1 space-y-2.5">
        {visible.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-400">{search ? 'No messages match your search.' : 'No messages yet. Say hello!'}</p>
        ) : null}
        {visible.map((m) => {
          const day = dayLabel(m.createdAt)
          const showDay = day !== lastDay
          lastDay = day
          return (
            <div key={m.id}>
              {showDay ? (
                <div className="flex justify-center py-2">
                  <span className="rounded-full bg-[#e9efec] px-3 py-1 text-[11px] font-bold text-gray-500">{day}</span>
                </div>
              ) : null}
              <div className={`flex ${m.fromMe ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[80%] rounded-[18px] px-3.5 py-2.5 ${m.fromMe ? 'rounded-br-md bg-[#007D51] text-white' : 'rounded-bl-md border border-[#eef2f0] bg-white text-[#222222] card-shadow'}`}>
                  {m.deleted ? (
                    <p className={`text-sm italic ${m.fromMe ? 'text-white/80' : 'text-gray-400'}`}>This message was deleted</p>
                  ) : m.type === 'khata_reminder' && m.reminder ? (
                    <div>
                      <div className={`flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide ${m.fromMe ? 'text-white/80' : 'text-[#b45309]'}`}>
                        <Icon name="bell" size={13} strokeWidth={2.4} /> Money Reminder
                      </div>
                      <div className="mt-1 text-[17px] font-extrabold">{formatPKR(m.reminder.amount)}</div>
                      {m.reminder.note ? <div className={`text-sm ${m.fromMe ? 'text-white/90' : 'text-gray-600'}`}>{m.reminder.note}</div> : null}
                      {m.reminder.date ? <div className={`text-xs ${m.fromMe ? 'text-white/70' : 'text-gray-400'}`}>{formatDateLabel(m.reminder.date)}</div> : null}
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap text-sm leading-relaxed">{m.text}</p>
                  )}
                  <div className={`mt-1 flex items-center justify-end gap-1.5 text-[11px] ${m.fromMe ? 'text-white/75' : 'text-gray-400'}`}>
                    <span>{timeLabel(m.createdAt)}</span>
                    {m.fromMe && !m.deleted ? (
                      m.readAt ? (
                        <span className="flex items-center gap-0.5 font-bold"><Icon name="checkDouble" size={13} strokeWidth={2.4} /> Read</span>
                      ) : m.deliveredAt ? (
                        <span className="flex items-center gap-0.5"><Icon name="checkDouble" size={13} strokeWidth={2.2} /> Delivered</span>
                      ) : (
                        <span className="flex items-center gap-0.5"><Icon name="check" size={13} strokeWidth={2.2} /> Sent</span>
                      )
                    ) : null}
                  </div>
                  {!m.deleted ? (
                    <div className="mt-1.5 flex justify-end gap-2">
                      {m.fromMe ? (
                        <button type="button" onClick={() => void deleteForEveryone(m.id)} className={`text-[11px] font-bold ${m.fromMe ? 'text-white/85' : 'text-[#e11d48]'}`}>Delete for everyone</button>
                      ) : null}
                      <button type="button" onClick={() => deleteForMe(m.id)} className={`text-[11px] font-bold ${m.fromMe ? 'text-white/85' : 'text-gray-400'}`}>Delete for me</button>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          )
        })}
        <div ref={bottomRef} />
      </div>

      <div className="sticky bottom-24 flex items-center gap-1.5 rounded-full border border-[#e2e8e4] bg-white p-1.5 card-shadow">
        <input
          className="min-w-0 flex-1 bg-transparent px-3 py-2 text-[15px] text-[#222222] outline-none placeholder:text-gray-400"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') void send() }}
          placeholder="Write a message"
        />
        <button type="button" onClick={() => void send()} aria-label="Send" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#007D51] text-white shadow-[0_6px_16px_rgba(0,125,81,0.35)] transition active:scale-95">
          <Icon name="send" size={18} strokeWidth={2.2} />
        </button>
      </div>

      {confirmBlock ? (
        <Modal title="Block this person?" onClose={() => setConfirmBlock(false)}>
          <p className="text-sm leading-relaxed text-gray-600">They will not be able to message you or send you requests. You can unblock later from your chat profile.</p>
          <div className="mt-5 space-y-2.5">
            <GhostButton danger onClick={() => void doBlock()}>Yes, Block</GhostButton>
            <GhostButton onClick={() => setConfirmBlock(false)}>Cancel</GhostButton>
          </div>
        </Modal>
      ) : null}

      {confirmUnfriend ? (
        <Modal title="Remove this friend?" onClose={() => setConfirmUnfriend(false)}>
          <p className="text-sm leading-relaxed text-gray-600">Chat will close for both of you. To chat again, a new request must be accepted.</p>
          <div className="mt-5 space-y-2.5">
            <GhostButton danger onClick={() => void doUnfriend()}>Yes, Remove</GhostButton>
            <GhostButton onClick={() => setConfirmUnfriend(false)}>Cancel</GhostButton>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
