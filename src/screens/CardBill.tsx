import { useState } from 'react'
import { useStore } from '../lib/store'
import { buildReserveAdd, buildReserveRelease, cardBillStatus } from '../lib/cardBill'
import { formatDateLabel, formatPKR, parseRupees, paisaToInput, todayISO } from '../lib/format'
import { Card, Field, GhostButton, HeroCard, Modal, PrimaryButton, ProgressBar, inputCls } from '../components/ui'
import { Icon } from '../components/icons'

/**
 * Card Bill Money — keep money aside for the credit card bill.
 * One active bill; reserved money sits safely until the bill is paid.
 */
export function CardBillScreen() {
  const { data, update } = useStore()
  const status = cardBillStatus(data)
  const [setupOpen, setSetupOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [confirmPaid, setConfirmPaid] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [releaseWalletId, setReleaseWalletId] = useState(data.wallets[0]?.id ?? '')
  const [msg, setMsg] = useState('')

  async function markPaid() {
    const releases = buildReserveRelease(data, { walletId: releaseWalletId, date: todayISO() })
    await update({ ...data, cardBill: undefined, transactions: [...data.transactions, ...releases] })
    setConfirmPaid(false)
    setMsg('Bill marked paid. The kept money is back in your wallet — now pay the bill as a normal expense.')
  }

  async function cancelBill() {
    const releases = buildReserveRelease(data, { walletId: releaseWalletId, date: todayISO() })
    await update({ ...data, cardBill: undefined, transactions: [...data.transactions, ...releases] })
    setConfirmCancel(false)
    setMsg('Card bill removed. The kept money is back in your wallet.')
  }

  return (
    <div className="space-y-4">
      {!status ? (
        <>
          <Card className="!p-4">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#130B59] text-white">
                <Icon name="card" size={21} />
              </span>
              <div className="min-w-0">
                <div className="text-[15px] font-extrabold text-[#222222]">Card Bill Money</div>
                <p className="mt-0.5 text-[13px] leading-relaxed text-gray-500">
                  Keep money aside for your credit card bill before it arrives — so the bill never surprises you.
                </p>
              </div>
            </div>
          </Card>
          <PrimaryButton onClick={() => setSetupOpen(true)}>Set Up Card Bill</PrimaryButton>
        </>
      ) : (
        <>
          <HeroCard>
            <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/75">Card bill coming</div>
            <div className="mt-1 text-3xl font-extrabold text-white">{formatPKR(status.amount)}</div>
            <div className="mt-1 text-[13px] font-semibold text-white/85">
              Due {formatDateLabel(status.dueDate)}
              {status.daysLeft > 0 ? ` · ${status.daysLeft} day${status.daysLeft === 1 ? '' : 's'} left` : status.daysLeft === 0 ? ' · due today' : ` · ${-status.daysLeft} day${status.daysLeft === -1 ? '' : 's'} late`}
            </div>
            <div className="mt-4 rounded-[16px] bg-white/12 px-4 py-3.5 backdrop-blur-sm">
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate text-sm font-bold text-white/85">Money kept aside</span>
                <span className="shrink-0 text-[17px] font-extrabold text-white">{formatPKR(status.reserved)}</span>
              </div>
              <div className="mt-2.5">
                <ProgressBar pct={status.pct} color="#ffffff" />
              </div>
              <div className="mt-2 text-xs font-semibold text-white/75">
                {status.reserved >= status.amount
                  ? 'Full bill money is ready. Well done!'
                  : `${formatPKR(status.amount - status.reserved)} more to keep aside (${status.pct}%)`}
              </div>
            </div>
          </HeroCard>

          <PrimaryButton onClick={() => setAddOpen(true)}>Keep Money Aside</PrimaryButton>
          <div className="grid grid-cols-2 gap-2.5">
            <GhostButton onClick={() => setSetupOpen(true)}>Change Bill</GhostButton>
            <GhostButton onClick={() => setConfirmPaid(true)}>Mark Bill Paid</GhostButton>
          </div>
          <GhostButton danger onClick={() => setConfirmCancel(true)}>Cancel This Bill</GhostButton>
        </>
      )}

      {msg ? <div className="rounded-2xl bg-[#e2f4ec] px-3.5 py-2.5 text-sm font-semibold text-[#14532d]">{msg}</div> : null}

      {setupOpen ? <SetupForm onClose={() => setSetupOpen(false)} /> : null}
      {addOpen ? <AddMoneyForm onClose={() => setAddOpen(false)} /> : null}

      {confirmPaid ? (
        <Modal title="Mark Bill Paid?" onClose={() => setConfirmPaid(false)}>
          <div className="space-y-3.5">
            <p className="text-sm text-gray-700">The kept money ({formatPKR(status?.reserved ?? 0)}) will go back to your wallet. Then pay the bill as a normal expense.</p>
            <Field label="Money back to wallet">
              <select className={inputCls} value={releaseWalletId} onChange={(e) => setReleaseWalletId(e.target.value)}>
                {data.wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </Field>
            <PrimaryButton onClick={() => void markPaid()}>Yes, Bill Is Paid</PrimaryButton>
            <GhostButton onClick={() => setConfirmPaid(false)}>Not Yet</GhostButton>
          </div>
        </Modal>
      ) : null}

      {confirmCancel ? (
        <Modal title="Cancel This Bill?" onClose={() => setConfirmCancel(false)}>
          <div className="space-y-3.5">
            <p className="text-sm text-gray-700">The kept money ({formatPKR(status?.reserved ?? 0)}) will go back to your wallet.</p>
            <Field label="Money back to wallet">
              <select className={inputCls} value={releaseWalletId} onChange={(e) => setReleaseWalletId(e.target.value)}>
                {data.wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </Field>
            <PrimaryButton onClick={() => void cancelBill()}>Yes, Cancel</PrimaryButton>
            <GhostButton onClick={() => setConfirmCancel(false)}>Keep It</GhostButton>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}

function SetupForm({ onClose }: { onClose: () => void }) {
  const { data, update } = useStore()
  const [amount, setAmount] = useState(data.cardBill ? paisaToInput(data.cardBill.amount) : '')
  const [dueDate, setDueDate] = useState(data.cardBill?.dueDate ?? todayISO())
  const [error, setError] = useState('')

  async function save() {
    const amountPaisa = parseRupees(amount)
    if (Number.isNaN(amountPaisa) || amountPaisa <= 0) return setError('Please enter the expected bill amount.')
    if (!dueDate) return setError('Please pick the due date.')
    await update({ ...data, cardBill: { amount: amountPaisa, dueDate } })
    onClose()
  }

  return (
    <Modal title="Card Bill" onClose={onClose}>
      <div className="space-y-3.5">
        <Field label="Expected bill amount (Rs)">
          <input className={inputCls} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 45000" />
        </Field>
        <Field label="Due date">
          <input className={inputCls} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </Field>
        {error ? <p className="text-sm font-semibold text-red-600">{error}</p> : null}
        <PrimaryButton onClick={() => void save()}>Save</PrimaryButton>
      </div>
    </Modal>
  )
}

function AddMoneyForm({ onClose }: { onClose: () => void }) {
  const { data, update } = useStore()
  const [amount, setAmount] = useState('')
  const [walletId, setWalletId] = useState(data.wallets[0]?.id ?? '')
  const [error, setError] = useState('')

  async function save() {
    const amountPaisa = parseRupees(amount)
    if (Number.isNaN(amountPaisa) || amountPaisa <= 0) return setError('Please enter an amount.')
    if (!walletId) return setError('Please pick a wallet.')
    const tx = buildReserveAdd({ amount: amountPaisa, walletId, date: todayISO() })
    await update({ ...data, transactions: [...data.transactions, tx] })
    onClose()
  }

  return (
    <Modal title="Keep Money Aside" onClose={onClose}>
      <div className="space-y-3.5">
        <div className="flex flex-wrap gap-2">
          {[500, 1000, 2000, 5000].map((rs) => (
            <button key={rs} type="button" onClick={() => setAmount(String(rs))} className="min-h-[44px] rounded-full bg-[#eef3f0] px-4 text-sm font-bold text-[#130B59] transition active:scale-95">
              Rs {rs.toLocaleString('en-PK')}
            </button>
          ))}
        </div>
        <Field label="Amount (Rs)">
          <input className={inputCls} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 10000" />
        </Field>
        <Field label="From wallet">
          <select className={inputCls} value={walletId} onChange={(e) => setWalletId(e.target.value)}>
            {data.wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </Field>
        {error ? <p className="text-sm font-semibold text-red-600">{error}</p> : null}
        <PrimaryButton onClick={() => void save()}>Keep Aside</PrimaryButton>
      </div>
    </Modal>
  )
}
