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
import { Card, EmptyState, MiniStat, SectionHeader, inputCls } from '../components/ui'
import { Icon } from '../components/icons'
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
    .map((c) => ({ name: c.name, color: c.color, now: catTotals[c.id] ?? 0, before: prevCatTotals[c.id] ?? 0 }))
    .filter((d) => d.now > 0 || d.before > 0)
    .sort((a, b) => Math.abs(b.now - b.before) - Math.abs(a.now - a.before))

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => setYm(shiftMonth(ym, -1))} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#e6ece9] bg-white text-[#130B59] card-shadow transition active:scale-95" aria-label="Previous month">
          <Icon name="back" size={18} strokeWidth={2.2} />
        </button>
        <input className={`${inputCls} flex-1 text-center font-extrabold`} type="month" value={ym} onChange={(e) => e.target.value && setYm(e.target.value)} aria-label="Select month" />
        <button type="button" onClick={() => setYm(shiftMonth(ym, 1))} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#e6ece9] bg-white text-[#130B59] card-shadow transition active:scale-95" aria-label="Next month">
          <Icon name="chevronRight" size={18} strokeWidth={2.2} />
        </button>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <MiniStat icon="arrowDown" label="Income" value={formatPKR(summary.income)} sub={deltaText(summary.income, prevSummary.income)} bg="#e2f4ec" fg="#007D51" />
        <MiniStat icon="arrowUp" label="Expense" value={formatPKR(summary.expense)} sub={deltaText(summary.expense, prevSummary.expense)} bg="#fde8ee" fg="#e11d48" />
        <MiniStat icon="piggy" label="Saved" value={formatPKR(summary.savings)} sub={deltaText(summary.savings, prevSummary.savings)} bg="#e3ebfd" fg="#2563eb" />
      </div>
      <p className="-mt-2 text-center text-xs text-gray-400">Compared with {monthLabel(prevYm)}</p>

      <Card>
        <SectionHeader title="Spending by Category" />
        {segments.length === 0 ? (
          <EmptyState icon="pie" title="No expenses" body={`No expenses in ${monthLabel(ym)}.`} />
        ) : (
          <div className="mt-3">
            <DonutChart segments={segments} centerLabel={formatPKR(summary.expense)} centerSub={`spent in ${monthLabel(ym)}`} />
          </div>
        )}
      </Card>

      <Card>
        <SectionHeader title="Daily Spending Trend" />
        <div className="mt-3">
          <TrendChart daily={daily} />
        </div>
      </Card>

      <Card>
        <SectionHeader title="Category Heatmap (by week)" />
        {heatRows.length === 0 ? (
          <EmptyState icon="grid" title="No expenses" body={`No expenses in ${monthLabel(ym)}.`} />
        ) : (
          <div className="mt-3">
            <Heatmap rows={heatRows} />
          </div>
        )}
      </Card>

      <Card>
        <SectionHeader title="This Month vs Last Month" />
        {deltas.length === 0 ? (
          <EmptyState icon="swap" title="Nothing to compare yet" />
        ) : (
          <div className="mt-2 divide-y divide-[#f0f4f1]">
            {deltas.map((d) => {
              const diff = d.now - d.before
              return (
                <div key={d.name} className="flex items-center gap-2.5 py-3 text-sm">
                  <span className="h-3 w-3 shrink-0 rounded-[4px]" style={{ backgroundColor: d.color }} />
                  <span className="min-w-0 flex-1 truncate font-semibold text-gray-700">{d.name}</span>
                  <span className="text-gray-400">{formatPKR(d.before)} → <span className="font-bold text-[#222222]">{formatPKR(d.now)}</span></span>
                  <span className={`w-[92px] shrink-0 text-right font-extrabold ${diff > 0 ? 'text-red-600' : diff < 0 ? 'text-[#007D51]' : 'text-gray-400'}`}>
                    {diff === 0 ? 'No change' : `${diff > 0 ? '+' : '−'}${formatPKR(Math.abs(diff))}`}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </Card>

      <div>
        <SectionHeader title="Top 5 Expenses" />
        <Card className="mt-3 !p-2">
          {top.length === 0 ? (
            <EmptyState icon="receipt" title="No expenses" body={`No expenses in ${monthLabel(ym)}.`} />
          ) : (
            <div className="divide-y divide-[#f0f4f1] px-3">
              {top.map((tx) => (
                <TxRow key={tx.id} tx={tx} />
              ))}
            </div>
          )}
        </Card>
        {top.length > 0 ? <p className="mt-2 px-1 text-xs text-gray-400">Largest single expense: {formatDateLabel(top[0].date)}</p> : null}
      </div>
    </div>
  )
}

function deltaText(now: number, before: number): string {
  const diff = now - before
  if (diff === 0) return 'same as last month'
  return `${diff > 0 ? '▲' : '▼'} ${formatPKR(Math.abs(diff))} vs last`
}
