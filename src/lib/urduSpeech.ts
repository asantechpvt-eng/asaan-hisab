/**
 * Urdu speech — OWNER RULE: everything the app SPEAKS is in Urdu.
 * On-screen text stays simple English; only the voice is Urdu.
 *
 * - Spoken strings are separate Urdu-script templates built here.
 * - Amounts are spoken as Urdu number words (e.g. "پانچ سو روپے"),
 *   rounded to the nearest rupee for speech (exact paisa stays on screen).
 * - speechSynthesis lang is "ur-PK"; the best Urdu voice on the device
 *   is picked (Google/Microsoft/Natural Urdu preferred). Voice quality
 *   depends on the phone's installed Urdu voice — no paid cloud voice.
 * - Natural rate (0.97) and pitch (1.0); long text is spoken in short
 *   sentences with natural pauses.
 */
import type { AppData } from './types'
import { computePace, spentByCategory, totalBalance } from './pace'
import type { AssistantIntent } from './assistant'

const UR_ONES = [
  'صفر', 'ایک', 'دو', 'تین', 'چار', 'پانچ', 'چھ', 'سات', 'آٹھ', 'نو', 'دس',
  'گیارہ', 'بارہ', 'تیرہ', 'چودہ', 'پندرہ', 'سولہ', 'سترہ', 'اٹھارہ', 'انیس', 'بیس',
  'اکیس', 'بائیس', 'تئیس', 'چوبیس', 'پچیس', 'چھبیس', 'ستائیس', 'اٹھائیس', 'انتیس', 'تیس',
  'اکتیس', 'بتیس', 'تینتیس', 'چونتیس', 'پینتیس', 'چھتیس', 'سینتیس', 'اڑتیس', 'انتالیس', 'چالیس',
  'اکتالیس', 'بیالیس', 'تینتالیس', 'چوالیس', 'پینتالیس', 'چھیالیس', 'سینتالیس', 'اڑتالیس', 'انچاس', 'پچاس',
  'اکاون', 'باون', 'ترپن', 'چون', 'پچپن', 'چھپن', 'ستاون', 'اٹھاون', 'انسٹھ', 'ساٹھ',
  'اکسٹھ', 'باسٹھ', 'تریسٹھ', 'چوسٹھ', 'پینسٹھ', 'چھیاسٹھ', 'سڑسٹھ', 'اڑسٹھ', 'انہتر', 'ستر',
  'اکہتر', 'بہتر', 'تہتر', 'چوہتر', 'پچھتر', 'چھہتر', 'ستتر', 'اٹھہتر', 'اناسی', 'اسی',
  'اکاسی', 'بیاسی', 'تراسی', 'چوراسی', 'پچاسی', 'چھیاسی', 'ستاسی', 'اٹھاسی', 'نواسی', 'نوے',
  'اکانویں', 'بانویں', 'ترانویں', 'چورانویں', 'پچانویں', 'چھیانویں', 'ستانویں', 'اٹھانویں', 'نانویں',
]

/** Urdu number words for an integer (Pakistani system: lakh/crore). */
export function urduNumberWords(n: number): string {
  const num = Math.floor(Math.abs(n))
  if (num === 0) return UR_ONES[0]
  const parts: string[] = []
  const crore = Math.floor(num / 10_000_000)
  const lakh = Math.floor((num % 10_000_000) / 100_000)
  const thousand = Math.floor((num % 100_000) / 1000)
  const hundred = Math.floor((num % 1000) / 100)
  const rest = num % 100
  if (crore > 0) parts.push(`${urduNumberWords(crore)} کروڑ`)
  if (lakh > 0) parts.push(`${UR_ONES[lakh]} لاکھ`)
  if (thousand > 0) parts.push(`${UR_ONES[thousand]} ہزار`)
  if (hundred > 0) parts.push(`${UR_ONES[hundred]} سو`)
  if (rest > 0) parts.push(UR_ONES[rest])
  return parts.join(' ')
}

/** Paisa → spoken Urdu amount, e.g. 50000 → "پانچ سو روپے". */
export function spokenAmountUrdu(paisa: number): string {
  const rupees = Math.round(paisa / 100)
  return `${urduNumberWords(rupees)} روپے`
}

