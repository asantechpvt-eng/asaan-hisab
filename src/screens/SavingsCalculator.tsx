import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { savingsCalc, type SaveEvery } from '../lib/savingsCalc'
import { formatPKR, parseRupees } from '../lib/format'
import { uid } from '../lib/defaults'
import { Card, EmptyState, Field, HeroCard, PrimaryButton, inputCls } from '../components/ui'

const EVERY_OPTIONS: { id: SaveEvery; label: string }[] = [
  { id: 'day', label: 'Every day' },
  { id: 'week', label: 'Every week' },
  { id: 'month', label: 'Every month' },
]

export function SavingsCalculatorScreen({ onOpenGoals }: { onOpenGoals: () => void }) {
  const { data, update } = useStore()
  const [amount, setAmount] = useState('100')
  const [every, setEvery] = useState<SaveEvery>('day')
  const [goalMade, setGoalMade] = useState(false)

  const amountPaisa = parseRupees(amount)
  const valid = !Number.isNaN(amountPaisa) && amountPaisa > 0
  const result = useMemo(() => (valid ? savingsCalc(amountPaisa, every) : null), [valid, amountPaisa, every])
  const everyWord = every === 'day' ? 'a day' : every === 'week' ? 'a week' : 'a month'

  async function makeGoal() {
    if (!result) return
    await update({
      ...data,
      goals: [
        ...data.goals,
        {
          id: uid(),
          name: `Save ${formatPKR(amountPaisa)} ${everyWord}`,
          targetAmount: result.perYear,
          color: '#007D51',
          createdAt: Date.now(),
        },
      ],
    })
    setGoalMade(true)
  }

  return (
    <div className="space-y-4">
      <p className="px-0.5 text-sm text-gray-500">Small saving, big result. See what a little money becomes over time.</p>

      <Card>
        <Field label="I will save (Rs)">
          <input className={`${inputCls} py-3.5 text-center text-[26px] font-extrabold`} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0" autoFocus />
        </Field>
        <div className="mt-4 grid grid-cols-3 rounded-full bg-[#eef3f0] p-1.5">
          {EVERY_OPTIONS.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => setEvery(o.id)}
              className={`rounded-full py-3 text-[13px] font-extrabold transition ${every === o.id ? 'bg-[#007D51] text-white shadow' : 'text-gray-500'}`}
            >
              {o.label}
            </button>
          ))}
        </div>
      </Card>

      {result ? (
        <>
          <HeroCard>
            <div className="text-center text-sm font-semibold text-white/80">
              Save {formatPKR(amountPaisa)} {everyWord} and you will have
            </div>
            <div className="mt-2 text-center text-[34px] font-extrabold leading-none tracking-tight">{formatPKR(result.perYear)}</div>
            <div className="mt-1 text-center text-sm font-semibold text-white/80">in one year</div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="min-w-0 rounded-2xl bg-white/15 px-3.5 py-3 text-center backdrop-blur-sm">
                <div className="text-[11px] font-bold uppercase tracking-wide text-white/75">In one month</div>
                <div className="mt-0.5 truncate text-[17px] font-extrabold">{formatPKR(result.perMonth)}</div>
              </div>
              <div className="min-w-0 rounded-2xl bg-white/15 px-3.5 py-3 text-center backdrop-blur-sm">
                <div className="text-[11px] font-bold uppercase tracking-wide text-white/75">In 5 years</div>
                <div className="mt-0.5 truncate text-[17px] font-extrabold">{formatPKR(result.per5Years)}</div>
              </div>
            </div>
          </HeroCard>
          {goalMade ? (
            <div className="rounded-2xl bg-[#e2f4ec] px-3.5 py-3 text-center text-sm font-semibold text-[#14532d]">
              Goal made — {formatPKR(result.perYear)} in one year.{' '}
              <button type="button" onClick={onOpenGoals} className="font-extrabold text-[#007D51] underline">See it in Savings Goals</button>
            </div>
          ) : (
            <PrimaryButton onClick={() => void makeGoal()}>Make This a Goal</PrimaryButton>
          )}
        </>
      ) : (
        <Card>
          <EmptyState icon="piggy" title="Write an amount" body="Write how much you will save and the result will appear here." />
        </Card>
      )}
    </div>
  )
}
