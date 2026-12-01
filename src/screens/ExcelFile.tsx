import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { currentMonth, monthLabel, monthSummary, shiftMonth } from '../lib/features'
import { monthCsv, monthCsvFileName } from '../lib/excelExport'
import { downloadBlob } from '../lib/cardImage'
import { formatPKR } from '../lib/format'
import { Card, PrimaryButton, inputCls } from '../components/ui'
import { Icon } from '../components/icons'

/** Excel File — the month's hisaab as a CSV file that opens in Excel. */
export function ExcelFileScreen() {
  const { data } = useStore()
  const [ym, setYm] = useState(currentMonth())
  const [message, setMessage] = useState('')
  const summary = useMemo(() => monthSummary(data, ym), [data, ym])
  const rowCount = useMemo(
    () => data.transactions.filter((t) => t.date.startsWith(ym) && (t.type === 'expense' || t.type === 'income')).length,
    [data, ym],
  )

  function download() {
    const csv = monthCsv(data, ym)
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), monthCsvFileName(ym))
    setMessage('File saved. It opens in Excel.')
  }

  return (
    <div className="space-y-5">
      <p className="px-0.5 text-[13px] leading-relaxed text-gray-500">Your month as a file for Excel. It has a summary and all your entries.</p>

      <div className="flex items-center gap-2">
        <button type="button" onClick={() => setYm(shiftMonth(ym, -1))} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#e6ece9] bg-white text-[#130B59] card-shadow transition active:scale-95" aria-label="Previous month">
          <Icon name="back" size={18} strokeWidth={2.2} />
        </button>
        <input className={`${inputCls} flex-1 text-center font-extrabold`} type="month" value={ym} onChange={(e) => { if (e.target.value) setYm(e.target.value) }} aria-label="Select month" />
        <button type="button" onClick={() => setYm(shiftMonth(ym, 1))} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#e6ece9] bg-white text-[#130B59] card-shadow transition active:scale-95" aria-label="Next month">
          <Icon name="chevronRight" size={18} strokeWidth={2.2} />
        </button>
      </div>

      <Card>
        <div className="text-[15px] font-extrabold text-[#222222]">{monthLabel(ym)}</div>
        <div className="mt-3 space-y-2 text-[13px]">
          <div className="flex justify-between gap-3"><span className="shrink-0 text-gray-600">Income</span><span className="min-w-0 truncate font-bold text-[#222222]">{formatPKR(summary.income)}</span></div>
          <div className="flex justify-between gap-3"><span className="shrink-0 text-gray-600">Spent</span><span className="min-w-0 truncate font-bold text-[#222222]">{formatPKR(summary.expense)}</span></div>
          <div className="flex justify-between gap-3"><span className="shrink-0 text-gray-600">Saved</span><span className="min-w-0 truncate font-bold text-[#222222]">{formatPKR(summary.savings)}</span></div>
          <div className="flex justify-between gap-3 border-t border-gray-100 pt-2"><span className="shrink-0 text-gray-600">Total entries</span><span className="font-extrabold text-[#130B59]">{rowCount}</span></div>
        </div>
      </Card>

      {message ? <div className="rounded-2xl bg-[#e2f4ec] px-3.5 py-2.5 text-sm font-semibold text-[#14532d]">{message}</div> : null}

      <PrimaryButton onClick={download}>Download Excel File</PrimaryButton>
      <p className="px-1 text-center text-[11px] text-gray-400">Excel can open this file.</p>
    </div>
  )
}