/** Spoken (Urdu) version of an assistant answer. Screen text stays English. */
export function spokenAnswerUrdu(data: AppData, intent: AssistantIntent, today: Date = new Date()): string {
  const pace = computePace(data, today)
  const todayKey = `${today.getFullYear()}-${`${today.getMonth() + 1}`.padStart(2, '0')}-${`${today.getDate()}`.padStart(2, '0')}`
  switch (intent) {
    case 'balance': {
      const total = totalBalance(data)
      return `آپ کا کل بیلنس ${spokenAmountUrdu(total)} ہے۔`
    }
    case 'todaySpent': {
      const spent = data.transactions.filter((t) => t.type === 'expense' && t.date === todayKey).reduce((s, t) => s + t.amount, 0)
      if (spent === 0) return 'آج آپ نے ابھی تک کچھ خرچ نہیں کیا۔'
      return `آج آپ نے ${spokenAmountUrdu(spent)} خرچ کیے ہیں۔`
    }
    case 'dailyLimit': {
      return `آج آپ ${spokenAmountUrdu(Math.max(0, pace.dailyAllowance))} تک خرچ کر سکتے ہیں۔`
    }
    case 'monthSpent': {
      if (pace.spent === 0) return 'اس مہینے ابھی تک کوئی خرچ نہیں ہوا۔'
      return `اس مہینے آپ نے ${spokenAmountUrdu(pace.spent)} خرچ کیے ہیں۔`
    }
    case 'whereMoneyWent': {
      const byCat = Object.entries(spentByCategory(data, pace.cycle))
        .map(([categoryId, amount]) => ({ name: data.categories.find((c) => c.id === categoryId)?.name ?? 'دیگر', amount }))
        .sort((a, b) => b.amount - a.amount)
      if (byCat.length === 0) return 'اس مہینے ابھی تک کوئی خرچ نہیں ہوا۔'
      const [top, second] = byCat
      let out = `سب سے زیادہ پیسے ${top.name} پر لگے، ${spokenAmountUrdu(top.amount)}۔`
      if (second) out += ` اس کے بعد ${second.name} پر ${spokenAmountUrdu(second.amount)}۔`
      out += ` کل خرچ ${spokenAmountUrdu(pace.spent)} ہوا۔`
      return out
    }
    case 'khata': {
      let toGet = 0
      let toPay = 0
      for (const p of data.people) {
        const bal = data.transactions
          .filter((t) => t.type === 'khata' && t.khataPersonId === p.id && !t.shop)
          .reduce((s, t) => s + (t.khataDirection === 'gave' ? t.amount : -t.amount), 0)
        if (bal > 0) toGet += bal
        else if (bal < 0) toPay += -bal
      }
      if (toGet === 0 && toPay === 0) return 'آپ کا ادھار بالکل صاف ہے۔ نہ لینا ہے، نہ دینا ہے۔'
      const bits: string[] = []
      if (toGet > 0) bits.push(`آپ نے ${spokenAmountUrdu(toGet)} لینے ہیں`)
      if (toPay > 0) bits.push(`آپ نے ${spokenAmountUrdu(toPay)} دینے ہیں`)
      return `${bits.join('۔ ')}۔`
    }
    case 'committeeDue':
      return 'کمیٹی کی تفصیل کمیٹی والے حصے میں دیکھیں۔'
    case 'qistDue':
      return 'قسط کی تفصیل قسطوں والے حصے میں دیکھیں۔'
    default:
      return 'معاف کیجیے، میں سمجھ نہیں پایا۔'
  }
}

/** Urdu spoken summary of today's expenses (Listen to Spending). */
export function todayExpensesSpeechUrdu(data: AppData, today: Date = new Date()): string {
  const todayKey = `${today.getFullYear()}-${`${today.getMonth() + 1}`.padStart(2, '0')}-${`${today.getDate()}`.padStart(2, '0')}`
  const todays = data.transactions.filter((t) => t.type === 'expense' && t.date === todayKey)
  if (todays.length === 0) return 'آج آپ نے ابھی تک کچھ خرچ نہیں کیا۔'
  const total = todays.reduce((s, t) => s + t.amount, 0)
  const items = todays
    .slice(0, 8)
    .map((t) => {
      const cat = data.categories.find((c) => c.id === t.categoryId)?.name ?? 'خرچ'
      return `${t.note || cat}، ${spokenAmountUrdu(t.amount)}`
    })
    .join('۔ ')
  return `آج آپ نے کل ${spokenAmountUrdu(total)} خرچ کیے۔ ${items}۔`
}

/** Split long text into short sentences for natural pauses. */
export function chunkSentences(text: string): string[] {
  return text
    .split(/(?<=[۔.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

/**
 * Pick the best Urdu voice from the device list: lang ur-* first,
 * natural-sounding names (Google / Microsoft / Natural) preferred.
 */
export function pickUrduVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const urdu = voices.filter((v) => v.lang.toLowerCase().startsWith('ur'))
  if (urdu.length === 0) return null
  const natural = urdu.find((v) => /google|microsoft|natural|neural/i.test(v.name))
  return natural ?? urdu[0]
}

/**
 * Speak Urdu text naturally: ur-PK lang, best Urdu voice on the device,
 * rate 0.97, pitch 1.0, sentence by sentence. If no Urdu voice is
 * installed, lang is still set and the device default voice reads it —
 * voice quality depends on the phone's Urdu voice (no paid service).
 */
export function speakUrdu(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  const synth = window.speechSynthesis
  synth.cancel()
  const speakAll = () => {
    const voice = pickUrduVoice(synth.getVoices())
    for (const sentence of chunkSentences(text)) {
      const u = new SpeechSynthesisUtterance(sentence)
      u.lang = 'ur-PK'
      if (voice) u.voice = voice
      u.rate = 0.97
      u.pitch = 1.0
      synth.speak(u)
    }
  }
  if (synth.getVoices().length === 0) {
    // Voices often load async — wait for them once, then speak.
    const onVoices = () => {
      synth.removeEventListener('voiceschanged', onVoices)
      speakAll()
    }
    synth.addEventListener('voiceschanged', onVoices)
    window.setTimeout(() => {
      synth.removeEventListener('voiceschanged', onVoices)
    }, 1500)
  } else {
    speakAll()
  }
}
