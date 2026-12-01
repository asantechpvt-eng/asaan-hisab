/**
 * Savings Calculator — "Save Rs 100 a day = Rs 36,500 a year."
 *
 * Day-count basis (documented):
 * - per day: × 365 days in a year. Per month = year ÷ 12.
 * - per week: × 52 weeks in a year. Per month = year ÷ 12.
 * - per month: × 12. Per year = month × 12.
 * 5 years = per year × 5. All maths in paisa; per-month figures from
 * day/week are rounded to whole paisa.
 */

export type SaveEvery = 'day' | 'week' | 'month'

export interface SavingsCalcResult {
  perMonth: number
  perYear: number
  per5Years: number
}

export function savingsCalc(amountPaisa: number, every: SaveEvery): SavingsCalcResult {
  const perYear = every === 'day' ? amountPaisa * 365 : every === 'week' ? amountPaisa * 52 : amountPaisa * 12
  const perMonth = every === 'month' ? amountPaisa : Math.round(perYear / 12)
  return { perMonth, perYear, per5Years: perYear * 5 }
}
