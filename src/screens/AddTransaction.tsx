import { useEffect, useRef, useState } from 'react'
import type { Transaction, TxType } from '../lib/types'
import { useStore } from '../lib/store'
import { uid } from '../lib/defaults'
import { formatPKR, monthOf, parseRupees, paisaToInput, todayISO } from '../lib/format'
import { deleteReceipt, loadReceipt, saveReceipt } from '../lib/db'
import { allLabels, bigExpenseInfo, buildRoundUpTx, categoryLimitNotice, dailyLimitCrossed, frequentExpenses, mainMemberId } from '../lib/features'
import { addPriceEntry, compareText, findPriceItem, latestPriceEntry } from '../lib/prices'
import { stampPhoto } from '../lib/photoStamp'
import { computePace } from '../lib/pace'
import { parseReceiptAmount } from '../lib/ocr'
import { paidUnlocked } from '../lib/plan'
import { Avatar } from '../components/ui'
import { listenOnce, parseVoiceEntry, speechRecognitionAvailable, suggestCategoryId } from '../lib/voice'
import { Field, GhostButton, IconTile, PrimaryButton, inputCls } from '../components/ui'
import { categoryIcon, walletIcon, Icon } from '../components/icons'

interface Props {
  existing?: Transaction
  initialType?: 'expense' | 'income'
  /** Repeat Expense: open prefilled with an old expense (user can change before saving) */
  prefill?: { amount: number; categoryId?: string; walletId: string; note: string }
  onDone: () => void
  onCancel: () => void
}

