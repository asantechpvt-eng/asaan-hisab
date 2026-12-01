/**
 * Ask Helper — the in-app helper agent. On-device rule-based command
 * understanding (free, no AI calls, works offline). The user types or
 * speaks in English, Roman Urdu or Urdu script; the helper parses the
 * command and either answers a question or prepares a WRITE action.
 *
 * SAFETY RULE: a write NEVER happens here. parseHelperCommand returns a
 * 'confirm' result with a summary card + an `apply` function; the UI
 * only calls apply() when the user taps Confirm. Parsing alone never
 * changes any data.
 *
 * Helper actions create NORMAL entries (same transaction paths — pace
 * and budgets update correctly). No special flags.
 */
import type { AppData, FeatureView, Transaction } from './types'
import { uid } from './defaults'
import { formatPKR, todayISO } from './format'
import { totalBalance } from './pace'
import { currentMonth, monthCategoryTotals } from './features'
import { answerQuestion, parseQuestion } from './assistant'
import { matchCategoryId, parseVoiceEntry, suggestCategoryId } from './voice'

export type HelperResult =
  | { kind: 'answer'; text: string }
  | { kind: 'confirm'; summary: string; detail: string; apply: (data: AppData) => AppData }
  | { kind: 'open'; view: FeatureView; label: string }
  | { kind: 'unknown'; text: string }

export const HELPER_EXAMPLES = [
  'chai 100',
  'add 500 petrol',
  'add 50000 salary',
  'Ali ko 2000 udhaar',
  'balance kitna hai?',
  'aaj kitna kharch hua?',
  'food par kitna kharch hua?',
  'delete last expense',
  'set food budget 15000',
  'open reports',
  'how to add a bill?',
  'what can you do?',
]

const UNKNOWN_TEXT = 'I did not understand. Try one of these: "chai 100", "add 500 petrol", "balance kitna hai?", "open reports", "how to add a bill?"'

/** Simple step answers for how-to questions (built-in help list). */
const HELP_TOPICS: { keys: string[]; answer: string }[] = [
  { keys: ['bill', 'bills'], answer: 'To add a bill: tap Settings → Money → Bills → Add Bill. Write the name, amount and due date. When the date comes, the app reminds you. Tap "Mark Paid" and the expense is added by itself.' },
  { keys: ['gullak'], answer: 'My Gullak is a piggy bank. Settings → Money → My Gullak. Put small money in any day. It stays locked and opens at month end — then the money goes to your wallet or a savings goal.' },
  { keys: ['committee'], answer: 'Committee: Settings → Money → Committee. Add members and the monthly amount. Every month, mark who paid and whose turn it is to take the money.' },
  { keys: ['khata', 'money lent', 'udhaar'], answer: 'Money Lent / Borrowed: Settings → People → Money Lent / Borrowed. Add a person, then write money you gave or took. The app keeps the balance and can remind them on WhatsApp.' },
  { keys: ['goal', 'goals', 'savings goal'], answer: 'Savings Goals: Settings → Money → Savings Goals. Make a goal (for example a bike), then put money in little by little from your wallet.' },
  { keys: ['backup', 'save my data', 'export'], answer: 'Backup: Settings → Backup → Save Backup File. Keep the file safe. On a new phone: Settings → Backup → Open Backup File.' },
  { keys: ['chat', 'friend', 'friends'], answer: 'Chat: Settings → People → Chat. Write your number once, find friends by number or from contacts, send a friend request — chat opens after they accept.' },
  { keys: ['pin', 'change pin', 'lock'], answer: 'PIN: Settings → Change PIN. Write your old PIN, then the new one. Fingerprint unlock can also be turned on in Settings.' },
  { keys: ['budget'], answer: 'Budget: tap the Budget tab at the bottom. Set a monthly limit for each category. The app shows how much is used.' },
  { keys: ['shop'], answer: 'My Shop: Settings → Shop → My Shop. Write daily sale, shop expenses and shop credit. The app shows profit for the month.' },
  { keys: ['price', 'last price'], answer: 'Last Price: Settings → Money → Last Price. Write an item and its price. Next time, the app tells you the old price and the difference.' },
  { keys: ['promise'], answer: 'My Promise: Settings → Money → My Promise. Promise a limit for a category or a word in notes (this week or this month). The app tells you if the promise is kept or broken.' },
  { keys: ['photo', 'receipt'], answer: 'Photo with expense: on the Add screen, tap "Add Photo". All photos are in Settings → Reports & Pictures → Expense Photos.' },
  { keys: ['report', 'reports'], answer: 'Reports: Settings → Reports & Pictures → Reports. Charts, salary card, month comparison and more.' },
  { keys: ['installment', 'qist'], answer: 'Installments: Settings → Money → Installments. Write the monthly payment and how many are left. Mark each payment when you pay it.' },
  { keys: ['zakat'], answer: 'Zakat: Settings → Money → How Much Zakat. Write your gold, cash and other money — the app works out the zakat.' },
  { keys: ['group'], answer: 'Group Money: Settings → People → Group Money. Make a group, add members, write who paid. The app shows who owes whom.' },
]

