import { useMemo, useState } from 'react'
import type { PriceItem } from '../lib/types'
import { useStore } from '../lib/store'
import { addPriceEntry, compareText, latestPriceEntry, priceChange, previousPriceEntry, searchPriceItems, sortedPriceEntries } from '../lib/prices'
import { formatDateLabel, formatPKR, parseRupees, paisaToInput, todayISO } from '../lib/format'
import { Card, EmptyState, Field, GhostButton, Modal, Pill, PrimaryButton, SmallButton, inputCls } from '../components/ui'
import { Icon } from '../components/icons'

export function LastPriceScreen() {
  const { data } = useStore()
  const [query, setQuery] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const items = useMemo(() => searchPriceItems(data, query), [data, query])
  const selected = data.priceItems.find((p) => p.id === selectedId) ?? null

  if (selected) {
    return <PriceItemDetail item={selected} onBack={() => setSelectedId(null)} />
  }

  return (
    <div className="space-y-4">
      <p className="px-0.5 text-sm text-gray-500">
        Write down what things cost. Next time, the app shows the last price — so you know if the price went up.
      </p>

      {data.priceItems.length > 0 ? (
        <div className="relative">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400">
            <Icon name="search" size={17} />
          </span>
          <input
            className={`${inputCls} !pl-10`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search items…"
            aria-label="Search items"
          />
        </div>
      ) : null}

      {items.length === 0 ? (
        <Card>
          <EmptyState
            icon="tag"
            title={query ? 'Nothing found' : 'No prices saved yet'}
            body={query ? 'Try another word.' : 'Tap Add Price and write what you paid — for example, Sugar 1kg, Rs 180.'}
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const latest = latestPriceEntry(item)
            const previous = previousPriceEntry(item)
            const change = priceChange(item)
            return (
              <button key={item.id} type="button" onClick={() => setSelectedId(item.id)} className="block w-full text-left">
                <Card className="!p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate font-extrabold text-[#222222]">{item.name}</div>
                      <div className="mt-0.5 text-xs text-gray-400">
                        {latest ? formatDateLabel(latest.date) : ''}
                        {previous ? ` · before ${formatPKR(previous.price)}` : ''}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="font-extrabold text-[#130B59]">{latest ? formatPKR(latest.price) : '—'}</div>
                      {change ? (
                        <Pill tone={change.diff > 0 ? 'red' : change.diff < 0 ? 'green' : 'neutral'} className="mt-1">
                          {change.diff > 0 ? `+${change.pct}% more` : change.diff < 0 ? `${Math.abs(change.pct)}% less` : 'Same price'}
                        </Pill>
                      ) : null}
                    </div>
                  </div>
                </Card>
              </button>
            )
          })}
        </div>
      )}

      <PrimaryButton onClick={() => setShowForm(true)}>Add Price</PrimaryButton>
      {showForm ? <PriceForm onDone={() => setShowForm(false)} /> : null}
    </div>
  )
}

function PriceForm({ onDone }: { onDone: () => void }) {
  const { data, update } = useStore()
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [date, setDate] = useState(todayISO())
  const [error, setError] = useState('')
  const [savedLine, setSavedLine] = useState('')

  const existing = data.priceItems.find((p) => p.name.trim().toLowerCase() === name.trim().toLowerCase())
  const lastPrice = existing ? latestPriceEntry(existing)?.price : undefined

  async function save() {
    if (!name.trim()) return setError('Please write the item name.')
    const pricePaisa = parseRupees(price)
    if (Number.isNaN(pricePaisa) || pricePaisa <= 0) return setError('Please enter a valid price.')
    if (!date) return setError('Please pick a date.')
    const result = addPriceEntry(data, name, pricePaisa, date)
    await update(result.data)
    if (result.lastPriceBefore != null) {
      setSavedLine(compareText(pricePaisa, result.lastPriceBefore))
    } else {
      setSavedLine(`Saved. ${name.trim()} — ${formatPKR(pricePaisa)}.`)
    }
  }

  if (savedLine) {
    return (
      <Modal title="Price Saved" onClose={onDone}>
        <div className="space-y-4">
          <div className="flex flex-col items-center pt-1 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#007D51]/10 text-[#007D51]">
              <Icon name="check" size={26} strokeWidth={2.2} />
            </span>
            <p className="mt-3 text-[15px] font-bold text-[#222222]">{savedLine}</p>
          </div>
          <PrimaryButton onClick={onDone}>Done</PrimaryButton>
        </div>
      </Modal>
    )
  }

  return (
    <Modal title="Add Price" onClose={onDone}>
      <div className="space-y-4">
        <Field label="Item name">
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sugar 1kg" list="price-item-names" autoFocus />
          <datalist id="price-item-names">
            {data.priceItems.map((p) => (
              <option key={p.id} value={p.name} />
            ))}
          </datalist>
        </Field>
        {lastPrice != null ? (
          <div className="rounded-2xl bg-[#e2f4ec] px-3.5 py-2.5 text-sm font-semibold text-[#14532d]">
            Last time you paid {formatPKR(lastPrice)}.
          </div>
        ) : null}
        <Field label="Price you paid (Rs)">
          <input className={`${inputCls} py-3.5 text-center text-[26px] font-extrabold`} value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="0" />
        </Field>
        <Field label="Date">
          <input className={inputCls} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}
        <PrimaryButton onClick={() => void save()}>Save Price</PrimaryButton>
        <GhostButton onClick={onDone}>Cancel</GhostButton>
      </div>
    </Modal>
  )
}

