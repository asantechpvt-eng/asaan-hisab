import type { AppData } from './types'
import { monthCategoryTotals } from './features'
import { formatPKR } from './format'

/**
 * Today's Tip — one small saving idea a day, made on the phone.
 * No AI, no internet: a built-in list of simple tips (Pakistan
 * context) that rotates by date, plus a tip made from the user's
 * own top spending category when there is one. Same day = same
 * tip; next day = next tip.
 */

export const DAILY_TIPS: string[] = [
  'Drink tea at home today — save Rs 100.',
  'Carry a water bottle. Bottled water costs more than you think.',
  'Make a shopping list before you go. Buy only what is on it.',
  'Cook one extra meal at home this week instead of ordering.',
  'Walk short distances instead of taking a rickshaw.',
  'Check your fridge before buying more food.',
  'Buy vegetables in the evening — sellers drop prices then.',
  'Turn off fans and lights when you leave the room.',
  'Use a smaller mobile package if you never finish the big one.',
  'Wait one day before buying something you want. Often the want goes away.',
  'Put Rs 50 in your Gullak today. Small money becomes big money.',
  'Share a ride with a friend or colleague when you can.',
  'Eat before going to the market — hungry shopping costs more.',
  'Fix one small thing at home instead of buying a new one.',
  'Keep some cash at home for small needs, so you do not pay delivery fees.',
  'Compare two shops before a big buy. Ten minutes can save hundreds.',
  'Use leftover food for lunch tomorrow instead of throwing it away.',
  'Set a small limit for eating out this week and keep it.',
  'Charge your phone at home, not with paid charging at shops.',
  'Buy rice, flour and oil in big packs — they cost less per kilo.',
  'Say no to one small treat today and put that money in savings.',
  'Check your bills — are you paying for anything you do not use?',
  'Plan the week\'s food on Sunday. A plan stops waste.',
  'Take your own bag to the shop. Paid bags add up.',
  'Save the change from every purchase in one box at home.',
  'Before a big expense, ask: do I need this, or do I just want it?',
  'Use the bus or shared ride once this week instead of a solo ride.',
  'Make chai for guests at home instead of ordering from outside.',
  'Keep your wallet list small — less cash in hand, less spending.',
  'At month end, move whatever is left into a savings goal.',
]

function dayNumber(d: Date): number {
  const start = new Date(d.getFullYear(), 0, 0)
  return Math.floor((d.getTime() - start.getTime()) / 86_400_000)
}

/** The built-in tip for a date (rotates daily, stable within the day). */
export function tipForDate(today: Date = new Date()): string {
  const n = dayNumber(today) + today.getFullYear() * 372
  return DAILY_TIPS[((n % DAILY_TIPS.length) + DAILY_TIPS.length) % DAILY_TIPS.length]
}

/**
 * A tip made from the user's own data: when one category clearly
 * leads this month's spending, the tip talks about that category.
 * Null when there is not enough spending yet.
 */
export function dataTip(data: AppData, today: Date = new Date()): string | null {
  const ym = `${today.getFullYear()}-${`${today.getMonth() + 1}`.padStart(2, '0')}`
  const totals = monthCategoryTotals(data, ym)
  let topName: string | null = null
  let topAmount = 0
  let total = 0
  for (const c of data.categories) {
    const amount = totals[c.id] ?? 0
    total += amount
    if (amount > topAmount) {
      topAmount = amount
      topName = c.name
    }
  }
  if (!topName || total <= 0 || topAmount < total * 0.25) return null
  return `Most money went on ${topName} this month (${formatPKR(topAmount)}). Try to spend a little less there this week.`
}

/**
 * Today's tip: the data tip on even days when one exists, else the
 * rotating built-in tip. One tip per day.
 */
export function todaysTip(data: AppData, today: Date = new Date()): string {
  const fromData = dataTip(data, today)
  if (fromData && dayNumber(today) % 2 === 0) return fromData
  return tipForDate(today)
}
