import { useEffect, useRef, useState } from 'react'
import type { Transaction, TxType } from '../lib/types'
import { useStore } from '../lib/store'
import { uid } from '../lib/defaults'
import { parseRupees, paisaToInput, todayISO } from '../lib/format'
import { deleteReceipt, loadReceipt, saveReceipt } from '../lib/db'
import { Field, GhostButton, IconTile, PrimaryButton, inputCls } from '../components/ui'
import { categoryIcon, walletIcon, Icon } from '../components/icons'

interface Props {
  existing?: Transaction
  initialType?: 'expense' | 'income'
  onDone: () => void
  onCancel: () => void
}

export function AddTransaction({ existing, initialType, onDone, onCancel }: Props) {
  const { data, update } = useStore()
  const [type, setType] = useState<TxType>(existing?.type === 'income' ? 'income' : initialType ?? 'expense')
  const [amount, setAmount] = useState(existing ? paisaToInput(existing.amount) : '')
  const [categoryId, setCategoryId] = useState(existing?.categoryId ?? data.categories[0]?.id ?? '')
  const [walletId, setWalletId] = useState(existing?.walletId ?? data.wallets[0]?.id ?? '')
  const [date, setDate] = useState(existing?.date ?? todayISO())
  const [note, setNote] = useState(existing?.note ?? '')
  const [tags, setTags] = useState(existing ? existing.tags.join(', ') : '')
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  const [receiptUrl, setReceiptUrl] = useState<string>('')
  const [removeReceipt, setRemoveReceipt] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let url = ''
    if (existing?.receiptId) {
      void loadReceipt(existing.receiptId).then((blob) => {
        if (blob) {
          url = URL.createObjectURL(blob)
          setReceiptUrl(url)
        }
      })
    }
    return () => { if (url) URL.revokeObjectURL(url) }
  }, [existing?.receiptId])

  function onPickReceipt(file: File | undefined) {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('Receipt must be an image file.')
      return
    }
    setReceiptFile(file)
    setRemoveReceipt(false)
    setReceiptUrl(URL.createObjectURL(file))
  }

  async function save() {
    setError('')
    const amountPaisa = parseRupees(amount)
    if (Number.isNaN(amountPaisa) || amountPaisa <= 0) return setError('Please enter a valid amount greater than zero.')
    if (!categoryId) return setError('Please select a category.')
    if (!walletId) return setError('Please select a wallet.')
    if (!date) return setError('Please select a date.')
    setBusy(true)
    try {
      let receiptId = existing?.receiptId
      if (receiptFile) {
        receiptId = uid()
        await saveReceipt(receiptId, receiptFile)
        if (existing?.receiptId) await deleteReceipt(existing.receiptId)
      } else if (removeReceipt && existing?.receiptId) {
        await deleteReceipt(existing.receiptId)
        receiptId = undefined
      }
      const tx: Transaction = {
        id: existing?.id ?? uid(),
        type,
        amount: amountPaisa,
        categoryId,
        walletId,
        date,
        note: note.trim(),
        tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
        receiptId,
        createdAt: existing?.createdAt ?? Date.now(),
      }
      const transactions = existing
        ? data.transactions.map((t) => (t.id === existing.id ? tx : t))
        : [...data.transactions, tx]
      await update({ ...data, transactions })
      onDone()
    } catch {
      setError('Could not save. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const isExpense = type === 'expense'

  return (
    <div className="space-y-5">
      {/* Type segmented control */}
      <div className="grid grid-cols-2 rounded-full bg-[#eef3f0] p-1.5">
        {(['expense', 'income'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setType(t)}
            className={`flex items-center justify-center gap-1.5 rounded-full py-2.5 font-extrabold capitalize transition ${type === t ? (t === 'expense' ? 'bg-[#e11d48] text-white shadow' : 'bg-[#007D51] text-white shadow') : 'text-gray-500'}`}
          >
            <Icon name={t === 'expense' ? 'arrowUp' : 'arrowDown'} size={15} strokeWidth={2.4} />
            {t}
          </button>
        ))}
      </div>

      {/* Big amount hero */}
      <div className={`rounded-[22px] px-5 py-5 text-center text-white ${isExpense ? 'bg-gradient-to-br from-[#e11d48] to-[#9f1239] shadow-[0_12px_32px_rgba(225,29,72,0.35)]' : 'hero-gradient hero-shadow'}`}>
        <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/75">Amount</div>
        <div className="mt-1 flex items-baseline justify-center gap-1.5">
          <span className="text-xl font-extrabold text-white/80">Rs</span>
          <input
            className="w-44 bg-transparent text-center text-[40px] font-extrabold leading-none tracking-tight text-white outline-none placeholder:text-white/40"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputMode="decimal"
            placeholder="0"
            autoFocus={!existing}
            aria-label="Amount in rupees"
          />
        </div>
        <div className="mt-1.5 text-xs font-medium text-white/70">{isExpense ? 'Money going out' : 'Money coming in'}</div>
      </div>

      {/* Category tiles */}
      <div>
        <div className="mb-2.5 text-sm font-bold text-[#222222]">Category</div>
        <div className="grid grid-cols-4 gap-x-2 gap-y-3.5">
          {data.categories.map((c) => {
            const selected = categoryId === c.id
            return (
              <button key={c.id} type="button" onClick={() => setCategoryId(c.id)} className="flex flex-col items-center gap-1.5 transition active:scale-95">
                <IconTile
                  icon={categoryIcon(c.id, c.name)}
                  color={c.color}
                  pastel={!selected}
                  size={52}
                  iconSize={23}
                  className={`rounded-[16px] ${selected ? 'shadow-md ring-2 ring-offset-2' : ''}`}
                />
                <span className={`text-center text-[10.5px] font-bold leading-tight ${selected ? 'text-[#222222]' : 'text-gray-500'}`}>{c.name}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Wallet pills */}
      <div>
        <div className="mb-2.5 text-sm font-bold text-[#222222]">Wallet</div>
        <div className="flex flex-wrap gap-2">
          {data.wallets.map((w) => {
            const selected = walletId === w.id
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => setWalletId(w.id)}
                className={`flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-bold transition active:scale-95 ${selected ? 'border-transparent bg-[#130B59] text-white shadow' : 'border-[#e2e8e4] bg-white text-gray-600'}`}
              >
                <Icon name={walletIcon(w.kind)} size={15} strokeWidth={2.1} />
                {w.name}
              </button>
            )
          })}
        </div>
      </div>

      <Field label="Date">
        <input className={inputCls} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>

      <Field label="Note (optional)">
        <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Weekly grocery" />
      </Field>

      <Field label="Tags (comma separated, optional)">
        <input className={inputCls} value={tags} onChange={(e) => setTags(e.target.value)} placeholder="e.g. home, monthly" />
      </Field>

      <div>
        <div className="mb-2.5 text-sm font-bold text-[#222222]">Receipt photo (optional)</div>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => onPickReceipt(e.target.files?.[0])} />
        {receiptUrl && !removeReceipt ? (
          <div className="flex items-center gap-3">
            <img src={receiptUrl} alt="Receipt" className="h-20 w-20 rounded-2xl border border-[#e6ece9] object-cover" />
            <div className="space-y-2">
              <button type="button" onClick={() => fileRef.current?.click()} className="block rounded-full bg-[#eef3f0] px-3.5 py-1.5 text-sm font-bold text-[#130B59]">Change photo</button>
              <button type="button" onClick={() => setRemoveReceipt(true)} className="block rounded-full bg-red-50 px-3.5 py-1.5 text-sm font-bold text-red-700">Remove photo</button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => fileRef.current?.click()} className="flex w-full flex-col items-center gap-1.5 rounded-[18px] border-2 border-dashed border-[#cfe0d7] bg-[#f8faf9] py-5 text-sm font-bold text-gray-500 transition active:scale-[0.99]">
            <Icon name="camera" size={24} />
            Attach receipt photo
          </button>
        )}
      </div>

      {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}

      <PrimaryButton onClick={() => void save()} disabled={busy}>
        {busy ? 'Saving…' : existing ? 'Save Changes' : type === 'expense' ? 'Add Expense' : 'Add Income'}
      </PrimaryButton>
      <GhostButton onClick={onCancel}>Cancel</GhostButton>
    </div>
  )
}