function PriceItemDetail({ item, onBack }: { item: PriceItem; onBack: () => void }) {
  const { data, update } = useStore()
  const entries = sortedPriceEntries(item).slice().reverse()
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null)
  const [editPrice, setEditPrice] = useState('')
  const [editDate, setEditDate] = useState('')
  const [showRename, setShowRename] = useState(false)
  const [newName, setNewName] = useState(item.name)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState('')

  async function saveEntry(entryId: string) {
    const pricePaisa = parseRupees(editPrice)
    if (Number.isNaN(pricePaisa) || pricePaisa <= 0) return setError('Please enter a valid price.')
    if (!editDate) return setError('Please pick a date.')
    await update({
      ...data,
      priceItems: data.priceItems.map((p) =>
        p.id === item.id ? { ...p, entries: p.entries.map((e) => (e.id === entryId ? { ...e, price: pricePaisa, date: editDate } : e)) } : p,
      ),
    })
    setEditingEntryId(null)
    setError('')
  }

  async function deleteEntry(entryId: string) {
    const nextEntries = item.entries.filter((e) => e.id !== entryId)
    if (nextEntries.length === 0) {
      await update({ ...data, priceItems: data.priceItems.filter((p) => p.id !== item.id) })
      onBack()
      return
    }
    await update({ ...data, priceItems: data.priceItems.map((p) => (p.id === item.id ? { ...p, entries: nextEntries } : p)) })
  }

  async function rename() {
    if (!newName.trim()) return setError('Name cannot be empty.')
    await update({ ...data, priceItems: data.priceItems.map((p) => (p.id === item.id ? { ...p, name: newName.trim() } : p)) })
    setShowRename(false)
  }

  async function deleteItem() {
    await update({ ...data, priceItems: data.priceItems.filter((p) => p.id !== item.id) })
    onBack()
  }

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="flex items-center gap-1.5 py-2.5 text-sm font-extrabold text-[#007D51]">
        <Icon name="back" size={16} strokeWidth={2.3} /> All Items
      </button>

      <Card>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate text-[17px] font-extrabold text-[#222222]">{item.name}</div>
            <div className="mt-0.5 text-sm text-gray-500">
              {entries.length} price{entries.length === 1 ? '' : 's'} saved
            </div>
          </div>
          <SmallButton onClick={() => { setNewName(item.name); setError(''); setShowRename(true) }}>Rename</SmallButton>
        </div>
      </Card>

      <Card className="!p-2">
        <div className="divide-y divide-[#f0f4f1] px-3">
          {entries.map((entry, i) => {
            const older = entries[i + 1]
            const diff = older ? entry.price - older.price : null
            const isEditing = editingEntryId === entry.id
            return (
              <div key={entry.id} className="py-3">
                {isEditing ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Price (Rs)">
                        <input className={inputCls} value={editPrice} onChange={(e) => setEditPrice(e.target.value)} inputMode="decimal" />
                      </Field>
                      <Field label="Date">
                        <input className={inputCls} type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} />
                      </Field>
                    </div>
                    {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}
                    <div className="flex gap-2">
                      <SmallButton tone="primary" onClick={() => void saveEntry(entry.id)}>Save</SmallButton>
                      <SmallButton onClick={() => setEditingEntryId(null)}>Cancel</SmallButton>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="font-extrabold text-[#222222]">{formatPKR(entry.price)}</div>
                      <div className="text-xs text-gray-400">{formatDateLabel(entry.date)}</div>
                    </div>
                    {diff != null && diff !== 0 ? (
                      <Pill tone={diff > 0 ? 'red' : 'green'} className="shrink-0">{diff > 0 ? `${formatPKR(diff)} more` : `${formatPKR(-diff)} less`}</Pill>
                    ) : diff === 0 ? (
                      <Pill tone="neutral" className="shrink-0">Same</Pill>
                    ) : null}
                    <div className="flex shrink-0 gap-1.5">
                      <SmallButton onClick={() => { setEditingEntryId(entry.id); setEditPrice(paisaToInput(entry.price)); setEditDate(entry.date); setError('') }}>Edit</SmallButton>
                      <SmallButton tone="danger" onClick={() => void deleteEntry(entry.id)}>Delete</SmallButton>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </Card>

      <GhostButton danger onClick={() => setConfirmDelete(true)}>Delete Item</GhostButton>

      {showRename ? (
        <Modal title="Rename Item" onClose={() => setShowRename(false)}>
          <div className="space-y-3">
            <Field label="Item name">
              <input className={inputCls} value={newName} onChange={(e) => setNewName(e.target.value)} autoFocus />
            </Field>
            {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}
            <PrimaryButton onClick={() => void rename()}>Save</PrimaryButton>
          </div>
        </Modal>
      ) : null}

      {confirmDelete ? (
        <Modal title="Delete Item" onClose={() => setConfirmDelete(false)}>
          <div className="space-y-3">
            <p className="text-sm text-gray-700">Delete “{item.name}” and all its saved prices? This cannot be undone.</p>
            <GhostButton danger onClick={() => void deleteItem()}>Yes, Delete</GhostButton>
            <GhostButton onClick={() => setConfirmDelete(false)}>Cancel</GhostButton>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
