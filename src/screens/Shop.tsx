import { useMemo, useState } from 'react'
import type { Person, Transaction } from '../lib/types'
import { useStore } from '../lib/store'
import {
  POS_VIDEO_URL,
  SHOP_EXPENSE_CATEGORIES,
  buildShopCredit,
  buildShopExpense,
  buildShopSale,
  shopKhataEntries,
  shopPersonBalance,
  shopRecentEntries,
  shopSummary,
  videoKind,
  youtubeEmbedUrl,
} from '../lib/shop'
import { currentMonth, shiftMonth } from '../lib/features'
import { ACTIVATION_WHATSAPP } from '../lib/plan'
import { SHOP_WHATSAPP } from '../lib/shop'
import { formatDateLabel, formatPKR, parseRupees, todayISO } from '../lib/format'
import { uid } from '../lib/defaults'
import { Avatar, Card, EmptyState, Field, GhostButton, HeroCard, HeroPill, IconTile, Modal, ModeToggle, Pill, PrimaryButton, inputCls } from '../components/ui'
import { Icon } from '../components/icons'

/** WhatsApp number for shop software questions (owner fills the constant). */
export function shopWhatsAppNumber(): string {
  return (SHOP_WHATSAPP || ACTIVATION_WHATSAPP).replace(/\D/g, '')
}