const OPEN_TARGETS: { keys: string[]; view: FeatureView; label: string }[] = [
  { keys: ['khata', 'money lent', 'udhaar', 'lent'], view: 'khata', label: 'Money Lent / Borrowed' },
  { keys: ['reports', 'report'], view: 'reports', label: 'Reports' },
  { keys: ['bills', 'bill'], view: 'bills', label: 'Bills' },
  { keys: ['goals', 'goal'], view: 'goals', label: 'Savings Goals' },
  { keys: ['gullak'], view: 'gullak', label: 'My Gullak' },
  { keys: ['committee'], view: 'committee', label: 'Committee' },
  { keys: ['shop', 'dukaan'], view: 'shop', label: 'My Shop' },
  { keys: ['chat', 'friends', 'friend'], view: 'chat', label: 'Chat' },
  { keys: ['zakat'], view: 'zakat', label: 'How Much Zakat' },
  { keys: ['installment', 'installments', 'qist'], view: 'qist', label: 'Installments' },
  { keys: ['calendar'], view: 'calendar', label: 'Spending Calendar' },
  { keys: ['price', 'prices'], view: 'prices', label: 'Last Price' },
  { keys: ['promise'], view: 'promise', label: 'My Promise' },
  { keys: ['group'], view: 'group', label: 'Group Money' },
  { keys: ['salary'], view: 'salary', label: 'Salary Day' },
  { keys: ['calculator'], view: 'calculator', label: 'Savings Calculator' },
  { keys: ['photos', 'gallery'], view: 'gallery', label: 'Expense Photos' },
  { keys: ['tips', 'tip'], view: 'insights', label: 'Tips' },
]

function norm(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ')
}

/** Parse an amount like 500, 1,500, 2k, 2.5k, 500 rupees → paisa. */
export function parseHelperAmount(text: string): number | null {
  const m = text.match(/(\d[\d,]*\.?\d*)\s*(k|thousand|hazaar|hazar|lakh|lac)?\b/i)
  if (!m) return null
  const num = Number(m[1].replace(/,/g, ''))
  if (!Number.isFinite(num) || num <= 0) return null
  const mult = m[2] ? { k: 1000, thousand: 1000, hazaar: 1000, hazar: 1000, lakh: 100000, lac: 100000 }[m[2].toLowerCase()] ?? 1 : 1
  return Math.round(num * mult * 100)
}

function categoryByName(data: AppData, text: string): string | null {
  const matched = matchCategoryId(text)
  if (matched && data.categories.some((c) => c.id === matched)) return matched
  const lower = ` ${norm(text)} `
  for (const c of data.categories) {
    if (lower.includes(` ${c.name.toLowerCase()} `)) return c.id
  }
  return null
}

function buildTx(data: AppData, type: 'expense' | 'income', amount: number, categoryId: string | null, note: string): Transaction {
  return {
    id: uid(),
    type,
    amount,
    categoryId: categoryId ?? data.categories[0]?.id,
    walletId: data.wallets[0]?.id ?? '',
    date: todayISO(),
    note: note.trim(),
    tags: [],
    createdAt: Date.now(),
  }
}

/**
 * Parse one helper command. Pure: never mutates `data` — writes are
 * returned as confirm results whose apply() the UI calls on Confirm.
 */
