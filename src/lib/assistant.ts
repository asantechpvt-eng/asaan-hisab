import { committeeSummary, khataTotals, qistSummary } from './features'
import { computePace, totalBalance } from './pace'
import { formatPKR } from './format'
import type { AppData } from './types'

/**
 * Voice assistant: understands a few simple questions (Urdu script,
 * Roman Urdu, English) and answers from the user's own data.
 * Listening uses the browser's SpeechRecognition and speaking uses
 * speechSynthesis — audio never leaves the device through our code.
 */

export type AssistantIntent =
  | 'balance'
  | 'todaySpent'
  | 'dailyLimit'
  | 'monthSpent'
  | 'khata'
  | 'committeeDue'
  | 'qistDue'
  | 'unknown'

const RULES: { intent: AssistantIntent; words: string[] }[] = [
  { intent: 'dailyLimit', words: ['kitna kharch kar sakta', 'kitna kharch kar sakti', 'aaj kitna kharch kar', 'daily limit', 'roz ka limit', 'can i spend today', 'how much can i spend', 'آج کتنا خرچ کر سکتا', 'کتنا خرچ کر سکتا'] },
  { intent: 'todaySpent', words: ['aaj kitna kharch', 'aaj ka kharch', 'today spent', 'spent today', 'how much spent today', 'آج کتنا خرچ', 'آج کا خرچ'] },
  { intent: 'monthSpent', words: ['mahina kitna kharch', 'is mahine kitna kharch', 'month spent', 'this month spent', 'spent this month', 'monthly kharch', 'اس مہینے کتنا خرچ', 'مہینے کا خرچ'] },
  { intent: 'khata', words: ['udhaar', 'udhar', 'khata', 'lena hai', 'dena hai', 'kitna lena', 'ادھار', 'کھاتہ', 'کتنا لینا'] },
  { intent: 'committeeDue', words: ['committee', 'bc', 'baari', 'bari kab', 'کمیٹی', 'باری'] },
  { intent: 'qistDue', words: ['qist', 'installment', 'قسط'] },
  { intent: 'balance', words: ['balance', 'kitne paise', 'kitna paisa', 'mera balance', 'بیلنس', 'کتنے پیسے', 'میرا بیلنس'] },
]

export function parseQuestion(text: string): AssistantIntent {
  const t = ` ${text.toLowerCase().trim()} `
  for (const rule of RULES) {
    if (rule.words.some((w) => t.includes(w))) return rule.intent
  }
  return 'unknown'
}

export const ASSISTANT_EXAMPLES = [
  'Mera balance kitna hai?',
  'Aaj kitna kharch hua?',
  'Aaj kitna kharch kar sakta hon?',
  'Is mahine kitna kharch hua?',
  'Kitna udhaar lena hai?',
  'Committee ki baari kab hai?',
  'Qist kab deni hai?',
]

export function answerQuestion(data: AppData, intent: AssistantIntent, today: Date = new Date()): string {
  const pace = computePace(data, today)
  switch (intent) {
    case 'balance':
      return `Your total balance is ${formatPKR(totalBalance(data))}.`
    case 'todaySpent': {
      const todayKey = `${today.getFullYear()}-${`${today.getMonth() + 1}`.padStart(2, '0')}-${`${today.getDate()}`.padStart(2, '0')}`
      const spent = data.transactions
        .filter((t) => t.type === 'expense' && t.date === todayKey)
        .reduce((s, t) => s + t.amount, 0)
      return spent > 0 ? `Today you have spent ${formatPKR(spent)}.` : 'You have not spent anything today yet.'
    }
    case 'dailyLimit':
      if (pace.budget <= 0) return 'Set your monthly income in Settings first, then I can tell your daily limit.'
      return `Today, try to stay under ${formatPKR(Math.max(0, pace.dailyAllowance))}. ${formatPKR(Math.max(0, pace.remaining))} is left for ${pace.cycle.remainingDays} days.`
    case 'monthSpent':
      return `This month you have spent ${formatPKR(pace.spent)} of your ${formatPKR(pace.budget)} budget.`
    case 'khata': {
      const totals = khataTotals(data)
      if (totals.receivable <= 0 && totals.payable <= 0) return 'Your khata is clear. Nobody owes you, and you owe nobody.'
      const parts: string[] = []
      if (totals.receivable > 0) parts.push(`people owe you ${formatPKR(totals.receivable)}`)
      if (totals.payable > 0) parts.push(`you owe people ${formatPKR(totals.payable)}`)
      return `In khata, ${parts.join(' and ')}.`
    }
    case 'committeeDue': {
      if (data.committees.length === 0) return 'You have no committee yet.'
      const lines = data.committees.map((c) => {
        const s = committeeSummary(c, today)
        if (s.thisMonthStatus === 'your-turn') return `${c.name}: it is your turn this month.`
        if (s.thisMonthStatus === 'pending') return `${c.name}: this month's installment of ${formatPKR(c.installment)} is still to pay.`
        return `${c.name}: your turn comes in ${s.userTurnMonth}.`
      })
      return lines.join(' ')
    }
    case 'qistDue': {
      if (data.qists.length === 0) return 'You have no qist plans yet.'
      const lines = data.qists.map((q) => {
        const s = qistSummary(q)
        if (s.nextDueDate == null) return `${q.name}: all qists are paid.`
        return `${q.name}: next qist of ${formatPKR(q.monthlyAmount)} is due on ${s.nextDueDate}.`
      })
      return lines.join(' ')
    }
    default:
      return 'Sorry, I did not understand. You can ask about your balance, today\'s spending, daily limit, khata, committee or qist.'
  }
}

/**
 * Text the app reads aloud for "Listen to today's expenses":
 * total first, then each expense with its category.
 */
export function todayExpensesSpeechText(data: AppData, today: Date = new Date()): string {
  const todayKey = `${today.getFullYear()}-${`${today.getMonth() + 1}`.padStart(2, '0')}-${`${today.getDate()}`.padStart(2, '0')}`
  const expenses = data.transactions
    .filter((t) => t.type === 'expense' && t.date === todayKey)
    .sort((a, b) => a.createdAt - b.createdAt)
  if (expenses.length === 0) return 'No expenses today.'
  const total = expenses.reduce((s, t) => s + t.amount, 0)
  const parts = expenses.map((t) => {
    const cat = data.categories.find((c) => c.id === t.categoryId)?.name ?? 'Expense'
    return `${cat} ${formatPKR(t.amount)}`
  })
  return `Today you spent ${formatPKR(total)}. ${parts.join('. ')}.`
}

export function speechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}

export function stopSpeaking(): void {
  try {
    if (speechSupported()) window.speechSynthesis.cancel()
  } catch {
    // best-effort
  }
}

/** Speak text aloud with the browser voice (Urdu voice preferred). No-op when unsupported. */
export function speakAnswer(text: string): void {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    const utterance = new SpeechSynthesisUtterance(text)
    const voices = window.speechSynthesis.getVoices()
    const urdu = voices.find((v) => v.lang.toLowerCase().startsWith('ur'))
    if (urdu) {
      utterance.voice = urdu
      utterance.lang = urdu.lang
    }
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(utterance)
  } catch {
    // Speaking is best-effort; the text answer is always shown.
  }
}
