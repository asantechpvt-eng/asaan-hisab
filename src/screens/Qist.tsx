import { useMemo, useState } from 'react'
import type { QistPlan } from '../lib/types'
import { useStore } from '../lib/store'
import { buildQistPayment, currentMonth, qistSummary } from '../lib/features'
import { formatDateLabel, formatPKR, parseRupees, paisaToInput, todayISO } from '../lib/format'
import { uid } from '../lib/defaults'
import { Card, EmptyState, Field, GhostButton, HeroCard, HeroPill, IconTile, Modal, Pill, PrimaryButton, ProgressBar, SectionHeader, SmallButton, inputCls } from '../components/ui'
import { Icon } from '../components/icons'

export function QistScreen() {
  const { data } = useStore()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const selected = data.qists.find((q) => q.id === selectedId) ?? null

  const totals = useMemo(() => {
    let remaining = 0
    let dueThisMonth = 0
    const ym = currentMonth()
    for (const q of data.qists) {
      const s = qistSummary(q)
      remaining += s.remainingAmount
      if (s.nextDueDate && s.nextDueDate.startsWith(ym)) dueThisMonth += q.monthlyAmount
    }
    return { remaining, dueThisMonth }
  }, [data.qists])

  if (creating) return <QistForm onDone={() => setCreating(false)} />
  if (selected) return <QistDetail plan={selected} onBack={() => setSelectedId(null)} />

  return (
    <div className="space-y-4">
      {data.qists.length > 0 ? (
        <HeroCard>
          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">Installments</div>
          <div className="mt-1.5 text-[34px] font-extrabold leading-none tracking-tight">{formatPKR(totals.remaining)} left</div>
          <div className="mt-1.5 text-xs font-medium text-white/75">Total still to pay on all installments</div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <HeroPill label="Plans" value={`${data.qists.length}`} icon="receipt" />
            <HeroPill label="Due this month" value={formatPKR(totals.dueThisMonth)} icon="calendar" />
          </div>
        </HeroCard>
      ) : null}

      {data.qists.length === 0 ? (
        <Card>
          <EmptyState
            icon="receipt"
            title="No installment plan yet"
            body="Paying monthly installments for a bike, mobile or anything else? Add the plan here and track every payment."
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {data.qists.map((q) => {
            const s = qistSummary(q)
            const done = s.nextDueDate == null
            const overdue = !done && s.nextDueDate! < todayISO()
            return (
              <button key={q.id} type="button" onClick={() => setSelectedId(q.id)} className="block w-full text-left">
                <Card className="!p-4">
                  <div className="flex items-start gap-3.5">
                    <IconTile icon="receipt" color="#b45309" pastel size={50} iconSize={23} className="rounded-[16px]" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-extrabold text-[#222222]">{q.name}</div>
                      <div className="mt-0.5 truncate text-xs text-gray-400">
                        {formatPKR(q.monthlyAmount)}/month · {s.paidCount} of {q.totalQists} paid
                      </div>
                      <span className="mt-2 inline-flex">
                        {done ? (
                          <Pill tone="green">All paid</Pill>
                        ) : overdue ? (
                          <Pill tone="red">Payment overdue</Pill>
                        ) : (
                          <Pill tone="amber">Next: {formatDateLabel(s.nextDueDate!)}</Pill>
                        )}
                      </span>
                    </div>
                    <Icon name="chevronRight" size={17} className="mt-1 shrink-0 text-gray-300" strokeWidth={2.2} />
                  </div>
                  <div className="mt-3">
                    <ProgressBar pct={s.progressPct} color="#b45309" />
                    <div className="mt-1.5 flex justify-between gap-3 text-[11px] font-medium text-gray-400">
                      <span className="truncate">{formatPKR(s.paidAmount)} paid</span>
                      <span className="shrink-0">{formatPKR(s.remainingAmount)} left</span>
                    </div>
                  </div>
                </Card>
              </button>
            )
          })}
        </div>
      )}

      <PrimaryButton onClick={() => setCreating(true)}>Add Installment Plan</PrimaryButton>
    </div>
  )
}

function QistDetail({ plan, onBack }: { plan: QistPlan; onBack: () => void }) {
  const { data, update } = useStore()
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const s = qistSummary(plan)
  const wallet = data.wallets.find((w) => w.id === plan.walletId)
  const done = s.nextDueDate == null

  async function markPaid() {
    if (done) return
    const { tx, qistNumber, amount } = buildQistPayment(plan, plan.walletId, todayISO())
    const payment = { id: uid(), qistNumber, paidDate: todayISO(), amount, txId: tx.id }
    await update({
      ...data,
      transactions: [...data.transactions, tx],
      qists: data.qists.map((q) => (q.id === plan.id ? { ...q, payments: [...q.payments, payment] } : q)),
    })
  }

  async function undoPayment(paymentId: string) {
    const payment = plan.payments.find((p) => p.id === paymentId)
    if (!payment) return
    await update({
      ...data,
      transactions: data.transactions.filter((t) => t.id !== payment.txId),
      qists: data.qists.map((q) => (q.id === plan.id ? { ...q, payments: q.payments.filter((p) => p.id !== paymentId) } : q)),
    })
  }

  async function deletePlan() {
    // Transactions already created stay as normal expenses; only the plan is removed.
    await update({ ...data, qists: data.qists.filter((q) => q.id !== plan.id) })
    onBack()
  }

  if (editing) return <QistForm existing={plan} onDone={() => setEditing(false)} />

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="flex min-h-[44px] items-center gap-1.5 text-sm font-extrabold text-[#007D51]">
        <Icon name="back" size={16} strokeWidth={2.3} /> All Plans
      </button>

      <HeroCard navy>
        <div className="truncate text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">{plan.name}</div>
        <div className="mt-1.5 text-[34px] font-extrabold leading-none tracking-tight">{formatPKR(s.remainingAmount)} left</div>
        <div className="mt-1.5 text-xs font-medium text-white/75">
          {done ? 'All payments done — finished' : `Next payment ${s.nextQistNumber} of ${plan.totalQists} · due ${formatDateLabel(s.nextDueDate!)}`}
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          <HeroPill label="Paid" value={formatPKR(s.paidAmount)} icon="check" />
          <HeroPill label="Payments left" value={`${s.remainingCount}`} icon="receipt" />
          <HeroPill label="Per month" value={formatPKR(plan.monthlyAmount)} icon="calendar" />
        </div>
      </HeroCard>

      <Card>
        <div className="flex items-center justify-between text-sm font-bold text-[#222222]">
          <span>Progress</span>
          <span className="text-gray-400">{s.progressPct}%</span>
        </div>
        <div className="mt-2.5"><ProgressBar pct={s.progressPct} color="#b45309" /></div>
        <div className="mt-2.5 flex justify-between gap-3 text-xs text-gray-400">
          <span className="truncate">Total price {formatPKR(plan.totalPrice)}</span>
          <span className="shrink-0">Down payment {formatPKR(plan.downPayment)}</span>
        </div>
        {wallet ? <div className="mt-1 text-xs text-gray-400">Paid from {wallet.name}</div> : null}
        {!done ? (
          <div className="mt-4">
            <PrimaryButton onClick={() => void markPaid()}>
              Mark Payment {s.nextQistNumber} Paid ({formatPKR(Math.min(plan.monthlyAmount, s.remainingAmount))})
            </PrimaryButton>
          </div>
        ) : null}
      </Card>

      {plan.payments.length > 0 ? (
        <Card>
          <SectionHeader title="Paid Payments" />
          <div className="mt-3 space-y-2">
            {[...plan.payments].sort((a, b) => a.qistNumber - b.qistNumber).map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-3 rounded-2xl bg-[#f8faf9] px-3.5 py-2.5">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#222222]">Payment {p.qistNumber}</div>
                  <div className="text-xs text-gray-400">{formatDateLabel(p.paidDate)}</div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-sm font-extrabold text-[#222222]">{formatPKR(p.amount)}</span>
                  <SmallButton tone="danger" onClick={() => void undoPayment(p.id)}>Undo</SmallButton>
                </div>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <div className="grid grid-cols-2 gap-3">
        <GhostButton onClick={() => setEditing(true)}>Edit Plan</GhostButton>
        <GhostButton danger onClick={() => setConfirmDelete(true)}>Delete Plan</GhostButton>
      </div>

      {confirmDelete ? (
        <Modal title="Delete this plan?" onClose={() => setConfirmDelete(false)}>
          <p className="text-sm leading-relaxed text-gray-600">
            The plan will be removed. Payments you already made stay in your History as normal expenses — nothing is lost.
          </p>
          <div className="mt-5 space-y-2.5">
            <GhostButton danger onClick={() => void deletePlan()}>Yes, Delete Plan</GhostButton>
            <GhostButton onClick={() => setConfirmDelete(false)}>Keep It</GhostButton>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}

function QistForm({ existing, onDone }: { existing?: QistPlan; onDone: () => void }) {
  const { data, update } = useStore()
  const [name, setName] = useState(existing?.name ?? '')
  const [totalPrice, setTotalPrice] = useState(existing ? paisaToInput(existing.totalPrice) : '')
  const [downPayment, setDownPayment] = useState(existing ? paisaToInput(existing.downPayment) : '')
  const [monthly, setMonthly] = useState(existing ? paisaToInput(existing.monthlyAmount) : '')
  const [count, setCount] = useState(existing ? `${existing.totalQists}` : '')
  const [startMonth, setStartMonth] = useState(existing?.startMonth ?? currentMonth())
  const [dueDay, setDueDay] = useState(existing ? `${existing.dueDay}` : '1')
  const [walletId, setWalletId] = useState(existing?.walletId ?? data.wallets[0]?.id ?? '')
  const [error, setError] = useState('')

  const price = parseRupees(totalPrice) ?? 0
  const down = parseRupees(downPayment) ?? 0
  const perMonth = parseRupees(monthly) ?? 0
  const n = Number(count)
  const autoCount = price > down && perMonth > 0 ? Math.ceil((price - down) / perMonth) : 0

  async function save() {
    const totalQists = Number.isFinite(n) && n > 0 ? Math.round(n) : autoCount
    if (!name.trim()) return setError('Give the plan a name, like "Bike" or "Mobile".')
    if (price <= 0) return setError('Enter the total price.')
    if (perMonth <= 0) return setError('Enter the monthly payment amount.')
    if (totalQists <= 0) return setError('Enter how many payments in total.')
    if (down >= price) return setError('Down payment cannot be more than the total price.')
    if (!walletId) return setError('Pick a wallet.')
    const day = Math.min(31, Math.max(1, Math.round(Number(dueDay) || 1)))
    const plan: QistPlan = {
      id: existing?.id ?? uid(),
      name: name.trim(),
      totalPrice: price,
      downPayment: down,
      monthlyAmount: perMonth,
      totalQists,
      startMonth,
      dueDay: day,
      walletId,
      createdAt: existing?.createdAt ?? Date.now(),
      payments: existing?.payments ?? [],
    }
    await update({
      ...data,
      qists: existing ? data.qists.map((q) => (q.id === plan.id ? plan : q)) : [...data.qists, plan],
    })
    onDone()
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="text-[15px] font-extrabold text-[#222222]">{existing ? 'Edit Installment Plan' : 'New Installment Plan'}</div>
        <div className="mt-4 space-y-4">
          <Field label="What is it for?">
            <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Bike, Mobile, Fridge…" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Total price (Rs)">
              <input className={inputCls} inputMode="decimal" value={totalPrice} onChange={(e) => setTotalPrice(e.target.value)} placeholder="150,000" />
            </Field>
            <Field label="Down payment (Rs)">
              <input className={inputCls} inputMode="decimal" value={downPayment} onChange={(e) => setDownPayment(e.target.value)} placeholder="0" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Monthly payment (Rs)">
              <input className={inputCls} inputMode="decimal" value={monthly} onChange={(e) => setMonthly(e.target.value)} placeholder="8,000" />
            </Field>
            <Field label="How many payments?">
              <input className={inputCls} inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} placeholder={autoCount > 0 ? `${autoCount}` : '12'} />
            </Field>
          </div>
          {autoCount > 0 && !count ? <p className="text-xs text-gray-400">That makes about {autoCount} payments. You can change the number if needed.</p> : null}
          <div className="grid grid-cols-2 gap-3">
            <Field label="First payment month">
              <input className={inputCls} type="month" value={startMonth} onChange={(e) => setStartMonth(e.target.value)} />
            </Field>
            <Field label="Due day of month">
              <input className={inputCls} inputMode="numeric" value={dueDay} onChange={(e) => setDueDay(e.target.value)} placeholder="1" />
            </Field>
          </div>
          <Field label="Pay from wallet">
            <select className={inputCls} value={walletId} onChange={(e) => setWalletId(e.target.value)}>
              {data.wallets.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </Field>
          {error ? <p className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</p> : null}
          <PrimaryButton onClick={() => void save()}>{existing ? 'Save Changes' : 'Add Installment Plan'}</PrimaryButton>
          <GhostButton onClick={onDone}>Cancel</GhostButton>
        </div>
      </Card>
    </div>
  )
}
