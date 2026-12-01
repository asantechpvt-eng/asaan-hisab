/**
 * Receipt amount parsing from OCR text (Tesseract.js runs in the browser;
 * this part is pure so it can be unit-tested).
 *
 * Strategy:
 * 1. Prefer a number on a line that says Total / Grand Total / Net Amount /
 *    Amount Due / Payable (last such line wins — receipts print the final
 *    total near the bottom).
 * 2. Else a number right after "Rs" / "PKR".
 * 3. Else the largest plausible amount in the text.
 * Returns paisa, or null when nothing sensible is found.
 */

const TOTAL_LINE = /(grand\s*total|net\s*amount|amount\s*due|total\s*amount|payable|total|balance\s*due|net\s*total)/i
const MONEY = /(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/g

function toPaisa(raw: string): number | null {
  const cleaned = raw.replace(/,/g, '')
  const n = Number(cleaned)
  if (!Number.isFinite(n) || n <= 0) return null
  // Ignore tiny numbers (quantities, item counts) and absurd ones.
  if (n < 1) return null
  if (n > 10_000_000) return null
  return Math.round(n * 100)
}

function amountsIn(text: string): number[] {
  const out: number[] = []
  for (const m of text.matchAll(MONEY)) {
    const v = toPaisa(m[1])
    if (v != null) out.push(v)
  }
  return out
}

export function parseReceiptAmount(text: string): number | null {
  if (!text || !text.trim()) return null
  const lines = text.split(/\r?\n/)

  // 1. Total lines — take the largest amount on the last matching line.
  let totalCandidate: number | null = null
  for (const line of lines) {
    if (TOTAL_LINE.test(line)) {
      const amounts = amountsIn(line)
      if (amounts.length > 0) totalCandidate = Math.max(...amounts)
    }
  }
  if (totalCandidate != null) return totalCandidate

  // 2. "Rs 1,250" / "PKR 1250" anywhere.
  const rsAmounts: number[] = []
  for (const m of text.matchAll(/(?:rs\.?|pkr)\s*(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/gi)) {
    const v = toPaisa(m[1])
    if (v != null) rsAmounts.push(v)
  }
  if (rsAmounts.length > 0) return Math.max(...rsAmounts)

  // 3. Largest plausible amount overall (must look like money: >= Rs 10).
  const all = amountsIn(text).filter((v) => v >= 1000)
  if (all.length > 0) return Math.max(...all)

  return null
}
