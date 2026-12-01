import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { buildMonthPdf, monthPdfData } from '../lib/monthPdf'
import { downloadBlob } from '../lib/cardImage'
import { currentMonth, monthLabel, shiftMonth } from '../lib/features'
import { formatPKR } from '../lib/format'
import { Card, GhostButton, PrimaryButton } from '../components/ui'
import { Icon } from '../components/icons'

/** Month PDF — the month's record as a printable A4 PDF (jsPDF, lazy). */
export function MonthPdfScreen() {
  const { data } = useStore()
  const [ym, setYm] = useState(currentMonth())
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const pdf = useMemo(() => monthPdfData(data, ym), [data, ym])
  const isCurrent = ym === currentMonth()

  async function onDownload() {
    setBusy(true)
    try {
      const blob = await buildMonthPdf(data, ym)
      downloadBlob(blob, `asaan-hisab-${ym}.pdf`)
      setMessage('PDF saved. You can print it or send it to anyone.')
    } catch {
      setMessage('PDF could not be made. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <p className="px-0.5 text-[13px] leading-relaxed text-gray-500">Your month as a PDF file — summary, spending by category, all entries, and money lent / borrowed. Good for printing.</p>

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setYm(shiftMonth(ym, -1))}
          aria-label="Last month"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#e6ece9] bg-white text-[#130B59] card-shadow transition active:scale-95"
        >
          <Icon name="back" size={18} strokeWidth={2.2} />
        </button>
        <div className="min-w-0 text-center">
          <div className="truncate text-[15px] font-extrabold text-[#222222]">{monthLabel(ym)}</div>
          <div className="text-xs text-gray-400">{isCurrent ? 'This month so far' : 'Past month'}</div>
        </div>
        <button
          type="button"
          onClick={() => setYm(shiftMonth(ym, 1))}
          disabled={isCurrent}
          aria-label="Next month"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#e6ece9] bg-white text-[#130B59] card-shadow transition active:scale-95 disabled:opacity-40"
        >
          <Icon name="chevronRight" size={18} strokeWidth={2.2} />
        </button>
      </div>

      <Card>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
          <div className="flex min-w-0 justify-between gap-2"><span className="shrink-0 text-gray-500">Income</span><span className="min-w-0 truncate font-bold text-[#222222]">{formatPKR(pdf.income)}</span></div>
          <div className="flex min-w-0 justify-between gap-2"><span className="shrink-0 text-gray-500">Spent</span><span className="min-w-0 truncate font-bold text-[#222222]">{formatPKR(pdf.spent)}</span></div>
          <div className="flex min-w-0 justify-between gap-2"><span className="shrink-0 text-gray-500">{pdf.saved >= 0 ? 'Saved' : 'Over by'}</span><span className="min-w-0 truncate font-bold text-[#222222]">{formatPKR(Math.abs(pdf.saved))}</span></div>
          <div className="flex min-w-0 justify-between gap-2"><span className="shrink-0 text-gray-500">Entries</span><span className="min-w-0 truncate font-bold text-[#222222]">{pdf.entries.length}</span></div>
          <div className="flex min-w-0 justify-between gap-2"><span className="shrink-0 text-gray-500">To get back</span><span className="min-w-0 truncate font-bold text-[#222222]">{formatPKR(pdf.toGet)}</span></div>
          <div className="flex min-w-0 justify-between gap-2"><span className="shrink-0 text-gray-500">To pay back</span><span className="min-w-0 truncate font-bold text-[#222222]">{formatPKR(pdf.toPay)}</span></div>
        </div>
      </Card>

      {message ? <div className="rounded-2xl bg-[#e2f4ec] px-3.5 py-2.5 text-sm font-semibold text-[#14532d]">{message}</div> : null}

      <PrimaryButton onClick={() => void onDownload()} disabled={busy}>{busy ? 'Making PDF…' : 'Download PDF'}</PrimaryButton>
      <GhostButton onClick={() => void onDownload()}>Make Again</GhostButton>
    </div>
  )
}
