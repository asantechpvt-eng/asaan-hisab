import { useState } from 'react'
import type { Goal, GoalPreset, Transaction } from '../lib/types'
import { useStore } from '../lib/store'
import { goalBalance, goalEntries, goalMonthlyNeeded, goalProjectedCompletion } from '../lib/features'
import { formatDateLabel, formatPKR, parseRupees, paisaToInput, todayISO } from '../lib/format'
import { uid } from '../lib/defaults'
import { Card, EmptyState, Field, GhostButton, HeroCard, HeroPill, IconTile, Modal, PrimaryButton, SectionHeader, inputCls } from '../components/ui'
import { Icon } from '../components/icons'
import { MiniRing } from '../components/charts'
import { GoalCelebration } from '../components/GoalCelebration'

const PALETTE = ['#007D51', '#130B59', '#e11d48', '#d97706', '#2563eb', '#7c3aed', '#0891b2', '#db2777']

const PRESETS: { id: GoalPreset; label: string; name: string; color: string }[] = [
  { id: 'eid', label: 'Save for Eid', name: 'Eid', color: '#007D51' },
  { id: 'wedding', label: 'Wedding', name: 'Wedding', color: '#db2777' },
  { id: 'school', label: 'School Fees', name: 'School Fees', color: '#2563eb' },
  { id: 'custom', label: 'Custom Goal', name: '', color: '#130B59' },
]

function localISO(d: Date): string {
  return `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, '0')}-${`${d.getDate()}`.padStart(2, '0')}`
}

function daysLeftLabel(targetDate: string): string {
  const [y, m, d] = targetDate.split('-').map(Number)
  const target = new Date(y, m - 1, d)
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const days = Math.round((target.getTime() - today.getTime()) / 86_400_000)
  if (days > 1) return `${days} days left`
  if (days === 1) return '1 day left'
  if (days === 0) return 'Today is the day'
  return 'Date has passed'
}

export function GoalsScreen() {
  const { data } = useStore()
  const [showForm, setShowForm] = useState(false)
  const [preset, setPreset] = useState<GoalPreset | undefined>(undefined)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = data.goals.find((g) => g.id === selectedId) ?? null

  if (selected) {
    return <GoalDetail goal={selected} onBack={() => setSelectedId(null)} />
  }

  const totalSaved = data.goals.reduce((sum, g) => sum + goalBalance(data, g.id), 0)
  const totalTarget = data.goals.reduce((sum, g) => sum + g.targetAmount, 0)

  return (
    <div className="space-y-4">
      <h1 className="text-[20px] font-extrabold tracking-tight text-[#222222]">Goals</h1>
      {data.goals.length > 0 ? (
        <HeroCard>
          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">Total Saved</div>
          <div className="mt-1.5 text-[32px] font-extrabold leading-none tracking-tight">{formatPKR(totalSaved)}</div>
          <div className="mt-1.5 text-xs font-medium text-white/75">across {data.goals.length} goal{data.goals.length === 1 ? '' : 's'}</div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <HeroPill label="Target" value={formatPKR(totalTarget)} icon="target" />
            <HeroPill label="Left to save" value={formatPKR(Math.max(0, totalTarget - totalSaved))} icon="piggy" />
          </div>
        </HeroCard>
      ) : null}

      {data.goals.length === 0 ? (
        <Card>
          <EmptyState icon="target" title="No savings goals yet" body="Create a goal — a bike, a phone, Hajj savings — and watch it grow." />
        </Card>
      ) : (
        <div className="space-y-3">
          {data.goals.map((g) => {
            const saved = goalBalance(data, g.id)
            const pct = g.targetAmount > 0 ? (saved / g.targetAmount) * 100 : 0
            const monthly = goalMonthlyNeeded(g, saved)
            const projected = goalProjectedCompletion(data, g)
            return (
              <button key={g.id} type="button" onClick={() => setSelectedId(g.id)} className="block w-full text-left">
                <Card className="flex items-center gap-4 !p-4">
                  <MiniRing pct={pct} color={g.color} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-extrabold text-[#222222]">{g.name}</div>
                    <div className="mt-0.5 text-sm text-gray-600">
                      <span className="font-extrabold text-[#130B59]">{formatPKR(saved)}</span> of {formatPKR(g.targetAmount)}
                    </div>
                    <div className="mt-0.5 text-xs text-gray-400">
                      {saved >= g.targetAmount
                        ? 'Goal reached — well done!'
                        : `${formatPKR(g.targetAmount - saved)} left${g.targetDate ? ` · by ${formatDateLabel(g.targetDate)}` : ''}${monthly ? ` · save ${formatPKR(monthly)}/month` : ''}${projected ? ` · done by ${formatDateLabel(localISO(projected))} at this speed` : ''}`}
                    </div>
                  </div>
                  <Icon name="chevronRight" size={17} className="shrink-0 text-gray-300" strokeWidth={2.2} />
                </Card>
              </button>
            )
          })}
        </div>
      )}
      <Card>
        <div className="text-[15px] font-extrabold text-[#222222]">Save for a Big Day</div>
        <p className="mt-1 text-sm text-gray-500">Pick a plan, set the amount and date — the app tells you how much to save each month.</p>
        <div className="mt-3.5 flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => { setPreset(p.id); setShowForm(true) }}
              className="min-h-[44px] rounded-full px-4 py-2.5 text-sm font-bold text-white transition active:scale-[0.97]"
              style={{ backgroundColor: p.color }}
            >
              {p.label}
            </button>
          ))}
        </div>
      </Card>
      <PrimaryButton onClick={() => { setPreset(undefined); setShowForm(true) }}>Create Goal</PrimaryButton>
      {showForm ? <GoalForm preset={preset} onDone={() => setShowForm(false)} /> : null}
    </div>
  )
}

