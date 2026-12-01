import { useEffect, useMemo, useState } from 'react'
import type { Transaction } from '../lib/types'
import { useStore } from '../lib/store'
import { currentMonth, monthLabel, shiftMonth } from '../lib/features'
import { monthOf, formatDateLabel, formatPKR } from '../lib/format'
import { loadReceipt, saveReceipt } from '../lib/db'
import { stampPhoto } from '../lib/photoStamp'
import { Card, EmptyState, GhostButton, Modal } from '../components/ui'
import { Icon } from '../components/icons'

/** Expense entries with a photo in one month. Pure helper (also used by tests). */
export function expensePhotosInMonth(transactions: Transaction[], ym: string): Transaction[] {
  return transactions
    .filter((t) => t.type === 'expense' && t.receiptId && monthOf(t.date) === ym)
    .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1))
}

export function GalleryScreen() {
  const { data } = useStore()
  const [ym, setYm] = useState(currentMonth())
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [selected, setSelected] = useState<Transaction | null>(null)
  const photos = useMemo(() => expensePhotosInMonth(data.transactions, ym), [data.transactions, ym])
  const isCurrent = ym === currentMonth()

  useEffect(() => {
    let cancelled = false
    const made: string[] = []
    void (async () => {
      const next: Record<string, string> = {}
      for (const tx of photos) {
        if (!tx.receiptId) continue
        const blob = await loadReceipt(tx.receiptId).catch(() => undefined)
        if (blob) {
          const url = URL.createObjectURL(blob)
          made.push(url)
          next[tx.id] = url
        }
      }
      if (!cancelled) setUrls(next)
    })()
    return () => {
      cancelled = true
      for (const url of made) URL.revokeObjectURL(url)
    }
  }, [photos])

  const selectedCategory = selected ? data.categories.find((c) => c.id === selected.categoryId) : undefined
  const [stamping, setStamping] = useState(false)
  const [stampMsg, setStampMsg] = useState('')

  async function stampSelected() {
    if (!selected?.receiptId || stamping) return
    setStamping(true)
    setStampMsg('')
    try {
      const blob = await loadReceipt(selected.receiptId)
      if (!blob) {
        setStampMsg('Photo not found on this phone.')
        return
      }
      const stamped = await stampPhoto(blob, selected.amount, selectedCategory?.name ?? 'Expense', formatDateLabel(selected.date))
      await saveReceipt(selected.receiptId, stamped)
      setUrls((u) => ({ ...u, [selected.id]: URL.createObjectURL(stamped) }))
      setStampMsg('Amount written on the photo.')
    } catch {
      setStampMsg('Could not write on this photo.')
    } finally {
      setStamping(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={() => setYm(shiftMonth(ym, -1))} aria-label="Last month" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#e6ece9] bg-white text-[#130B59] card-shadow transition active:scale-95">
          <Icon name="back" size={18} strokeWidth={2.2} />
        </button>
        <div className="min-w-0 text-center">
          <div className="truncate text-[15px] font-extrabold text-[#222222]">{monthLabel(ym)}</div>
          <div className="text-xs text-gray-400">{photos.length} photo{photos.length === 1 ? '' : 's'}</div>
        </div>
        <button type="button" onClick={() => setYm(shiftMonth(ym, 1))} disabled={isCurrent} aria-label="Next month" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#e6ece9] bg-white text-[#130B59] card-shadow transition active:scale-95 disabled:opacity-40">
          <Icon name="chevronRight" size={18} strokeWidth={2.2} />
        </button>
      </div>

      {photos.length === 0 ? (
        <Card>
          <EmptyState icon="image" title="No photos this month" body="When you add a photo with an expense, it will show here. Photos stay on this phone." />
        </Card>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {photos.map((tx) => (
            <button key={tx.id} type="button" onClick={() => setSelected(tx)} className="overflow-hidden rounded-[18px] border border-[#e6ece9] bg-white text-left card-shadow transition active:scale-[0.98]">
              {urls[tx.id] ? (
                <img src={urls[tx.id]} alt="Expense photo" className="h-32 w-full object-cover" />
              ) : (
                <div className="flex h-32 w-full items-center justify-center bg-[#f5f8f6] text-gray-300">
                  <Icon name="image" size={28} />
                </div>
              )}
              <div className="min-w-0 p-3">
                <div className="truncate text-[15px] font-extrabold text-[#222222]">{formatPKR(tx.amount)}</div>
                <div className="truncate text-xs text-gray-400">{tx.note || 'Expense'} · {formatDateLabel(tx.date)}</div>
              </div>
            </button>
          ))}
        </div>
      )}

      {selected ? (
        <Modal title="Expense Photo" onClose={() => setSelected(null)}>
          <div className="space-y-4">
            {urls[selected.id] ? <img src={urls[selected.id]} alt="Expense photo" className="w-full rounded-[18px] border border-[#e6ece9] object-cover" /> : null}
            <div className="space-y-1.5 text-[13px]">
              <div className="flex justify-between gap-3"><span className="shrink-0 text-gray-500">Amount</span><span className="min-w-0 truncate font-extrabold text-[#222222]">{formatPKR(selected.amount)}</span></div>
              <div className="flex justify-between gap-3"><span className="shrink-0 text-gray-500">Date</span><span className="min-w-0 truncate font-semibold text-[#222222]">{formatDateLabel(selected.date)}</span></div>
              {selectedCategory ? <div className="flex justify-between gap-3"><span className="shrink-0 text-gray-500">Category</span><span className="min-w-0 truncate font-semibold text-[#222222]">{selectedCategory.name}</span></div> : null}
              {selected.note ? <div className="flex justify-between gap-4"><span className="shrink-0 text-gray-500">Note</span><span className="min-w-0 text-right font-semibold text-[#222222]">{selected.note}</span></div> : null}
            </div>
            <GhostButton onClick={() => void stampSelected()}>{stamping ? 'Writing…' : 'Write Amount on Photo'}</GhostButton>
            {stampMsg ? <p className="text-center text-sm font-semibold text-[#007D51]">{stampMsg}</p> : null}
            <GhostButton onClick={() => setSelected(null)}>Close</GhostButton>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