export function shopWhatsAppLink(text: string): string | null {
  const number = shopWhatsAppNumber()
  if (!number) return null
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`
}

/** AsanAI intro + free trial offer card. Text always shows; the WhatsApp button only when a number is set. */
export function PosOfferCard() {
  const [hidden, setHidden] = useState(false)
  if (hidden) return null
  const link = shopWhatsAppLink('Hello AsanAI, I want to try AsanAI POS free for my shop.')
  return (
    <Card className="!p-4">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#007D51]/10 text-[#007D51]">
          <Icon name="store" size={21} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-extrabold text-[#222222]">Try AsanAI POS free for your shop</div>
          <p className="mt-0.5 text-sm text-gray-500">Full shop software — billing, stock and reports. Made by AsanAI.</p>
        </div>
        <button type="button" onClick={() => setHidden(true)} aria-label="Hide" className="shrink-0 rounded-full bg-gray-100 p-1.5 text-gray-500 transition active:scale-95">
          <Icon name="x" size={14} strokeWidth={2.2} />
        </button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {link ? (
          <a href={link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-[#25D366] px-4 py-2.5 text-sm font-extrabold text-white transition active:scale-[0.98]">
            <Icon name="chat" size={15} strokeWidth={2.1} /> Ask on WhatsApp
          </a>
        ) : null}
        <a href="https://asanaipos.com" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-[#eef3f0] px-4 py-2.5 text-sm font-extrabold text-[#130B59] transition active:scale-[0.98]">
          asanaipos.com
        </a>
      </div>
    </Card>
  )
}

/** Video slot: plays only after a tap. With no link set, it says the video is coming soon. */
export function PosVideoCard() {
  const [playing, setPlaying] = useState(false)
  const kind = videoKind(POS_VIDEO_URL)
  const embed = kind === 'youtube' ? youtubeEmbedUrl(POS_VIDEO_URL) : null
  return (
    <Card className="!p-4">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#130B59]/10 text-[#130B59]">
          <Icon name="play" size={21} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-extrabold text-[#222222]">See how shop software works</div>
          <div className="text-sm text-gray-500">{kind ? 'Short video by AsanAI' : 'Video coming soon'}</div>
        </div>
      </div>
      {kind && !playing ? (
        <button type="button" onClick={() => setPlaying(true)} className="mt-3 w-full rounded-full bg-[#130B59] px-4 py-3 text-sm font-extrabold text-white transition active:scale-[0.98]">
          Watch Video
        </button>
      ) : null}
      {playing && kind === 'youtube' && embed ? (
        <div className="mt-3 overflow-hidden rounded-[16px]">
          <iframe src={embed} title="AsanAI POS video" className="aspect-video w-full" allow="accelerometer; autoplay; encrypted-media; picture-in-picture" allowFullScreen />
        </div>
      ) : null}
      {playing && kind === 'file' ? (
        <video src={POS_VIDEO_URL} controls autoPlay className="mt-3 w-full rounded-[16px]" />
      ) : null}
    </Card>
  )
}

export function ShopScreen({ onBackToPersonal }: { onBackToPersonal?: () => void } = {}) {
  const { data, update } = useStore()
  const [ym, setYm] = useState(currentMonth())
  const [shopNameInput, setShopNameInput] = useState('')
  const [showSale, setShowSale] = useState(false)
  const [showExpense, setShowExpense] = useState(false)
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const summary = useMemo(() => shopSummary(data, ym), [data, ym])
  const recent = useMemo(() => shopRecentEntries(data, 10), [data])
  const selectedPerson = data.people.find((p) => p.id === selectedPersonId) ?? null

  if (!data.shopName) {
    return (
      <div className="space-y-5">
        <ModeToggle mode="shop" onChange={(m) => { if (m === 'personal') onBackToPersonal?.() }} />
        <HeroCard>
          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">My Shop</div>
          <div className="mt-1.5 text-[24px] font-extrabold leading-tight tracking-tight">Keep your shop book here</div>
          <p className="mt-1.5 text-sm text-white/80">Daily sale, shop expenses and shop credit — all in one place. Shop money stays separate from your personal money.</p>
        </HeroCard>
        <Card>
          <Field label="Shop name">
            <input className={inputCls} value={shopNameInput} onChange={(e) => setShopNameInput(e.target.value)} placeholder="e.g. Ahmed General Store" autoFocus />
          </Field>
          {error ? <div className="mt-3 rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}
          <div className="mt-4">
            <PrimaryButton
              onClick={() => {
                if (!shopNameInput.trim()) return setError('Please write your shop name.')
                void update({ ...data, shopName: shopNameInput.trim(), runsShop: true })
              }}
            >
              Start My Shop
            </PrimaryButton>
          </div>
        </Card>
        <PosOfferCard />
      </div>
    )
  }

  if (selectedPerson) {
    return <ShopPersonDetail person={selectedPerson} onBack={() => setSelectedPersonId(null)} />
  }

  const isCurrent = ym === currentMonth()

  return (
    <div className="space-y-5">
      <ModeToggle mode="shop" onChange={(m) => { if (m === 'personal') onBackToPersonal?.() }} />
      <HeroCard>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">My Shop</div>
            <div className="mt-1 truncate text-[22px] font-extrabold leading-tight tracking-tight">{data.shopName}</div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button type="button" onClick={() => setYm(shiftMonth(ym, -1))} aria-label="Last month" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-sm transition active:scale-95">
              <Icon name="back" size={16} strokeWidth={2.2} />
            </button>
            <button type="button" onClick={() => setYm(shiftMonth(ym, 1))} disabled={isCurrent} aria-label="Next month" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-sm transition active:scale-95 disabled:opacity-40">
              <Icon name="chevronRight" size={16} strokeWidth={2.2} />
            </button>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <HeroPill label="Sale today" value={formatPKR(summary.todaySale)} icon="cash" />
          <HeroPill label="Sale this month" value={formatPKR(summary.monthSale)} icon="trend" />
          <HeroPill label="Shop expenses" value={formatPKR(summary.monthExpenses)} icon="receipt" />
          <HeroPill label="Profit" value={formatPKR(summary.profit)} icon="piggy" />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <HeroPill label="Credit to get back" value={formatPKR(summary.outstanding)} icon="book" />
          <HeroPill label="Cash in shop" value={formatPKR(summary.shopCash)} icon="wallet" />
        </div>
      </HeroCard>

      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={() => setShowSale(true)} className="rounded-full bg-[#007D51] px-4 py-3.5 font-extrabold text-white shadow-[0_8px_20px_rgba(0,125,81,0.35)] transition active:scale-[0.98]">
          Add Sale
        </button>
        <button type="button" onClick={() => setShowExpense(true)} className="rounded-full bg-[#130B59] px-4 py-3.5 font-extrabold text-white shadow-[0_8px_20px_rgba(19,11,89,0.3)] transition active:scale-[0.98]">
          Add Expense
        </button>
      </div>

      <h2 className="px-0.5 text-[17px] font-extrabold tracking-tight text-[#222222]">Shop Credit</h2>
      {data.people.length === 0 ? (
        <Card>
          <EmptyState icon="book" title="No shop credit yet" body="When a customer takes goods on credit, add the sale and pick the customer. You can add customers from the credit sale form." />
        </Card>
      ) : (
        <div className="space-y-3">
          {data.people.map((p) => {
            const balance = shopPersonBalance(data, p.id)
            if (balance === 0 && shopKhataEntries(data, p.id).length === 0) return null
            return (
              <button key={p.id} type="button" onClick={() => setSelectedPersonId(p.id)} className="block w-full text-left">
                <Card className="flex items-center gap-3.5 !p-4">
                  <Avatar name={p.name} size={46} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-extrabold text-[#222222]">{p.name}</div>
                    <div className="text-xs text-gray-400">Shop credit</div>
                  </div>
                  {balance > 0 ? (
                    <div className="text-right">
                      <div className="font-extrabold text-[#007D51]">{formatPKR(balance)}</div>
                      <div className="text-[11px] font-bold text-gray-400">to get back</div>
                    </div>
                  ) : balance < 0 ? (
                    <div className="text-right">
                      <div className="font-extrabold text-red-600">{formatPKR(-balance)}</div>
                      <div className="text-[11px] font-bold text-gray-400">shop owes</div>
                    </div>
                  ) : (
                    <Pill tone="green">Settled</Pill>
                  )}
                  <Icon name="chevronRight" size={17} className="shrink-0 text-gray-300" strokeWidth={2.2} />
                </Card>
              </button>
            )
          })}
        </div>
      )}

      <h2 className="px-0.5 text-[17px] font-extrabold tracking-tight text-[#222222]">Recent Shop Entries</h2>
      {recent.length === 0 ? (
        <Card><EmptyState icon="store" title="No shop entries yet" body="Tap Add Sale to write today's first sale." /></Card>
      ) : (
        <Card className="!p-2">
          <div className="divide-y divide-[#f0f4f1] px-3">
            {recent.map((tx) => (
              <ShopEntryRow key={tx.id} tx={tx} />
            ))}
          </div>
        </Card>
      )}

      <PosVideoCard />
      <PosOfferCard />

      {showSale ? <SaleForm onDone={() => setShowSale(false)} /> : null}
      {showExpense ? <ExpenseForm onDone={() => setShowExpense(false)} /> : null}
    </div>
  )
}

function ShopEntryRow({ tx }: { tx: Transaction }) {
  const { data } = useStore()
  const person = tx.khataPersonId ? data.people.find((p) => p.id === tx.khataPersonId) : undefined
  let title = ''
  let icon: 'cash' | 'receipt' | 'book' = 'cash'
  let color = '#007D51'
  let sign = '+'
  if (tx.type === 'shop' && tx.shopKind === 'sale') {
    title = tx.saleType === 'udhaar' ? `Credit sale${person ? ` — ${person.name}` : ''}` : 'Cash sale'
    icon = 'cash'
    color = '#007D51'
    sign = '+'
  } else if (tx.type === 'shop' && tx.shopKind === 'expense') {
    title = `Expense — ${tx.shopCategory ?? 'Other'}`
    icon = 'receipt'
    color = '#e11d48'
    sign = '−'
  } else if (tx.type === 'khata' && tx.shop) {
    title = tx.khataDirection === 'received' ? `Credit paid back${person ? ` — ${person.name}` : ''}` : `Goods on credit${person ? ` — ${person.name}` : ''}`
    icon = 'book'
    color = tx.khataDirection === 'received' ? '#007D51' : '#130B59'
    sign = tx.khataDirection === 'received' ? '+' : '−'
  }
  return (
    <div className="flex items-center gap-3 py-3">
      <IconTile icon={icon} color={color} pastel size={44} iconSize={20} />
      <div className="min-w-0 flex-1">
        <div className="truncate font-bold text-[#222222]">{title}{tx.note ? ` — ${tx.note}` : ''}</div>
        <div className="text-xs text-gray-400">{formatDateLabel(tx.date)}</div>
      </div>
      <div className={`shrink-0 font-extrabold ${sign === '+' ? 'text-[#007D51]' : 'text-red-600'}`}>{sign}{formatPKR(tx.amount)}</div>
    </div>
  )
}

function SaleForm({ onDone }: { onDone: () => void }) {
  const { data, update } = useStore()
  const [saleType, setSaleType] = useState<'cash' | 'udhaar'>('cash')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayISO())
  const [note, setNote] = useState('')
  const [personId, setPersonId] = useState(data.people[0]?.id ?? '')
  const [newPersonName, setNewPersonName] = useState('')
  const [error, setError] = useState('')

  async function save() {
    const amountPaisa = parseRupees(amount)
    if (Number.isNaN(amountPaisa) || amountPaisa <= 0) return setError('Please enter a valid amount greater than zero.')
    if (!date) return setError('Please pick a date.')
    let people = data.people
    let chosenPersonId = personId
    if (saleType === 'udhaar') {
      if (newPersonName.trim()) {
        const person: Person = { id: uid(), name: newPersonName.trim(), createdAt: Date.now() }
        people = [...people, person]
        chosenPersonId = person.id
      }
      if (!chosenPersonId) return setError('Please pick the customer, or write a new customer name.')
    }
    const entries = buildShopSale({ ...data, people }, { amount: amountPaisa, date, note: note.trim(), saleType, personId: chosenPersonId || undefined })
    await update({ ...data, people, transactions: [...data.transactions, ...entries] })
    onDone()
  }

  return (
    <Modal title="Add Sale" onClose={onDone}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 rounded-full bg-[#eef3f0] p-1.5">
          {(['cash', 'udhaar'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setSaleType(t)}
              className={`rounded-full py-2.5 text-sm font-extrabold transition ${saleType === t ? 'bg-[#007D51] text-white shadow' : 'text-gray-500'}`}
            >
              {t === 'cash' ? 'Cash Sale' : 'Credit Sale'}
            </button>
          ))}
        </div>
        <p className="text-xs leading-relaxed text-gray-400">
          {saleType === 'cash' ? 'Customer paid now. Cash goes into the shop cash.' : 'Customer took goods now, will pay later. The amount is added to their shop credit.'}
        </p>
        <Field label="Sale amount (Rs)">
          <input className={`${inputCls} py-3.5 text-center text-[26px] font-extrabold`} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0" autoFocus />
        </Field>
        {saleType === 'udhaar' ? (
          <>
            <Field label="Customer">
              <select className={inputCls} value={personId} onChange={(e) => setPersonId(e.target.value)}>
                <option value="">— pick a customer —</option>
                {data.people.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Or new customer name">
              <input className={inputCls} value={newPersonName} onChange={(e) => setNewPersonName(e.target.value)} placeholder="e.g. Bilal" />
            </Field>
          </>
        ) : null}
        <Field label="Date">
          <input className={inputCls} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Note (optional)">
          <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Rice and oil" />
        </Field>
        {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}
        <PrimaryButton onClick={() => void save()}>Save Sale</PrimaryButton>
        <GhostButton onClick={onDone}>Cancel</GhostButton>
      </div>
    </Modal>
  )
}

function ExpenseForm({ onDone }: { onDone: () => void }) {
  const { data, update } = useStore()
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayISO())
  const [category, setCategory] = useState<string>(SHOP_EXPENSE_CATEGORIES[0])
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  async function save() {
    const amountPaisa = parseRupees(amount)
    if (Number.isNaN(amountPaisa) || amountPaisa <= 0) return setError('Please enter a valid amount greater than zero.')
    if (!date) return setError('Please pick a date.')
    const tx = buildShopExpense(data, { amount: amountPaisa, date, note: note.trim(), category })
    await update({ ...data, transactions: [...data.transactions, tx] })
    onDone()
  }

  return (
    <Modal title="Add Shop Expense" onClose={onDone}>
      <div className="space-y-4">
        <Field label="Amount (Rs)">
          <input className={`${inputCls} py-3.5 text-center text-[26px] font-extrabold`} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0" autoFocus />
        </Field>
        <div>
          <div className="mb-2 text-sm font-bold text-[#222222]">What was it for?</div>
          <div className="flex flex-wrap gap-2">
            {SHOP_EXPENSE_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`rounded-full border px-4 py-2 text-sm font-bold transition active:scale-95 ${category === c ? 'border-transparent bg-[#130B59] text-white shadow' : 'border-[#e2e8e4] bg-white text-gray-600'}`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
        <Field label="Date">
          <input className={inputCls} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Note (optional)">
          <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Sugar bags from market" />
        </Field>
        {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}
        <PrimaryButton onClick={() => void save()}>Save Expense</PrimaryButton>
        <GhostButton onClick={onDone}>Cancel</GhostButton>
      </div>
    </Modal>
  )
}

function ShopPersonDetail({ person, onBack }: { person: Person; onBack: () => void }) {
  const { data, update } = useStore()
  const balance = shopPersonBalance(data, person.id)
  const entries = shopKhataEntries(data, person.id)
  const [showForm, setShowForm] = useState(false)
  const [direction, setDirection] = useState<'gave' | 'received'>('received')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayISO())
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  async function save() {
    const amountPaisa = parseRupees(amount)
    if (Number.isNaN(amountPaisa) || amountPaisa <= 0) return setError('Please enter a valid amount greater than zero.')
    if (!date) return setError('Please pick a date.')
    const tx = buildShopCredit(data, { personId: person.id, direction, amount: amountPaisa, date, note: note.trim() })
    await update({ ...data, transactions: [...data.transactions, tx] })
    setShowForm(false)
    setAmount('')
    setNote('')
  }

  return (
    <div className="space-y-5">
      <button type="button" onClick={onBack} className="flex items-center gap-1.5 text-sm font-extrabold text-[#007D51]">
        <Icon name="back" size={16} strokeWidth={2.3} /> My Shop
      </button>

      <HeroCard navy>
        <div className="flex items-center gap-3.5">
          <Avatar name={person.name} size={54} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-lg font-extrabold tracking-tight">{person.name}</div>
            <div className="text-sm text-white/70">Shop credit</div>
          </div>
        </div>
        <div className="mt-4 rounded-2xl bg-white/12 px-4 py-3.5 text-center backdrop-blur-sm">
          {balance > 0 ? (
            <>
              <div className="text-[11px] font-bold uppercase tracking-wide text-white/70">{person.name} will pay the shop</div>
              <div className="mt-0.5 text-[28px] font-extrabold leading-none">{formatPKR(balance)}</div>
            </>
          ) : balance < 0 ? (
            <>
              <div className="text-[11px] font-bold uppercase tracking-wide text-white/70">Shop will pay {person.name}</div>
              <div className="mt-0.5 text-[28px] font-extrabold leading-none">{formatPKR(-balance)}</div>
            </>
          ) : (
            <div className="py-1 font-bold text-white/85">All settled — no pending balance</div>
          )}
        </div>
        <button type="button" onClick={() => setShowForm(true)} className="mt-3 w-full rounded-full bg-white px-3 py-3 text-sm font-extrabold text-[#007D51] transition active:scale-[0.98]">
          Add Credit Entry
        </button>
      </HeroCard>

      <h2 className="px-0.5 text-[17px] font-extrabold tracking-tight text-[#222222]">History</h2>
      {entries.length === 0 ? (
        <Card><EmptyState icon="book" title="No shop credit yet" body="Credit sales for this customer will show here." /></Card>
      ) : (
        <Card className="!p-2">
          <div className="divide-y divide-[#f0f4f1] px-3">
            {entries.map((tx) => {
              const gave = tx.khataDirection !== 'received'
              return (
                <div key={tx.id} className="flex items-center gap-3 py-3">
                  <IconTile icon={gave ? 'arrowUp' : 'arrowDown'} color={gave ? '#130B59' : '#007D51'} pastel size={44} iconSize={20} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-bold text-[#222222]">{gave ? 'Goods on credit' : 'Money paid back'}{tx.note ? ` — ${tx.note}` : ''}</div>
                    <div className="text-xs text-gray-400">{formatDateLabel(tx.date)}</div>
                  </div>
                  <div className={`shrink-0 font-extrabold ${gave ? 'text-[#130B59]' : 'text-[#007D51]'}`}>{gave ? '−' : '+'}{formatPKR(tx.amount)}</div>
                </div>
              )
            })}
          </div>
        </Card>
      )}

      {showForm ? (
        <Modal title={`Shop Credit — ${person.name}`} onClose={() => setShowForm(false)}>
          <div className="space-y-4">
            <div className="grid grid-cols-2 rounded-full bg-[#eef3f0] p-1.5">
              {(['received', 'gave'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDirection(d)}
                  className={`rounded-full py-2.5 text-sm font-extrabold transition ${direction === d ? 'bg-[#130B59] text-white shadow' : 'text-gray-500'}`}
                >
                  {d === 'received' ? 'Paid Back' : 'Goods on Credit'}
                </button>
              ))}
            </div>
            <p className="text-xs leading-relaxed text-gray-400">
              {direction === 'received' ? 'Customer paid money back. Cash goes into the shop cash.' : 'Customer took goods on credit. No cash moves today.'}
            </p>
            <Field label="Amount (Rs)">
              <input className={`${inputCls} py-3.5 text-center text-[26px] font-extrabold`} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0" autoFocus />
            </Field>
            <Field label="Date">
              <input className={inputCls} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label="Note (optional)">
              <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Half paid" />
            </Field>
            {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}
            <PrimaryButton onClick={() => void save()}>Save Entry</PrimaryButton>
            <GhostButton onClick={() => setShowForm(false)}>Cancel</GhostButton>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