function GoalDetail({ goal, onBack }: { goal: Goal; onBack: () => void }) {
  const { data, update } = useStore()
  const saved = goalBalance(data, goal.id)
  const entries = goalEntries(data, goal.id)
  const pct = goal.targetAmount > 0 ? (saved / goal.targetAmount) * 100 : 0
  const monthly = goalMonthlyNeeded(goal, saved)
  const projected = goalProjectedCompletion(data, goal)
  const [moveMode, setMoveMode] = useState<'in' | 'out' | null>(null)
  const [showEdit, setShowEdit] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [showCelebration, setShowCelebration] = useState(false)
  const [error, setError] = useState('')

  async function deleteGoal() {
    if (saved > 0) {
      setConfirmDelete(false)
      setError(`Withdraw the saved ${formatPKR(saved)} back to a wallet before deleting this goal.`)
      return
    }
    await update({ ...data, goals: data.goals.filter((g) => g.id !== goal.id) })
    onBack()
  }

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="flex min-h-[44px] items-center gap-1.5 text-sm font-extrabold text-[#007D51]">
        <Icon name="back" size={16} strokeWidth={2.3} /> All Goals
      </button>
      {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}

      <HeroCard>
        <div className="flex items-center gap-4">
          <div className="relative shrink-0">
            <svg width={104} height={104} className="-rotate-90">
              <circle cx={52} cy={52} r={44} fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth={10} />
              <circle
                cx={52}
                cy={52}
                r={44}
                fill="none"
                stroke="#ffffff"
                strokeWidth={10}
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 44}
                strokeDashoffset={2 * Math.PI * 44 * (1 - Math.min(100, Math.max(0, pct)) / 100)}
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center text-lg font-extrabold">{Math.round(Math.min(100, pct))}%</div>
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[17px] font-extrabold tracking-tight">{goal.name}</div>
            <div className="mt-0.5 text-sm text-white/80">Target {formatPKR(goal.targetAmount)}</div>
            {goal.targetDate ? <div className="text-xs text-white/65">Target date: {formatDateLabel(goal.targetDate)} · {daysLeftLabel(goal.targetDate)}</div> : null}
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <HeroPill label="Saved" value={formatPKR(saved)} icon="piggy" />
          <HeroPill label="Left to save" value={formatPKR(Math.max(0, goal.targetAmount - saved))} icon="target" />
        </div>
        <div className="mt-4">
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/25">
            <div className="h-full rounded-full bg-white transition-[width] duration-500" style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
          </div>
        </div>
        {monthly ? (
          <div className="mt-3 rounded-2xl bg-white/15 px-3.5 py-2.5 text-center text-sm font-bold backdrop-blur-sm">
            Save {formatPKR(monthly)} per month to reach this goal on time.
          </div>
        ) : null}
        {projected && saved < goal.targetAmount ? (
          <div className="mt-2.5 rounded-2xl bg-white/15 px-3.5 py-2.5 text-center text-sm font-bold backdrop-blur-sm">
            At this speed, this goal completes by {formatDateLabel(localISO(projected))}.
          </div>
        ) : null}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button type="button" onClick={() => setMoveMode('in')} className="rounded-full bg-white px-3 py-3 text-sm font-extrabold text-[#007D51] transition active:scale-[0.98]">Add Money</button>
          <button type="button" onClick={() => setMoveMode('out')} disabled={saved <= 0} className="rounded-full bg-white/15 px-3 py-3 text-sm font-extrabold text-white backdrop-blur-sm transition active:scale-[0.98] disabled:opacity-40">Withdraw</button>
        </div>
        <button type="button" onClick={() => setShowEdit(true)} className="mt-2.5 w-full rounded-full bg-white/15 px-3 py-3 text-sm font-extrabold text-white backdrop-blur-sm transition active:scale-[0.98]">Edit Goal</button>
        {saved >= goal.targetAmount && goal.targetAmount > 0 ? (
          <button type="button" onClick={() => setShowCelebration(true)} className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-full bg-white px-3 py-3 text-sm font-extrabold text-[#007D51] transition active:scale-[0.98]">
            <Icon name="trophy" size={16} strokeWidth={2.1} /> Goal Done! See Picture
          </button>
        ) : null}
      </HeroCard>

      <SectionHeader title="History" />
      {entries.length === 0 ? (
        <Card><EmptyState icon="piggy" title="No money added yet" body="Tap Add Money to start saving." /></Card>
      ) : (
        <Card className="!p-2">
          <div className="divide-y divide-[#f0f4f1] px-3">
            {entries.map((tx) => {
              const wallet = data.wallets.find((w) => w.id === tx.walletId)
              const isIn = tx.goalDirection !== 'out'
              return (
                <div key={tx.id} className="flex items-center gap-3 py-3">
                  <IconTile icon={isIn ? 'arrowDown' : 'arrowUp'} color={goal.color} pastel size={44} iconSize={20} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-bold text-[#222222]">{isIn ? 'Added to goal' : 'Withdrawn to wallet'}{tx.note ? ` — ${tx.note}` : ''}</div>
                    <div className="truncate text-xs text-gray-400">{wallet?.name ?? ''} · {formatDateLabel(tx.date)}</div>
                  </div>
                  <div className={`shrink-0 font-extrabold ${isIn ? 'text-[#007D51]' : 'text-red-600'}`}>{isIn ? '+' : '−'}{formatPKR(tx.amount)}</div>
                </div>
              )
            })}
          </div>
        </Card>
      )}

      <GhostButton danger onClick={() => setConfirmDelete(true)}>Delete Goal</GhostButton>

      {moveMode ? <GoalMoveForm goal={goal} mode={moveMode} saved={saved} onDone={() => setMoveMode(null)} /> : null}
      {showEdit ? <GoalForm existing={goal} onDone={() => setShowEdit(false)} /> : null}
      {showCelebration ? <GoalCelebration goal={goal} onClose={() => setShowCelebration(false)} /> : null}

      {confirmDelete ? (
        <Modal title="Delete Goal" onClose={() => setConfirmDelete(false)}>
          <div className="space-y-3">
            <p className="text-sm text-gray-700">
              {saved > 0
                ? `This goal still has ${formatPKR(saved)} saved. Withdraw it back to a wallet first, then delete the goal.`
                : `Delete the goal "${goal.name}"? This cannot be undone.`}
            </p>
            {saved > 0 ? (
              <GhostButton onClick={() => setConfirmDelete(false)}>OK</GhostButton>
            ) : (
              <>
                <GhostButton danger onClick={() => void deleteGoal()}>Yes, Delete Goal</GhostButton>
                <GhostButton onClick={() => setConfirmDelete(false)}>Cancel</GhostButton>
              </>
            )}
          </div>
        </Modal>
      ) : null}
    </div>
  )
}

