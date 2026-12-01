import { useMemo, useState } from 'react'
import type { Committee } from '../lib/types'
import { useStore } from '../lib/store'
import {
  buildCommitteePayment,
  buildCommitteeReceipt,
  committeeSchedule,
  committeeSummary,
  currentMonth,
  monthLabel,
  type CommitteeMonth,
} from '../lib/features'
import { formatDateLabel, formatPKR, parseRupees, paisaToInput, todayISO } from '../lib/format'
import { uid } from '../lib/defaults'
import { Avatar, Card, EmptyState, Field, GhostButton, HeroCard, HeroPill, IconTile, Modal, Pill, PrimaryButton, ProgressBar, SectionHeader, SmallButton, inputCls } from '../components/ui'
import { Icon } from '../components/icons'

export function CommitteeScreen() {
  const { data } = useStore()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const selected = data.committees.find((c) => c.id === selectedId) ?? null

  const dueCount = useMemo(
    () =>
      data.committees.filter((c) => {
        const s = committeeSummary(c)
        return s.thisMonthStatus === 'pending' || s.thisMonthStatus === 'your-turn'
      }).length,
    [data.committees],
  )

  if (creating) {
    return <CommitteeForm onDone={() => setCreating(false)} />
  }
  if (selected) {
    return <CommitteeDetail committee={selected} onBack={() => setSelectedId(null)} />
  }

  return (
    <div className="space-y-4">
      {data.committees.length > 0 ? (
        <HeroCard>
          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">My Committees</div>
          <div className="mt-1.5 text-[34px] font-extrabold leading-none tracking-tight">
            {data.committees.length} committee{data.committees.length === 1 ? '' : 's'}
          </div>
          <div className="mt-1.5 text-xs font-medium text-white/75">
            {dueCount > 0 ? `${dueCount} need${dueCount === 1 ? 's' : ''} your attention this month` : 'All clear for this month'}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <HeroPill label="Paid so far" value={formatPKR(data.committees.reduce((s, c) => s + committeeSummary(c).totalPaid, 0))} icon="arrowUp" />
            <HeroPill label="Received" value={formatPKR(data.committees.reduce((s, c) => s + committeeSummary(c).totalReceived, 0))} icon="arrowDown" />
          </div>
        </HeroCard>
      ) : null}

      {data.committees.length === 0 ? (
        <Card>
          <EmptyState
            icon="users"
            title="No committee yet"
            body="Running a committee with family or friends? Add it here to track monthly installments and whose turn it is."
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {data.committees.map((c) => {
            const s = committeeSummary(c)
            const statusPill =
              s.thisMonthStatus === 'your-turn'
                ? { text: 'Your turn this month', tone: 'navy' as const }
                : s.thisMonthStatus === 'received'
                  ? { text: 'Full amount received', tone: 'green' as const }
                  : s.thisMonthStatus === 'paid'
                    ? { text: 'Paid this month', tone: 'green' as const }
                    : s.thisMonthStatus === 'pending'
                      ? { text: 'Installment due', tone: 'amber' as const }
                      : s.thisMonthStatus === 'finished'
                        ? { text: 'Finished', tone: 'neutral' as const }
                        : { text: 'Starts soon', tone: 'neutral' as const }
            return (
              <button key={c.id} type="button" onClick={() => setSelectedId(c.id)} className="block w-full text-left">
                <Card className="!p-4">
                  <div className="flex items-start gap-3.5">
                    <IconTile icon="users" color="#0e7490" pastel size={50} iconSize={23} className="rounded-[16px]" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-extrabold text-[#222222]">{c.name}</div>
                      <div className="mt-0.5 truncate text-xs text-gray-400">
                        {c.members.length} members · {formatPKR(c.installment)}/month · Full {formatPKR(s.pot)}
                      </div>
                      <span className="mt-2 inline-flex"><Pill tone={statusPill.tone}>{statusPill.text}</Pill></span>
                    </div>
                    <Icon name="chevronRight" size={17} className="mt-1 shrink-0 text-gray-300" strokeWidth={2.2} />
                  </div>
                  <div className="mt-3">
                    <ProgressBar pct={s.totalMonths > 0 ? (s.monthsDone / s.totalMonths) * 100 : 0} color="#0e7490" />
                    <div className="mt-1.5 flex justify-between gap-3 text-[11px] font-medium text-gray-400">
                      <span className="shrink-0">{s.monthsDone} of {s.totalMonths} months done</span>
                      <span className="truncate text-right">Your turn: {monthLabel(s.userTurnMonth)}</span>
                    </div>
                  </div>
                </Card>
              </button>
            )
          })}
        </div>
      )}

      <PrimaryButton onClick={() => setCreating(true)}>Create Committee</PrimaryButton>
    </div>
  )
}

function statusPillFor(m: CommitteeMonth): { text: string; tone: 'green' | 'red' | 'amber' | 'navy' | 'neutral' } {
  switch (m.status) {
    case 'paid': return { text: 'Paid', tone: 'green' }
    case 'received': return { text: 'Full amount received', tone: 'green' }
    case 'your-turn': return { text: 'Your turn', tone: 'navy' }
    case 'due': return { text: 'Due this month', tone: 'amber' }
    case 'unpaid': return { text: 'Not paid', tone: 'red' }
    default: return { text: 'Upcoming', tone: 'neutral' }
  }
}

function CommitteeDetail({ committee, onBack }: { committee: Committee; onBack: () => void }) {
  const { data, update } = useStore()
  const schedule = useMemo(() => committeeSchedule(committee), [committee])
  const summary = useMemo(() => committeeSummary(committee), [committee])
  const [paying, setPaying] = useState<CommitteeMonth | null>(null)
  const [receiving, setReceiving] = useState<CommitteeMonth | null>(null)
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [undoMonth, setUndoMonth] = useState<CommitteeMonth | null>(null)

  if (editing) {
    return <CommitteeForm existing={committee} onDone={() => setEditing(false)} />
  }

  async function deleteCommittee() {
    // Safe behavior: the committee and its payment records are removed,
    // but the expense/income entries already created stay in History and
    // wallet balances as normal entries (same as deleting a bill).
    await update({ ...data, committees: data.committees.filter((c) => c.id !== committee.id) })
    onBack()
  }

  async function undoEntry(m: CommitteeMonth) {
    const txId = m.payment?.txId ?? m.receipt?.txId
    await update({
      ...data,
      transactions: txId ? data.transactions.filter((t) => t.id !== txId) : data.transactions,
      committees: data.committees.map((c) =>
        c.id === committee.id
          ? {
              ...c,
              payments: c.payments.filter((p) => p.month !== m.month),
              receipts: c.receipts.filter((r) => r.month !== m.month),
            }
          : c,
      ),
    })
    setUndoMonth(null)
  }

  const thisMonthText =
    summary.thisMonthStatus === 'your-turn'
      ? `Your turn — full amount ${formatPKR(summary.pot)}`
      : summary.thisMonthStatus === 'received'
        ? 'Full amount received this month'
        : summary.thisMonthStatus === 'paid'
          ? 'Installment paid'
          : summary.thisMonthStatus === 'pending'
            ? 'Installment due'
            : summary.thisMonthStatus === 'finished'
              ? 'Committee finished'
              : 'Not started yet'

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="flex min-h-[44px] items-center gap-1.5 text-sm font-extrabold text-[#007D51]">
        <Icon name="back" size={16} strokeWidth={2.3} /> All Committees
      </button>

      <HeroCard>
        <div className="flex items-center gap-3.5">
          <IconTile icon="users" color="#ffffff" size={52} iconSize={24} className="bg-white/20" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[17px] font-extrabold tracking-tight">{committee.name}</div>
            <div className="truncate text-[13px] text-white/75">
              {committee.members.length} members · {formatPKR(committee.installment)} per month
            </div>
          </div>
          <button type="button" onClick={() => setEditing(true)} className="flex min-h-[44px] shrink-0 items-center rounded-full bg-white/15 px-3.5 text-xs font-bold text-white backdrop-blur-sm transition active:scale-95">Edit</button>
        </div>
        <div className="mt-4 rounded-2xl bg-white/12 px-4 py-3.5 text-center backdrop-blur-sm">
          <div className="text-[11px] font-bold uppercase tracking-wide text-white/70">Full amount each month</div>
          <div className="mt-0.5 text-[28px] font-extrabold leading-none">{formatPKR(summary.pot)}</div>
          <div className="mt-1 text-xs font-medium text-white/75">This month: {thisMonthText}</div>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2.5">
          <HeroPill label="Paid so far" value={formatPKR(summary.totalPaid)} icon="arrowUp" />
          <HeroPill label="Received" value={formatPKR(summary.totalReceived)} icon="arrowDown" />
          <HeroPill label="Months left" value={`${summary.monthsRemaining}`} icon="calendar" />
        </div>
        <div className="mt-3 text-center text-xs font-medium text-white/75">
          Your turn: <span className="font-extrabold text-white">{monthLabel(summary.userTurnMonth)}</span>
          {' · '}{summary.monthsDone} of {summary.totalMonths} months done
        </div>
      </HeroCard>

      <SectionHeader title="Monthly Schedule" />
      <Card className="!p-2">
        <div className="divide-y divide-[#f0f4f1] px-3">
          {schedule.map((m) => {
            const pill = statusPillFor(m)
            const canPay = !m.payment && (m.isCurrentMonth || m.isPastMonth)
            const canReceive = m.isUserTurn && !m.receipt && (m.isCurrentMonth || m.isPastMonth)
            const canUndo = Boolean(m.payment || m.receipt)
            return (
              <div key={m.month} className={`py-3 ${m.isCurrentMonth ? '' : ''}`}>
                <div className="flex items-center gap-3">
                  <Avatar name={m.memberName} size={44} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-bold text-[#222222]">
                      {m.memberName}
                      {m.isUserTurn ? <span className="ml-1.5 rounded-full bg-[#130B59] px-2 py-0.5 text-[11px] font-extrabold text-white">YOU</span> : null}
                    </div>
                    <div className="truncate text-xs text-gray-400">
                      {monthLabel(m.month)} · Full {formatPKR(m.pot)}
                      {m.isCurrentMonth ? ' · This month' : ''}
                    </div>
                  </div>
                  <Pill tone={pill.tone} className="shrink-0">{pill.text}</Pill>
                </div>
                {m.payment ? (
                  <div className="mt-1.5 pl-[56px] text-xs text-gray-400">Paid {formatDateLabel(m.payment.paidDate)} · {formatPKR(m.payment.amount)}</div>
                ) : null}
                {m.receipt ? (
                  <div className="mt-1.5 pl-[56px] text-xs text-gray-400">Received {formatDateLabel(m.receipt.receivedDate)} · {formatPKR(m.receipt.amount)}</div>
                ) : null}
                {canPay || canReceive || canUndo ? (
                  <div className="mt-2 flex gap-1.5 pl-[56px]">
                    {canReceive ? <SmallButton tone="primary" onClick={() => setReceiving(m)}>Mark Received</SmallButton> : null}
                    {canPay ? <SmallButton tone="primary" onClick={() => setPaying(m)}>Mark Paid</SmallButton> : null}
                    {canUndo ? <SmallButton tone="danger" onClick={() => setUndoMonth(m)}>Undo</SmallButton> : null}
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      </Card>

      <GhostButton danger onClick={() => setConfirmDelete(true)}>Delete Committee</GhostButton>

      {paying ? <PayInstallmentForm committee={committee} month={paying} onDone={() => setPaying(null)} /> : null}
      {receiving ? <ReceivePotForm committee={committee} month={receiving} onDone={() => setReceiving(null)} /> : null}

      {undoMonth ? (
        <Modal title="Undo Entry" onClose={() => setUndoMonth(null)}>
          <div className="space-y-3">
            <p className="text-sm text-gray-700">
              Undo the {undoMonth.receipt ? 'full amount received' : 'installment paid'} entry for {monthLabel(undoMonth.month)}? The matching entry will also be removed from your History and wallet balance.
            </p>
            <GhostButton danger onClick={() => void undoEntry(undoMonth)}>Yes, Undo</GhostButton>
            <GhostButton onClick={() => setUndoMonth(null)}>Cancel</GhostButton>
          </div>
        </Modal>
      ) : null}

      {confirmDelete ? (
        <Modal title="Delete Committee" onClose={() => setConfirmDelete(false)}>
          <div className="space-y-3">
            <p className="text-sm text-gray-700">
              Delete the committee "{committee.name}"? Installments and full amounts you already recorded will stay in your History and wallet balances as normal entries — only the committee itself is removed. This cannot be undone.
            </p>
            <GhostButton danger onClick={() => void deleteCommittee()}>Yes, Delete Committee</GhostButton>
            <GhostButton onClick={() => setConfirmDelete(false)}>Cancel</GhostButton>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}

function PayInstallmentForm({ committee, month, onDone }: { committee: Committee; month: CommitteeMonth; onDone: () => void }) {
  const { data, update } = useStore()
  const [walletId, setWalletId] = useState(committee.walletId)
  const [date, setDate] = useState(todayISO())
  const [error, setError] = useState('')

  async function save() {
    if (!walletId) return setError('Please select a wallet.')
    if (!date) return setError('Please select a date.')
    const { tx, payment } = buildCommitteePayment(committee, month.month, walletId, date)
    await update({
      ...data,
      transactions: [...data.transactions, tx],
      committees: data.committees.map((c) => (c.id === committee.id ? { ...c, payments: [...c.payments, payment] } : c)),
    })
    onDone()
  }

  return (
    <Modal title={`Pay Installment — ${committee.name}`} onClose={onDone}>
      <div className="space-y-4">
        <p className="text-sm text-gray-700">
          This pays the <span className="font-bold">{formatPKR(committee.installment)}</span> installment for <span className="font-bold">{monthLabel(month.month)}</span> and adds it as an expense in your History.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Paid from wallet">
            <select className={inputCls} value={walletId} onChange={(e) => setWalletId(e.target.value)}>
              {data.wallets.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Paid on">
            <input className={inputCls} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}
        <PrimaryButton onClick={() => void save()}>Mark Paid</PrimaryButton>
        <GhostButton onClick={onDone}>Cancel</GhostButton>
      </div>
    </Modal>
  )
}

function ReceivePotForm({ committee, month, onDone }: { committee: Committee; month: CommitteeMonth; onDone: () => void }) {
  const { data, update } = useStore()
  const [walletId, setWalletId] = useState(committee.walletId)
  const [date, setDate] = useState(todayISO())
  const [error, setError] = useState('')

  async function save() {
    if (!walletId) return setError('Please select a wallet.')
    if (!date) return setError('Please select a date.')
    const { tx, receipt } = buildCommitteeReceipt(committee, month.month, walletId, date)
    await update({
      ...data,
      transactions: [...data.transactions, tx],
      committees: data.committees.map((c) => (c.id === committee.id ? { ...c, receipts: [...c.receipts, receipt] } : c)),
    })
    onDone()
  }

  return (
    <Modal title={`Your Turn — ${committee.name}`} onClose={onDone}>
      <div className="space-y-4">
        <p className="text-sm text-gray-700">
          Good news — {monthLabel(month.month)} is your turn. This records the full amount of <span className="font-bold">{formatPKR(month.pot)}</span> as income in your History.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Received in wallet">
            <select className={inputCls} value={walletId} onChange={(e) => setWalletId(e.target.value)}>
              {data.wallets.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Received on">
            <input className={inputCls} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}
        <PrimaryButton onClick={() => void save()}>Mark Received</PrimaryButton>
        <GhostButton onClick={onDone}>Cancel</GhostButton>
      </div>
    </Modal>
  )
}

function CommitteeForm({ existing, onDone }: { existing?: Committee; onDone: () => void }) {
  const { data, update } = useStore()
  const [name, setName] = useState(existing?.name ?? '')
  const [installment, setInstallment] = useState(existing ? paisaToInput(existing.installment) : '')
  const [startMonth, setStartMonth] = useState(existing?.startMonth ?? currentMonth())
  const [walletId, setWalletId] = useState(existing?.walletId ?? data.wallets[0]?.id ?? '')
  const [members, setMembers] = useState<string[]>(existing ? [...existing.members] : ['', ''])
  const [userIndex, setUserIndex] = useState(existing?.userMemberIndex ?? 0)
  const [error, setError] = useState('')

  const installmentPaisa = parseRupees(installment)
  const pot = !Number.isNaN(installmentPaisa) && installmentPaisa > 0 ? installmentPaisa * members.length : 0

  function moveMember(index: number, dir: -1 | 1) {
    const target = index + dir
    if (target < 0 || target >= members.length) return
    const next = [...members]
    ;[next[index], next[target]] = [next[target], next[index]]
    setMembers(next)
    if (userIndex === index) setUserIndex(target)
    else if (userIndex === target) setUserIndex(index)
  }

  function removeMember(index: number) {
    if (members.length <= 2) return
    const next = members.filter((_, i) => i !== index)
    setMembers(next)
    if (userIndex === index) setUserIndex(0)
    else if (userIndex > index) setUserIndex(userIndex - 1)
  }

  async function save() {
    if (!name.trim()) return setError('Please enter the committee name.')
    if (Number.isNaN(installmentPaisa) || installmentPaisa <= 0) return setError('Please enter the monthly installment amount.')
    if (!startMonth) return setError('Please choose the starting month.')
    if (!walletId) return setError('Please select a wallet.')
    const cleanMembers = members.map((m) => m.trim())
    if (cleanMembers.length < 2) return setError('A committee needs at least 2 members.')
    if (cleanMembers.some((m) => !m)) return setError('Please write every member\'s name, or remove the empty rows.')
    const committee: Committee = {
      id: existing?.id ?? uid(),
      name: name.trim(),
      installment: installmentPaisa,
      members: cleanMembers,
      userMemberIndex: Math.min(userIndex, cleanMembers.length - 1),
      startMonth,
      walletId,
      createdAt: existing?.createdAt ?? Date.now(),
      payments: existing?.payments ?? [],
      receipts: existing?.receipts ?? [],
    }
    const committees = existing ? data.committees.map((c) => (c.id === existing.id ? committee : c)) : [...data.committees, committee]
    await update({ ...data, committees })
    onDone()
  }

  return (
    <div className="space-y-4">
      <button type="button" onClick={onDone} className="flex min-h-[44px] items-center gap-1.5 text-sm font-extrabold text-[#007D51]">
        <Icon name="back" size={16} strokeWidth={2.3} /> {existing ? 'Back to Committee' : 'All Committees'}
      </button>
      <h1 className="text-[17px] font-extrabold tracking-tight text-[#222222]">{existing ? 'Edit Committee' : 'Create Committee'}</h1>

      <Card>
        <div className="space-y-4">
          <Field label="Committee name">
            <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Family Committee" autoFocus={!existing} />
          </Field>
          <Field label="Monthly installment per member (Rs)">
            <input className={`${inputCls} py-3.5 text-center text-[22px] font-extrabold`} value={installment} onChange={(e) => setInstallment(e.target.value)} inputMode="decimal" placeholder="0" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="First month">
              <input className={inputCls} type="month" value={startMonth} onChange={(e) => setStartMonth(e.target.value)} />
            </Field>
            <Field label="Wallet">
              <select className={inputCls} value={walletId} onChange={(e) => setWalletId(e.target.value)}>
                {data.wallets.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            </Field>
          </div>
          {pot > 0 ? (
            <div className="rounded-2xl bg-[#e2f4ec] px-4 py-3 text-center text-sm font-bold text-[#14532d]">
              Full amount each month: {formatPKR(pot)} ({members.length} members × {formatPKR(installmentPaisa)})
            </div>
          ) : null}
        </div>
      </Card>

      <Card>
        <div className="text-[15px] font-extrabold text-[#222222]">Members &amp; Turn Order</div>
        <p className="mt-1 text-xs leading-relaxed text-gray-400">
          Write members in turn order — the first member takes the full amount in the first month, the second member next month, and so on. Use the arrows to change the order, and mark which member is you.
        </p>
        <div className="mt-3.5 space-y-2.5">
          {members.map((member, i) => (
            <div key={i}>
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#eef3f0] text-xs font-extrabold text-[#130B59]">{i + 1}</span>
                <input
                  className={`${inputCls} min-w-0 flex-1 !py-2.5`}
                  value={member}
                  onChange={(e) => setMembers(members.map((m, j) => (j === i ? e.target.value : m)))}
                  placeholder={`Member ${i + 1} name`}
                  aria-label={`Member ${i + 1} name`}
                />
                <label className={`flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1 rounded-full px-3 text-[11px] font-extrabold ${userIndex === i ? 'bg-[#130B59] text-white' : 'bg-[#eef3f0] text-gray-500'}`}>
                  <input type="radio" name="committee-me" checked={userIndex === i} onChange={() => setUserIndex(i)} className="sr-only" />
                  Me
                </label>
              </div>
              <div className="mt-1.5 flex justify-end gap-1.5">
                <button type="button" onClick={() => moveMember(i, -1)} disabled={i === 0} aria-label="Move up" className="flex min-h-[44px] items-center gap-1 rounded-full bg-[#eef3f0] px-3 text-[11px] font-extrabold text-gray-600 transition active:scale-95 disabled:opacity-30">
                  <Icon name="arrowUp" size={14} strokeWidth={2.3} /> Up
                </button>
                <button type="button" onClick={() => moveMember(i, 1)} disabled={i === members.length - 1} aria-label="Move down" className="flex min-h-[44px] items-center gap-1 rounded-full bg-[#eef3f0] px-3 text-[11px] font-extrabold text-gray-600 transition active:scale-95 disabled:opacity-30">
                  <Icon name="arrowDown" size={14} strokeWidth={2.3} /> Down
                </button>
                <button type="button" onClick={() => removeMember(i)} disabled={members.length <= 2} aria-label="Remove member" className="flex min-h-[44px] items-center gap-1 rounded-full bg-red-50 px-3 text-[11px] font-extrabold text-red-600 transition active:scale-95 disabled:opacity-30">
                  <Icon name="x" size={14} strokeWidth={2.3} /> Remove
                </button>
              </div>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setMembers([...members, ''])}
          className="mt-3.5 flex w-full items-center justify-center gap-1.5 rounded-full border-2 border-dashed border-[#cfe0d7] bg-[#f8faf9] py-3 text-sm font-extrabold text-[#007D51] transition active:scale-[0.99]"
        >
          <Icon name="plus" size={16} strokeWidth={2.4} /> Add Member
        </button>
        {startMonth ? (
          <p className="mt-3 text-xs leading-relaxed text-gray-400">
            Runs {monthLabel(startMonth)} to {monthLabel((() => { const [y, m] = startMonth.split('-').map(Number); const d = new Date(y, m - 1 + members.length - 1, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` })())} · Your turn: {monthLabel((() => { const [y, m] = startMonth.split('-').map(Number); const d = new Date(y, m - 1 + userIndex, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` })())}
          </p>
        ) : null}
      </Card>

      {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}
      <PrimaryButton onClick={() => void save()}>{existing ? 'Save Changes' : 'Create Committee'}</PrimaryButton>
      <GhostButton onClick={onDone}>Cancel</GhostButton>
    </div>
  )
}
