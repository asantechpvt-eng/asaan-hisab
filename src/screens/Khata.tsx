import { useMemo, useRef, useState } from 'react'
import type { KhataDirection, Person, Transaction } from '../lib/types'
import { useStore } from '../lib/store'
import { dueCountdown, isOldUdhaar, khataEntries, khataTotals, normalizePhonePK, personBalance, personDueCountdown, personUdhaarAge, udhaarAgeDays, whatsappLink } from '../lib/features'
import { buildSharedKhata, decodeSharedKhata, encodeSharedKhata, importSharedKhata, previewSharedKhataImport, sharedKhataStatement, type SharedKhataFile } from '../lib/sharedKhata'
import { ChatError, chatFindByPhone, chatReady, chatSendReminder } from '../lib/chat'
import { downloadBlob } from '../lib/cardImage'
import { formatDateLabel, formatPKR, parseRupees, paisaToInput, todayISO } from '../lib/format'
import { uid } from '../lib/defaults'
import { Avatar, Card, EmptyState, Field, GhostButton, HeroCard, HeroPill, IconTile, Modal, Pill, PrimaryButton, SectionHeader, SmallButton, inputCls } from '../components/ui'
import { Icon } from '../components/icons'

export function KhataScreen() {
  const { data, update } = useStore()
  const totals = useMemo(() => khataTotals(data), [data])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showAddPerson, setShowAddPerson] = useState(false)
  const [showImport, setShowImport] = useState(false)
  const [personName, setPersonName] = useState('')
  const [personPhone, setPersonPhone] = useState('')
  const [error, setError] = useState('')

  const selected = data.people.find((p) => p.id === selectedId) ?? null

  async function addPerson() {
    setError('')
    if (!personName.trim()) return setError('Please enter the person\'s name.')
    const person: Person = { id: uid(), name: personName.trim(), phone: personPhone.trim() || undefined, createdAt: Date.now() }
    await update({ ...data, people: [...data.people, person] })
    setPersonName('')
    setPersonPhone('')
    setShowAddPerson(false)
    setSelectedId(person.id)
  }

  if (selected) {
    return <PersonDetail person={selected} onBack={() => setSelectedId(null)} />
  }

  const net = totals.receivable - totals.payable

  return (
    <div className="space-y-4">
      <HeroCard>
        <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">Money Summary</div>
        <div className="mt-1.5 text-[30px] font-extrabold leading-none tracking-tight">
          {net >= 0 ? '+' : '−'}{formatPKR(Math.abs(net))}
        </div>
        <div className="mt-1.5 text-xs font-medium text-white/75">{net >= 0 ? 'People owe you more than you owe them' : 'You owe people more than they owe you'}</div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <HeroPill label="To Get" value={formatPKR(totals.receivable)} icon="arrowDown" />
          <HeroPill label="To Pay" value={formatPKR(totals.payable)} icon="arrowUp" />
        </div>
      </HeroCard>

      {data.people.length === 0 ? (
        <Card>
          <EmptyState icon="book" title="No people in your list yet" body="Add a person to track money you gave or received." />
        </Card>
      ) : (
        <div className="space-y-3">
          {[...data.people]
            .sort((a, b) => {
              const da = personDueCountdown(data, a.id)
              const db = personDueCountdown(data, b.id)
              const rank = (c: typeof da) => (c?.overdue ? 0 : c?.dueToday ? 1 : c ? 2 : 3)
              return rank(da) - rank(db)
            })
            .map((p) => {
            const balance = personBalance(data, p.id)
            const countdown = personDueCountdown(data, p.id)
            const age = personUdhaarAge(data, p.id)
            return (
              <button key={p.id} type="button" onClick={() => setSelectedId(p.id)} className="block w-full text-left">
                <Card className="flex items-center gap-3.5 !p-4">
                  <Avatar name={p.name} size={50} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-extrabold text-[#222222]">{p.name}</div>
                    <div className="truncate text-xs font-medium text-gray-400">{p.phone ?? 'No phone saved'}</div>
                    <span className="mt-1.5 flex flex-wrap gap-1.5">
                      {countdown ? (
                        <Pill tone={countdown.overdue ? 'red' : countdown.dueToday ? 'amber' : 'neutral'}>Money back: {countdown.label}</Pill>
                      ) : null}
                      {age != null ? (
                        <Pill tone={isOldUdhaar(age) ? 'red' : 'neutral'}>{age} day{age === 1 ? '' : 's'} old</Pill>
                      ) : null}
                    </span>
                  </div>
                  {balance > 0 ? (
                    <div className="shrink-0 text-right">
                      <div className="font-extrabold text-[#007D51]">{formatPKR(balance)}</div>
                      <div className="text-[11px] font-bold text-gray-400">owes you</div>
                    </div>
                  ) : balance < 0 ? (
                    <div className="shrink-0 text-right">
                      <div className="font-extrabold text-red-600">{formatPKR(-balance)}</div>
                      <div className="text-[11px] font-bold text-gray-400">you owe</div>
                    </div>
                  ) : (
                    <Pill tone="green">Settled</Pill>
                  )}
                  <Icon name="chevronRight" size={17} className="shrink-0 text-gray-300" strokeWidth={2.2} />
                </Card>
              </button>
            )
          })}
        </div>
      )}

      <PrimaryButton onClick={() => { setError(''); setShowAddPerson(true) }}>Add Person</PrimaryButton>
      <GhostButton onClick={() => setShowImport(true)}>Add Shared List</GhostButton>
      <p className="-mt-2 px-1 text-center text-xs text-gray-400">Did someone share their money list with you? Add it here — both phones will show the same balance.</p>

      {showImport ? <ImportSharedForm onDone={() => setShowImport(false)} /> : null}

      {showAddPerson ? (
        <Modal title="Add Person" onClose={() => setShowAddPerson(false)}>
          <div className="space-y-3">
            <Field label="Name">
              <input className={inputCls} value={personName} onChange={(e) => setPersonName(e.target.value)} placeholder="e.g. Ahmed" autoFocus />
            </Field>
            <Field label="Phone (optional)">
              <input className={inputCls} value={personPhone} onChange={(e) => setPersonPhone(e.target.value)} inputMode="tel" placeholder="e.g. 03xx-xxxxxxx" />
            </Field>
            {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}
            <PrimaryButton onClick={() => void addPerson()}>Add Person</PrimaryButton>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}

function PersonDetail({ person, onBack }: { person: Person; onBack: () => void }) {
  const { data, update } = useStore()
  const balance = personBalance(data, person.id)
  const entries = khataEntries(data, person.id)
  const [showEntry, setShowEntry] = useState(false)
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [showSettle, setShowSettle] = useState(false)
  const [showEditPerson, setShowEditPerson] = useState(false)
  const [confirmDeletePerson, setConfirmDeletePerson] = useState(false)
  const [confirmDeleteEntry, setConfirmDeleteEntry] = useState<Transaction | null>(null)
  const [copied, setCopied] = useState(false)
  const [reminderText, setReminderText] = useState<string | null>(null)
  const [showShare, setShowShare] = useState(false)
  const [name, setName] = useState(person.name)
  const [phone, setPhone] = useState(person.phone ?? '')
  const [error, setError] = useState('')

  async function savePerson() {
    if (!name.trim()) return setError('Name cannot be empty.')
    await update({ ...data, people: data.people.map((p) => (p.id === person.id ? { ...p, name: name.trim(), phone: phone.trim() || undefined } : p)) })
    setShowEditPerson(false)
  }

  async function deletePerson() {
    await update({
      ...data,
      people: data.people.filter((p) => p.id !== person.id),
      transactions: data.transactions.filter((t) => t.khataPersonId !== person.id),
    })
    onBack()
  }

  async function deleteEntry(tx: Transaction) {
    await update({ ...data, transactions: data.transactions.filter((t) => t.id !== tx.id) })
    setConfirmDeleteEntry(null)
  }

  const reminderMessage =
    `Hello ${person.name}, this is a gentle reminder about the ${formatPKR(balance)} ` +
    `pending between us. Please let me know when you can settle it. Thank you.`

  async function copyReminder() {
    try {
      await navigator.clipboard.writeText(reminderMessage)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      setReminderText(reminderMessage)
    }
  }

  const hasPhone = Boolean(person.phone && normalizePhonePK(person.phone))

  // Remind in App: send a money-reminder card in chat (friends only —
  // the server refuses anyone else). Link this person to a friend by
  // finding their number once.
  const [appRemindBusy, setAppRemindBusy] = useState(false)
  const [appRemindMsg, setAppRemindMsg] = useState('')
  const chatProfile = data.chatProfile

  async function remindInApp() {
    if (!chatReady() || !chatProfile) {
      setAppRemindMsg('Chat is not ready yet. Use the WhatsApp reminder for now.')
      return
    }
    setAppRemindBusy(true)
    setAppRemindMsg('')
    try {
      let friendId = person.chatUserId
      if (!friendId) {
        if (!person.phone) {
          setAppRemindMsg('This person is not your friend in the app yet. Add their phone number, then add them as a friend in Chat.')
          return
        }
        const found = await chatFindByPhone(chatProfile, person.phone)
        if (found.state !== 'friends') {
          setAppRemindMsg('This person is not your friend in the app yet. Add them as a friend in Chat first — then the reminder can go in the app.')
          return
        }
        friendId = found.user.id
        await update({ ...data, people: data.people.map((p) => (p.id === person.id ? { ...p, chatUserId: friendId } : p)) })
      }
      await chatSendReminder(chatProfile, friendId, {
        amount: balance,
        note: `Money pending between us — ${person.name} owes ${formatPKR(balance)}`,
        date: todayISO(),
      })
      setAppRemindMsg('Reminder sent in the app. They will see it in your chat.')
    } catch (e) {
      setAppRemindMsg(e instanceof ChatError ? e.message : 'Reminder could not be sent. Use the WhatsApp reminder for now.')
    } finally {
      setAppRemindBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="flex min-h-[44px] items-center gap-1.5 text-sm font-extrabold text-[#007D51]">
        <Icon name="back" size={16} strokeWidth={2.3} /> All People
      </button>

      <HeroCard navy>
        <div className="flex items-center gap-3.5">
          <Avatar name={person.name} size={54} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[17px] font-extrabold tracking-tight">{person.name}</div>
            <div className="truncate text-[13px] text-white/70">{person.phone ?? 'No phone saved'}</div>
          </div>
          <button type="button" onClick={() => { setName(person.name); setPhone(person.phone ?? ''); setError(''); setShowEditPerson(true) }} className="flex min-h-[44px] shrink-0 items-center rounded-full bg-white/15 px-3.5 text-xs font-bold text-white backdrop-blur-sm transition active:scale-95">Edit</button>
        </div>
        <div className="mt-4 rounded-2xl bg-white/12 px-4 py-3.5 text-center backdrop-blur-sm">
          {balance > 0 ? (
            <>
              <div className="truncate text-[11px] font-bold uppercase tracking-wide text-white/70">{person.name} owes you</div>
              <div className="mt-0.5 text-[28px] font-extrabold leading-none">{formatPKR(balance)}</div>
            </>
          ) : balance < 0 ? (
            <>
              <div className="truncate text-[11px] font-bold uppercase tracking-wide text-white/70">You owe {person.name}</div>
              <div className="mt-0.5 text-[28px] font-extrabold leading-none">{formatPKR(-balance)}</div>
            </>
          ) : (
            <div className="py-1 text-sm font-bold text-white/85">All settled — no pending balance</div>
          )}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <button type="button" onClick={() => setShowEntry(true)} className="rounded-full bg-white px-3 py-3 text-sm font-extrabold text-[#007D51] transition active:scale-[0.98]">Add Entry</button>
          <button type="button" onClick={() => setShowSettle(true)} disabled={balance === 0} className="rounded-full bg-white/15 px-3 py-3 text-sm font-extrabold text-white backdrop-blur-sm transition active:scale-[0.98] disabled:opacity-40">Settle Up</button>
        </div>
        {balance > 0 ? (
          <div className="mt-2.5 space-y-2.5">
            {hasPhone ? (
              <a
                href={whatsappLink(person.phone ?? '', reminderMessage)}
                target="_blank"
                rel="noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#25D366] px-3 py-3 text-sm font-extrabold text-white shadow-[0_8px_20px_rgba(37,211,102,0.35)] transition active:scale-[0.98]"
              >
                <Icon name="chat" size={16} strokeWidth={2.1} />
                WhatsApp Reminder
              </a>
            ) : (
              <button
                type="button"
                onClick={() => { setName(person.name); setPhone(person.phone ?? ''); setError(''); setShowEditPerson(true) }}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-white/15 px-3 py-3 text-sm font-extrabold text-white backdrop-blur-sm transition active:scale-[0.98]"
              >
                <Icon name="chat" size={16} strokeWidth={2.1} />
                Add Phone for WhatsApp Reminder
              </button>
            )}
            <button type="button" onClick={() => void remindInApp()} disabled={appRemindBusy} className="flex w-full items-center justify-center gap-2 rounded-full bg-white px-3 py-3 text-sm font-extrabold text-[#007D51] transition active:scale-[0.98] disabled:opacity-60">
              <Icon name="chat" size={16} strokeWidth={2.1} />
              {appRemindBusy ? 'Sending…' : 'Remind in App'}
            </button>
            {appRemindMsg ? <p className="text-center text-xs font-semibold text-white">{appRemindMsg}</p> : null}
            <button type="button" onClick={() => void copyReminder()} className="flex w-full items-center justify-center gap-2 rounded-full bg-white/15 px-3 py-3 text-sm font-extrabold text-white backdrop-blur-sm transition active:scale-[0.98]">
              <Icon name="copy" size={16} strokeWidth={2.1} />
              {copied ? 'Copied — paste it in WhatsApp' : 'Copy Reminder Text'}
            </button>
            <p className="text-center text-[11px] font-medium text-white/60">WhatsApp opens with the message ready — you tap Send yourself. Nothing is sent automatically.</p>
          </div>
        ) : null}
        <button type="button" onClick={() => setShowShare(true)} className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-full bg-white/15 px-3 py-3 text-sm font-extrabold text-white backdrop-blur-sm transition active:scale-[0.98]">
          <Icon name="share" size={16} strokeWidth={2.1} /> Share This List
        </button>
        <p className="mt-1.5 text-center text-[11px] font-medium text-white/60">Share this list — {person.name} can add it in their app and see the same balance.</p>
      </HeroCard>

      <SectionHeader title="History" />
      {entries.length === 0 ? (
        <Card><EmptyState icon="book" title="No entries yet" body="Tap Add Entry when money is given or received." /></Card>
      ) : (
        <Card className="!p-2">
          <div className="divide-y divide-[#f0f4f1] px-3">
            {entries.map((tx) => {
              const wallet = data.wallets.find((w) => w.id === tx.walletId)
              const gave = tx.khataDirection !== 'received'
              return (
                <div key={tx.id} className="flex items-center gap-3 py-3">
                  <IconTile icon={gave ? 'arrowUp' : 'arrowDown'} color={gave ? '#130B59' : '#007D51'} pastel size={44} iconSize={20} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-bold text-[#222222]">{gave ? 'I gave' : 'I received'}{tx.note ? ` — ${tx.note}` : ''}</div>
                    <div className="truncate text-xs text-gray-400">{wallet?.name ?? ''} · {formatDateLabel(tx.date)}</div>
                    {balance !== 0 ? (
                      <span className="mt-1 inline-flex">
                        <Pill tone={isOldUdhaar(udhaarAgeDays(tx.date)) ? 'red' : 'neutral'}>{udhaarAgeDays(tx.date)} day{udhaarAgeDays(tx.date) === 1 ? '' : 's'} old</Pill>
                      </span>
                    ) : null}
                    {tx.dueDate ? (
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {(() => {
                          const cd = dueCountdown(tx.dueDate)
                          return (
                            <Pill tone={cd.overdue ? 'red' : cd.dueToday ? 'amber' : 'neutral'}>
                              Money back {formatDateLabel(tx.dueDate)} · {cd.label}
                            </Pill>
                          )
                        })()}
                        {gave && person.phone && balance > 0 ? (
                          <a
                            href={whatsappLink(person.phone, `Hello ${person.name}, gentle reminder: ${formatPKR(tx.amount)} money-back date is ${formatDateLabel(tx.dueDate)}. Please return it on time. Thank you.`)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-[#25D366] px-3 text-[11px] font-bold text-white"
                          >
                            <Icon name="chat" size={12} strokeWidth={2.2} /> Remind
                          </a>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                  <div className={`shrink-0 font-extrabold ${gave ? 'text-[#130B59]' : 'text-[#007D51]'}`}>{gave ? '−' : '+'}{formatPKR(tx.amount)}</div>
                  <div className="flex shrink-0 flex-col gap-1.5">
                    <SmallButton onClick={() => setEditing(tx)}>Edit</SmallButton>
                    <SmallButton tone="danger" onClick={() => setConfirmDeleteEntry(tx)}>Delete</SmallButton>
                  </div>
                </div>
              )
            })}
          </div>
        </Card>
      )}

      <GhostButton danger onClick={() => setConfirmDeletePerson(true)}>Delete Person</GhostButton>

      {showEntry ? <KhataEntryForm person={person} onDone={() => setShowEntry(false)} /> : null}
      {editing ? <KhataEntryForm person={person} existing={editing} onDone={() => setEditing(null)} /> : null}
      {showSettle ? <SettleForm person={person} balance={balance} onDone={() => setShowSettle(false)} /> : null}

      {showEditPerson ? (
        <Modal title="Edit Person" onClose={() => setShowEditPerson(false)}>
          <div className="space-y-3">
            <Field label="Name">
              <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Phone (optional)">
              <input className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" />
            </Field>
            {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}
            <PrimaryButton onClick={() => void savePerson()}>Save</PrimaryButton>
          </div>
        </Modal>
      ) : null}

      {confirmDeletePerson ? (
        <Modal title="Delete Person" onClose={() => setConfirmDeletePerson(false)}>
          <div className="space-y-3">
            <p className="text-sm text-gray-700">
              Delete {person.name} and all {entries.length} money {entries.length === 1 ? 'entry' : 'entries'}? Wallet balances will change accordingly. This cannot be undone.
            </p>
            <GhostButton danger onClick={() => void deletePerson()}>Yes, Delete Person</GhostButton>
            <GhostButton onClick={() => setConfirmDeletePerson(false)}>Cancel</GhostButton>
          </div>
        </Modal>
      ) : null}

      {confirmDeleteEntry ? (
        <Modal title="Delete Entry" onClose={() => setConfirmDeleteEntry(null)}>
          <div className="space-y-3">
            <p className="text-sm text-gray-700">Delete this money entry of {formatPKR(confirmDeleteEntry.amount)}? This cannot be undone.</p>
            <GhostButton danger onClick={() => void deleteEntry(confirmDeleteEntry)}>Yes, Delete</GhostButton>
            <GhostButton onClick={() => setConfirmDeleteEntry(null)}>Cancel</GhostButton>
          </div>
        </Modal>
      ) : null}

      {reminderText ? (
        <Modal title="Reminder Text" onClose={() => setReminderText(null)}>
          <div className="space-y-3">
            <p className="text-sm text-gray-600">Copy this text and paste it in WhatsApp:</p>
            <textarea className={inputCls} rows={4} readOnly value={reminderText} onFocus={(e) => e.target.select()} />
            <GhostButton onClick={() => setReminderText(null)}>Close</GhostButton>
          </div>
        </Modal>
      ) : null}

      {showShare ? <ShareListForm person={person} onDone={() => setShowShare(false)} /> : null}
    </div>
  )
}

/**
 * Share this person's money list: a simple statement for WhatsApp, a
 * file to send, or a code to copy. The other person adds it in their
 * app with "Add Shared List" and both phones show the same balance.
 * This is not live sync — share again when new entries are added.
 */
function ShareListForm({ person, onDone }: { person: Person; onDone: () => void }) {
  const { data } = useStore()
  const [copied, setCopied] = useState('')
  const file = buildSharedKhata(data, person.id)
  const statement = sharedKhataStatement(data, person.id)
  const code = file ? encodeSharedKhata(file) : ''

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(label)
      setTimeout(() => setCopied(''), 2500)
    } catch {
      setCopied('')
    }
  }

  function downloadFile() {
    if (!file) return
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' })
    downloadBlob(blob, `asaan-hisab-list-${person.name.replace(/\s+/g, '-').toLowerCase()}.json`)
  }

  return (
    <Modal title={`Share List — ${person.name}`} onClose={onDone}>
      <div className="space-y-4">
        <p className="text-sm leading-relaxed text-gray-600">
          Send this to {person.name}. In their Asaan Hisab they tap <span className="font-bold text-[#222222]">Add Shared List</span> — then both phones show the same balance.
        </p>
        <div>
          <div className="mb-1.5 text-sm font-bold text-[#222222]">Statement (for WhatsApp)</div>
          <textarea className={inputCls} rows={5} readOnly value={statement} onFocus={(e) => e.target.select()} />
          <div className="mt-2 flex gap-2">
            <SmallButton tone="primary" onClick={() => void copyText(statement, 'statement')}>{copied === 'statement' ? 'Copied' : 'Copy Statement'}</SmallButton>
            {person.phone ? (
              <a href={whatsappLink(person.phone, statement)} target="_blank" rel="noreferrer" className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#25D366] px-3.5 text-xs font-bold text-white">
                <Icon name="chat" size={13} strokeWidth={2.2} /> WhatsApp
              </a>
            ) : null}
          </div>
        </div>
        <div>
          <div className="mb-1.5 text-sm font-bold text-[#222222]">List file (for the app)</div>
          <div className="flex flex-wrap gap-2">
            <SmallButton tone="primary" onClick={downloadFile}>Save List File</SmallButton>
            <SmallButton onClick={() => void copyText(code, 'code')}>{copied === 'code' ? 'Copied' : 'Copy List Code'}</SmallButton>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-gray-400">
            Send the file or the code to {person.name} any way you like. Adding the same list twice is safe — nothing is added twice.
          </p>
        </div>
        <GhostButton onClick={onDone}>Close</GhostButton>
      </div>
    </Modal>
  )
}

/** Add a shared money list: pick the file or paste the code, check, then add. */
function ImportSharedForm({ onDone }: { onDone: () => void }) {
  const { data, update } = useStore()
  const [code, setCode] = useState('')
  const [file, setFile] = useState<SharedKhataFile | null>(null)
  const [walletId, setWalletId] = useState(data.wallets[0]?.id ?? '')
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  function readText(text: string) {
    const parsed = decodeSharedKhata(text)
    if (!parsed) {
      setFile(null)
      setError('This does not look like a shared list. Please check and try again.')
      return
    }
    setError('')
    setFile(parsed)
  }

  async function onPickFile(picked: File | undefined) {
    if (!picked) return
    readText(await picked.text())
  }

  const preview = file ? previewSharedKhataImport(data, file, walletId) : null

  async function doImport() {
    if (!file || !walletId) return
    const result = importSharedKhata(data, file, walletId)
    await update(result.data)
    setDone(
      result.added > 0
        ? `Added ${result.added} ${result.added === 1 ? 'entry' : 'entries'}${result.skipped > 0 ? ` (${result.skipped} already on this phone)` : ''}.`
        : 'Nothing new — this list is already on this phone.',
    )
    setFile(null)
    setCode('')
  }

  return (
    <Modal title="Add Shared List" onClose={onDone}>
      <div className="space-y-4">
        <p className="text-sm leading-relaxed text-gray-600">Pick the list file someone sent you, or paste the list code.</p>
        <input ref={fileRef} type="file" accept=".json,application/json,text/plain" className="hidden" onChange={(e) => void onPickFile(e.target.files?.[0])} />
        <button type="button" onClick={() => fileRef.current?.click()} className="flex w-full flex-col items-center gap-1.5 rounded-[18px] border-2 border-dashed border-[#cfe0d7] bg-[#f8faf9] py-5 text-sm font-bold text-gray-500 transition active:scale-[0.99]">
          <Icon name="upload" size={24} />
          Pick list file
        </button>
        <Field label="Or paste the list code">
          <textarea className={inputCls} rows={3} value={code} onChange={(e) => { setCode(e.target.value); if (e.target.value.trim()) readText(e.target.value) }} placeholder="Paste code here" />
        </Field>
        {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}
        {done ? <div className="rounded-2xl bg-[#e2f4ec] px-3.5 py-2.5 text-sm font-semibold text-[#14532d]">{done}</div> : null}

        {file && preview ? (
          <div className="space-y-3 rounded-[18px] bg-[#f8faf9] p-4">
            <div className="font-extrabold text-[#222222]">List from {preview.personName}</div>
            <div className="space-y-1 text-sm text-gray-600">
              <div>{preview.totalEntries} {preview.totalEntries === 1 ? 'entry' : 'entries'} · {preview.newEntries} new{preview.alreadyHave > 0 ? ` · ${preview.alreadyHave} already here` : ''}</div>
              <div>
                After adding:{' '}
                {preview.balanceAfter > 0
                  ? `${preview.personName} will owe you ${formatPKR(preview.balanceAfter)}`
                  : preview.balanceAfter < 0
                    ? `you will owe ${preview.personName} ${formatPKR(-preview.balanceAfter)}`
                    : 'all settled'}
              </div>
              {preview.willCreatePerson ? <div>A new person “{preview.personName}” will be added to your list.</div> : null}
              {preview.isOwnFile ? <div className="font-semibold text-amber-700">This looks like a list you sent yourself.</div> : null}
            </div>
            <Field label="Wallet for these entries">
              <select className={inputCls} value={walletId} onChange={(e) => setWalletId(e.target.value)}>
                {data.wallets.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            </Field>
            <PrimaryButton onClick={() => void doImport()}>Add to My List</PrimaryButton>
          </div>
        ) : null}
        <GhostButton onClick={onDone}>Close</GhostButton>
      </div>
    </Modal>
  )
}

function KhataEntryForm({ person, existing, onDone }: { person: Person; existing?: Transaction; onDone: () => void }) {
  const { data, update } = useStore()
  const [direction, setDirection] = useState<KhataDirection>(existing?.khataDirection ?? 'gave')
  const [amount, setAmount] = useState(existing ? paisaToInput(existing.amount) : '')
  const [walletId, setWalletId] = useState(existing?.walletId ?? data.wallets[0]?.id ?? '')
  const [date, setDate] = useState(existing?.date ?? todayISO())
  const [dueDate, setDueDate] = useState(existing?.dueDate ?? '')
  const [note, setNote] = useState(existing?.note ?? '')
  const [error, setError] = useState('')

  async function save() {
    const amountPaisa = parseRupees(amount)
    if (Number.isNaN(amountPaisa) || amountPaisa <= 0) return setError('Please enter a valid amount greater than zero.')
    if (!walletId) return setError('Please select a wallet.')
    if (!date) return setError('Please select a date.')
    const tx: Transaction = {
      id: existing?.id ?? uid(),
      type: 'khata',
      amount: amountPaisa,
      walletId,
      date,
      note: note.trim(),
      tags: existing?.tags ?? ['khata'],
      createdAt: existing?.createdAt ?? Date.now(),
      khataPersonId: person.id,
      khataDirection: direction,
      dueDate: dueDate || undefined,
    }
    const transactions = existing ? data.transactions.map((t) => (t.id === existing.id ? tx : t)) : [...data.transactions, tx]
    await update({ ...data, transactions })
    onDone()
  }

  return (
    <Modal title={existing ? 'Edit Money Entry' : `Money Entry — ${person.name}`} onClose={onDone}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 rounded-full bg-[#eef3f0] p-1.5">
          {(['gave', 'received'] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDirection(d)}
              className={`rounded-full py-2.5 font-extrabold transition ${direction === d ? 'bg-[#130B59] text-white shadow' : 'text-gray-500'}`}
            >
              {d === 'gave' ? 'I Gave' : 'I Received'}
            </button>
          ))}
        </div>
        <p className="text-xs leading-relaxed text-gray-400">
          {direction === 'gave'
            ? `Money leaves your wallet and ${person.name} will owe you. This is not counted as an expense.`
            : `Money comes into your wallet from ${person.name}. This is not counted as income.`}
        </p>
        <Field label="Amount (Rs)">
          <input className={`${inputCls} py-3.5 text-center text-[22px] font-extrabold`} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0" autoFocus={!existing} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Wallet">
            <select className={inputCls} value={walletId} onChange={(e) => setWalletId(e.target.value)}>
              {data.wallets.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Date">
            <input className={inputCls} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <Field label="Money-back date (optional)">
          <input className={inputCls} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </Field>
        <Field label="Note (optional)">
          <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. For shop stock" />
        </Field>
        {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}
        <PrimaryButton onClick={() => void save()}>{existing ? 'Save Changes' : 'Save Entry'}</PrimaryButton>
        <GhostButton onClick={onDone}>Cancel</GhostButton>
      </div>
    </Modal>
  )
}

function SettleForm({ person, balance, onDone }: { person: Person; balance: number; onDone: () => void }) {
  const { data, update } = useStore()
  const theyOweMe = balance > 0
  const [amount, setAmount] = useState(paisaToInput(Math.abs(balance)))
  const [walletId, setWalletId] = useState(data.wallets[0]?.id ?? '')
  const [date, setDate] = useState(todayISO())
  const [error, setError] = useState('')

  async function save() {
    const amountPaisa = parseRupees(amount)
    if (Number.isNaN(amountPaisa) || amountPaisa <= 0) return setError('Please enter a valid amount greater than zero.')
    if (amountPaisa > Math.abs(balance)) return setError(`Amount cannot be more than the pending balance of ${formatPKR(Math.abs(balance))}.`)
    if (!walletId) return setError('Please select a wallet.')
    const tx: Transaction = {
      id: uid(),
      type: 'khata',
      amount: amountPaisa,
      walletId,
      date,
      note: 'Settle up',
      tags: ['khata', 'settle'],
      createdAt: Date.now(),
      khataPersonId: person.id,
      khataDirection: theyOweMe ? 'received' : 'gave',
    }
    await update({ ...data, transactions: [...data.transactions, tx] })
    onDone()
  }

  return (
    <Modal title={`Settle Up — ${person.name}`} onClose={onDone}>
      <div className="space-y-4">
        <p className="text-sm text-gray-700">
          {theyOweMe
            ? `${person.name} owes you ${formatPKR(balance)}. Record the amount you received back.`
            : `You owe ${person.name} ${formatPKR(-balance)}. Record the amount you paid back.`}
        </p>
        <Field label="Amount settled (Rs)">
          <input className={`${inputCls} py-3.5 text-center text-[22px] font-extrabold`} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Wallet">
            <select className={inputCls} value={walletId} onChange={(e) => setWalletId(e.target.value)}>
              {data.wallets.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Date">
            <input className={inputCls} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}
        <PrimaryButton onClick={() => void save()}>Save Settlement</PrimaryButton>
        <GhostButton onClick={onDone}>Cancel</GhostButton>
      </div>
    </Modal>
  )
}