function GoalMoveForm({ goal, mode, saved, onDone }: { goal: Goal; mode: 'in' | 'out'; saved: number; onDone: () => void }) {
  const { data, update } = useStore()
  const [amount, setAmount] = useState('')
  const [walletId, setWalletId] = useState(data.wallets[0]?.id ?? '')
  const [date, setDate] = useState(todayISO())
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  async function save() {
    const amountPaisa = parseRupees(amount)
    if (Number.isNaN(amountPaisa) || amountPaisa <= 0) return setError('Please enter a valid amount greater than zero.')
    if (mode === 'out' && amountPaisa > saved) return setError(`You can withdraw at most ${formatPKR(saved)} from this goal.`)
    if (!walletId) return setError('Please select a wallet.')
    const tx: Transaction = {
      id: uid(),
      type: 'goal',
      amount: amountPaisa,
      walletId,
      date,
      note: note.trim(),
      tags: ['goal'],
      createdAt: Date.now(),
      goalId: goal.id,
      goalDirection: mode,
    }
    await update({ ...data, transactions: [...data.transactions, tx] })
    onDone()
  }

  return (
    <Modal title={mode === 'in' ? `Add Money — ${goal.name}` : `Withdraw — ${goal.name}`} onClose={onDone}>
      <div className="space-y-4">
        <p className="text-sm text-gray-700">
          {mode === 'in'
            ? 'Money moves from your wallet into this goal. It is not counted as an expense.'
            : `Money moves back from this goal to your wallet. Available: ${formatPKR(saved)}.`}
        </p>
        <Field label="Amount (Rs)">
          <input className={`${inputCls} py-3.5 text-center text-[22px] font-extrabold`} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0" autoFocus />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={mode === 'in' ? 'From wallet' : 'To wallet'}>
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
          <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Monthly saving" />
        </Field>
        {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}
        <PrimaryButton onClick={() => void save()}>{mode === 'in' ? 'Add to Goal' : 'Withdraw to Wallet'}</PrimaryButton>
        <GhostButton onClick={onDone}>Cancel</GhostButton>
      </div>
    </Modal>
  )
}

