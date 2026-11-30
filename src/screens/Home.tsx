import { useMemo } from 'react'
import type { FeatureView } from '../lib/types'
import { useStore } from '../lib/store'
import { computePace, spentByCategory, totalBalance } from '../lib/pace'
import { billsNeedingAttention, goalBalance, khataTotals } from '../lib/features'
import { generateInsights } from '../lib/insights'
import { formatDateLabel, formatPKR } from '../lib/format'
import { Card, PaceRing, ProgressBar } from '../components/ui'
import { TxRow } from '../components/TxRow'

const QUICK_ACTIONS: { view: FeatureView; label: string; icon: string }[] = [
  { view: 'khata', label: 'Khata', icon: 'K' },
  { view: 'bills', label: 'Bills', icon: 'B' },
  { view: 'goals', label: 'Goals', icon: 'G' },
  { view: 'reports', label: 'Reports', icon: 'R' },
]

export function HomeScreen({ onOpenActivity, onNavigate }: { onOpenActivity: () => void; onNavigate: (view: FeatureView) => void }) {
  const { data } = useStore()
  const pace = useMemo(() => computePace(data), [data])
  const balance = useMemo(() => totalBalance(data), [data])
  const byCategory = useMemo(() => spentByCategory(data, pace.cycle), [data, pace.cycle])
  const dueBills = useMemo(() => billsNeedingAttention(data), [data])
  const khata = useMemo(() => khataTotals(data), [data])
  const topInsight = useMemo(() => generateInsights(data)[0], [data])
  const topGoal = useMemo(() => {
    let best: { name: string; saved: number; target: number; pct: number } | null = null
    for (const g of data.goals) {
      const saved = goalBalance(data, g.id)
      const pct = g.targetAmount > 0 ? (saved / g.targetAmount) * 100 : 0
      if (!best || pct > best.pct) best = { name: g.name, saved, target: g.targetAmount, pct }
    }
    return best
  }, [data])
  const warnings = data.categories.filter((c) => {
    const limit = data.budgets[c.id]
    return limit && limit > 0 && (byCategory[c.id] ?? 0) / limit >= 0.8
  })
  const recent = [...data.transactions].sort((a, b) => b.createdAt - a.createdAt).slice(0, 5)
  const statusColor =
    pace.status === 'Over Budget' ? 'bg-red-100 text-red-700' : pace.status === 'Spending Fast' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <div>
          <div className="text-sm text-gray-500">Assalam-o-Alaikum,</div>
          <div className="text-xl font-extrabold text-[#130B59]">{data.profileName}</div>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${statusColor}`}>{pace.status}</span>
      </header>

      <div className="rounded-3xl bg-gradient-to-br from-[#130B59] to-[#007D51] p-5 text-white shadow-md">
        <div className="text-xs font-semibold uppercase tracking-wide text-white/70">Total Balance</div>
        <div className="mt-1 text-3xl font-extrabold">{formatPKR(balance)}</div>
        <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-2xl bg-white/10 p-3">
            <div className="text-white/70">Income (this cycle)</div>
            <div className="font-bold">{formatPKR(pace.income)}</div>
          </div>
          <div className="rounded-2xl bg-white/10 p-3">
            <div className="text-white/70">Spent (this cycle)</div>
            <div className="font-bold">{formatPKR(pace.spent)}</div>
          </div>
        </div>
      </div>

      {warnings.length > 0 ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <span className="font-bold">Budget warning:</span>{' '}
          {warnings.map((c) => c.name).join(', ')} {warnings.length === 1 ? 'has' : 'have'} reached 80% or more of the monthly limit.
        </div>
      ) : null}

      <div className="grid grid-cols-4 gap-2">
        {QUICK_ACTIONS.map((a) => (
          <button key={a.view} type="button" onClick={() => onNavigate(a.view)} className="flex flex-col items-center gap-1.5 rounded-2xl border border-gray-100 bg-white px-2 py-3 shadow-sm transition active:scale-[0.97]">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#130B59] text-sm font-extrabold text-white">{a.icon}</span>
            <span className="text-xs font-bold text-[#222222]">{a.label}</span>
          </button>
        ))}
      </div>

      {dueBills.length > 0 ? (
        <button type="button" onClick={() => onNavigate('bills')} className="block w-full text-left">
          <div className={`rounded-2xl border p-4 ${dueBills.some((x) => x.due.status === 'overdue') ? 'border-red-200 bg-red-50' : 'border-amber-200 bg-amber-50'}`}>
            <div className="text-sm font-bold text-[#222222]">
              {dueBills.length} bill{dueBills.length === 1 ? '' : 's'} due — tap to view
            </div>
            <div className="mt-1 space-y-0.5 text-sm text-gray-700">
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

      {data.people.length > 0 || topGoal ? (
        <div className="grid grid-cols-2 gap-3">
          {data.people.length > 0 ? (
            <button type="button" onClick={() => onNavigate('khata')} className="block text-left">
              <Card className="!p-3.5">
                <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">Khata</div>
                <div className="mt-1 text-sm">Receive <span className="font-extrabold text-[#007D51]">{formatPKR(khata.receivable)}</span></div>
                <div className="text-sm">Pay <span className="font-extrabold text-red-600">{formatPKR(khata.payable)}</span></div>
              </Card>
            </button>
          ) : null}
          {topGoal ? (
            <button type="button" onClick={() => onNavigate('goals')} className="block text-left">
              <Card className="!p-3.5">
                <div className="truncate text-xs font-semibold uppercase tracking-wide text-gray-500">Goal: {topGoal.name}</div>
                <div className="mt-1 text-sm font-extrabold text-[#130B59]">{formatPKR(topGoal.saved)} <span className="font-medium text-gray-500">of {formatPKR(topGoal.target)}</span></div>
                <div className="mt-2"><ProgressBar pct={topGoal.pct} /></div>
              </Card>
            </button>
          ) : null}
        </div>
      ) : null}

      {topInsight ? (
        <button type="button" onClick={() => onNavigate('insights')} className="block w-full text-left">
          <Card className="!p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-[#007D51]">Smart Insights</span>
              <span className="text-xs font-semibold text-gray-400">View all ›</span>
            </div>
            <div className="mt-1 font-bold text-[#222222]">{topInsight.title}</div>
            <p className="mt-0.5 line-clamp-2 text-sm text-gray-600">{topInsight.body}</p>
          </Card>
        </button>
      ) : null}

      <Card>
        <div className="text-center text-sm font-semibold text-gray-600">Monthly Budget Pace</div>
        <div className="mt-3">
          <PaceRing
            pct={pace.spentPct}
            label={`${Math.round(pace.spentPct)}%`}
            sub={`of ${formatPKR(pace.budget)} budget spent`}
          />
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center text-sm">
          <div className="rounded-xl bg-gray-50 p-2.5">
            <div className="text-xs text-gray-500">Remaining</div>
            <div className="font-bold text-[#130B59]">{formatPKR(Math.max(0, pace.remaining))}</div>
          </div>
          <div className="rounded-xl bg-emerald-50 p-2.5">
            <div className="text-xs text-gray-500">Safe per day</div>
            <div className="font-bold text-[#007D51]">{formatPKR(Math.max(0, pace.dailyAllowance))}</div>
          </div>
          <div className="rounded-xl bg-gray-50 p-2.5">
            <div className="text-xs text-gray-500">Days left</div>
            <div className="font-bold text-[#130B59]">{pace.cycle.remainingDays}</div>
          </div>
        </div>
        <p className="mt-3 text-center text-xs text-gray-500">
          Cycle: {pace.cycle.start.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} –{' '}
          {new Date(pace.cycle.endExclusive.getTime() - 86_400_000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · Day {pace.cycle.elapsedDays} of {pace.cycle.totalDays}
        </p>
      </Card>

      <Card>
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-[#222222]">Recent Activity</h2>
          <button type="button" onClick={onOpenActivity} className="text-sm font-semibold text-[#007D51]">View all</button>
        </div>
        {recent.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-500">No transactions yet. Tap the + button to add your first expense.</p>
        ) : (
          <div className="mt-2 divide-y divide-gray-50">
            {recent.map((tx) => (
              <TxRow key={tx.id} tx={tx} />
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
