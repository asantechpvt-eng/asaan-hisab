import { useMemo } from 'react'
import { useStore } from '../lib/store'
import { computePace, spentByCategory, totalBalance } from '../lib/pace'
import { formatPKR } from '../lib/format'
import { Card, PaceRing } from '../components/ui'
import { TxRow } from '../components/TxRow'

export function HomeScreen({ onOpenActivity }: { onOpenActivity: () => void }) {
  const { data } = useStore()
  const pace = useMemo(() => computePace(data), [data])
  const balance = useMemo(() => totalBalance(data), [data])
  const byCategory = useMemo(() => spentByCategory(data, pace.cycle), [data, pace.cycle])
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
