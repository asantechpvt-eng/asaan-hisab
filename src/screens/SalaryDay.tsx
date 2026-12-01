import { useMemo, useState } from 'react'
import type { SalarySplitPart, Transaction } from '../lib/types'
import { useStore } from '../lib/store'
import { applySalarySplitBudgets, currentMonth, salarySplitAmounts, snapshotBudgets, validateSalarySplit } from '../lib/features'
import { computePace } from '../lib/pace'
import { uid } from '../lib/defaults'
import { formatPKR, paisaToInput, parseRupees, todayISO } from '../lib/format'
import { Card, Field, GhostButton, HeroCard, HeroPill, IconTile, PrimaryButton, SectionHeader, inputCls } from '../components/ui'
import { Icon } from '../components/icons'

function isoOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

interface PartDraft {
  id: string
  name: string
  kind: 'percent' | 'fixed'
  value: string
  categoryId: string
  goalId: string
}

function toDraft(part: SalarySplitPart): PartDraft {
  return {
    id: part.id,
    name: part.name,
    kind: part.kind,
    value: part.kind === 'percent' ? String(part.value) : paisaToInput(part.value),
    categoryId: part.categoryId ?? '',
    goalId: part.goalId ?? '',
  }
}

function fromDraft(d: PartDraft): SalarySplitPart {
  return {
    id: d.id,
    name: d.name.trim(),
    kind: d.kind,
    value: d.kind === 'percent' ? Number(d.value) || 0 : Math.max(0, parseRupees(d.value) || 0),
    categoryId: d.categoryId || undefined,
    goalId: d.goalId || undefined,
  }
}

