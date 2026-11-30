import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { computePace, spentByCategory } from '../lib/pace'
import { formatPKR, paisaToInput, parseRupees } from '../lib/format'
import { Card, Field, PrimaryButton, ProgressBar, inputCls } from '../components/ui'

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

  async function save() {
    setError('')
    setMessage('')
    const overallPaisa = parseRupees(overall)
    if (Number.isNaN(overallPaisa) || overallPaisa <= 0) return setError('Overall monthly budget must be greater than zero.')
    const budgets: Record<string, number> = {}
    for (const c of data.categories) {
      const raw = (limits[c.id] ?? '').trim()
      if (!raw) continue
      const parsed = parseRupees(raw)
      if (Number.isNaN(parsed) || parsed < 0) return setError(`Invalid limit for ${c.name}.`)
      if (parsed > 0) budgets[c.id] = parsed
    }
    await update({ ...data, monthlyBudget: overallPaisa, budgets })
    setMessage('Budgets saved.')
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-extrabold text-[#130B59]">Budgets</h1>
      <Card>
        <Field label="Overall monthly budget (Rs)">
          <input className={inputCls} value={overall} onChange={(e) => setOverall(e.target.value)} inputMode="decimal" />
        </Field>
        <p className="mt-2 text-xs text-gray-500">Salary-based plan. Spent this cycle: {formatPKR(pace.spent)} of {formatPKR(pace.budget)} ({Math.round(pace.spentPct)}%).</p>
        <div className="mt-2"><ProgressBar pct={pace.spentPct} /></div>
      </Card>

      <Card>
        <h2 className="font-bold text-[#222222]">Category Limits (per cycle)</h2>
        <p className="mt-1 text-xs text-gray-500">Leave blank for no limit. Amber at 80%, red at 100% or more.</p>
        <div className="mt-3 space-y-4">
          {data.categories.map((c) => {
            const limit = data.budgets[c.id] ?? 0
            const spent = byCategory[c.id] ?? 0
            const pct = limit > 0 ? (spent / limit) * 100 : 0
            return (
              <div key={c.id}>
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 font-semibold text-[#222222]">
                    <span className="inline-block h-3 w-3 rounded-full" style={{ backgroundColor: c.color }} />
                    {c.name}
                  </span>
                  <span className={`text-sm font-bold ${pct >= 100 ? 'text-red-600' : pct >= 80 ? 'text-amber-600' : 'text-gray-600'}`}>
                    {limit > 0 ? `${Math.round(pct)}%` : 'No limit'}
                  </span>
                </div>
                <div className="mt-1 text-xs text-gray-500">Spent {formatPKR(spent)}{limit > 0 ? ` of ${formatPKR(limit)}` : ''}</div>
                {limit > 0 ? <div className="mt-1.5"><ProgressBar pct={pct} /></div> : null}
                <input
                  className={`${inputCls} mt-2`}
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

      {error ? <div className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</div> : null}
      {message ? <div className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">{message}</div> : null}
      <PrimaryButton onClick={() => void save()}>Save Budgets</PrimaryButton>
    </div>
  )
}
