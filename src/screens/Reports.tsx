import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import {
  currentMonth,
  monthCategoryTotals,
  monthDailyTotals,
  monthHeatmap,
  monthLabel,
  monthSummary,
  shiftMonth,
  topExpenses,
} from '../lib/features'
import { formatDateLabel, formatPKR } from '../lib/format'
import { Card, inputCls } from '../components/ui'
import { DonutChart, Heatmap, TrendChart } from '../components/charts'
import { TxRow } from '../components/TxRow'

export function ReportsScreen() {
  const { data } = useStore()
  const [ym, setYm] = useState(currentMonth())
  const prevYm = shiftMonth(ym, -1)

  const summary = useMemo(() => monthSummary(data, ym), [data, ym])
  const prevSummary = useMemo(() => monthSummary(data, prevYm), [data, prevYm])
  const catTotals = useMemo(() => monthCategoryTotals(data, ym), [data, ym])
  const prevCatTotals = useMemo(() => monthCategoryTotals(data, prevYm), [data, prevYm])
  const daily = useMemo(() => monthDailyTotals(data, ym), [data, ym])
  const heat = useMemo(() => monthHeatmap(data, ym), [data, ym])
  const top = useMemo(() => topExpenses(data, ym), [data, ym])

  const segments = data.categories
    .map((c) => ({ label: c.name, value: catTotals[c.id] ?? 0, color: c.color }))
    .filter((s) => s.value > 0)
    .sort((a, b) => b.value - a.value)

  const heatRows = data.categories
    .map((c) => ({ label: c.name, color: c.color, cells: heat[c.id] ?? [0, 0, 0, 0], total: catTotals[c.id] ?? 0 }))
    .filter((r) => r.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, 6)

  const deltas = data.categories
    .map((c) => ({ name: c.name, now: catTotals[c.id] ?? 0, before: prevCatTotals[c.id] ?? 0 }))
    .filter((d) => d.now > 0 || d.before > 0)
    .sort((a, b) => Math.abs(b.now - b.before) - Math.abs(a.now - a.before))

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => setYm(shiftMonth(ym, -1))} className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 font-bold text-[#130B59]" aria-label="Previous month">‹</button>
        <input className={`${inputCls} flex-1 text-center font-bold`} type="month" value={ym} onChange={(e) => e.target.value && setYm(e.target.value)} aria-label="Select month" />
        <button type="button" onClick={() => setYm(shiftMonth(ym, 1))} className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 font-bold text-[#130B59]" aria-label="Next month">›</button>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <Card className="!p-3">
          <div className="text-xs text-gray-500">Income</div>
          <div className="font-extrabold text-[#007D51]">{formatPKR(summary.income)}</div>
          <Delta now={summary.income} before={prevSummary.income} goodWhenUp />
        </Card>
        <Card className="!p-3">
          <div className="text-xs text-gray-500">Expense</div>
          <div className="font-extrabold text-red-600">{formatPKR(summary.expense)}</div>
          <Delta now={summary.expense} before={prevSummary.expense} goodWhenUp={false} />
        </Card>
        <Card className="!p-3">
          <div className="text-xs text-gray-500">Saved</div>
          <div className="font-extrabold text-[#130B59]">{formatPKR(summary.savings)}</div>
          <Delta now={summary.savings} before={prevSummary.savings} goodWhenUp />
        </Card>
      </div>
      <p className="-mt-2 text-center text-xs text-gray-500">Compared with {monthLabel(prevYm)}</p>

      <Card>
        <h2 className="mb-3 font-bold text-[#222222]">Spending by Category</h2>
        {segments.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-500">No expenses in {monthLabel(ym)}.</p>
        ) : (
          <DonutChart segments={segments} centerLabel={formatPKR(summary.expense)} centerSub={`spent in ${monthLabel(ym)}`} />
        )}
      </Card>

      <Card>
        <h2 className="mb-2 font-bold text-[#222222]">Daily Spending Trend</h2>
        <TrendChart daily={daily} />
      </Card>

      <Card>
        <h2 className="mb-3 font-bold text-[#222222]">Category Heatmap (by week)</h2>
        {heatRows.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-500">No expenses in {monthLabel(ym)}.</p>
        ) : (
          <Heatmap rows={heatRows} />
        )}
      </Card>

      <Card>
        <h2 className="mb-2 font-bold text-[#222222]">This Month vs Last Month</h2>
        {deltas.length === 0 ? (
          <p className="py-4 text-center text-sm text-gray-500">Nothing to compare yet.</p>
        ) : (
          <div className="divide-y divide-gray-50">
            {deltas.map((d) => {
              const diff = d.now - d.before
              return (
                <div key={d.name} className="flex items-center gap-2 py-2.5 text-sm">
                  <span className="min-w-0 flex-1 truncate font-medium text-gray-700">{d.name}</span>
                  <span className="text-gray-500">{formatPKR(d.before)} → <span className="font-bold text-[#222222]">{formatPKR(d.now)}</span></span>
                  <span className={`w-24 text-right font-bold ${diff > 0 ? 'text-red-600' : diff < 0 ? 'text-[#007D51]' : 'text-gray-400'}`}>
                    {diff === 0 ? 'No change' : `${diff > 0 ? '+' : '−'}${formatPKR(Math.abs(diff))}`}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </Card>

      <Card>
        <h2 className="mb-1 font-bold text-[#222222]">Top 5 Expenses</h2>
        {top.length === 0 ? (
          <p className="py-4 text-center text-sm text-gray-500">No expenses in {monthLabel(ym)}.</p>
        ) : (
          <div className="divide-y divide-gray-50">
            {top.map((tx) => (
              <TxRow key={tx.id} tx={tx} />
            ))}
          </div>
        )}
        {top.length > 0 ? <p className="mt-1 text-xs text-gray-500">Largest single expense: {formatDateLabel(top[0].date)}</p> : null}
      </Card>
    </div>
  )
}

function Delta({ now, before, goodWhenUp }: { now: number; before: number; goodWhenUp: boolean }) {
  const diff = now - before
  if (diff === 0) return <div className="text-[11px] text-gray-400">same as last month</div>
  const good = goodWhenUp ? diff > 0 : diff < 0
  return (
    <div className={`text-[11px] font-semibold ${good ? 'text-[#007D51]' : 'text-red-600'}`}>
      {diff > 0 ? '▲' : '▼'} {formatPKR(Math.abs(diff))}
    </div>
  )
}