export function parseHelperCommand(rawText: string, data: AppData): HelperResult {
  const text = rawText.trim()
  if (!text) return { kind: 'unknown', text: UNKNOWN_TEXT }
  const lower = norm(text)

  // "What can you do?"
  if (/what can you do|tum kya kar sakte|kya kar sakte ho|help me|مدد/.test(lower)) {
    return {
      kind: 'answer',
      text: 'I can do these things for you:\n• Add expense — "chai 100", "add 500 petrol"\n• Add income — "add 50000 salary"\n• Money lent — "Ali ko 2000 udhaar"\n• Show balance, today\'s spending, month total, category total\n• Delete last expense or delete by name\n• Set a category budget — "set food budget 15000"\n• Open any screen — "open reports"\n• Answer how-to questions — "how to add a bill?"\n\nFor anything that changes your money, I will show a card first — you tap Confirm.',
    }
  }

  // How-to help
  if (/^(how|kaise|kaisay|kesay|کیسے)/.test(lower) || lower.includes('how to') || lower.includes('how does')) {
    for (const topic of HELP_TOPICS) {
      if (topic.keys.some((k) => lower.includes(k))) return { kind: 'answer', text: topic.answer }
    }
    return { kind: 'answer', text: 'You can ask me how to use any part of the app — for example: "how to add a bill?", "how does gullak work?", "how to make a backup?"' }
  }

  // Open a screen
  if (/^(open|show|go to|dikhao|kholo|کھولو|دکھاؤ)/.test(lower)) {
    for (const t of OPEN_TARGETS) {
      if (t.keys.some((k) => lower.includes(k))) return { kind: 'open', view: t.view, label: t.label }
    }
    return { kind: 'unknown', text: 'Which screen? Try: "open reports", "open khata", "open gullak", "open shop".' }
  }

  // Delete last expense / delete by description
  if (/^(delete|remove|hatao|mitao|ڈیلیٹ|ختم)/.test(lower) || lower.includes('delete')) {
    const expenses = data.transactions.filter((t) => t.type === 'expense')
    if (expenses.length === 0) return { kind: 'answer', text: 'There is no expense to delete.' }
    let target: Transaction | undefined
    if (/last|akhri|آخری/.test(lower)) {
      target = [...expenses].sort((a, b) => b.createdAt - a.createdAt)[0]
    } else {
      const words = lower.replace(/^(delete|remove|hatao|mitao)\s+/, '').replace(/expense|kharcha|entry/g, '').trim()
      if (words) {
        const catId = categoryByName(data, words)
        target = [...expenses]
          .sort((a, b) => b.createdAt - a.createdAt)
          .find((t) => t.note.toLowerCase().includes(words) || (catId != null && t.categoryId === catId))
      }
    }
    if (!target) return { kind: 'answer', text: 'I could not find that expense. Say "delete last expense" or tell me the note, for example "delete chai".' }
    const catName = data.categories.find((c) => c.id === target.categoryId)?.name ?? 'Expense'
    const doomed = target
    return {
      kind: 'confirm',
      summary: `Delete this expense?`,
      detail: `${catName}${doomed.note ? ` — ${doomed.note}` : ''} · ${formatPKR(doomed.amount)} · ${doomed.date}`,
      apply: (d) => ({ ...d, transactions: d.transactions.filter((t) => t.id !== doomed.id) }),
    }
  }

  // Set category budget
  if (lower.includes('budget')) {
    const amount = parseHelperAmount(text)
    const catId = categoryByName(data, text)
    if (amount && catId) {
      const catName = data.categories.find((c) => c.id === catId)?.name ?? 'Category'
      return {
        kind: 'confirm',
        summary: `Set ${catName} budget?`,
        detail: `${catName}: ${formatPKR(amount)} every month`,
        apply: (d) => ({ ...d, budgets: { ...d.budgets, [catId]: amount } }),
      }
    }
    return { kind: 'unknown', text: 'Tell me the category and amount — for example: "set food budget 15000".' }
  }

  // Add udhaar: "Ali ko 2000 udhaar" / "give 2000 to Ali" / Urdu script
  // (questions like "kitna udhaar lena hai?" fall through to answers)
  if (/udhaar|udhar|ادھار/.test(lower) && !lower.includes('?') && !/kitna|kitni|کتنا|کتنی/.test(lower)) {
    const amount = parseHelperAmount(text)
    const nameMatch = text.match(/^([A-Za-z][A-Za-z ]*?)\s+ko\b/i) ?? text.match(/to\s+([A-Za-z][A-Za-z ]*?)(?:\s+udhaar|\s+udhar|$)/i)
    const name = nameMatch?.[1]?.trim()
    if (amount && name) {
      const person = data.people.find((p) => p.name.toLowerCase() === name.toLowerCase())
      return {
        kind: 'confirm',
        summary: `Write money given to ${person?.name ?? name}?`,
        detail: `${formatPKR(amount)} given to ${person?.name ?? name}${person ? '' : ' (new person will be added)'}`,
        apply: (d) => {
          const existing = d.people.find((p) => p.name.toLowerCase() === name.toLowerCase())
          const personId = existing?.id ?? uid()
          const people = existing ? d.people : [...d.people, { id: personId, name, createdAt: Date.now() }]
          const tx: Transaction = {
            id: uid(),
            type: 'khata',
            amount,
            walletId: d.wallets[0]?.id ?? '',
            date: todayISO(),
            note: '',
            tags: [],
            createdAt: Date.now(),
            khataPersonId: personId,
            khataDirection: 'gave',
          }
          return { ...d, people, transactions: [...d.transactions, tx] }
        },
      }
    }
    return { kind: 'unknown', text: 'Tell me the name and amount — for example: "Ali ko 2000 udhaar".' }
  }

  // Add income
  if (/salary|income|tankhwah|tankha|تنخواہ|آمدن/.test(lower) && !lower.includes('?') && parseHelperAmount(text)) {
    const amount = parseHelperAmount(text)!
    const note = /salary|tankhwah|tankha|تنخواہ/.test(lower) ? 'Salary' : 'Income'
    return {
      kind: 'confirm',
      summary: `Add income of ${formatPKR(amount)}?`,
      detail: `${note} · ${formatPKR(amount)} · in ${data.wallets[0]?.name ?? 'wallet'}`,
      apply: (d) => ({ ...d, transactions: [...d.transactions, buildTx(d, 'income', amount, null, note)] }),
    }
  }

  // Questions: balance / today / month / category / where money went
  const intent = parseQuestion(text)
  if (intent !== 'unknown' || lower.includes('?') || /kitna|kitni|کون|کتنا|کتنی/.test(lower)) {
    if (intent !== 'unknown') return { kind: 'answer', text: answerQuestion(data, intent) }
    // Category total: "food par kitna kharch hua"
    const catId = categoryByName(data, text)
    if (catId) {
      const cat = data.categories.find((c) => c.id === catId)
      const spent = monthCategoryTotals(data, currentMonth())[catId] ?? 0
      return { kind: 'answer', text: `You spent ${formatPKR(spent)} on ${cat?.name ?? 'this category'} this month.` }
    }
    if (/balance|baqaya|بقایا/.test(lower)) {
      return { kind: 'answer', text: `Your total balance is ${formatPKR(totalBalance(data))}.` }
    }
    if (!parseHelperAmount(text)) return { kind: 'unknown', text: UNKNOWN_TEXT }
  }

  // Add expense: "chai 100", "add 500 petrol", "500 khana"
  const voice = parseVoiceEntry(text)
  const amount = voice.amount ?? parseHelperAmount(text)
  if (amount) {
    const catId = (voice.categoryId && data.categories.some((c) => c.id === voice.categoryId) ? voice.categoryId : null)
      ?? categoryByName(data, text)
      ?? suggestCategoryId(voice.note || text, data.transactions, data.categories.map((c) => c.id))
    const catName = catId ? data.categories.find((c) => c.id === catId)?.name : null
    const note = voice.note && voice.note.toLowerCase() !== text.toLowerCase() ? voice.note : text.replace(/[\d,]+(\.\d+)?\s*(k|thousand|hazaar|hazar|lakh|lac)?/i, '').replace(/^(add|likho|likh do)\s+/i, '').trim()
    return {
      kind: 'confirm',
      summary: `Add expense of ${formatPKR(amount)}?`,
      detail: `${catName ?? 'Other'}${note ? ` — ${note}` : ''} · ${formatPKR(amount)} · from ${data.wallets[0]?.name ?? 'wallet'}`,
      apply: (d) => ({ ...d, transactions: [...d.transactions, buildTx(d, 'expense', amount, catId, note)] }),
    }
  }

  return { kind: 'unknown', text: UNKNOWN_TEXT }
}
