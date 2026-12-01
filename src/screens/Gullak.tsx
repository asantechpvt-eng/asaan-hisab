import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { buildGullakDeposit, buildGullakOpen, gullakStatus, GULLAK_GOAL_ID } from '../lib/gullak'
import { goalEntries } from '../lib/features'
import { formatDateLabel, formatPKR, parseRupees, todayISO } from '../lib/format'
import { Card, EmptyState, Field, GhostButton, HeroCard, HeroPill, IconTile, Modal, PrimaryButton, inputCls } from '../components/ui'

/**
 * My Gullak — put small money in any day; it opens at cycle end.
 * Early open is allowed after a clear confirm (documented choice).
 */
export function GullakScreen() {
  const { data, update } = useStore()
  const [amount, setAmount] = useState('')
  const [walletId, setWalletId] = useState(data.wallets[0]?.id ?? '')
  const [error, setError] = useState('')
  const [confirmEarly, setConfirmEarly] = useState(false)
  const [openForm, setOpenForm] = useState(false)
  const [openWalletId, setOpenWalletId] = useState(data.wallets[0]?.id ?? '')
  const [openGoalId, setOpenGoalId] = useState('')

  const status = useMemo(() => gullakStatus(data), [data])
  const entries = useMemo(() => goalEntries(data, GULLAK_GOAL_ID).slice(0, 10), [data])

  async function putIn() {
    const value = parseRupees(amount) ?? 0
    if (value <= 0) return setError('Enter an amount, like 100.')
    if (!walletId) return setError('Pick a wallet.')
    const tx = buildGullakDeposit({ amount: value, walletId, date: todayISO() })
    await update({ ...data, transactions: [...data.transactions, tx] })
    setAmount('')
    setError('')
  }

  async function openGullak() {
    const txs = buildGullakOpen(data, { walletId: openWalletId, date: todayISO(), toGoalId: openGoalId || undefined })
    if (txs.length === 0) return
    await update({ ...data, transactions: [...data.transactions, ...txs] })
    setOpenForm(false)
    setConfirmEarly(false)
  }

  return (
    <div className="space-y-4">
      <HeroCard>
        <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">My Gullak</div>
        <div className="mt-1.5 text-[30px] font-extrabold leading-none tracking-tight">{formatPKR(status.balance)}</div>
        <div className="mt-1.5 text-xs font-medium text-white/75">
          {status.locked ? `Opens after ${formatDateLabel(status.cycleEnd)}` : 'You can open it now'}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <HeroPill label="Put in this month" value={formatPKR(status.putThisCycle)} icon="piggy" />
          <HeroPill label="Days to open" value={status.locked ? `${status.daysLeft}` : '0'} icon="calendar" />
        </div>
      </HeroCard>

      <Card>
        <div className="text-[15px] font-extrabold text-[#222222]">Put money in</div>
        <div className="mt-3.5 space-y-3.5">
          <div className="grid grid-cols-4 gap-2">
            {[50, 100, 200, 500].map((rs) => (
              <button
                key={rs}
                type="button"
                onClick={() => setAmount(String(rs))}
                className={`min-h-[44px] rounded-full text-sm font-extrabold transition ${amount === String(rs) ? 'bg-[#007D51] text-white' : 'bg-[#eef3f0] text-gray-600'}`}
              >
                Rs {rs}
              </button>
            ))}
          </div>
          <Field label="Amount (Rs)">
            <input className={inputCls} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="100" />
          </Field>
          <Field label="From wallet">
            <select className={inputCls} value={walletId} onChange={(e) => setWalletId(e.target.value)}>
              {data.wallets.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </Field>
          {error ? <p className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</p> : null}
          <PrimaryButton onClick={() => void putIn()}>Put in Gullak</PrimaryButton>
        </div>
      </Card>

      {status.balance > 0 ? (
        <Card>
          <div className="text-[15px] font-extrabold text-[#222222]">Open Gullak</div>
          <p className="mt-1 text-[13px] leading-relaxed text-gray-500">
            {status.locked
              ? `Your Gullak opens at month end (after ${formatDateLabel(status.cycleEnd)}). You can open it early if you really need the money.`
              : 'The month is over — open your Gullak and move the money where you want.'}
          </p>
          <div className="mt-3.5">
            {status.locked ? (
              <GhostButton onClick={() => setConfirmEarly(true)}>Open Early</GhostButton>
            ) : (
              <PrimaryButton onClick={() => setOpenForm(true)}>Open Gullak</PrimaryButton>
            )}
          </div>
        </Card>
      ) : null}

      <Card>
        <div className="text-[15px] font-extrabold text-[#222222]">Recent</div>
        {entries.length === 0 ? (
          <div className="mt-2">
            <EmptyState icon="piggy" title="Gullak is empty" body="Put a little money in today. At month end you will be surprised." />
          </div>
        ) : (
          <div className="mt-3 space-y-2">
            {entries.map((t) => (
              <div key={t.id} className="flex items-center gap-3 rounded-2xl bg-[#f8faf9] px-3.5 py-2.5">
                <IconTile icon="piggy" color={t.goalDirection === 'out' ? '#130B59' : '#007D51'} pastel size={36} iconSize={18} className="rounded-[11px]" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-[#222222]">{t.note}</div>
                  <div className="text-xs text-gray-400">{formatDateLabel(t.date)}</div>
                </div>
                <span className={`shrink-0 text-sm font-extrabold ${t.goalDirection === 'out' ? 'text-[#130B59]' : 'text-[#007D51]'}`}>
                  {t.goalDirection === 'out' ? '−' : '+'} {formatPKR(t.amount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>

      {confirmEarly ? (
        <Modal title="Open Gullak early?" onClose={() => setConfirmEarly(false)}>
          <p className="text-sm leading-relaxed text-gray-600">
            Gullak opens at month end. Open now? The full {formatPKR(status.balance)} will come out.
          </p>
          <div className="mt-5 space-y-2.5">
            <PrimaryButton onClick={() => { setConfirmEarly(false); setOpenForm(true) }}>Yes, Open Now</PrimaryButton>
            <GhostButton onClick={() => setConfirmEarly(false)}>Keep It Locked</GhostButton>
          </div>
        </Modal>
      ) : null}

      {openForm ? (
        <Modal title="Open Gullak" onClose={() => setOpenForm(false)}>
          <div className="space-y-3.5">
            <p className="text-sm text-gray-600">Move {formatPKR(status.balance)} to:</p>
            <Field label="Wallet">
              <select className={inputCls} value={openWalletId} onChange={(e) => setOpenWalletId(e.target.value)}>
                {data.wallets.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            </Field>
            {data.goals.length > 0 ? (
              <Field label="Or put it in a savings goal">
                <select className={inputCls} value={openGoalId} onChange={(e) => setOpenGoalId(e.target.value)}>
                  <option value="">Keep in wallet</option>
                  {data.goals.map((g) => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
                </select>
              </Field>
            ) : null}
            <PrimaryButton onClick={() => void openGullak()}>Open Gullak</PrimaryButton>
            <GhostButton onClick={() => setOpenForm(false)}>Cancel</GhostButton>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