function GoalForm({ existing, preset, onDone }: { existing?: Goal; preset?: GoalPreset; onDone: () => void }) {
  const { data, update } = useStore()
  const presetDef = PRESETS.find((p) => p.id === preset)
  const [name, setName] = useState(existing?.name ?? presetDef?.name ?? '')
  const [target, setTarget] = useState(existing ? paisaToInput(existing.targetAmount) : '')
  const [targetDate, setTargetDate] = useState(existing?.targetDate ?? '')
  const [color, setColor] = useState(existing?.color ?? presetDef?.color ?? PALETTE[0])
  const [error, setError] = useState('')

  // Live preview: how much per month to reach the target by the date.
  const previewTarget = parseRupees(target)
  const previewMonthly =
    !Number.isNaN(previewTarget) && previewTarget > 0 && targetDate
      ? goalMonthlyNeeded(
          { id: 'preview', name, targetAmount: previewTarget, targetDate, color, createdAt: Date.now() },
          existing ? goalBalance(data, existing.id) : 0,
        )
      : null

  async function save() {
    if (!name.trim()) return setError('Please enter a goal name.')
    const targetPaisa = parseRupees(target)
    if (Number.isNaN(targetPaisa) || targetPaisa <= 0) return setError('Please enter a valid target amount.')
    const goal: Goal = {
      id: existing?.id ?? uid(),
      name: name.trim(),
      targetAmount: targetPaisa,
      targetDate: targetDate || undefined,
      color,
      createdAt: existing?.createdAt ?? Date.now(),
      preset: existing?.preset ?? preset,
    }
    const goals = existing ? data.goals.map((g) => (g.id === existing.id ? goal : g)) : [...data.goals, goal]
    await update({ ...data, goals })
    onDone()
  }

  return (
    <Modal title={existing ? 'Edit Goal' : 'New Savings Goal'} onClose={onDone}>
      <div className="space-y-4">
        <Field label="Goal name">
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. New Bike" autoFocus={!existing} />
        </Field>
        <Field label="Target amount (Rs)">
          <input className={`${inputCls} py-3.5 text-center text-[22px] font-extrabold`} value={target} onChange={(e) => setTarget(e.target.value)} inputMode="decimal" placeholder="0" />
        </Field>
        <Field label="Target date (optional)">
          <input className={inputCls} type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
        </Field>
        {previewMonthly ? (
          <div className="rounded-2xl bg-[#007D51]/10 px-3.5 py-2.5 text-center text-sm font-bold text-[#007D51]">
            Save {formatPKR(previewMonthly)} per month to reach this by {formatDateLabel(targetDate)}.
          </div>
        ) : null}
        <div>
          <div className="mb-2.5 text-sm font-bold text-[#222222]">Colour</div>
          <div className="flex flex-wrap gap-2.5">
            {PALETTE.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Colour ${c}`}
                onClick={() => setColor(c)}
                className={`h-11 w-11 rounded-full transition ${color === c ? 'scale-110 ring-2 ring-[#130B59] ring-offset-2' : ''}`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>
        {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}
        <PrimaryButton onClick={() => void save()}>{existing ? 'Save Changes' : 'Create Goal'}</PrimaryButton>
        <GhostButton onClick={onDone}>Cancel</GhostButton>
      </div>
    </Modal>
  )
}