export function AddTransaction({ existing, initialType, prefill, onDone, onCancel }: Props) {
  const { data, update } = useStore()
  const [type, setType] = useState<TxType>(existing?.type === 'income' ? 'income' : initialType ?? 'expense')
  const [amount, setAmount] = useState(existing ? paisaToInput(existing.amount) : prefill ? paisaToInput(prefill.amount) : '')
  const [categoryId, setCategoryId] = useState(existing?.categoryId ?? prefill?.categoryId ?? data.categories[0]?.id ?? '')
  const [walletId, setWalletId] = useState(existing?.walletId ?? prefill?.walletId ?? data.wallets[0]?.id ?? '')
  const [date, setDate] = useState(existing?.date ?? todayISO())
  const [note, setNote] = useState(existing?.note ?? prefill?.note ?? '')
  const [tags, setTags] = useState(existing ? existing.tags.join(', ') : '')
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  const [receiptUrl, setReceiptUrl] = useState<string>('')
  const [removeReceipt, setRemoveReceipt] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [memberId, setMemberId] = useState(existing?.memberId ?? mainMemberId(data))
  const [manualCategory, setManualCategory] = useState(Boolean(existing))
  const [autoPicked, setAutoPicked] = useState(false)
  const [listening, setListening] = useState(false)
  const [voiceMsg, setVoiceMsg] = useState('')
  const [voiceError, setVoiceError] = useState('')
  const voiceSupported = speechRecognitionAvailable()
  const fileRef = useRef<HTMLInputElement>(null)
  const scanRef = useRef<HTMLInputElement>(null)
  const unlocked = paidUnlocked(data)
  const [scanning, setScanning] = useState(false)
  const [scanMsg, setScanMsg] = useState('')
  const [notices, setNotices] = useState<string[]>([])
  const [savePrice, setSavePrice] = useState(false)
  const [priceName, setPriceName] = useState('')
  const [stampOnPhoto, setStampOnPhoto] = useState(false)

  async function onScanBill(file: File | undefined) {
    if (!file || scanning) return
    if (!file.type.startsWith('image/')) {
      setScanMsg('Please choose a photo of the bill.')
      return
    }
    setScanning(true)
    setScanMsg('')
    try {
      // Tesseract.js is loaded only now, so the main app stays light.
      const { createWorker } = await import('tesseract.js')
      const worker = await createWorker('eng')
      try {
        const { data: result } = await worker.recognize(file)
        const amountPaisa = parseReceiptAmount(result.text)
        // Attach the photo either way; the user checks everything before saving.
        setReceiptFile(file)
        setRemoveReceipt(false)
        setReceiptUrl(URL.createObjectURL(file))
        if (amountPaisa != null) {
          setAmount(paisaToInput(amountPaisa))
          setScanMsg(`Found ${formatPKR(amountPaisa)} on the bill — please check and tap Add Expense to save.`)
        } else {
          setScanMsg("Couldn't read the amount from this photo — please type it. The photo is attached.")
        }
      } finally {
        await worker.terminate()
      }
    } catch {
      setScanMsg("Couldn't read this photo (reading needs internet the first time). Please type the amount.")
    } finally {
      setScanning(false)
    }
  }

  function onNoteChange(value: string) {
    setNote(value)
    // Auto-pick the category from the note (history first, then keyword
    // rules) until the user taps a category themselves. New entries only.
    if (!existing && !manualCategory && type === 'expense' && unlocked) {
      const suggested = suggestCategoryId(value, data.transactions, data.categories.map((c) => c.id))
      if (suggested) {
        setCategoryId(suggested)
        setAutoPicked(true)
      }
    }
  }

  async function startVoice() {
    if (listening) return
    setVoiceError('')
    setVoiceMsg('')
    setListening(true)
    try {
      const transcript = await listenOnce()
      const parsed = parseVoiceEntry(transcript)
      // Pre-fill the form only — the user always checks and taps Save.
      if (parsed.amount !== null) setAmount(paisaToInput(parsed.amount))
      if (parsed.categoryId && data.categories.some((c) => c.id === parsed.categoryId)) {
        setCategoryId(parsed.categoryId)
        setAutoPicked(true)
      }
      if (parsed.note) setNote(parsed.note)
      setVoiceMsg(`Heard: "${transcript}" — please check and tap ${type === 'expense' ? 'Add Expense' : 'Add Income'} to save.`)
      if (parsed.amount === null) setVoiceError('No amount found in what you said. Please type the amount.')
    } catch (e) {
      setVoiceError(e instanceof Error ? e.message : 'Speak to Add failed. Please type instead.')
    } finally {
      setListening(false)
    }
  }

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
      setError('Please choose a photo.')
      return
    }
    setReceiptFile(file)
    setRemoveReceipt(false)
    setReceiptUrl(URL.createObjectURL(file))
  }

  async function save() {
    setError('')
    const amountPaisa = parseRupees(amount)
    if (Number.isNaN(amountPaisa) || amountPaisa <= 0) return setError('Please enter an amount more than zero.')
    if (!categoryId) return setError('Please select a category.')
    if (!walletId) return setError('Please select a wallet.')
    if (!date) return setError('Please select a date.')
    setBusy(true)
    try {
      let receiptId = existing?.receiptId
      if (receiptFile) {
        receiptId = uid()
        // Write Amount on Photo: the stamped copy becomes the expense
        // photo (the original file on the phone is not changed).
        let toSave: Blob = receiptFile
        if (stampOnPhoto && unlocked && type === 'expense') {
          try {
            const catName = data.categories.find((c) => c.id === categoryId)?.name ?? 'Expense'
            toSave = await stampPhoto(receiptFile, amountPaisa, catName, date)
          } catch {
            toSave = receiptFile
          }
        }
        await saveReceipt(receiptId, toSave)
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
        memberId,
        // Keep links when editing an entry created by a bill / committee / qist
        billId: existing?.billId,
        committeeId: existing?.committeeId,
        qistId: existing?.qistId,
      }
      const transactions = existing
        ? data.transactions.map((t) => (t.id === existing.id ? tx : t))
        : [...data.transactions, tx]
      // Round-Up Bachat: leftover change moves to savings with the expense.
      const roundUpTx = !existing && unlocked ? buildRoundUpTx(data, tx) : null
      const finalTransactions = roundUpTx ? [...transactions, roundUpTx] : transactions
      let nextData = { ...data, transactions: finalTransactions }
      // Daily Limit Alert: fires once per day, exactly at the crossing.
      let dailyAlertLine = ''
      if (!existing && type === 'expense' && unlocked && date === todayISO()) {
        const alarm = data.dailyAlarm ?? { enabled: true }
        if (alarm.enabled && alarm.firedFor !== date) {
          const paceBefore = computePace(data)
          const spentBefore = data.transactions.filter((t) => t.type === 'expense' && t.date === date).reduce((s, t) => s + t.amount, 0)
          if (dailyLimitCrossed(spentBefore, amountPaisa, paceBefore.dailyAllowance)) {
            nextData = { ...nextData, dailyAlarm: { enabled: true, firedFor: date } }
            dailyAlertLine = `Daily Limit Alert: you have reached today's limit (${formatPKR(paceBefore.dailyAllowance)}).`
            try {
              if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
                new Notification('Daily Limit Alert', { body: `You have reached today's limit (${formatPKR(paceBefore.dailyAllowance)}).` })
              }
            } catch {
              // notifications are best-effort only
            }
          }
        }
      }
      // Last Price: also write this amount in the price book (new expenses only).
      let priceLine = ''
      if (!existing && type === 'expense' && unlocked && savePrice && priceName.trim()) {
        const result = addPriceEntry(nextData, priceName, amountPaisa, date)
        nextData = result.data
        priceLine = result.lastPriceBefore != null
          ? `Price saved. ${compareText(amountPaisa, result.lastPriceBefore)}`
          : `Price saved in Last Price.`
      }
      await update(nextData)

      // Calm after-save notices (new expenses only, Paid Plan features).
      const lines: string[] = []
      if (!existing && type === 'expense' && unlocked) {
        const paceBefore = computePace(data)
        const big = bigExpenseInfo(amountPaisa, paceBefore.remaining, paceBefore.dailyAllowance)
        if (big) {
          const paceAfter = computePace(nextData)
          lines.push(
            `Big Expense: ${formatPKR(amountPaisa)} is ${big.pctOfRemaining}% of your remaining budget. Daily limit is now ${formatPKR(Math.max(0, paceAfter.dailyAllowance))}.`,
          )
        }
        const limitNotice = categoryLimitNotice(nextData, categoryId, monthOf(date))
        if (limitNotice) {
          const catName = data.categories.find((c) => c.id === categoryId)?.name ?? 'Category'
          lines.push(
            limitNotice.over
              ? `${catName} limit reached: ${formatPKR(limitNotice.used)} of ${formatPKR(limitNotice.limit)} used this month.`
              : `${catName}: ${formatPKR(limitNotice.used)} of ${formatPKR(limitNotice.limit)} used this month (${limitNotice.pct}%).`,
          )
        }
      }
      if (dailyAlertLine) lines.push(dailyAlertLine)
      if (roundUpTx) lines.push(`${formatPKR(roundUpTx.amount)} saved by Small Savings.`)
      if (priceLine) lines.push(priceLine)
      if (lines.length > 0) {
        setNotices(lines)
        return
      }
      onDone()
    } catch {
      setError('Could not save. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const isExpense = type === 'expense'

  if (notices.length > 0) {
    return (
      <div className="space-y-4">
        <div className="flex flex-col items-center pt-2 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#007D51]/10 text-[#007D51]">
            <Icon name="check" size={26} strokeWidth={2.2} />
          </span>
          <div className="mt-3 text-[17px] font-extrabold text-[#222222]">Saved</div>
        </div>
        {notices.map((line) => (
          <div key={line} className="rounded-2xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">{line}</div>
        ))}
        <PrimaryButton onClick={onDone}>Done</PrimaryButton>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Type segmented control */}
      <div className="grid grid-cols-2 rounded-full bg-[#eef3f0] p-1.5">
        {(['expense', 'income'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setType(t)}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-full py-3 font-extrabold capitalize transition ${type === t ? (t === 'expense' ? 'bg-[#e11d48] text-white shadow' : 'bg-[#007D51] text-white shadow') : 'text-gray-500'}`}
          >
            <Icon name={t === 'expense' ? 'arrowUp' : 'arrowDown'} size={15} strokeWidth={2.4} />
            {t}
          </button>
        ))}
      </div>

      {/* Quick repeat: your most repeated expenses (one tap fills the form) */}
      {!existing && isExpense && unlocked && frequentExpenses(data).length > 0 ? (
        <div>
          <div className="mb-2 text-xs font-bold text-gray-500">Repeat a daily expense</div>
          <div className="flex flex-wrap gap-2">
            {frequentExpenses(data).map((f, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setAmount(paisaToInput(f.amount))
                  if (f.categoryId) setCategoryId(f.categoryId)
                  setWalletId(f.walletId)
                  setNote(f.note)
                  setManualCategory(true)
                }}
                className="flex min-h-[44px] items-center rounded-full bg-[#eef3f0] px-3.5 py-2.5 text-sm font-bold text-[#130B59] transition active:scale-95"
              >
                {f.note || data.categories.find((c) => c.id === f.categoryId)?.name || 'Expense'} · {formatPKR(f.amount)}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* Big amount hero */}
      <div className={`rounded-[22px] px-5 py-5 text-center text-white ${isExpense ? 'bg-gradient-to-br from-[#e11d48] to-[#9f1239] shadow-[0_12px_32px_rgba(225,29,72,0.35)]' : 'hero-gradient hero-shadow'}`}>
        <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/75">Amount</div>
        <div className="mt-1 flex items-baseline justify-center gap-1.5">
          <span className="shrink-0 text-xl font-extrabold text-white/80">Rs</span>
          <input
            className="w-full min-w-0 max-w-[180px] bg-transparent text-center text-[36px] font-extrabold leading-none tracking-tight text-white outline-none placeholder:text-white/40"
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

      {/* Voice entry (free browser speech recognition — fills the form, never auto-saves) */}
      <div>
        {!unlocked ? (
          <div className="flex w-full items-center justify-center gap-2 rounded-full bg-[#eef3f0] px-5 py-3.5 text-sm font-bold text-gray-400">
            <Icon name="lock" size={17} />
            Speak to Add is a Paid Plan feature
          </div>
        ) : voiceSupported ? (
          <button
            type="button"
            onClick={() => void startVoice()}
            disabled={listening}
            className={`flex w-full items-center justify-center gap-2 rounded-full px-5 py-3.5 font-extrabold text-white transition active:scale-[0.99] disabled:opacity-70 ${listening ? 'bg-[#e11d48] shadow-[0_8px_20px_rgba(225,29,72,0.35)]' : 'bg-[#130B59] shadow-[0_8px_20px_rgba(19,11,89,0.3)]'}`}
          >
            <Icon name="mic" size={19} strokeWidth={2.1} />
            {listening ? 'Listening… speak now' : 'Speak to Add — e.g. "500 khana"'}
          </button>
        ) : (
          <div className="flex w-full items-center justify-center gap-2 rounded-full bg-[#eef3f0] px-5 py-3.5 text-sm font-bold text-gray-400">
            <Icon name="mic" size={18} />
            Speak to Add is not supported on this browser
          </div>
        )}
        {voiceMsg ? <div className="mt-2.5 rounded-2xl bg-[#e2f4ec] px-3.5 py-2.5 text-sm font-semibold text-[#14532d]">{voiceMsg}</div> : null}
        {voiceError ? <div className="mt-2.5 rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{voiceError}</div> : null}
      </div>

      {/* Category tiles */}
      <div>
        <div className="mb-2.5 flex items-baseline justify-between">
          <span className="text-sm font-bold text-[#222222]">Category</span>
          {autoPicked ? <span className="text-[11px] font-semibold text-[#007D51]">Picked for you — tap to change</span> : null}
        </div>
        <div className="grid grid-cols-4 gap-x-2 gap-y-3.5">
          {data.categories.map((c) => {
            const selected = categoryId === c.id
            return (
              <button key={c.id} type="button" onClick={() => { setCategoryId(c.id); setManualCategory(true); setAutoPicked(false) }} className="flex flex-col items-center gap-1.5 transition active:scale-95">
                <IconTile
                  icon={categoryIcon(c.id, c.name)}
                  color={c.color}
                  pastel={!selected}
                  size={52}
                  iconSize={23}
                  className={`rounded-[16px] ${selected ? 'shadow-md ring-2 ring-offset-2' : ''}`}
                />
                <span className={`text-center text-[11px] font-bold leading-tight ${selected ? 'text-[#222222]' : 'text-gray-500'}`}>
                  {c.name}
                  {c.urduName ? <span dir="rtl" className="block text-[10px] font-semibold text-gray-400">{c.urduName}</span> : null}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Who spent (family members on this device) */}
      {data.familyMembers.length > 1 && unlocked ? (
        <div>
          <div className="mb-2.5 text-sm font-bold text-[#222222]">{type === 'expense' ? 'Who spent?' : 'Who received?'}</div>
          <div className="flex flex-wrap gap-2">
            {data.familyMembers.map((m) => {
              const selected = memberId === m.id
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMemberId(m.id)}
                  className={`flex min-h-[44px] items-center gap-1.5 rounded-full border py-2 pl-1.5 pr-3.5 text-sm font-bold transition active:scale-95 ${selected ? 'border-transparent bg-[#130B59] text-white shadow' : 'border-[#e2e8e4] bg-white text-gray-600'}`}
                >
                  <Avatar name={m.name} size={26} />
                  {m.name}
                </button>
              )
            })}
          </div>
        </div>
      ) : null}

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
                className={`flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 py-2.5 text-sm font-bold transition active:scale-95 ${selected ? 'border-transparent bg-[#130B59] text-white shadow' : 'border-[#e2e8e4] bg-white text-gray-600'}`}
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

      <Field label="Note — what was it for? (optional)">
        <input className={inputCls} value={note} onChange={(e) => onNoteChange(e.target.value)} placeholder="e.g. Weekly grocery" />
      </Field>

      {/* Last Price: write this amount in the price book (Paid Plan) */}
      {!existing && type === 'expense' && unlocked ? (
        <div className="rounded-[18px] bg-[#f8faf9] p-3.5">
          <label className="flex cursor-pointer items-center gap-2.5 text-sm font-bold text-[#222222]">
            <input
              type="checkbox"
              checked={savePrice}
              onChange={(e) => {
                setSavePrice(e.target.checked)
                if (e.target.checked && !priceName) setPriceName(note)
              }}
              className="h-5 w-5 accent-[#007D51]"
            />
            Also save in Last Price
          </label>
          {savePrice ? (
            <div className="mt-3 space-y-2">
              <input className={inputCls} value={priceName} onChange={(e) => setPriceName(e.target.value)} placeholder="Item name, e.g. Sugar 1kg" list="add-price-names" aria-label="Item name for Last Price" />
              <datalist id="add-price-names">
                {data.priceItems.map((p) => (
                  <option key={p.id} value={p.name} />
                ))}
              </datalist>
              {(() => {
                const item = findPriceItem(data, priceName)
                const last = item ? latestPriceEntry(item) : undefined
                return last ? (
                  <p className="text-xs font-semibold text-[#14532d]">Last time you paid {formatPKR(last.price)} for this.</p>
                ) : (
                  <p className="text-xs text-gray-400">The amount above will be saved as the price of this item.</p>
                )
              })()}
            </div>
          ) : null}
        </div>
      ) : null}

      <Field label="Labels (optional)">
        <input className={inputCls} value={tags} onChange={(e) => setTags(e.target.value)} placeholder="e.g. home, monthly" />
        <div className="mt-2 flex flex-wrap gap-2">
          {allLabels(data).map((label) => {
            const active = tags.split(',').map((t) => t.trim()).includes(label)
            return (
              <button
                key={label}
                type="button"
                onClick={() => {
                  const current = tags.split(',').map((t) => t.trim()).filter(Boolean)
                  setTags((active ? current.filter((t) => t !== label) : [...current, label]).join(', '))
                }}
                className={`flex min-h-[44px] items-center rounded-full px-3.5 py-2 text-xs font-bold transition active:scale-95 ${active ? 'bg-[#007D51] text-white' : 'bg-[#eef3f0] text-[#130B59]'}`}
              >
                {label}
              </button>
            )
          })}
        </div>
      </Field>

      <div>
        <div className="mb-2.5 text-sm font-bold text-[#222222]">Photo of receipt (optional)</div>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => onPickReceipt(e.target.files?.[0])} />
        <input ref={scanRef} type="file" accept="image/*" className="hidden" onChange={(e) => void onScanBill(e.target.files?.[0])} />
        {unlocked ? (
          <button
            type="button"
            onClick={() => scanRef.current?.click()}
            disabled={scanning}
            className="mb-3 flex w-full items-center justify-center gap-2 rounded-full bg-[#130B59] px-5 py-3.5 font-extrabold text-white shadow-[0_8px_20px_rgba(19,11,89,0.3)] transition active:scale-[0.99] disabled:opacity-70"
          >
            <Icon name="scan" size={19} strokeWidth={2.1} />
            {scanning ? 'Reading the bill…' : 'Photo of Bill — amount fills itself'}
          </button>
        ) : (
          <div className="mb-3 flex w-full items-center justify-center gap-2 rounded-full bg-[#eef3f0] px-5 py-3.5 text-sm font-bold text-gray-400">
            <Icon name="lock" size={17} />
            Photo of Bill is a Paid Plan feature
          </div>
        )}
        {scanMsg ? <div className="mb-3 rounded-2xl bg-[#e2f4ec] px-3.5 py-2.5 text-sm font-semibold text-[#14532d]">{scanMsg}</div> : null}
        {receiptUrl && !removeReceipt ? (
          <div className="flex items-center gap-3">
            <img src={receiptUrl} alt="Receipt" className="h-20 w-20 rounded-2xl border border-[#e6ece9] object-cover" />
            <div className="space-y-2">
              <button type="button" onClick={() => fileRef.current?.click()} className="flex min-h-[44px] items-center rounded-full bg-[#eef3f0] px-3.5 py-2 text-sm font-bold text-[#130B59]">Change photo</button>
              <button type="button" onClick={() => setRemoveReceipt(true)} className="flex min-h-[44px] items-center rounded-full bg-red-50 px-3.5 py-2 text-sm font-bold text-red-700">Remove photo</button>
              {unlocked && isExpense ? (
                <label className="flex cursor-pointer items-center gap-2 text-sm font-bold text-[#222222]">
                  <input type="checkbox" checked={stampOnPhoto} onChange={(e) => setStampOnPhoto(e.target.checked)} className="h-4.5 w-4.5 accent-[#007D51]" />
                  Write amount on photo
                </label>
              ) : null}
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => fileRef.current?.click()} className="flex w-full flex-col items-center gap-1.5 rounded-[18px] border-2 border-dashed border-[#cfe0d7] bg-[#f8faf9] py-5 text-sm font-bold text-gray-500 transition active:scale-[0.99]">
            <Icon name="camera" size={24} />
            Add receipt photo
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
