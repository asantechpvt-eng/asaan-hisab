import { useMemo, useState } from 'react'
import type { MoneyGroup } from '../lib/types'
import { useStore } from '../lib/store'
import { buildGroupExpense, groupBalances, groupTotalSpent, settleSuggestions } from '../lib/groups'
import { formatDateLabel, formatPKR, parseRupees, todayISO } from '../lib/format'
import { uid } from '../lib/defaults'
import { Avatar, Card, EmptyState, Field, GhostButton, HeroCard, Modal, Pill, PrimaryButton, SmallButton, inputCls } from '../components/ui'
import { Icon } from '../components/icons'

/**
 * Group Money — shared expenses for a trip or party. Local only in
 * v1 (members are names on this phone; no server sync).
 */
export function GroupScreen() {
  const { data } = useStore()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const selected = data.groups.find((g) => g.id === selectedId) ?? null

  if (creating) return <GroupForm onDone={() => setCreating(false)} />
  if (selected) return <GroupDetail group={selected} onBack={() => setSelectedId(null)} />

  return (
    <div className="space-y-4">
      <p className="px-0.5 text-[13px] leading-relaxed text-gray-500">Going on a trip or a party? Add shared expenses here — the app works out who owes whom. Saved on this phone only.</p>
      {data.groups.length === 0 ? (
        <Card>
          <EmptyState icon="users" title="No groups yet" body="Make a group for a trip, a dinner, or any shared spending." />
        </Card>
      ) : (
        <div className="space-y-3">
          {data.groups.map((g) => (
            <button key={g.id} type="button" onClick={() => setSelectedId(g.id)} className="block w-full text-left">
              <Card className="!p-4">
                <div className="flex items-center gap-3.5">
                  <Avatar name={g.name} size={46} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-extrabold text-[#222222]">{g.name}</div>
                    <div className="mt-0.5 text-xs text-gray-400">{g.members.length} people · spent {formatPKR(groupTotalSpent(g))}</div>
                  </div>
                  <Icon name="chevronRight" size={17} className="shrink-0 text-gray-300" strokeWidth={2.2} />
                </div>
              </Card>
            </button>
          ))}
        </div>
      )}
      <PrimaryButton onClick={() => setCreating(true)}>Make a Group</PrimaryButton>
    </div>
  )
}

function GroupForm({ onDone }: { onDone: () => void }) {
  const { data, update } = useStore()
  const [name, setName] = useState('')
  const [memberNames, setMemberNames] = useState<string[]>(['Me', ''])
  const [error, setError] = useState('')

  async function save() {
    const clean = memberNames.map((n) => n.trim()).filter(Boolean)
    if (!name.trim()) return setError('Give the group a name, like "Murree Trip".')
    if (clean.length < 2) return setError('Add at least 2 people.')
    const group: MoneyGroup = {
      id: uid(),
      name: name.trim(),
      members: clean.map((n) => ({ id: uid(), name: n })),
      expenses: [],
      settles: [],
      createdAt: Date.now(),
    }
    await update({ ...data, groups: [...data.groups, group] })
    onDone()
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="text-[17px] font-extrabold tracking-tight text-[#222222]">New Group</div>
        <div className="mt-4 space-y-4">
          <Field label="Group name">
            <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Murree Trip, Dinner Party…" />
          </Field>
          <Field label="People in the group">
            <div className="space-y-2">
              {memberNames.map((n, i) => (
                <input
                  key={i}
                  className={inputCls}
                  value={n}
                  onChange={(e) => setMemberNames(memberNames.map((x, j) => (j === i ? e.target.value : x)))}
                  placeholder={i === 0 ? 'Me' : `Person ${i + 1}`}
                />
              ))}
              <GhostButton onClick={() => setMemberNames([...memberNames, ''])}>Add One More Person</GhostButton>
            </div>
          </Field>
          {data.people.length > 0 ? (
            <Field label="Quick add from your money list">
              <div className="flex flex-wrap gap-2">
                {data.people.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setMemberNames([...memberNames.filter(Boolean), p.name])}
                    className="flex min-h-[40px] items-center rounded-full bg-[#eef3f0] px-3.5 py-2 text-sm font-bold text-[#130B59] transition active:scale-95"
                  >
                    + {p.name}
                  </button>
                ))}
              </div>
            </Field>
          ) : null}
          {error ? <p className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</p> : null}
          <PrimaryButton onClick={() => void save()}>Make Group</PrimaryButton>
          <GhostButton onClick={onDone}>Cancel</GhostButton>
        </div>
      </Card>
    </div>
  )
}

