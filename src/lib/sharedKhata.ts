import type { AppData, Person, Transaction } from './types'
import { khataEntries, personBalance } from './features'
import { uid } from './defaults'
import { formatDateLabel, formatPKR } from './format'

/**
 * Share Khata — the same money list on both phones, without a server.
 *
 * How it works (honest offline way):
 * - Person A taps "Share Khata" for person B. The app makes a small
 *   file (or a code to copy) with B's entries. Every entry keeps its
 *   own ID.
 * - Person B opens the file / pastes the code in their own Asaan Hisab
 *   ("Add Shared Khata"). Entries are added by ID — importing the same
 *   file twice adds nothing the second time.
 * - Directions flip on import: "A gave B" in A's app becomes "I
 *   received from A" in B's app, so both phones show the same balance.
 * - If an entry was changed on one phone after sharing, the copy that
 *   is already on a phone wins (imports never overwrite).
 *
 * This is NOT live sync: each new entry must be shared again. Server
 * sync can come later; nothing here pretends to be live.
 */

export interface SharedKhataEntry {
  id: string
  /** from the sender's side: 'gave' = sender gave money to the person */
  direction: 'gave' | 'received'
  amount: number
  date: string
  note: string
  dueDate?: string
  createdAt: number
}

export interface SharedKhataFile {
  app: 'asaan-hisab'
  kind: 'khata-share'
  version: 1
  /** name of the person sending the khata (the owner of the entries) */
  ownerName: string
  /** name of the person the khata is about */
  personName: string
  exportedAt: string
  entries: SharedKhataEntry[]
}

/** Build the share file for one person's personal khata (shop credit is not shared). */
export function buildSharedKhata(data: AppData, personId: string): SharedKhataFile | null {
  const person = data.people.find((p) => p.id === personId)
  if (!person) return null
  const entries = khataEntries(data, personId)
    .slice()
    .reverse() // oldest first, like a paper list
    .map((t) => ({
      id: t.id,
      direction: (t.khataDirection === 'received' ? 'received' : 'gave') as 'gave' | 'received',
      amount: t.amount,
      date: t.date,
      note: t.note,
      dueDate: t.dueDate,
      createdAt: t.createdAt,
    }))
  return {
    app: 'asaan-hisab',
    kind: 'khata-share',
    version: 1,
    ownerName: data.profileName || 'Me',
    personName: person.name,
    exportedAt: new Date().toISOString(),
    entries,
  }
}

/**
 * Simple words statement for WhatsApp, e.g.
 * "Khata — Ahmed and Bilal. 12 Nov: Ahmed gave Bilal Rs 5,000. ...
 *  Balance: Bilal owes Ahmed Rs 3,000."
 */
export function sharedKhataStatement(data: AppData, personId: string): string {
  const file = buildSharedKhata(data, personId)
  if (!file) return ''
  const balance = personBalance(data, personId)
  const lines: string[] = [`Money list — ${file.ownerName} and ${file.personName}`]
  if (file.entries.length === 0) {
    lines.push('No entries yet.')
  } else {
    for (const e of file.entries) {
      const who = e.direction === 'gave' ? `${file.ownerName} gave ${file.personName}` : `${file.personName} gave ${file.ownerName}`
      lines.push(`${formatDateLabel(e.date)}: ${who} ${formatPKR(e.amount)}${e.note ? ` (${e.note})` : ''}`)
    }
  }
  if (balance > 0) lines.push(`Balance: ${file.personName} owes ${file.ownerName} ${formatPKR(balance)}.`)
  else if (balance < 0) lines.push(`Balance: ${file.ownerName} owes ${file.personName} ${formatPKR(-balance)}.`)
  else lines.push('Balance: all settled.')
  lines.push('Made with Asaan Hisab.')
  return lines.join('\n')
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary)
}

