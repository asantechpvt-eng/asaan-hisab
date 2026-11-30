import { useEffect, useRef, useState } from 'react'
import type { Transaction, TxType } from '../lib/types'
import { useStore } from '../lib/store'
import { uid } from '../lib/defaults'
import { parseRupees, paisaToInput, todayISO } from '../lib/format'
import { deleteReceipt, loadReceipt, saveReceipt } from '../lib/db'
import { Field, GhostButton, PrimaryButton, inputCls } from '../components/ui'

interface Props {
  existing?: Transaction
  onDone: () => void
  onCancel: () => void
}

export function AddTransaction({ existing, onDone, onCancel }: Props) {
  const { data, update } = useStore()
  const [type, setType] = useState<TxType>(existing?.type === 'income' ? 'income' : 'expense')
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

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 rounded-2xl bg-gray-100 p-1">
        {(['expense', 'income'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setType(t)}
            className={`rounded-xl py-2.5 font-bold capitalize transition ${type === t ? (t === 'expense' ? 'bg-red-600 text-white' : 'bg-[#007D51] text-white') : 'text-gray-600'}`}
          >
            {t}
          </button>
        ))}
      </div>

      <Field label="Amount (Rs)">
        <input
          className={`${inputCls} py-4 text-center text-3xl font-extrabold`}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          inputMode="decimal"
          placeholder="0"
          autoFocus={!existing}
        />
      </Field>

      <div>
        <div className="mb-2 text-sm font-medium text-gray-700">Category</div>
        <div className="flex flex-wrap gap-2">
          {data.categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategoryId(c.id)}
              className={`rounded-full border px-3 py-2 text-sm font-semibold transition ${categoryId === c.id ? 'border-transparent text-white' : 'border-gray-200 bg-white text-gray-700'}`}
              style={categoryId === c.id ? { backgroundColor: c.color } : undefined}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Wallet">
          <select className={inputCls} value={walletId} onChange={(e) => setWalletId(e.target.value)}>
            {data.wallets.map((w) => (
              <option key={w.id} value={w.id}>{w.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Date">
          <input className={inputCls} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>

      <Field label="Note (optional)">
        <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Weekly grocery" />
      </Field>

      <Field label="Tags (comma separated, optional)">
        <input className={inputCls} value={tags} onChange={(e) => setTags(e.target.value)} placeholder="e.g. home, monthly" />
      </Field>

      <div>
        <div className="mb-2 text-sm font-medium text-gray-700">Receipt photo (optional)</div>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => onPickReceipt(e.target.files?.[0])} />
        {receiptUrl && !removeReceipt ? (
          <div className="flex items-center gap-3">
            <img src={receiptUrl} alt="Receipt" className="h-20 w-20 rounded-2xl object-cover border border-gray-200" />
            <div className="space-y-2">
              <button type="button" onClick={() => fileRef.current?.click()} className="block rounded-lg bg-gray-100 px-3 py-1.5 text-sm font-semibold">Change photo</button>
              <button type="button" onClick={() => setRemoveReceipt(true)} className="block rounded-lg bg-red-50 px-3 py-1.5 text-sm font-semibold text-red-700">Remove photo</button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => fileRef.current?.click()} className="w-full rounded-2xl border-2 border-dashed border-gray-300 bg-gray-50 py-5 text-sm font-semibold text-gray-600">
            Attach receipt photo
          </button>
        )}
      </div>

      {error ? <div className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</div> : null}

      <PrimaryButton onClick={() => void save()} disabled={busy}>
        {busy ? 'Saving…' : existing ? 'Save Changes' : type === 'expense' ? 'Add Expense' : 'Add Income'}
      </PrimaryButton>
      <GhostButton onClick={onCancel}>Cancel</GhostButton>
    </div>
  )
}
