import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { computePace, spentByCategory } from '../lib/pace'
import { currentMonth, monthLabel, shiftMonth, snapshotBudgets } from '../lib/features'
import { paidUnlocked } from '../lib/plan'
import { formatPKR, paisaToInput, parseRupees } from '../lib/format'
import { Card, Field, GhostButton, HeroCard, HeroPill, IconTile, Modal, Pill, PrimaryButton, ProgressBar, SectionHeader, inputCls } from '../components/ui'
import { categoryIcon, Icon } from '../components/icons'

export function BudgetsScreen() {
  const { data, update } = useStore()
  const pace = useMemo(() => computePace(data), [data])
  const byCategory = useMemo(() => spentByCategory(data, pace.cycle), [data, pace.cycle])
  const [overall, setOverall] = useState(paisaToInput(data.monthlyBudget))
  const [limits, setLimits] = useState<Record<string, string>>(() =>
    Object.fromEntries(data.categories.map((c) => [c.id, paisaToInput(data.budgets[c.id] ?? 0)])),
  )
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [confirmCopy, setConfirmCopy] = useState(false)
  const unlocked = paidUnlocked(data)
  const prevYm = shiftMonth(currentMonth(), -1)
  const lastMonthBudget = data.budgetHistory?.[prevYm]

  async function save() {
    setError('')
    setMessage('')
    const overallPaisa = parseRupees(overall)
    if (Number.isNaN(overallPaisa) || overallPaisa <= 0) return setError('Monthly budget must be more than zero.')
    const budgets: Record<string, number> = {}
    for (const c of data.categories) {
      const raw = (limits[c.id] ?? '').trim()
      if (!raw) continue
      const parsed = parseRupees(raw)
      if (Number.isNaN(parsed) || parsed < 0) return setError(`Please enter a correct limit for ${c.name}.`)
      if (parsed > 0) budgets[c.id] = parsed
    }
    const next = { ...data, monthlyBudget: overallPaisa, budgets }
    await update({ ...next, budgetHistory: snapshotBudgets(next, currentMonth()) })
    setMessage('Budget saved.')
  }

  async function copyLastMonth() {
    if (!lastMonthBudget) return
    const next = { ...data, monthlyBudget: lastMonthBudget.monthlyBudget, budgets: { ...lastMonthBudget.budgets } }
    await update({ ...next, budgetHistory: snapshotBudgets(next, currentMonth()) })
    setOverall(paisaToInput(lastMonthBudget.monthlyBudget))
    setLimits(Object.fromEntries(data.categories.map((c) => [c.id, paisaToInput(lastMonthBudget.budgets[c.id] ?? 0)])))
    setConfirmCopy(false)
    setMessage(`Copied ${monthLabel(prevYm)} budget.`)
  }

  return (
    <div className="space-y-4">
      <h1 className="text-[20px] font-extrabold tracking-tight text-[#222222]">Budget</h1>

      <HeroCard>
        <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">Monthly Budget</div>
        <div className="mt-1.5 text-[32px] font-extrabold leading-none tracking-tight">{formatPKR(pace.budget)}</div>
        <div className="mt-4">
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/25">
            <div className="h-full rounded-full bg-white transition-[width] duration-500" style={{ width: `${Math.min(100, Math.max(0, pace.spentPct))}%` }} />
          </div>
          <div className="mt-2 flex justify-between gap-3 text-xs font-semibold text-white/85">
            <span className="shrink-0">{Math.round(pace.spentPct)}% used</span>
            <span className="min-w-0 truncate text-right">{formatPKR(Math.max(0, pace.remaining))} left · {pace.cycle.remainingDays} days</span>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <HeroPill label="Spent" value={formatPKR(pace.spent)} icon="arrowUp" />
          {unlocked ? (
            <HeroPill label="Today's Limit" value={formatPKR(Math.max(0, pace.dailyAllowance))} icon="piggy" />
          ) : (
            <HeroPill label="Budget left" value={formatPKR(Math.max(0, pace.remaining))} icon="piggy" />
          )}
        </div>
        {pace.willRunOutEarly && unlocked ? (
          <div className="mt-3 flex items-start gap-2.5 rounded-2xl bg-amber-400/25 px-3.5 py-3 text-sm font-semibold text-white">
            <Icon name="alert" size={18} className="mt-0.5 shrink-0" strokeWidth={2.1} />
            <span>
              {pace.remaining <= 0
                ? `Budget finished — you have spent ${formatPKR(-pace.remaining)} more than your budget.`
                : `At this speed, money runs out ~${pace.runOutDaysEarly} day${pace.runOutDaysEarly === 1 ? '' : 's'} before salary day.`}
            </span>
          </div>
        ) : null}
      </HeroCard>

      <Card>
        <Field label="Monthly budget (Rs)">
          <input className={inputCls} value={overall} onChange={(e) => setOverall(e.target.value)} inputMode="decimal" />
        </Field>
        <p className="mt-2 text-xs text-gray-400">Your spending plan for the whole salary month.</p>
      </Card>

      <div>
        <SectionHeader title="Category Limits" />
        <p className="mt-1 px-0.5 text-xs text-gray-400">For each salary month. Leave blank for no limit. Yellow at 80%, red at 100%.</p>
        <Card className="mt-3">
          <div className="space-y-5">
            {data.categories.map((c) => {
              const limit = data.budgets[c.id] ?? 0
              const spent = byCategory[c.id] ?? 0
              const pct = limit > 0 ? (spent / limit) * 100 : 0
              return (
                <div key={c.id}>
                  <div className="flex items-center gap-3">
                    <IconTile icon={categoryIcon(c.id, c.name)} color={c.color} pastel size={40} iconSize={19} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[15px] font-bold text-[#222222]">{c.name}</div>
                      <div className="text-xs text-gray-400">Spent {formatPKR(spent)}{limit > 0 ? ` of ${formatPKR(limit)}` : ''}</div>
                    </div>
                    {limit > 0 ? (
                      <Pill tone={pct >= 100 ? 'red' : pct >= 80 ? 'amber' : 'green'}>{Math.round(pct)}%</Pill>
                    ) : (
                      <Pill>No limit</Pill>
                    )}
                  </div>
                  {limit > 0 ? <div className="mt-2.5"><ProgressBar pct={pct} /></div> : null}
                  <input
                    className={`${inputCls} mt-2.5`}
                    value={limits[c.id] ?? ''}
                    onChange={(e) => setLimits((l) => ({ ...l, [c.id]: e.target.value }))}
                    inputMode="decimal"
                    placeholder={`${c.name} limit (Rs)`}
                    aria-label={`${c.name} monthly limit in rupees`}
                  />
                </div>
              )
            })}
          </div>
        </Card>
      </div>

      {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}
      {message ? <div className="rounded-2xl bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-800">{message}</div> : null}
      <PrimaryButton onClick={() => void save()}>Save Budget</PrimaryButton>
      {unlocked ? (
        <GhostButton
          onClick={() => {
            if (!lastMonthBudget) {
              setMessage(`No budget was saved in ${monthLabel(prevYm)} yet. Save a budget this month and you can copy it next month.`)
              return
            }
            if (data.monthlyBudget > 0 || Object.keys(data.budgets).length > 0) setConfirmCopy(true)
            else void copyLastMonth()
          }}
        >
          Copy Last Month
        </GhostButton>
      ) : null}

      {confirmCopy ? (
        <Modal title="Copy Last Month?" onClose={() => setConfirmCopy(false)}>
          <p className="text-sm leading-relaxed text-gray-600">
            This replaces your current monthly budget and category limits with the ones from {monthLabel(prevYm)}.
          </p>
          <div className="mt-5 space-y-2.5">
            <PrimaryButton onClick={() => void copyLastMonth()}>Yes, Copy It</PrimaryButton>
            <GhostButton onClick={() => setConfirmCopy(false)}>Keep Mine</GhostButton>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