function fromBase64(code: string): string {
  const binary = atob(code)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

/** Turn the share file into a copy-paste code. */
export function encodeSharedKhata(file: SharedKhataFile): string {
  return toBase64(JSON.stringify(file))
}

/** Read a pasted code or a file's text back into a share file. Null when it does not look right. */
export function decodeSharedKhata(text: string): SharedKhataFile | null {
  const raw = text.trim()
  if (!raw) return null
  const candidates = [raw]
  try {
    candidates.push(fromBase64(raw.replace(/\s+/g, '')))
  } catch {
    // not base64 — the raw text may still be JSON
  }
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as Partial<SharedKhataFile>
      if (parsed.app !== 'asaan-hisab' || parsed.kind !== 'khata-share' || !Array.isArray(parsed.entries)) continue
      const entries: SharedKhataEntry[] = []
      for (const e of parsed.entries) {
        if (!e || typeof e.id !== 'string' || typeof e.amount !== 'number' || typeof e.date !== 'string') continue
        entries.push({
          id: e.id,
          direction: e.direction === 'received' ? 'received' : 'gave',
          amount: e.amount,
          date: e.date,
          note: typeof e.note === 'string' ? e.note : '',
          dueDate: typeof e.dueDate === 'string' ? e.dueDate : undefined,
          createdAt: typeof e.createdAt === 'number' ? e.createdAt : 0,
        })
      }
      return {
        app: 'asaan-hisab',
        kind: 'khata-share',
        version: 1,
        ownerName: typeof parsed.ownerName === 'string' && parsed.ownerName ? parsed.ownerName : 'Friend',
        personName: typeof parsed.personName === 'string' ? parsed.personName : '',
        exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : '',
        entries,
      }
    } catch {
      // try the next candidate
    }
  }
  return null
}

function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase()
}

/** Find the person this file belongs to (the sender), by name. */
export function findSharedPerson(data: AppData, file: SharedKhataFile): Person | undefined {
  const key = normalizeName(file.ownerName)
  return data.people.find((p) => normalizeName(p.name) === key)
}

export interface SharedImportPreview {
  /** name of the person the entries will be added under (the sender) */
  personName: string
  /** true when a new person will be made for the sender */
  willCreatePerson: boolean
  totalEntries: number
  newEntries: number
  alreadyHave: number
  /** balance with that person after import, paisa (positive = they owe me) */
  balanceAfter: number
  /** true when the file looks like my own khata (sent by me) */
  isOwnFile: boolean
}

/** What an import would do — shown to the user before anything is added. */
export function previewSharedKhataImport(data: AppData, file: SharedKhataFile, walletId: string): SharedImportPreview {
  const existingIds = new Set(data.transactions.map((t) => t.id))
  const newEntries = file.entries.filter((e) => !existingIds.has(e.id)).length
  const simulated = importSharedKhata(data, file, walletId)
  return {
    personName: file.ownerName,
    willCreatePerson: !findSharedPerson(data, file),
    totalEntries: file.entries.length,
    newEntries,
    alreadyHave: file.entries.length - newEntries,
    balanceAfter: personBalance(simulated.data, simulated.personId),
    isOwnFile: normalizeName(file.ownerName) === normalizeName(data.profileName || ''),
  }
}

export interface SharedImportResult {
  data: AppData
  personId: string
  added: number
  skipped: number
}

/**
 * Add a shared khata to my data. Directions flip (their "I gave"
 * becomes my "I received"), entries keep their IDs, and entries I
 * already have are skipped. Pure: returns new data.
 */
export function importSharedKhata(data: AppData, file: SharedKhataFile, walletId: string): SharedImportResult {
  let people = data.people
  let person = findSharedPerson(data, file)
  if (!person) {
    person = { id: uid(), name: file.ownerName, createdAt: Date.now() }
    people = [...people, person]
  }
  const existingIds = new Set(data.transactions.map((t) => t.id))
  const added: Transaction[] = []
  let skipped = 0
  for (const e of file.entries) {
    if (existingIds.has(e.id)) {
      skipped++
      continue
    }
    added.push({
      id: e.id,
      type: 'khata',
      amount: e.amount,
      walletId,
      date: e.date,
      note: e.note,
      tags: ['khata', 'shared'],
      createdAt: e.createdAt || Date.now(),
      khataPersonId: person.id,
      // Flip: the sender's "gave" is my "received", and the other way.
      khataDirection: e.direction === 'gave' ? 'received' : 'gave',
      dueDate: e.dueDate,
    })
  }
  return {
    data: { ...data, people, transactions: [...data.transactions, ...added] },
    personId: person.id,
    added: added.length,
    skipped,
  }
}
