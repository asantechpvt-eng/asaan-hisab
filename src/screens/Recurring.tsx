import { useState } from 'react'
import type { RecurringRule } from '../lib/types'
import { useStore } from '../lib/store'
import { uid } from '../lib/defaults'
import { formatDateLabel, formatPKR, parseRupees, paisaToInput } from '../lib/format'
import { currentMonth } from '../lib/features'
import { nextRecurringDate } from '../lib/recurring'
import { Card, EmptyState, Field, IconTile, Modal, Pill, PrimaryButton, inputCls } from '../components/ui'
import { Icon } from '../components/icons'

/**
 * Monthly Fixed Expenses — rent, internet and other fixed costs are
 * written automatically every month when the app opens.
 */
export function RecurringScreen() {
  const { data, update } = useStore()
  const [editing, setEditing] = useState<RecurringRule | null>(null)
  const [adding, setAdding] = useState(false)
  const rules = data.recurringRules ?? []

  async function toggleActive(rule: RecurringRule) {
    await update({ ...data, recurringRules: rules.map((r) => (r.id === rule.id ? { ...r, active: !r.active } : r)) })
  }

  async function deleteRule(rule: RecurringRule) {
    await update({ ...data, recurringRules: rules.filter((r) => r.id !== rule.id) })
  }

  return (
    <div className="space-y-4">
      <Card className="!p-4">
        <div className="flex items-start gap-3">
          <IconTile icon="calendar" color="#007D51" size={44} iconSize={21} />
          <div className="min-w-0">
            <div className="text-[15px] font-extrabold text-[#222222]">Monthly Fixed Expenses</div>
            <p className="mt-0.5 text-[13px] leading-relaxed text-gray-500">
              Rent, internet and other fixed costs — the app writes them by itself every month when you open it. No need to remember.
            </p>
          </div>
        </div>
      </Card>

      {rules.length === 0 ? (
        <Card><EmptyState icon="calendar" title="No fixed expenses yet" body="Add your rent or internet bill once — the app will write it every month by itself." /></Card>
      ) : (
        <div className="space-y-3">
          {rules.map((rule) => {
            const cat = data.categories.find((c) => c.id === rule.categoryId)
            const wallet = data.wallets.find((w) => w.id === rule.walletId)
            const next = nextRecurringDate(rule)
            return (
              <Card key={rule.id} className="!p-4">
                <div className="flex items-center gap-3.5">
                  <IconTile icon="calendar" color={cat?.color ?? '#007D51'} pastel size={44} iconSize={20} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-extrabold text-[#222222]">{rule.name}</div>
                    <div className="truncate text-xs text-gray-400">
                      {cat?.name ?? 'Expense'} · {wallet?.name ?? ''} · every month on day {rule.dayOfMonth}
                    </div>
                    <div className="mt-0.5 text-xs font-semibold text-gray-500">
                      {rule.active && next ? `Next: ${formatDateLabel(next)}` : 'Paused'}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-extrabold text-[#130B59]">{formatPKR(rule.amount)}</div>
                    <Pill tone={rule.active ? 'green' : 'neutral'}>{rule.active ? 'On' : 'Paused'}</Pill>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <button type="button" onClick={() => setEditing(rule)} className="min-h-[44px] rounded-full border border-[#e6ece9] bg-white px-2 text-[13px] font-bold text-[#222222] transition active:scale-[0.98]">Edit</button>
                  <button type="button" onClick={() => void toggleActive(rule)} className="min-h-[44px] rounded-full border border-[#e6ece9] bg-white px-2 text-[13px] font-bold text-[#222222] transition active:scale-[0.98]">{rule.active ? 'Pause' : 'Resume'}</button>
                  <button type="button" onClick={() => void deleteRule(rule)} className="min-h-[44px] rounded-full border border-red-200 bg-red-50 px-2 text-[13px] font-bold text-red-700 transition active:scale-[0.98]">Delete</button>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      <PrimaryButton onClick={() => setAdding(true)}>Add Fixed Expense</PrimaryButton>
      <p className="px-1 text-center text-[11px] text-gray-400">
        Entries are made when you open the app. If you delete an automatic entry, it will not come back for that month.
      </p>

      {adding || editing ? (
        <RuleForm
          rule={editing}
          onClose={() => { setAdding(false); setEditing(null) }}
        />
      ) : null}
    </div>
  )
}

function RuleForm({ rule, onClose }: { rule: RecurringRule | null; onClose: () => void }) {
  const { data, update } = useStore()
  const [name, setName] = useState(rule?.name ?? '')
  const [amount, setAmount] = useState(rule ? paisaToInput(rule.amount) : '')
  const [categoryId, setCategoryId] = useState(rule?.categoryId ?? data.categories[0]?.id ?? '')
  const [walletId, setWalletId] = useState(rule?.walletId ?? data.wallets[0]?.id ?? '')
  const [day, setDay] = useState(rule?.dayOfMonth ?? 1)
  const [startMonth, setStartMonth] = useState(rule?.startMonth ?? currentMonth())
  const [error, setError] = useState('')

  async function save() {
    const amountPaisa = parseRupees(amount)
    if (!name.trim()) return setError('Please write a name, like "House Rent".')
    if (Number.isNaN(amountPaisa) || amountPaisa <= 0) return setError('Please enter a valid amount.')
    if (!categoryId) return setError('Please pick a category.')
    if (!walletId) return setError('Please pick a wallet.')
    const daySafe = Math.min(28, Math.max(1, day))
    if (rule) {
      await update({
        ...data,
        recurringRules: (data.recurringRules ?? []).map((r) =>
          r.id === rule.id ? { ...r, name: name.trim(), amount: amountPaisa, categoryId, walletId, dayOfMonth: daySafe, startMonth } : r,
        ),
      })
    } else {
      const newRule: RecurringRule = {
        id: uid(),
        name: name.trim(),
        amount: amountPaisa,
        categoryId,
        walletId,
        dayOfMonth: daySafe,
        startMonth,
        active: true,
        generatedMonths: [],
        createdAt: Date.now(),
      }
      await update({ ...data, recurringRules: [...(data.recurringRules ?? []), newRule] })
    }
    onClose()
  }

  return (
    <Modal title={rule ? 'Edit Fixed Expense' : 'Add Fixed Expense'} onClose={onClose}>
      <div className="space-y-3.5">
        <Field label="Name">
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. House Rent" />
        </Field>
        <Field label="Amount (Rs)">
          <input className={inputCls} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 25000" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category">
            <select className={inputCls} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {data.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Wallet">
            <select className={inputCls} value={walletId} onChange={(e) => setWalletId(e.target.value)}>
              {data.wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Day of month (1–28)">
            <input className={inputCls} type="number" min={1} max={28} value={day} onChange={(e) => setDay(Number(e.target.value) || 1)} />
          </Field>
          <Field label="Start month">
            <input className={inputCls} type="month" value={startMonth} onChange={(e) => setStartMonth(e.target.value || currentMonth())} />
          </Field>
        </div>
        {error ? <p className="text-sm font-semibold text-red-600">{error}</p> : null}
        <PrimaryButton onClick={() => void save()}>Save</PrimaryButton>
        <p className="text-center text-[11px] text-gray-400">The expense will be written by itself every month on this day.</p>
        <span className="hidden"><Icon name="check" size={1} /></span>
      </div>
    </Modal>
  )
}