export function SalaryDayScreen({ onOpenSettings }: { onOpenSettings: () => void }) {
  const { data, update } = useStore()
  const pace = useMemo(() => computePace(data), [data])
  const cycleKey = isoOf(pace.cycle.start)
  const applied = data.salarySplitAppliedFor === cycleKey
  const [drafts, setDrafts] = useState<PartDraft[]>(() => data.salarySplit.map(toDraft))
  const [walletId, setWalletId] = useState(data.wallets[0]?.id ?? '')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const parts = drafts.map(fromDraft)
  const amounts = useMemo(() => salarySplitAmounts(parts, data.salary), [parts, data.salary])
  const validation = validateSalarySplit(parts, data.salary)
  const hasGoalPart = parts.some((p) => p.goalId)
  // Pay yourself first: goal (savings) parts are set aside before spending.
  const savingsFirst = amounts.filter((a) => a.part.goalId).reduce((s, a) => s + a.amount, 0)
  const spendable = Math.max(0, data.salary - savingsFirst)

  function setDraft(id: string, patch: Partial<PartDraft>) {
    setDrafts((ds) => ds.map((d) => (d.id === id ? { ...d, ...patch } : d)))
  }

  async function saveRules() {
    setError('')
    setMessage('')
    if (validation) return setError(validation)
    await update({ ...data, salarySplit: parts })
    setMessage('Split rules saved. They will be used every salary month.')
  }

  async function applySplit() {
    setError('')
    setMessage('')
    if (data.salary <= 0) return setError('Please set your monthly income in Settings first.')
    if (validation) return setError(validation)
    const withRules = { ...data, salarySplit: parts }
    const budgets = applySalarySplitBudgets(withRules)
    // Savings parts with a goal: move the money into the goal (real transfer).
    const goalTxs: Transaction[] = []
    for (const { part, amount } of amounts) {
      if (part.goalId && amount > 0 && walletId) {
        goalTxs.push({
          id: uid(),
          type: 'goal',
          amount,
          walletId,
          date: todayISO(),
          note: `Salary Day split: ${part.name}`,
          tags: ['goal', 'salary-day'],
          createdAt: Date.now(),
          goalId: part.goalId,
          goalDirection: 'in',
        })
      }
    }
    const next = {
      ...withRules,
      budgets,
      transactions: [...data.transactions, ...goalTxs],
      salarySplitAppliedFor: cycleKey,
      // Pay yourself first: after savings are set aside, the rest of the
      // salary becomes this month's spending budget (pace maths uses it).
      monthlyBudget: savingsFirst > 0 ? spendable : data.monthlyBudget,
    }
    await update({ ...next, budgetHistory: snapshotBudgets(next, currentMonth()) })
    setMessage(
      goalTxs.length > 0
        ? `Salary split applied — savings first (${formatPKR(savingsFirst)} to your goal), then budgets set. Spending budget is ${formatPKR(spendable)}.`
        : 'Salary split applied — budgets are set for this month. You can change any budget later.',
    )
  }

  if (data.salary <= 0) {
    return (
      <div className="space-y-4">
        <Card>
          <div className="flex items-center gap-3.5">
            <IconTile icon="cash" color="#007D51" pastel size={50} iconSize={23} />
            <div className="min-w-0 flex-1">
              <div className="font-extrabold text-[#222222]">Set your monthly income first</div>
              <div className="mt-0.5 text-sm text-gray-500">Salary Day splits your salary into parts. Add your income in Settings, then come back.</div>
            </div>
          </div>
          <div className="mt-4"><PrimaryButton onClick={onOpenSettings}>Go to Settings</PrimaryButton></div>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {message ? <div className="rounded-2xl bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-800">{message}</div> : null}
      {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}

      <HeroCard>
        <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">Salary Day</div>
        <div className="mt-1.5 text-[34px] font-extrabold leading-none tracking-tight">{formatPKR(data.salary)}</div>
        <div className="mt-1.5 text-xs font-medium text-white/75">
          {applied
            ? 'Split applied for this salary month. You can apply again or change the rules below.'
            : 'Split your salary into parts — budgets are set for you in one tap.'}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <HeroPill label="Salary day" value={`Day ${data.cycleDay}`} icon="calendar" />
          <HeroPill label="This month" value={applied ? 'Split done' : 'Not split yet'} icon={applied ? 'check' : 'clock'} />
        </div>
      </HeroCard>

      <Card>
        <SectionHeader title="Your Split" />
        <p className="mt-1 px-0.5 text-xs leading-relaxed text-gray-400">
          Give each part a % of your salary (all parts must add up to 100%) or a fixed amount. Applying sets that category's budget for this month. A savings part can also move money into a savings goal.
        </p>
        <div className="mt-4 space-y-3">
          {drafts.map((d, i) => {
            const amount = amounts[i]?.amount ?? 0
            return (
              <div key={d.id} className="rounded-2xl bg-[#f8faf9] p-3.5">
                <div className="flex items-center gap-2">
                  <input
                    className={`${inputCls} min-w-0 flex-1 !py-2.5 font-bold`}
                    value={d.name}
                    onChange={(e) => setDraft(d.id, { name: e.target.value })}
                    placeholder="Part name"
                    aria-label="Part name"
                  />
                  <button
                    type="button"
                    onClick={() => setDrafts(drafts.filter((x) => x.id !== d.id))}
                    disabled={drafts.length <= 1}
                    aria-label="Remove part"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600 transition active:scale-95 disabled:opacity-30"
                  >
                    <Icon name="x" size={15} strokeWidth={2.3} />
                  </button>
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                  <div className="grid grid-cols-2 rounded-full bg-[#eef3f0] p-1">
                    {(['percent', 'fixed'] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setDraft(d.id, { kind: k, value: '' })}
                        className={`rounded-full py-2.5 text-xs font-extrabold transition ${d.kind === k ? 'bg-[#130B59] text-white shadow' : 'text-gray-500'}`}
                      >
                        {k === 'percent' ? '% of salary' : 'Fixed Rs'}
                      </button>
                    ))}
                  </div>
                  <input
                    className={`${inputCls} min-w-0 !py-2.5 text-center font-extrabold`}
                    value={d.value}
                    onChange={(e) => setDraft(d.id, { value: e.target.value })}
                    inputMode="decimal"
                    placeholder={d.kind === 'percent' ? '0%' : 'Rs 0'}
                    aria-label="Part value"
                  />
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                  <select
                    className={`${inputCls} min-w-0 !py-2.5 text-sm`}
                    value={d.categoryId}
                    onChange={(e) => setDraft(d.id, { categoryId: e.target.value, goalId: e.target.value ? '' : d.goalId })}
                    aria-label="Budget category"
                  >
                    <option value="">No budget category</option>
                    {data.categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                  <select
                    className={`${inputCls} min-w-0 !py-2.5 text-sm`}
                    value={d.goalId}
                    onChange={(e) => setDraft(d.id, { goalId: e.target.value, categoryId: e.target.value ? '' : d.categoryId })}
                    aria-label="Savings goal"
                  >
                    <option value="">No savings goal</option>
                    {data.goals.map((g) => (
                      <option key={g.id} value={g.id}>{g.name}</option>
                    ))}
                  </select>
                </div>
                <div className="mt-2 text-right text-xs font-bold text-[#007D51]">= {formatPKR(amount)}</div>
              </div>
            )
          })}
        </div>
        <button
          type="button"
          onClick={() => setDrafts([...drafts, { id: uid(), name: '', kind: 'percent', value: '', categoryId: '', goalId: '' }])}
          className="mt-3.5 flex w-full items-center justify-center gap-1.5 rounded-full border-2 border-dashed border-[#cfe0d7] bg-[#f8faf9] py-3 text-sm font-extrabold text-[#007D51] transition active:scale-[0.99]"
        >
          <Icon name="plus" size={16} strokeWidth={2.4} /> Add Part
        </button>
        {validation ? <div className="mt-3 rounded-2xl bg-amber-50 px-3.5 py-2.5 text-sm font-semibold text-amber-800">{validation}</div> : null}
      </Card>

      {hasGoalPart ? (
        <Card>
          <Field label="Move savings from wallet">
            <select className={inputCls} value={walletId} onChange={(e) => setWalletId(e.target.value)}>
              {data.wallets.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </Field>
          <p className="mt-2 text-xs text-gray-400">Only the savings parts move real money (into your goal). Other parts only set budgets.</p>
        </Card>
      ) : null}

      {savingsFirst > 0 ? (
        <div className="rounded-[18px] bg-[#e2f4ec] px-4 py-3.5 text-sm text-[#14532d]">
          <div className="font-extrabold">1. Save First: {formatPKR(savingsFirst)} → your goal</div>
          <div className="mt-0.5 font-extrabold">2. Spending budget: {formatPKR(spendable)}</div>
          <div className="mt-0.5 text-xs text-[#14532d]/75">Savings are set aside before spending — the daily limit uses the spending budget.</div>
        </div>
      ) : null}

      <PrimaryButton onClick={() => void applySplit()} disabled={Boolean(validation)}>
        {applied ? 'Apply Split Again' : 'Apply Salary Split'}
      </PrimaryButton>
      <GhostButton onClick={() => void saveRules()}>Save Rules Only</GhostButton>
    </div>
  )
}
