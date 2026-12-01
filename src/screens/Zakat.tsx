import { useMemo, useState } from 'react'
import type { Transaction } from '../lib/types'
import { useStore } from '../lib/store'
import { khataTotals } from '../lib/features'
import { walletBalance } from '../lib/pace'
import { calculateZakat, TOLA_GRAMS } from '../lib/zakat'
import { ZAKAT_CATEGORY_ID, uid } from '../lib/defaults'
import { formatPKR, paisaToInput, parseRupees, todayISO } from '../lib/format'
import { Card, Field, GhostButton, HeroCard, HeroPill, IconTile, Modal, PrimaryButton, SectionHeader, inputCls } from '../components/ui'
import { Icon } from '../components/icons'

type WeightUnit = 'tola' | 'gram'

function toGrams(value: string, unit: WeightUnit): number {
  const n = Number(value.replace(/,/g, ''))
  if (!Number.isFinite(n) || n <= 0) return 0
  return unit === 'tola' ? n * TOLA_GRAMS : n
}

function rs(value: string): number {
  const n = parseRupees(value)
  return Number.isNaN(n) || n < 0 ? 0 : n
}

export function ZakatScreen() {
  const { data, update } = useStore()

  const autoCash = useMemo(
    () => data.wallets.filter((w) => w.kind === 'cash').reduce((s, w) => s + walletBalance(data, w.id), 0),
    [data],
  )
  const autoBank = useMemo(
    () => data.wallets.filter((w) => w.kind === 'bank').reduce((s, w) => s + walletBalance(data, w.id), 0),
    [data],
  )
  const autoOther = useMemo(
    () => data.wallets.filter((w) => w.kind !== 'cash' && w.kind !== 'bank').reduce((s, w) => s + walletBalance(data, w.id), 0),
    [data],
  )
  const khata = useMemo(() => khataTotals(data), [data])

  const [cash, setCash] = useState(paisaToInput(autoCash))
  const [bank, setBank] = useState(paisaToInput(autoBank))
  const [otherWallets, setOtherWallets] = useState(paisaToInput(autoOther))
  const [goldWeight, setGoldWeight] = useState('')
  const [goldUnit, setGoldUnit] = useState<WeightUnit>('tola')
  const [goldRate, setGoldRate] = useState('')
  const [silverWeight, setSilverWeight] = useState('')
  const [silverUnit, setSilverUnit] = useState<WeightUnit>('tola')
  const [silverRate, setSilverRate] = useState('')
  const [goods, setGoods] = useState('')
  const [receivable, setReceivable] = useState(paisaToInput(khata.receivable))
  const [debts, setDebts] = useState(paisaToInput(khata.payable))
  const [showRecord, setShowRecord] = useState(false)
  const [recordWalletId, setRecordWalletId] = useState(data.wallets[0]?.id ?? '')
  const [recordDate, setRecordDate] = useState(todayISO())
  const [message, setMessage] = useState('')

  const result = useMemo(
    () =>
      calculateZakat({
        cash: rs(cash) + rs(otherWallets),
        bank: rs(bank),
        goldGrams: toGrams(goldWeight, goldUnit),
        goldRatePerTola: rs(goldRate),
        silverGrams: toGrams(silverWeight, silverUnit),
        silverRatePerTola: rs(silverRate),
        businessGoods: rs(goods),
        receivable: rs(receivable),
        debts: rs(debts),
      }),
    [cash, otherWallets, bank, goldWeight, goldUnit, goldRate, silverWeight, silverUnit, silverRate, goods, receivable, debts],
  )

  async function recordPaid() {
    if (result.zakatDue <= 0 || !recordWalletId) return
    const tx: Transaction = {
      id: uid(),
      type: 'expense',
      amount: result.zakatDue,
      categoryId: ZAKAT_CATEGORY_ID,
      walletId: recordWalletId,
      date: recordDate,
      note: 'Zakat paid',
      tags: ['zakat'],
      createdAt: Date.now(),
    }
    await update({ ...data, transactions: [...data.transactions, tx] })
    setShowRecord(false)
    setMessage(`Zakat of ${formatPKR(result.zakatDue)} recorded as an expense. May Allah accept it.`)
  }

  const unitToggle = (unit: WeightUnit, setUnit: (u: WeightUnit) => void) => (
    <div className="grid grid-cols-2 rounded-full bg-[#eef3f0] p-1">
      {(['tola', 'gram'] as const).map((u) => (
        <button
          key={u}
          type="button"
          onClick={() => setUnit(u)}
          className={`rounded-full py-2.5 text-xs font-extrabold capitalize transition ${unit === u ? 'bg-[#130B59] text-white shadow' : 'text-gray-500'}`}
        >
          {u}
        </button>
      ))}
    </div>
  )

  return (
    <div className="space-y-4">
      {message ? <div className="rounded-2xl bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-800">{message}</div> : null}

      <HeroCard>
        <div className="flex items-center gap-3.5">
          <IconTile icon="heart" color="#ffffff" pastel size={52} iconSize={24} />
          <div className="min-w-0 flex-1">
            <div className="text-[17px] font-extrabold tracking-tight">How Much Zakat</div>
            <div className="text-sm text-white/75">2.5% of your wealth, if it reaches nisab.</div>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <HeroPill label="Total wealth" value={formatPKR(result.zakatable)} icon="cash" />
          <HeroPill label="Zakat due" value={formatPKR(result.zakatDue)} icon="heart" />
        </div>
      </HeroCard>

      <Card>
        <SectionHeader title="Your Money" />
        <p className="mt-1 px-0.5 text-xs text-gray-400">Filled from your wallets — change any amount if needed.</p>
        <div className="mt-3.5 space-y-3.5">
          <Field label="Cash in hand (Rs)">
            <input className={inputCls} value={cash} onChange={(e) => setCash(e.target.value)} inputMode="decimal" placeholder="0" />
          </Field>
          <Field label="Bank balance (Rs)">
            <input className={inputCls} value={bank} onChange={(e) => setBank(e.target.value)} inputMode="decimal" placeholder="0" />
          </Field>
          <Field label="Mobile wallets & other (Rs)">
            <input className={inputCls} value={otherWallets} onChange={(e) => setOtherWallets(e.target.value)} inputMode="decimal" placeholder="0" />
          </Field>
          <Field label="Business goods / stock value (Rs)">
            <input className={inputCls} value={goods} onChange={(e) => setGoods(e.target.value)} inputMode="decimal" placeholder="0" />
          </Field>
        </div>
      </Card>

      <Card>
        <SectionHeader title="Gold & Silver" />
        <p className="mt-1 px-0.5 text-xs text-gray-400">Write today's rate per tola yourself — the app does not fetch rates.</p>
        <div className="mt-3.5 space-y-4">
          <div>
            <div className="mb-1.5 text-sm font-semibold text-gray-700">Gold you own</div>
            <div className="grid grid-cols-2 gap-3">
              <input className={inputCls} value={goldWeight} onChange={(e) => setGoldWeight(e.target.value)} inputMode="decimal" placeholder="Weight" aria-label="Gold weight" />
              {unitToggle(goldUnit, setGoldUnit)}
            </div>
            <div className="mt-2.5">
              <Field label="Gold rate per tola (Rs)">
                <input className={inputCls} value={goldRate} onChange={(e) => setGoldRate(e.target.value)} inputMode="decimal" placeholder="e.g. 450000" />
              </Field>
            </div>
            {result.goldValue > 0 ? <div className="mt-1.5 text-xs font-semibold text-gray-500">Gold value: {formatPKR(result.goldValue)}</div> : null}
          </div>
          <div>
            <div className="mb-1.5 text-sm font-semibold text-gray-700">Silver you own</div>
            <div className="grid grid-cols-2 gap-3">
              <input className={inputCls} value={silverWeight} onChange={(e) => setSilverWeight(e.target.value)} inputMode="decimal" placeholder="Weight" aria-label="Silver weight" />
              {unitToggle(silverUnit, setSilverUnit)}
            </div>
            <div className="mt-2.5">
              <Field label="Silver rate per tola (Rs)">
                <input className={inputCls} value={silverRate} onChange={(e) => setSilverRate(e.target.value)} inputMode="decimal" placeholder="e.g. 5500" />
              </Field>
            </div>
            {result.silverValue > 0 ? <div className="mt-1.5 text-xs font-semibold text-gray-500">Silver value: {formatPKR(result.silverValue)}</div> : null}
          </div>
        </div>
      </Card>

      <Card>
        <SectionHeader title="Money Given / Taken" />
        <p className="mt-1 px-0.5 text-xs text-gray-400">Filled from your money list — change any amount if needed.</p>
        <div className="mt-3.5 space-y-3.5">
          <Field label="Money people owe you (Rs)">
            <input className={inputCls} value={receivable} onChange={(e) => setReceivable(e.target.value)} inputMode="decimal" placeholder="0" />
          </Field>
          <Field label="Money you owe / debts (Rs)">
            <input className={inputCls} value={debts} onChange={(e) => setDebts(e.target.value)} inputMode="decimal" placeholder="0" />
          </Field>
        </div>
      </Card>

      <Card>
        <SectionHeader title="Result" />
        <div className="mt-3.5 space-y-2 text-sm">
          <div className="flex justify-between gap-3"><span className="min-w-0 text-gray-500">Total wealth</span><span className="shrink-0 font-bold text-[#222222]">{formatPKR(result.totalAssets)}</span></div>
          <div className="flex justify-between gap-3"><span className="min-w-0 text-gray-500">Minus debts</span><span className="shrink-0 font-bold text-[#222222]">− {formatPKR(rs(debts))}</span></div>
          <div className="flex justify-between gap-3 border-t border-[#e6ece9] pt-2"><span className="min-w-0 font-bold text-[#222222]">Wealth for zakat</span><span className="shrink-0 font-extrabold text-[#130B59]">{formatPKR(result.zakatable)}</span></div>
          <div className="flex justify-between gap-3">
            <span className="min-w-0 text-gray-500">Gold nisab (7.5 tola)</span>
            <span className="shrink-0 font-bold text-[#222222]">{result.goldNisabValue !== null ? formatPKR(result.goldNisabValue) : 'Enter gold rate'}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="min-w-0 text-gray-500">Silver nisab (52.5 tola)</span>
            <span className="shrink-0 font-bold text-[#222222]">{result.silverNisabValue !== null ? formatPKR(result.silverNisabValue) : 'Enter silver rate'}</span>
          </div>
        </div>

        <div className={`mt-4 rounded-[18px] px-4 py-4 text-center ${result.aboveNisab ? 'bg-[#e2f4ec]' : 'bg-[#f5f8f6]'}`}>
          {result.nisabUsed === null ? (
            <>
              <div className="font-extrabold text-[#222222]">Enter a gold or silver rate above</div>
              <p className="mt-1 text-sm text-gray-600">Nisab is worked out from the rate, so we need it to check if zakat is due.</p>
            </>
          ) : result.aboveNisab ? (
            <>
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#007D51]">Zakat due (2.5%)</div>
              <div className="mt-1 text-[34px] font-extrabold leading-none text-[#007D51]">{formatPKR(result.zakatDue)}</div>
              <p className="mt-1.5 text-sm text-[#14532d]">
                Your wealth is above the {result.nisabUsedKind} nisab of {formatPKR(result.nisabUsed)}.
              </p>
            </>
          ) : (
            <>
              <div className="font-extrabold text-[#222222]">Below nisab — no zakat due</div>
              <p className="mt-1 text-sm text-gray-600">
                Your wealth ({formatPKR(result.zakatable)}) is less than the {result.nisabUsedKind} nisab of {formatPKR(result.nisabUsed)}.
              </p>
            </>
          )}
        </div>

        <p className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-gray-400">
          <Icon name="info" size={14} className="mt-0.5 shrink-0" />
          This is a simple calculator to help you. For your exact zakat, please confirm with a scholar you trust.
        </p>

        {result.aboveNisab && result.zakatDue > 0 ? (
          <div className="mt-3.5">
            <PrimaryButton onClick={() => setShowRecord(true)}>Record Zakat Paid</PrimaryButton>
          </div>
        ) : null}
      </Card>

      {showRecord ? (
        <Modal title="Record Zakat Paid" onClose={() => setShowRecord(false)}>
          <div className="space-y-4">
            <p className="text-sm text-gray-700">
              This records <span className="font-bold">{formatPKR(result.zakatDue)}</span> as an expense in your History, under the Zakat category.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Paid from wallet">
                <select className={inputCls} value={recordWalletId} onChange={(e) => setRecordWalletId(e.target.value)}>
                  {data.wallets.map((w) => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Paid on">
                <input className={inputCls} type="date" value={recordDate} onChange={(e) => setRecordDate(e.target.value)} />
              </Field>
            </div>
            <PrimaryButton onClick={() => void recordPaid()}>Record as Paid</PrimaryButton>
            <GhostButton onClick={() => setShowRecord(false)}>Cancel</GhostButton>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
