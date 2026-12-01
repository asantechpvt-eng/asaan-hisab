import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { currentMonth, monthLabel, savingsLadder } from '../lib/features'
import { formatPKR, parseRupees, paisaToInput } from '../lib/format'
import { Card, EmptyState, Field, GhostButton, Pill, PrimaryButton, inputCls } from '../components/ui'

/**
 * Savings Ladder — save a little more every month. Target rises by
 * a fixed step; actual = net saved that month (income − expenses).
 */
export function LadderScreen() {
  const { data, update } = useStore()
  const ladder = data.savingsLadder
  const [editing, setEditing] = useState(false)
  const [startAmount, setStartAmount] = useState(ladder ? paisaToInput(ladder.startAmount) : '')
  const [stepAmount, setStepAmount] = useState(ladder ? paisaToInput(ladder.stepAmount) : '')
  const [error, setError] = useState('')

  const months = useMemo(() => savingsLadder(data), [data])
  const maxValue = useMemo(() => Math.max(1, ...months.map((m) => Math.max(m.target, m.actual))), [months])

  async function save() {
    const start = parseRupees(startAmount) ?? 0
    const step = parseRupees(stepAmount) ?? 0
    if (start <= 0) return setError('Enter the first month saving, like 5,000.')
    if (step < 0) return setError('The monthly increase cannot be negative.')
    await update({
      ...data,
      savingsLadder: { startAmount: start, stepAmount: step, startMonth: ladder?.startMonth ?? currentMonth() },
    })
    setError('')
    setEditing(false)
  }

  if (!ladder || editing) {
    return (
      <div className="space-y-4">
        <Card>
          <div className="text-[15px] font-extrabold text-[#222222]">Savings Ladder</div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-gray-600">
            Save a little more every month. Pick a first saving and a small monthly increase — the app shows your target rising, month by month, next to what you really saved.
          </p>
          <div className="mt-4 space-y-4">
            <Field label="First month saving (Rs)">
              <input className={inputCls} inputMode="decimal" value={startAmount} onChange={(e) => setStartAmount(e.target.value)} placeholder="5,000" />
            </Field>
            <Field label="Add this much every month (Rs)">
              <input className={inputCls} inputMode="decimal" value={stepAmount} onChange={(e) => setStepAmount(e.target.value)} placeholder="500" />
            </Field>
            {error ? <p className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</p> : null}
            <PrimaryButton onClick={() => void save()}>Start Ladder</PrimaryButton>
            {ladder ? <GhostButton onClick={() => setEditing(false)}>Cancel</GhostButton> : null}
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex items-center justify-between">
          <div className="text-[15px] font-extrabold text-[#222222]">Your Ladder</div>
          <button type="button" onClick={() => setEditing(true)} className="flex min-h-[44px] shrink-0 items-center px-1 text-sm font-bold text-[#007D51]">Change</button>
        </div>
        <p className="mt-1 text-xs text-gray-400">Green bar = you saved · grey mark = target</p>
        <div className="mt-4 flex items-end gap-2" style={{ height: 150 }}>
          {months.map((m) => (
            <div key={m.ym} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
              <div className="relative flex w-full items-end justify-center" style={{ height: 110 }}>
                <div
                  className={`w-full max-w-[26px] rounded-t-lg ${m.isCurrent ? 'bg-[#007D51]' : m.met ? 'bg-[#007D51]/70' : 'bg-gray-300'}`}
                  style={{ height: `${Math.max(4, (Math.max(0, m.actual) / maxValue) * 110)}px` }}
                />
                <div className="absolute w-full border-t-2 border-dashed border-[#130B59]/60" style={{ bottom: `${(m.target / maxValue) * 110}px` }} />
              </div>
              <div className={`text-[10px] font-bold ${m.isCurrent ? 'text-[#007D51]' : 'text-gray-400'}`}>{monthLabel(m.ym).slice(0, 3)}</div>
            </div>
          ))}
        </div>
      </Card>

      <div className="space-y-3">
        {months.map((m) => (
          <Card key={m.ym} className="!p-4">
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="truncate font-extrabold text-[#222222]">{monthLabel(m.ym)}{m.isCurrent ? ' · this month' : ''}</div>
                <div className="mt-0.5 truncate text-xs text-gray-400">Target {formatPKR(m.target)} · saved {formatPKR(m.actual)}</div>
              </div>
              {m.isCurrent ? (
                <Pill tone="amber" className="shrink-0">In progress</Pill>
              ) : m.met ? (
                <Pill tone="green" className="shrink-0">Done</Pill>
              ) : (
                <Pill tone="red" className="shrink-0">Missed</Pill>
              )}
            </div>
          </Card>
        ))}
      </div>

      {months.length === 0 ? (
        <Card>
          <EmptyState icon="trend" title="No months yet" body="Your monthly saving targets will show here." />
        </Card>
      ) : null}
    </div>
  )
}
