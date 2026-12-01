import { useMemo, useState } from 'react'
import type { FeatureView } from '../lib/types'
import { useStore } from '../lib/store'
import { computePace, spentByCategory, totalBalance } from '../lib/pace'
import { billsNeedingAttention, goalBalance, khataTotals } from '../lib/features'
import { generateInsights } from '../lib/insights'
import { formatDateLabel, formatPKR } from '../lib/format'
import { Avatar, Card, EmptyState, HeroCard, HeroPill, IconTile, MiniStat, PaceRing, Pill, ProgressBar, SectionHeader } from '../components/ui'
import { Icon, type IconName } from '../components/icons'
import { DonutChart } from '../components/charts'
import { TxRow } from '../components/TxRow'

interface HomeProps {
  onOpenActivity: () => void
  onOpenBudgets: () => void
  onOpenWallets: () => void
  onOpenSettings: () => void
  onNavigate: (view: FeatureView) => void
  onAdd: (type: 'expense' | 'income') => void
}

export function HomeScreen({ onOpenActivity, onOpenBudgets, onOpenWallets, onOpenSettings, onNavigate, onAdd }: HomeProps) {
  const { data } = useStore()
  const [hideAmounts, setHideAmounts] = useState(false)
  const pace = useMemo(() => computePace(data), [data])
  const balance = useMemo(() => totalBalance(data), [data])
  const byCategory = useMemo(() => spentByCategory(data, pace.cycle), [data, pace.cycle])
  const dueBills = useMemo(() => billsNeedingAttention(data), [data])
  const khata = useMemo(() => khataTotals(data), [data])
  const topInsight = useMemo(() => generateInsights(data)[0], [data])
  const topGoal = useMemo(() => {
    let best: { name: string; saved: number; target: number; pct: number; color: string } | null = null
    for (const g of data.goals) {
      const saved = goalBalance(data, g.id)
      const pct = g.targetAmount > 0 ? (saved / g.targetAmount) * 100 : 0
      if (!best || pct > best.pct) best = { name: g.name, saved, target: g.targetAmount, pct, color: g.color }
    }
    return best
  }, [data])
  const warnings = data.categories.filter((c) => {
    const limit = data.budgets[c.id]
    return limit && limit > 0 && (byCategory[c.id] ?? 0) / limit >= 0.8
  })
  const recent = [...data.transactions].sort((a, b) => b.createdAt - a.createdAt).slice(0, 5)
  const segments = data.categories
    .map((c) => ({ label: c.name, value: byCategory[c.id] ?? 0, color: c.color }))
    .filter((s) => s.value > 0)
    .sort((a, b) => b.value - a.value)
  const savedThisCycle = pace.income - pace.spent
  const todayLabel = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const statusTone = pace.status === 'Over Budget' ? 'red' : pace.status === 'Spending Fast' ? 'amber' : 'green'
  const masked = (value: string) => (hideAmounts ? 'Rs ••••' : value)

  const quickActions: { label: string; icon: IconName; color: string; onClick: () => void }[] = [
    { label: 'Add Income', icon: 'arrowDown', color: '#007D51', onClick: () => onAdd('income') },
    { label: 'Add Expense', icon: 'arrowUp', color: '#e11d48', onClick: () => onAdd('expense') },
    { label: 'Transfer', icon: 'swap', color: '#2563eb', onClick: onOpenWallets },
    { label: 'Khata', icon: 'book', color: '#130B59', onClick: () => onNavigate('khata') },
    { label: 'Bills', icon: 'receipt', color: '#7c3aed', onClick: () => onNavigate('bills') },
    { label: 'Goals', icon: 'target', color: '#d97706', onClick: () => onNavigate('goals') },
    { label: 'Reports', icon: 'chart', color: '#0891b2', onClick: () => onNavigate('reports') },
    { label: 'Insights', icon: 'spark', color: '#db2777', onClick: () => onNavigate('insights') },
  ]

  return (
    <div className="space-y-5">
      {/* Greeting header */}
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium text-gray-500">Salam,</div>
          <div className="truncate text-[24px] font-extrabold leading-tight tracking-tight text-[#222222]">{data.profileName || 'Welcome'}</div>
          <div className="mt-0.5 text-xs font-medium text-gray-400">{todayLabel}</div>
        </div>
        <div className="flex shrink-0 items-center gap-2 pt-1">
          <Pill tone={statusTone}>{pace.status}</Pill>
          <Avatar name={data.profileName} size={42} />
        </div>
      </header>

      {/* Total Balance hero */}
      <HeroCard>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">Total Balance</div>
            <div className="mt-1.5 text-[34px] font-extrabold leading-none tracking-tight">{masked(formatPKR(balance))}</div>
            <div className="mt-2 text-xs font-medium text-white/75">
              {Math.round(pace.spentPct)}% of budget used · Safe {masked(formatPKR(Math.max(0, pace.dailyAllowance)))}/day
            </div>
          </div>
          <button
            type="button"
            onClick={() => setHideAmounts((h) => !h)}
            aria-label={hideAmounts ? 'Show amounts' : 'Hide amounts'}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-sm transition active:scale-95"
          >
            <Icon name={hideAmounts ? 'eyeOff' : 'eye'} size={19} />
          </button>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <HeroPill label="Income" value={masked(formatPKR(pace.income))} icon="arrowDown" />
          <HeroPill label="Expenses" value={masked(formatPKR(pace.spent))} icon="arrowUp" />
        </div>
      </HeroCard>

      {/* Set-income prompt (only until an income is saved in Settings) */}
      {data.salary <= 0 ? (
        <button type="button" onClick={onOpenSettings} className="block w-full text-left">
          <div className="flex items-center gap-3.5 rounded-[20px] border border-[#007D51]/25 bg-[#e2f4ec] px-4 py-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#007D51] text-white">
              <Icon name="cash" size={21} strokeWidth={2} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-extrabold text-[#14532d]">Set your monthly income to see your daily allowance</span>
              <span className="mt-0.5 block text-sm text-[#14532d]/75">Add it in Settings — it takes a few seconds, and you can change it anytime.</span>
            </span>
            <Icon name="chevronRight" size={18} className="shrink-0 text-[#007D51]" strokeWidth={2.4} />
          </div>
        </button>
      ) : null}

      {/* Tinted mini stats */}
      <div className="grid grid-cols-3 gap-3">
        <MiniStat icon="arrowDown" label="Income" value={masked(formatPKR(pace.income))} sub="this cycle" bg="#e2f4ec" fg="#007D51" />
        <MiniStat icon="arrowUp" label="Expenses" value={masked(formatPKR(pace.spent))} sub="this cycle" bg="#fde8ee" fg="#e11d48" />
        <MiniStat icon="piggy" label="Savings" value={masked(formatPKR(savedThisCycle))} sub="income − spent" bg="#e3ebfd" fg="#2563eb" />
      </div>

      {/* Quick actions */}
      <Card>
        <SectionHeader title="Quick Actions" />
        <div className="mt-4 grid grid-cols-4 gap-x-2 gap-y-4">
          {quickActions.map((a) => (
            <button key={a.label} type="button" onClick={a.onClick} className="flex flex-col items-center gap-2 transition active:scale-95">
              <IconTile icon={a.icon} color={a.color} size={52} iconSize={24} className="rounded-[16px] shadow-sm" />
              <span className="text-center text-[11px] font-bold leading-tight text-[#222222]">{a.label}</span>
            </button>
          ))}
        </div>
      </Card>

      {/* Budget alert strip */}
      <div className="flex items-center gap-3 rounded-[18px] bg-[#e2f4ec] px-4 py-3.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#007D51] text-white">
          <Icon name={warnings.length > 0 ? 'alert' : 'check'} size={19} strokeWidth={2.2} />
        </span>
        <div className="min-w-0 flex-1 text-sm text-[#14532d]">
          {warnings.length > 0 ? (
            <>
              <span className="font-extrabold">Budget alert: </span>
              {warnings.map((c) => c.name).join(', ')} {warnings.length === 1 ? 'has' : 'have'} used 80% or more of the monthly limit.
            </>
          ) : (
            <>
              <span className="font-extrabold">{Math.round(pace.spentPct)}% used</span> — {formatPKR(Math.max(0, pace.remaining))} remaining for {pace.cycle.remainingDays} days.
            </>
          )}
        </div>
        <button type="button" onClick={onOpenBudgets} className="shrink-0 text-sm font-extrabold text-[#007D51]">Details</button>
      </div>

      {/* Bills due strip */}
      {dueBills.length > 0 ? (
        <button type="button" onClick={() => onNavigate('bills')} className="block w-full text-left">
          <div className={`rounded-[18px] border px-4 py-3.5 ${dueBills.some((x) => x.due.status === 'overdue') ? 'border-red-200 bg-red-50' : 'border-amber-200 bg-amber-50'}`}>
            <div className="flex items-center gap-2 text-sm font-extrabold text-[#222222]">
              <Icon name="receipt" size={17} />
              {dueBills.length} bill{dueBills.length === 1 ? '' : 's'} due — tap to view
            </div>
            <div className="mt-1.5 space-y-0.5 text-sm text-gray-700">
              {dueBills.slice(0, 3).map(({ bill, due }) => (
                <div key={bill.id} className="flex justify-between gap-2">
                  <span className="truncate">{bill.name} · {formatDateLabel(due.dueDate)}</span>
                  <span className="shrink-0 font-bold">{formatPKR(bill.amount)}{due.status === 'overdue' ? ' · Overdue' : ''}</span>
                </div>
              ))}
            </div>
          </div>
        </button>
      ) : null}

      {/* Monthly budget pace */}
      <Card>
        <SectionHeader title="Monthly Budget Pace" actionLabel="Budgets" onAction={onOpenBudgets} />
        <div className="mt-4 flex items-center gap-4">
          <div className="shrink-0">
            <PaceRing pct={pace.spentPct} label={`${Math.round(pace.spentPct)}%`} sub={`of ${formatPKR(pace.budget)} spent`} size={132} />
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <div className="rounded-2xl bg-[#f5f8f6] px-3.5 py-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-gray-400">Remaining</div>
              <div className="text-[15px] font-extrabold text-[#130B59]">{formatPKR(Math.max(0, pace.remaining))}</div>
            </div>
            <div className="rounded-2xl bg-[#e2f4ec] px-3.5 py-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#007D51]">Safe per day</div>
              <div className="text-[15px] font-extrabold text-[#007D51]">{formatPKR(Math.max(0, pace.dailyAllowance))}</div>
            </div>
            <div className="rounded-2xl bg-[#f5f8f6] px-3.5 py-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-gray-400">Days left</div>
              <div className="text-[15px] font-extrabold text-[#130B59]">{pace.cycle.remainingDays} of {pace.cycle.totalDays}</div>
            </div>
          </div>
        </div>
        <p className="mt-3 text-center text-xs text-gray-400">
          Cycle: {pace.cycle.start.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} –{' '}
          {new Date(pace.cycle.endExclusive.getTime() - 86_400_000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · Day {pace.cycle.elapsedDays} of {pace.cycle.totalDays}
        </p>
      </Card>

      {/* Expense overview */}
      <Card>
        <SectionHeader title="Expense Overview" actionLabel="Reports" onAction={() => onNavigate('reports')} />
        {segments.length === 0 ? (
          <EmptyState icon="chart" title="No expenses yet" body="Your category breakdown will appear here once you add expenses." />
        ) : (
          <div className="mt-2">
            <DonutChart segments={segments.slice(0, 6)} centerLabel={formatPKR(pace.spent)} centerSub="spent this cycle" />
          </div>
        )}
      </Card>

      {/* Khata + goal mini cards */}
      {data.people.length > 0 || topGoal ? (
        <div className="grid grid-cols-2 gap-3">
          {data.people.length > 0 ? (
            <button type="button" onClick={() => onNavigate('khata')} className="block text-left">
              <Card className="!p-4">
                <div className="flex items-center gap-2">
                  <IconTile icon="book" color="#130B59" pastel size={32} iconSize={16} />
                  <span className="text-xs font-bold uppercase tracking-wide text-gray-400">Khata</span>
                </div>
                <div className="mt-2.5 text-sm">Receive <span className="font-extrabold text-[#007D51]">{formatPKR(khata.receivable)}</span></div>
                <div className="text-sm">Pay <span className="font-extrabold text-red-600">{formatPKR(khata.payable)}</span></div>
              </Card>
            </button>
          ) : null}
          {topGoal ? (
            <button type="button" onClick={() => onNavigate('goals')} className="block text-left">
              <Card className="!p-4">
                <div className="flex items-center gap-2">
                  <IconTile icon="target" color={topGoal.color} pastel size={32} iconSize={16} />
                  <span className="truncate text-xs font-bold uppercase tracking-wide text-gray-400">{topGoal.name}</span>
                </div>
                <div className="mt-2.5 text-sm font-extrabold text-[#130B59]">
                  {formatPKR(topGoal.saved)} <span className="font-medium text-gray-400">of {formatPKR(topGoal.target)}</span>
                </div>
                <div className="mt-2"><ProgressBar pct={topGoal.pct} color={topGoal.color} /></div>
              </Card>
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Top insight */}
      {topInsight ? (
        <button type="button" onClick={() => onNavigate('insights')} className="block w-full text-left">
          <Card className="!p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#007D51]">
                <Icon name="spark" size={15} /> Smart Insights
              </span>
              <span className="flex items-center gap-0.5 text-xs font-bold text-gray-400">View all <Icon name="chevronRight" size={13} strokeWidth={2.4} /></span>
            </div>
            <div className="mt-2 font-extrabold text-[#222222]">{topInsight.title}</div>
            <p className="mt-0.5 line-clamp-2 text-sm leading-relaxed text-gray-600">{topInsight.body}</p>
          </Card>
        </button>
      ) : null}

      {/* Recent transactions */}
      <div>
        <SectionHeader title="Recent Transactions" actionLabel="View All" onAction={onOpenActivity} />
        <Card className="mt-3 !p-2">
          {recent.length === 0 ? (
            <EmptyState icon="receipt" title="No transactions yet" body="Tap the + button to add your first expense." />
          ) : (
            <div className="divide-y divide-[#f0f4f1] px-3">
              {recent.map((tx) => (
                <TxRow key={tx.id} tx={tx} />
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
