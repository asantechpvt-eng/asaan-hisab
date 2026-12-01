import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { calendarDays, currentMonth, expensesOnDay, leastSpendingDay, monthLabel, shiftMonth, starCountInMonth, starDaysInMonth, type DayBucket } from '../lib/features'
import { formatDateLabel, formatPKR } from '../lib/format'
import { Card, EmptyState, SectionHeader, inputCls } from '../components/ui'
import { Icon } from '../components/icons'
import { TxRow } from '../components/TxRow'

const BUCKET_BG: Record<DayBucket, string> = {
  none: '#f5f8f6',
  light: '#cdeeda',
  medium: '#7fd3ae',
  heavy: '#007D51',
}
const BUCKET_FG: Record<DayBucket, string> = {
  none: '#9ca3af',
  light: '#14532d',
  medium: '#14532d',
  heavy: '#ffffff',
}

export function CalendarScreen() {
  const { data } = useStore()
  const [ym, setYm] = useState(currentMonth())
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const days = useMemo(() => calendarDays(data, ym), [data, ym])
  const dayExpenses = useMemo(() => (selectedDay ? expensesOnDay(data, selectedDay) : []), [data, selectedDay])
  const monthTotal = days.reduce((s, d) => s + d.total, 0)
  const starMap = useMemo(() => new Map(starDaysInMonth(data, ym).map((s) => [s.date, s.star])), [data, ym])
  const stars = useMemo(() => starCountInMonth(data, ym), [data, ym])
  const least = useMemo(() => leastSpendingDay(data, ym), [data, ym])

  // Monday-first grid: blanks before day 1.
  const [y, m] = ym.split('-').map(Number)
  const firstDow = new Date(y, m - 1, 1).getDay() // 0 Sun
  const blanks = firstDow === 0 ? 6 : firstDow - 1
  const todayKey = new Date()
  const todayISO = `${todayKey.getFullYear()}-${`${todayKey.getMonth() + 1}`.padStart(2, '0')}-${`${todayKey.getDate()}`.padStart(2, '0')}`

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => { setYm(shiftMonth(ym, -1)); setSelectedDay(null) }} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#e6ece9] bg-white text-[#130B59] card-shadow transition active:scale-95" aria-label="Previous month">
          <Icon name="back" size={18} strokeWidth={2.2} />
        </button>
        <input className={`${inputCls} flex-1 text-center font-extrabold`} type="month" value={ym} onChange={(e) => { if (e.target.value) { setYm(e.target.value); setSelectedDay(null) } }} aria-label="Select month" />
        <button type="button" onClick={() => { setYm(shiftMonth(ym, 1)); setSelectedDay(null) }} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#e6ece9] bg-white text-[#130B59] card-shadow transition active:scale-95" aria-label="Next month">
          <Icon name="chevronRight" size={18} strokeWidth={2.2} />
        </button>
      </div>

      <Card>
        <div className="flex items-baseline justify-between gap-3">
          <div className="min-w-0 truncate text-[15px] font-extrabold text-[#222222]">{monthLabel(ym)}</div>
          <div className="shrink-0 text-sm font-bold text-[#007D51]">Total spent: {formatPKR(monthTotal)}</div>
        </div>
        <div className="mt-3 grid grid-cols-7 gap-1.5 text-center text-[10px] font-extrabold uppercase text-gray-400">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <span key={d}>{d}</span>)}
        </div>
        <div className="mt-1.5 grid grid-cols-7 gap-1.5">
          {Array.from({ length: blanks }, (_, i) => <span key={`b-${i}`} />)}
          {days.map((d) => (
            <button
              key={d.date}
              type="button"
              onClick={() => setSelectedDay(d.date === selectedDay ? null : d.date)}
              className={`flex min-h-[52px] min-w-0 flex-col items-center justify-center rounded-xl px-0.5 py-1 transition active:scale-95 ${selectedDay === d.date ? 'ring-2 ring-[#130B59] ring-offset-1' : ''} ${d.date === todayISO ? 'outline outline-1 outline-[#130B59]/40' : ''}`}
              style={{ backgroundColor: BUCKET_BG[d.bucket], color: BUCKET_FG[d.bucket] }}
            >
              <span className="flex items-center gap-0.5 text-[13px] font-extrabold leading-none">
                {d.day}
                {starMap.get(d.date) ? <Icon name="spark" size={10} strokeWidth={2.6} className="text-[#d97706]" /> : null}
              </span>
              {d.total > 0 ? <span className="mt-1 w-full truncate text-center text-[9px] font-bold leading-none">{formatPKR(d.total).replace('Rs ', '')}</span> : null}
            </button>
          ))}
        </div>
        <div className="mt-3.5 flex items-center justify-center gap-3 text-[11px] font-bold text-gray-500">
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded" style={{ backgroundColor: BUCKET_BG.light }} /> Light day</span>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded" style={{ backgroundColor: BUCKET_BG.medium }} /> Normal</span>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded" style={{ backgroundColor: BUCKET_BG.heavy }} /> Heavy day</span>
        </div>
        <p className="mt-2 text-center text-xs text-gray-400">Tap a day to see its expenses.</p>
        <div className="mt-3 flex items-center justify-center gap-2 rounded-2xl bg-[#fff4e5] px-3.5 py-2.5 text-sm font-semibold text-[#7c4a03]">
          <Icon name="spark" size={16} strokeWidth={2.2} className="shrink-0" />
          <span className="min-w-0 text-center">
            {stars} star day{stars === 1 ? '' : 's'} this month
            {least ? ` · least spending: ${formatDateLabel(least.date)} (${formatPKR(least.spent)})` : ''}
          </span>
        </div>
        <p className="mt-2 text-center text-[11px] text-gray-400">A day earns a star when spending stays within the daily limit (your monthly budget divided by the days in the month).</p>
      </Card>

      {selectedDay ? (
        <div>
          <SectionHeader title={formatDateLabel(selectedDay)} />
          <Card className="mt-3 !p-2">
            {dayExpenses.length === 0 ? (
              <EmptyState icon="check" title="No expenses" body="Nothing was spent on this day." />
            ) : (
              <div className="divide-y divide-[#f0f4f1] px-3">
                {dayExpenses.map((tx) => (
                  <TxRow key={tx.id} tx={tx} />
                ))}
              </div>
            )}
          </Card>
          {dayExpenses.length > 0 ? (
            <p className="mt-2 px-1 text-sm font-bold text-[#222222]">Total: {formatPKR(dayExpenses.reduce((s, t) => s + t.amount, 0))}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