function GroupDetail({ group, onBack }: { group: MoneyGroup; onBack: () => void }) {
  const { data, update } = useStore()
  const [showExpense, setShowExpense] = useState(false)
  const [settleFrom, setSettleFrom] = useState('')
  const [settleTo, setSettleTo] = useState('')
  const [settleAmount, setSettleAmount] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  const balances = useMemo(() => groupBalances(group), [group])
  const suggestions = useMemo(() => settleSuggestions(group), [group])
  const memberName = (id: string) => group.members.find((m) => m.id === id)?.name ?? 'Someone'

  async function saveGroup(next: MoneyGroup) {
    await update({ ...data, groups: data.groups.map((g) => (g.id === next.id ? next : g)) })
  }

  async function addSettle(from: string, to: string, amount: number) {
    if (!from || !to || from === to || amount <= 0) return
    await saveGroup({ ...group, settles: [...group.settles, { id: uid(), from, to, amount, date: todayISO(), createdAt: Date.now() }] })
    setSettleAmount('')
  }

  async function deleteGroup() {
    await update({ ...data, groups: data.groups.filter((g) => g.id !== group.id) })
    onBack()
  }

  return (
    <div className="space-y-5">
      <button type="button" onClick={onBack} className="flex items-center gap-1.5 text-sm font-bold text-[#007D51]">
        <Icon name="back" size={16} strokeWidth={2.2} /> All groups
      </button>

      <HeroCard>
        <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">{group.name}</div>
        <div className="mt-1.5 text-[28px] font-extrabold leading-none tracking-tight">{formatPKR(groupTotalSpent(group))} spent</div>
        <div className="mt-1.5 text-xs font-medium text-white/75">{group.members.length} people · {group.expenses.length} expenses</div>
      </HeroCard>

      <Card>
        <div className="text-[15px] font-extrabold text-[#222222]">Who owes whom</div>
        <div className="mt-3 space-y-2">
          {balances.map((b) => (
            <div key={b.memberId} className="flex items-center gap-3 rounded-2xl bg-[#f8faf9] px-3.5 py-2.5">
              <Avatar name={b.name} size={36} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-bold text-[#222222]">{b.name}</div>
                <div className="text-xs text-gray-400">paid {formatPKR(b.paid)} · share {formatPKR(b.share)}</div>
              </div>
              {b.balance > 0 ? (
                <Pill tone="green">gets {formatPKR(b.balance)}</Pill>
              ) : b.balance < 0 ? (
                <Pill tone="red">owes {formatPKR(-b.balance)}</Pill>
              ) : (
                <Pill tone="neutral">settled</Pill>
              )}
            </div>
          ))}
        </div>
        {suggestions.length > 0 ? (
          <div className="mt-4 space-y-2">
            <div className="text-sm font-bold text-[#222222]">Easy way to settle</div>
            {suggestions.map((s, i) => (
              <div key={i} className="flex items-center justify-between gap-3 rounded-2xl bg-[#e2f4ec] px-3.5 py-2.5">
                <span className="min-w-0 flex-1 text-[13px] font-semibold leading-relaxed text-[#14532d]">{memberName(s.from)} pays {memberName(s.to)} {formatPKR(s.amount)}</span>
                <SmallButton onClick={() => void addSettle(s.from, s.to, s.amount)}>Done</SmallButton>
              </div>
            ))}
          </div>
        ) : null}
      </Card>

      <PrimaryButton onClick={() => setShowExpense(true)}>Add Group Expense</PrimaryButton>

      <Card>
        <div className="text-[15px] font-extrabold text-[#222222]">Settle Manually</div>
        <div className="mt-3.5 space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Who paid back">
              <select className={inputCls} value={settleFrom} onChange={(e) => setSettleFrom(e.target.value)}>
                <option value="">Pick…</option>
                {group.members.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </Field>
            <Field label="To whom">
              <select className={inputCls} value={settleTo} onChange={(e) => setSettleTo(e.target.value)}>
                <option value="">Pick…</option>
                {group.members.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Amount (Rs)">
            <input className={inputCls} inputMode="decimal" value={settleAmount} onChange={(e) => setSettleAmount(e.target.value)} placeholder="1,000" />
          </Field>
          <GhostButton onClick={() => void addSettle(settleFrom, settleTo, parseRupees(settleAmount) ?? 0)}>Save Payment</GhostButton>
        </div>
      </Card>

      <Card>
        <div className="text-[15px] font-extrabold text-[#222222]">Expenses</div>
        {group.expenses.length === 0 ? (
          <EmptyState icon="receipt" title="No expenses yet" body="Tap Add Group Expense to add the first shared expense." />
        ) : (
          <div className="mt-3 space-y-2">
            {[...group.expenses].sort((a, b) => b.createdAt - a.createdAt).map((e) => (
              <div key={e.id} className="flex items-center justify-between gap-3 rounded-2xl bg-[#f8faf9] px-3.5 py-2.5">
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold text-[#222222]">{e.note || 'Expense'}</div>
                  <div className="text-xs text-gray-400">{memberName(e.paidBy)} paid · {formatDateLabel(e.date)}</div>
                </div>
                <span className="shrink-0 text-sm font-extrabold text-[#222222]">{formatPKR(e.amount)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <GhostButton danger onClick={() => setConfirmDelete(true)}>Delete Group</GhostButton>

      {showExpense ? (
        <GroupExpenseForm group={group} onSave={(next) => void saveGroup(next)} onDone={() => setShowExpense(false)} />
      ) : null}

      {confirmDelete ? (
        <Modal title="Delete this group?" onClose={() => setConfirmDelete(false)}>
          <p className="text-sm leading-relaxed text-gray-600">The group and its expenses will be removed from this phone.</p>
          <div className="mt-5 space-y-2.5">
            <GhostButton danger onClick={() => void deleteGroup()}>Yes, Delete</GhostButton>
            <GhostButton onClick={() => setConfirmDelete(false)}>Keep It</GhostButton>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}

function GroupExpenseForm({ group, onSave, onDone }: { group: MoneyGroup; onSave: (g: MoneyGroup) => void; onDone: () => void }) {
  const [paidBy, setPaidBy] = useState(group.members[0]?.id ?? '')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [date, setDate] = useState(todayISO())
  const [splitIds, setSplitIds] = useState<string[]>(group.members.map((m) => m.id))
  const [error, setError] = useState('')

  function toggle(id: string) {
    setSplitIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  function save() {
    const value = parseRupees(amount) ?? 0
    if (value <= 0) return setError('Enter the amount.')
    if (!paidBy) return setError('Pick who paid.')
    if (splitIds.length === 0) return setError('Pick at least one person to share it.')
    const ordered = group.members.map((m) => m.id).filter((id) => splitIds.includes(id))
    const expense = buildGroupExpense({ id: uid(), paidBy, amount: value, note: note.trim(), date, memberIds: ordered })
    onSave({ ...group, expenses: [...group.expenses, expense] })
    onDone()
  }

  return (
    <Modal title="Group Expense" onClose={onDone}>
      <div className="space-y-3.5">
        <Field label="Who paid?">
          <select className={inputCls} value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
            {group.members.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Amount (Rs)">
          <input className={inputCls} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="3,000" />
        </Field>
        <Field label="What was it for?">
          <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Dinner, petrol, hotel…" />
        </Field>
        <Field label="Date">
          <input className={inputCls} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Split between">
          <div className="flex flex-wrap gap-2">
            {group.members.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => toggle(m.id)}
                className={`flex min-h-[40px] items-center rounded-full px-3.5 py-2 text-sm font-bold transition active:scale-95 ${splitIds.includes(m.id) ? 'bg-[#007D51] text-white' : 'bg-[#eef3f0] text-gray-500'}`}
              >
                {m.name}
              </button>
            ))}
          </div>
        </Field>
        {error ? <p className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</p> : null}
        <PrimaryButton onClick={save}>Save Expense</PrimaryButton>
        <GhostButton onClick={onDone}>Cancel</GhostButton>
      </div>
    </Modal>
  )
}
