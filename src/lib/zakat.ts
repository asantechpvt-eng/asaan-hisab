/**
 * Zakat calculator — pure math, all on-device.
 * Rates are entered by the user (no live rates, no server).
 * All money values are in paisa; weights are in grams.
 */

export const TOLA_GRAMS = 11.664
/** Gold nisab: 7.5 tola = 87.48 grams. */
export const GOLD_NISAB_GRAMS = 87.48
/** Silver nisab: 52.5 tola = 612.36 grams. */
export const SILVER_NISAB_GRAMS = 612.36
export const ZAKAT_RATE = 0.025

export interface ZakatInput {
  /** cash in hand + wallet money, paisa */
  cash: number
  /** bank balance, paisa */
  bank: number
  /** gold owned, grams */
  goldGrams: number
  /** gold rate, paisa per tola (0 = not entered) */
  goldRatePerTola: number
  /** silver owned, grams */
  silverGrams: number
  /** silver rate, paisa per tola (0 = not entered) */
  silverRatePerTola: number
  /** business goods / stock value, paisa */
  businessGoods: number
  /** money other people owe the user (receivable), paisa */
  receivable: number
  /** money the user owes others (debts), paisa */
  debts: number
}

export interface ZakatResult {
  goldValue: number
  silverValue: number
  /** everything counted, before debts */
  totalAssets: number
  /** assets minus debts — the amount zakat is calculated on */
  zakatable: number
  /** gold nisab value in paisa, or null when no gold rate was entered */
  goldNisabValue: number | null
  /** silver nisab value in paisa, or null when no silver rate was entered */
  silverNisabValue: number | null
  /** the nisab actually compared against (the lower of the entered ones), or null */
  nisabUsed: number | null
  nisabUsedKind: 'gold' | 'silver' | null
  aboveNisab: boolean
  /** zakat due in paisa (0 when below nisab or nisab unknown) */
  zakatDue: number
}

/** Value of a weight of metal at a per-tola rate, in paisa. */
export function metalValue(grams: number, ratePerTola: number): number {
  if (grams <= 0 || ratePerTola <= 0) return 0
  return Math.round((grams / TOLA_GRAMS) * ratePerTola)
}

export function calculateZakat(input: ZakatInput): ZakatResult {
  const goldValue = metalValue(input.goldGrams, input.goldRatePerTola)
  const silverValue = metalValue(input.silverGrams, input.silverRatePerTola)
  const totalAssets = input.cash + input.bank + goldValue + silverValue + input.businessGoods + input.receivable
  const zakatable = Math.max(0, totalAssets - input.debts)

  const goldNisabValue = input.goldRatePerTola > 0 ? metalValue(GOLD_NISAB_GRAMS, input.goldRatePerTola) : null
  const silverNisabValue = input.silverRatePerTola > 0 ? metalValue(SILVER_NISAB_GRAMS, input.silverRatePerTola) : null

  let nisabUsed: number | null = null
  let nisabUsedKind: 'gold' | 'silver' | null = null
  if (goldNisabValue !== null && silverNisabValue !== null) {
    // Standard practice: use the lower nisab so more wealth is counted.
    if (silverNisabValue <= goldNisabValue) {
      nisabUsed = silverNisabValue
      nisabUsedKind = 'silver'
    } else {
      nisabUsed = goldNisabValue
      nisabUsedKind = 'gold'
    }
  } else if (goldNisabValue !== null) {
    nisabUsed = goldNisabValue
    nisabUsedKind = 'gold'
  } else if (silverNisabValue !== null) {
    nisabUsed = silverNisabValue
    nisabUsedKind = 'silver'
  }

  const aboveNisab = nisabUsed !== null && zakatable >= nisabUsed
  const zakatDue = aboveNisab ? Math.round(zakatable * ZAKAT_RATE) : 0

  return {
    goldValue,
    silverValue,
    totalAssets,
    zakatable,
    goldNisabValue,
    silverNisabValue,
    nisabUsed,
    nisabUsedKind,
    aboveNisab,
    zakatDue,
  }
}
