/**
 * Voice entry parsing — turns a spoken phrase like "500 khana" or
 * "petrol 2000" into an amount + category + note for the Add form.
 * The result is only ever used to pre-fill the form; the user always
 * confirms before anything is saved.
 */
import type { Transaction } from './types'

export interface VoiceParse {
  /** amount in paisa, or null when no amount was found */
  amount: number | null
  /** matched category id (built-in ids), or null */
  categoryId: string | null
  /** leftover words, used as the note */
  note: string
  /** the original transcript */
  transcript: string
}

/** Category keywords (English + common Roman Urdu) -> built-in category id. */
const CATEGORY_KEYWORDS: { id: string; words: string[] }[] = [
  { id: 'cat-food', words: ['food', 'khana', 'lunch', 'dinner', 'nashta', 'breakfast', 'restaurant', 'hotel', 'chai', 'tea', 'biryani', 'roti', 'burger', 'pizza', 'eat', 'khaya'] },
  { id: 'cat-grocery', words: ['grocery', 'groceries', 'kirana', 'rashan', 'sabzi', 'vegetables', 'fruit', 'fruits', 'doodh', 'milk', 'atta', 'cheeni', 'sugar', 'ghee', 'oil', 'masala'] },
  { id: 'cat-transport', words: ['transport', 'bus', 'rickshaw', 'taxi', 'fare', 'kiraya safar', 'safar', 'travel', 'uber', 'careem', 'bykea', 'metro', 'train'] },
  { id: 'cat-fuel', words: ['petrol', 'diesel', 'fuel', 'cng', 'gasoline'] },
  { id: 'cat-utilities', words: ['bijli', 'electricity', 'electric', 'gas bill', 'water', 'pani', 'utility', 'utilities', 'wapda', 'lesco', 'sui gas'] },
  { id: 'cat-rent', words: ['rent', 'kiraya', 'house rent'] },
  { id: 'cat-mobile', words: ['mobile', 'recharge', 'load', 'internet', 'package', 'wifi', 'phone bill', 'sim', 'jazz', 'zong', 'telenor', 'ufone'] },
  { id: 'cat-health', words: ['medicine', 'dawa', 'dawai', 'doctor', 'hospital', 'clinic', 'medical', 'health', 'test', 'lab'] },
  { id: 'cat-education', words: ['school', 'fees', 'fee', 'college', 'university', 'book', 'books', 'kitab', 'education', 'tuition', 'academy'] },
  { id: 'cat-shopping', words: ['shopping', 'kapray', 'kapre', 'clothes', 'shoes', 'jootay', 'shirt', 'pant', 'dress'] },
  { id: 'cat-family', words: ['family', 'ghar', 'bachay', 'kids', 'children', 'amma', 'abba', 'wife', 'husband'] },
  { id: 'cat-committee', words: ['committee', 'bc', 'bisi'] },
  { id: 'cat-zakat', words: ['zakat', 'sadqa', 'charity', 'khairat'] },
]

const MULTIPLIERS: Record<string, number> = {
  sau: 100,
  hundred: 100,
  hazaar: 1000,
  hazar: 1000,
  thousand: 1000,
  lakh: 100000,
  lac: 100000,
}

const FILLER_WORDS = new Set([
  'rs', 'rupees', 'rupee', 'rupay', 'rupaye', 'ka', 'ki', 'ke', 'ko', 'mein', 'par', 'aur', 'for', 'the', 'a', 'an', 'of', 'paid', 'spent', 'expense', 'kharcha', 'kharch',
])

function parseAmount(words: string[]): { amount: number | null; usedIndexes: Set<number> } {
  const used = new Set<number>()
  for (let i = 0; i < words.length; i++) {
    const w = words[i].replace(/,/g, '')
    const num = Number(w)
    if (Number.isFinite(num) && num > 0 && /^\d+(\.\d+)?$/.test(w)) {
      let value = num
      used.add(i)
      // "2 hazaar" / "5 sau" — multiplier word right after the number
      const next = words[i + 1]?.toLowerCase()
      if (next && MULTIPLIERS[next]) {
        value = num * MULTIPLIERS[next]
        used.add(i + 1)
      }
      return { amount: Math.round(value * 100), usedIndexes: used }
    }
  }
  return { amount: null, usedIndexes: used }
}

/**
 * Match free text to a built-in category id using English + Roman Urdu
 * keyword rules. Longest keyword match wins (so "gas bill" beats "gas").
 */
export function matchCategoryId(text: string): string | null {
  const joined = ` ${text.toLowerCase().replace(/\s+/g, ' ')} `
  let categoryId: string | null = null
  let bestLen = 0
  for (const entry of CATEGORY_KEYWORDS) {
    for (const kw of entry.words) {
      if (kw.length > bestLen && joined.includes(` ${kw} `)) {
        categoryId = entry.id
        bestLen = kw.length
      }
    }
  }
  return categoryId
}

export function parseVoiceEntry(transcript: string): VoiceParse {
  const clean = transcript.trim()
  const words = clean.split(/\s+/).filter(Boolean)

  const { amount, usedIndexes } = parseAmount(words)
  const categoryId = matchCategoryId(clean)

  // Note: words left after removing the amount, multiplier and filler words
  const noteWords = words.filter((w, i) => !usedIndexes.has(i) && !FILLER_WORDS.has(w.toLowerCase()))
  const note = noteWords.join(' ').trim()

  return { amount, categoryId, note, transcript: clean }
}

/**
 * Suggest a category for a typed note. First learns from the user's own
 * history (a past expense whose note shares a real word with this note
 * wins), then falls back to the keyword rules. Returns a category id
 * that exists in `validCategoryIds`, or null.
 */
export function suggestCategoryId(note: string, transactions: Transaction[], validCategoryIds: string[]): string | null {
  const valid = new Set(validCategoryIds)
  const noteWords = note
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !FILLER_WORDS.has(w))
  if (noteWords.length > 0) {
    let best: { categoryId: string; score: number; createdAt: number } | null = null
    for (const t of transactions) {
      if (t.type !== 'expense' || !t.categoryId || !valid.has(t.categoryId) || !t.note) continue
      const pastWords = new Set(t.note.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean))
      const score = noteWords.filter((w) => pastWords.has(w)).length
      if (score > 0 && (!best || score > best.score || (score === best.score && t.createdAt > best.createdAt))) {
        best = { categoryId: t.categoryId, score, createdAt: t.createdAt }
      }
    }
    if (best) return best.categoryId
  }
  const byKeyword = matchCategoryId(note)
  return byKeyword && valid.has(byKeyword) ? byKeyword : null
}

/** True when this browser can do speech recognition (free, built into the browser). */
export function speechRecognitionAvailable(): boolean {
  if (typeof window === 'undefined') return false
  const w = window as unknown as Record<string, unknown>
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition)
}

interface SpeechRecognitionLike {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  start: () => void
  stop: () => void
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
}

/**
 * Listen once and return the transcript. Rejects with a plain-English
 * message the UI can show (permission denied, no speech, unsupported).
 */
export function listenOnce(lang = 'en-US'): Promise<string> {
  return new Promise((resolve, reject) => {
    const w = window as unknown as Record<string, unknown>
    const Ctor = (w.SpeechRecognition || w.webkitSpeechRecognition) as (new () => SpeechRecognitionLike) | undefined
    if (!Ctor) {
      reject(new Error('Voice entry is not supported on this browser.'))
      return
    }
    const rec = new Ctor()
    rec.lang = lang
    rec.interimResults = false
    rec.maxAlternatives = 1
    let settled = false
    rec.onresult = (event) => {
      if (settled) return
      settled = true
      const transcript = event.results?.[0]?.[0]?.transcript ?? ''
      if (transcript.trim()) resolve(transcript)
      else reject(new Error('Could not hear anything. Please try again.'))
    }
    rec.onerror = (event) => {
      if (settled) return
      settled = true
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        reject(new Error('Microphone permission was denied. Please allow the microphone and try again.'))
      } else if (event.error === 'no-speech') {
        reject(new Error('No speech heard. Please try again.'))
      } else if (event.error === 'network') {
        reject(new Error('Voice entry needs an internet connection in this browser. Please type instead.'))
      } else {
        reject(new Error('Voice entry failed. Please type instead.'))
      }
    }
    rec.onend = () => {
      if (!settled) {
        settled = true
        reject(new Error('Could not hear anything. Please try again.'))
      }
    }
    try {
      rec.start()
    } catch {
      reject(new Error('Voice entry could not start. Please type instead.'))
    }
  })
}
