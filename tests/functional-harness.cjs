/**
 * Functional harness for Asaan Hisab lib logic (no browser needed).
 *
 * Run:
 *   npx tsc --ignoreConfig src/lib/types.ts src/lib/defaults.ts src/lib/format.ts src/lib/pace.ts \
 *     src/lib/features.ts src/lib/insights.ts src/lib/zakat.ts src/lib/voice.ts src/lib/crypto.ts \
 *     src/lib/report.ts src/lib/share.ts src/lib/ocr.ts src/lib/streak.ts src/lib/score.ts \
 *     src/lib/plan.ts src/lib/assistant.ts src/lib/drive.ts \
 *     --outDir /tmp/ah-test --module commonjs --target es2022 \
 *     --moduleResolution bundler --skipLibCheck
 *   node tests/functional-harness.cjs /tmp/ah-test
 */
const path = require('node:path')
const root = process.argv[2] || '/tmp/ah-test'
const lib = (name) => require(path.join(root, name))

const { migrateData, newAppData, defaultWallets, uid } = lib('defaults.js')
const { computePace, walletBalance, totalBalance } = lib('pace.js')
const {
  personBalance, khataTotals, normalizePhonePK, whatsappLink,
  committeeSchedule, committeeSummary, committeePot, buildCommitteePayment, buildCommitteeReceipt,
  nextBillDue, billsNeedingAttention,
} = lib('features.js')
const { calculateZakat, metalValue } = lib('zakat.js')
const { parseVoiceEntry, matchCategoryId, suggestCategoryId } = lib('voice.js')
const { generateMonthlyReport } = lib('report.js')
const { encryptData, decryptData, encryptDataWithDeviceKey, decryptDataWithDeviceKey, generateDeviceKeyRaw } = lib('crypto.js')
const { generateInsights } = lib('insights.js')
const F = lib('features.js')
const { buildMonthlyShareText, whatsappShareLink } = lib('share.js')
const { parseReceiptAmount } = lib('ocr.js')
const { computeStreak, noSpendStatus, weekStart } = lib('streak.js')
const { monthlyScore } = lib('score.js')
const plan = lib('plan.js')
const { parseQuestion, answerQuestion, todayExpensesSpeechText } = lib('assistant.js')
const drive = lib('drive.js')
const { createHash } = require('node:crypto')

function localISO(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

let passed = 0
let failed = 0
function check(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  PASS ${name}`) }
  else { failed++; console.log(`  FAIL ${name} ${extra}`) }
}
function eq(name, actual, expected) {
  check(name, actual === expected, `(got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)})`)
}

const TODAY = new Date(2026, 11, 15) // 15 Dec 2026

function baseData() {
  const d = newAppData({ profileName: 'Test', salary: 8000000, cycleDay: 1, wallets: defaultWallets() })
  d.wallets[0].startingBalance = 3000000 // Cash Rs 30,000
  d.wallets[1].startingBalance = 10000000 // Bank Rs 100,000
  return d
}
function tx(over) {
  return { id: uid(), type: 'expense', amount: 0, walletId: 'wallet-cash', date: '2026-12-05', note: '', tags: [], createdAt: Date.now(), ...over }
}

async function main() {
  console.log('== Migration v2 -> v3 ==')
  const v2 = {
    version: 2, profileName: 'Ahmed', salary: 8000000, cycleDay: 1, monthlyBudget: 8000000,
    wallets: defaultWallets(),
    categories: [{ id: 'cat-food', name: 'Food', color: '#e11d48', custom: false }, { id: 'my-cat', name: 'Committee', color: '#000', custom: true }],
    transactions: [tx({ amount: 50000 })],
    budgets: { 'cat-food': 1000000 },
    people: [{ id: 'p1', name: 'Ali', phone: '0300-1234567', createdAt: 1 }],
    bills: [{ id: 'b1', name: 'Electricity', amount: 500000, dueDay: 10, categoryId: 'cat-food', walletId: 'wallet-cash', reminderDays: 3, active: true, createdAt: Date.now(), payments: [] }],
    goals: [{ id: 'g1', name: 'Bike', targetAmount: 5000000, color: '#007D51', createdAt: 1 }],
  }
  const m = migrateData(v2)
  eq('version bumped to 3', m.version, 3)
  eq('committees default empty', m.committees.length, 0)
  eq('people preserved', m.people.length, 1)
  eq('bills preserved', m.bills.length, 1)
  eq('goals preserved', m.goals.length, 1)
  eq('transactions preserved', m.transactions.length, 1)
  eq('budgets preserved', m.budgets['cat-food'], 1000000)
  check('zakat category backfilled', m.categories.some((c) => c.id === 'cat-zakat'))
  check('no duplicate Committee category (user one kept)', m.categories.filter((c) => c.name.toLowerCase() === 'committee').length === 1)
  const m2 = migrateData(m)
  eq('migration idempotent (categories)', m2.categories.length, m.categories.length)
  const v1 = migrateData({ version: 1, salary: 5000000, wallets: defaultWallets(), categories: [], transactions: [] })
  eq('v1 -> committees empty', v1.committees.length, 0)
  check('v1 -> committee category added', v1.categories.some((c) => c.id === 'cat-committee'))

  console.log('== Encrypted blob round-trip ==')
  const withCommittee = baseData()
  withCommittee.committees.push({
    id: 'c1', name: 'Family BC', installment: 500000, members: ['Ali', 'Me', 'Sara'], userMemberIndex: 1,
    startMonth: '2026-11', walletId: 'wallet-cash', createdAt: 1, payments: [], receipts: [],
  })
  const raw = generateDeviceKeyRaw()
  const rec = await encryptDataWithDeviceKey(withCommittee, raw)
  const back = migrateData(await decryptDataWithDeviceKey(rec, raw))
  eq('device-key round-trip keeps committee', back.committees.length, 1)
  eq('device-key round-trip keeps members', back.committees[0].members.join(','), 'Ali,Me,Sara')
  const recPin = await encryptData(withCommittee, '1234')
  const backPin = migrateData(await decryptData(recPin, '1234'))
  eq('PIN round-trip keeps committee', backPin.committees.length, 1)

  console.log('== Salary pace + run-out projection ==')
  const paceDay = new Date(2026, 11, 11) // 11 Dec: elapsed 11, total 31, remaining 21
  const fast = baseData()
  fast.transactions.push(tx({ amount: 4000000, date: '2026-12-05' })) // Rs 40,000 of Rs 80,000 in 11 days
  const pFast = computePace(fast, paceDay)
  eq('fast: daily allowance', pFast.dailyAllowance, Math.floor(4000000 / 21))
  check('fast: willRunOutEarly', pFast.willRunOutEarly === true, `runOutDate=${pFast.runOutDate}`)
  eq('fast: days early = 10', pFast.runOutDaysEarly, 10)
  eq('fast: status', pFast.status, 'Spending Too Fast')
  const slow = baseData()
  slow.transactions.push(tx({ amount: 1000000, date: '2026-12-05' }))
  const pSlow = computePace(slow, paceDay)
  check('on-track: no warning', pSlow.willRunOutEarly === false && pSlow.runOutDate === null)
  eq('on-track: status', pSlow.status, 'On Track')
  const over = baseData()
  over.transactions.push(tx({ amount: 9000000, date: '2026-12-05' }))
  const pOver = computePace(over, paceDay)
  eq('over: status', pOver.status, 'Over Budget')
  check('over: willRunOutEarly', pOver.willRunOutEarly === true)
  const zero = baseData()
  zero.salary = 0; zero.monthlyBudget = 0
  zero.transactions.push(tx({ amount: 100000, date: '2026-12-05' }))
  const pZero = computePace(zero, paceDay)
  check('salary 0: no NaN allowance', Number.isFinite(pZero.dailyAllowance))
  check('salary 0: no warning', pZero.willRunOutEarly === false)
  eq('salary 0: spentPct 0', pZero.spentPct, 0)

  console.log('== Khata / Udhaar ==')
  const k = baseData() // cash starts 3,000,000
  k.people.push({ id: 'p1', name: 'Ali', phone: '0300-1234567', createdAt: 1 })
  k.people.push({ id: 'p2', name: 'Sara', createdAt: 2 })
  k.transactions.push(tx({ type: 'khata', amount: 500000, khataPersonId: 'p1', khataDirection: 'gave' }))
  eq('gave: Ali owes me 500000', personBalance(k, 'p1'), 500000)
  eq('gave: cash wallet drops', walletBalance(k, 'wallet-cash'), 2500000)
  k.transactions.push(tx({ type: 'khata', amount: 200000, khataPersonId: 'p1', khataDirection: 'received' }))
  eq('partial return: Ali owes 300000', personBalance(k, 'p1'), 300000)
  k.transactions.push(tx({ type: 'khata', amount: 300000, khataPersonId: 'p1', khataDirection: 'received', note: 'Settle up' }))
  eq('settled: Ali balance 0', personBalance(k, 'p1'), 0)
  eq('settled: cash back to start', walletBalance(k, 'wallet-cash'), 3000000)
  k.transactions.push(tx({ type: 'khata', amount: 100000, khataPersonId: 'p2', khataDirection: 'received' })) // Sara gave me money -> I owe her
  const totals = khataTotals(k)
  eq('totals receivable', totals.receivable, 0)
  eq('totals payable', totals.payable, 100000)
  eq('khata does not count as expense (pace spent 0)', computePace(k, TODAY).spent, 0)

  console.log('== WhatsApp reminder ==')
  eq('normalize 03xx', normalizePhonePK('0300-1234567'), '923001234567')
  eq('normalize +92', normalizePhonePK('+92 300 1234567'), '923001234567')
  eq('normalize bare 3xx', normalizePhonePK('3001234567'), '923001234567')
  const link = whatsappLink('0300-1234567', 'Assalam-o-Alaikum Ali, Rs 5,000 pending.')
  check('wa.me link format', link.startsWith('https://wa.me/923001234567?text='))
  check('wa.me text encoded (no raw spaces)', !link.includes(' '))

  console.log('== Committee (BC) ==')
  const cData = baseData() // cash 3,000,000
  const committee = {
    id: 'bc1', name: 'Family Committee', installment: 500000,
    members: ['Ali', 'Me', 'Sara', 'Bilal'], userMemberIndex: 1,
    startMonth: '2026-11', walletId: 'wallet-cash', createdAt: 1, payments: [], receipts: [],
  }
  cData.committees.push(committee)
  eq('pot = installment x members', committeePot(committee), 2000000)
  let sched = committeeSchedule(committee, TODAY)
  eq('schedule months', sched.map((s) => s.month).join(','), '2026-11,2026-12,2027-01,2027-02')
  eq('turn order respected', sched.map((s) => s.memberName).join(','), 'Ali,Me,Sara,Bilal')
  eq('Nov status unpaid (past)', sched[0].status, 'unpaid')
  eq('Dec status your-turn (current, user)', sched[1].status, 'your-turn')
  eq('Jan status upcoming', sched[2].status, 'upcoming')
  let sum = committeeSummary(committee, TODAY)
  eq('this month status your-turn', sum.thisMonthStatus, 'your-turn')
  eq('months remaining 3', sum.monthsRemaining, 3)
  // Pay Nov installment
  const pay1 = buildCommitteePayment(committee, '2026-11', 'wallet-cash', '2026-11-10')
  cData.transactions.push(pay1.tx); committee.payments.push(pay1.payment)
  eq('pay Nov: wallet drops by installment', walletBalance(cData, 'wallet-cash'), 2500000)
  eq('pay Nov: tx is expense in Committee category', pay1.tx.type === 'expense' && pay1.tx.categoryId === 'cat-committee', true)
  // Pay Dec installment (user turn month still needs installment paid too)
  const pay2 = buildCommitteePayment(committee, '2026-12', 'wallet-cash', '2026-12-05')
  cData.transactions.push(pay2.tx); committee.payments.push(pay2.payment)
  // Receive pot in Dec
  const rec1 = buildCommitteeReceipt(committee, '2026-12', 'wallet-cash', '2026-12-15')
  cData.transactions.push(rec1.tx); committee.receipts.push(rec1.receipt)
  eq('receive: tx is income of full pot', rec1.tx.type === 'income' && rec1.tx.amount === 2000000, true)
  eq('wallet after pay,pay,receive', walletBalance(cData, 'wallet-cash'), 3000000 - 500000 - 500000 + 2000000)
  sched = committeeSchedule(committee, TODAY)
  eq('Nov now paid', sched[0].status, 'paid')
  eq('Dec now received', sched[1].status, 'received')
  sum = committeeSummary(committee, TODAY)
  eq('totalPaid', sum.totalPaid, 1000000)
  eq('totalReceived', sum.totalReceived, 2000000)
  eq('monthsDone 2', sum.monthsDone, 2)
  eq('this month status received', sum.thisMonthStatus, 'received')
  eq('user turn month', sum.userTurnMonth, '2026-12')
  // Pace counts committee expense once (Dec installment in cycle), receipt as income
  const cp = computePace(cData, TODAY)
  eq('pace spent counts Dec installment once', cp.spent, 500000)
  eq('pace income counts pot once', cp.income, 2000000)
  // Delete committee: transactions stay intact
  const txCountBefore = cData.transactions.length
  const balBefore = totalBalance(cData)
  cData.committees = cData.committees.filter((c) => c.id !== 'bc1')
  eq('delete committee: transactions intact', cData.transactions.length, txCountBefore)
  eq('delete committee: balances unchanged', totalBalance(cData), balBefore)
  // Insight fires for pending installment
  const cData2 = baseData()
  cData2.committees.push({ ...committee, id: 'bc2', userMemberIndex: 3, payments: [], receipts: [] })
  const ins = generateInsights(cData2, TODAY)
  check('committee due insight present', ins.some((i) => i.id.startsWith('committee-due')), JSON.stringify(ins.map((i) => i.id)))

  console.log('== Bills ==')
  const bData = baseData()
  const bill = {
    id: 'b1', name: 'Electricity', amount: 500000, dueDay: 10, categoryId: 'cat-utilities',
    walletId: 'wallet-cash', reminderDays: 3, active: true, createdAt: new Date(2026, 10, 20).getTime(), payments: [],
  }
  bData.bills.push(bill)
  let due = nextBillDue(bill, TODAY) // 15 Dec, due 10 Dec unpaid
  eq('bill overdue dueDate', due.dueDate, '2026-12-10')
  eq('bill overdue status', due.status, 'overdue')
  eq('bill daysLeft -5', due.daysLeft, -5)
  eq('needs attention count', billsNeedingAttention(bData, TODAY).length, 1)
  // Mark paid (same shape as PayBillForm)
  const btx = tx({ type: 'expense', amount: 500000, categoryId: 'cat-utilities', date: '2026-12-15', note: 'Bill paid: Electricity', tags: ['bill'], billId: 'b1' })
  bData.transactions.push(btx)
  bill.payments.push({ id: uid(), dueDate: '2026-12-10', paidDate: '2026-12-15', amount: 500000, txId: btx.id })
  due = nextBillDue(bill, TODAY)
  eq('after pay: next due Jan 10', due.dueDate, '2027-01-10')
  eq('after pay: upcoming', due.status, 'upcoming')
  eq('after pay: attention cleared', billsNeedingAttention(bData, TODAY).length, 0)
  eq('after pay: wallet dropped', walletBalance(bData, 'wallet-cash'), 2500000)
  const bill2 = { ...bill, id: 'b2', name: 'Internet', dueDay: 18, payments: [] }
  eq('due-soon status', nextBillDue(bill2, TODAY).status, 'due-soon')

  console.log('== Voice parse ==')
  const vp1 = parseVoiceEntry('500 khana')
  eq('"500 khana" amount', vp1.amount, 50000)
  eq('"500 khana" category', vp1.categoryId, 'cat-food')
  const vp2 = parseVoiceEntry('petrol 2000')
  eq('"petrol 2000" amount', vp2.amount, 200000)
  eq('"petrol 2000" category', vp2.categoryId, 'cat-fuel')
  const vp3 = parseVoiceEntry('bijli ka bill 3500')
  eq('"bijli ka bill 3500" amount', vp3.amount, 350000)
  eq('"bijli ka bill 3500" category', vp3.categoryId, 'cat-utilities')
  const vp4 = parseVoiceEntry('2 hazaar grocery')
  eq('"2 hazaar grocery" amount', vp4.amount, 200000)
  eq('"2 hazaar grocery" category', vp4.categoryId, 'cat-grocery')
  const vp5 = parseVoiceEntry('5 sau chai')
  eq('"5 sau chai" amount', vp5.amount, 50000)
  eq('"5 sau chai" category', vp5.categoryId, 'cat-food')
  const vp6 = parseVoiceEntry('committee 5000')
  eq('"committee 5000" category', vp6.categoryId, 'cat-committee')
  const vp7 = parseVoiceEntry('hello')
  eq('"hello" no amount', vp7.amount, null)
  const vp8 = parseVoiceEntry('dawa 850')
  eq('"dawa 850" category', vp8.categoryId, 'cat-health')
  eq('"dawa 850" amount', vp8.amount, 85000)

  console.log('== Zakat ==')
  const GOLD_RATE = 45000000 // Rs 450,000 per tola in paisa
  const SILVER_RATE = 550000 // Rs 5,500 per tola in paisa
  eq('silver nisab value = 52.5 tola', metalValue(612.36, SILVER_RATE), 28875000)
  eq('gold nisab value = 7.5 tola', metalValue(87.48, GOLD_RATE), 337500000)
  const zA = calculateZakat({ cash: 1000000, bank: 0, goldGrams: 0, goldRatePerTola: GOLD_RATE, silverGrams: 0, silverRatePerTola: SILVER_RATE, businessGoods: 0, receivable: 0, debts: 0 })
  eq('below nisab: due 0', zA.zakatDue, 0)
  eq('below nisab: aboveNisab false', zA.aboveNisab, false)
  eq('nisab used is silver (lower)', zA.nisabUsedKind, 'silver')
  const zB = calculateZakat({ cash: 50000000, bank: 0, goldGrams: 0, goldRatePerTola: GOLD_RATE, silverGrams: 0, silverRatePerTola: SILVER_RATE, businessGoods: 0, receivable: 0, debts: 0 })
  eq('above nisab: zakatable', zB.zakatable, 50000000)
  eq('above nisab: 2.5% exact', zB.zakatDue, 1250000)
  const zC = calculateZakat({ cash: 0, bank: 0, goldGrams: 10 * 11.664, goldRatePerTola: GOLD_RATE, silverGrams: 0, silverRatePerTola: SILVER_RATE, businessGoods: 0, receivable: 0, debts: 0 })
  eq('10 tola gold value', zC.goldValue, 450000000)
  eq('gold case zakat', zC.zakatDue, 11250000)
  const zD = calculateZakat({ cash: 50000000, bank: 0, goldGrams: 0, goldRatePerTola: GOLD_RATE, silverGrams: 0, silverRatePerTola: SILVER_RATE, businessGoods: 0, receivable: 0, debts: 45000000 })
  eq('debts reduce below nisab', zD.zakatDue, 0)
  eq('debts: zakatable 5,000,000', zD.zakatable, 5000000)
  const zE = calculateZakat({ cash: 999999999, bank: 0, goldGrams: 0, goldRatePerTola: 0, silverGrams: 0, silverRatePerTola: 0, businessGoods: 0, receivable: 0, debts: 0 })
  eq('no rates: nisab unknown', zE.nisabUsed, null)
  eq('no rates: due 0', zE.zakatDue, 0)
  // Auto-fill sums the way the screen computes them
  const zData = baseData() // cash 3,000,000, bank 10,000,000, easypaisa 0, jazzcash 0
  zData.wallets[2].startingBalance = 700000 // Easypaisa
  zData.people.push({ id: 'p1', name: 'Ali', createdAt: 1 })
  zData.transactions.push(tx({ type: 'khata', amount: 400000, khataPersonId: 'p1', khataDirection: 'gave' }))
  const autoCash = zData.wallets.filter((w) => w.kind === 'cash').reduce((s, w) => s + walletBalance(zData, w.id), 0)
  const autoBank = zData.wallets.filter((w) => w.kind === 'bank').reduce((s, w) => s + walletBalance(zData, w.id), 0)
  const autoOther = zData.wallets.filter((w) => w.kind !== 'cash' && w.kind !== 'bank').reduce((s, w) => s + walletBalance(zData, w.id), 0)
  eq('auto cash (after khata gave)', autoCash, 2600000)
  eq('auto bank', autoBank, 10000000)
  eq('auto other wallets', autoOther, 700000)
  const kt = khataTotals(zData)
  eq('auto receivable from khata', kt.receivable, 400000)
  const zF = calculateZakat({ cash: autoCash + autoOther, bank: autoBank, goldGrams: 0, goldRatePerTola: GOLD_RATE, silverGrams: 0, silverRatePerTola: SILVER_RATE, businessGoods: 0, receivable: kt.receivable, debts: kt.payable })
  eq('auto-filled zakatable', zF.zakatable, 2600000 + 700000 + 10000000 + 400000)
  eq('auto-filled below nisab', zF.zakatDue, 0)

  console.log('== Run-out date (exact) ==')
  eq('run-out date is 22 Dec 2026', pFast.runOutDate && pFast.runOutDate.toISOString().slice(0, 10), '2026-12-22')
  const insFast = generateInsights(fast, paceDay)
  check('forecast tip shows run-out date', insFast.some((i) => i.id === 'forecast' && i.body.includes('22 Dec')), JSON.stringify(insFast.map((i) => i.body)))
  const insSlow = generateInsights(slow, paceDay)
  check('on-track forecast has no run-out warning', !insSlow.some((i) => i.body.includes('will finish on')))

  console.log('== Daily guidance line ==')
  eq('daily line amount == daily allowance', pFast.dailyAllowance, 190476) // floor(4,000,000 / 21)
  eq('daily allowance recomputed matches', computePace(fast, paceDay).dailyAllowance, pFast.dailyAllowance)

  console.log('== Monthly report ==')
  const rData = baseData()
  // November 2026: income 8,000,000; Food 1,000,000; Fuel 500,000
  rData.transactions.push(tx({ type: 'income', amount: 8000000, date: '2026-11-01', categoryId: 'cat-other' }))
  rData.transactions.push(tx({ amount: 1000000, date: '2026-11-05', categoryId: 'cat-food', note: 'Monthly khana' }))
  rData.transactions.push(tx({ amount: 500000, date: '2026-11-06', categoryId: 'cat-fuel', note: 'Petrol' }))
  // December 2026: income 8,000,000; Food 1,500,000 (two entries, biggest 900,000); Grocery 300,000
  rData.transactions.push(tx({ type: 'income', amount: 8000000, date: '2026-12-01', categoryId: 'cat-other' }))
  rData.transactions.push(tx({ amount: 600000, date: '2026-12-03', categoryId: 'cat-food', note: 'Biryani night' }))
  rData.transactions.push(tx({ amount: 900000, date: '2026-12-10', categoryId: 'cat-food', note: 'Family dinner' }))
  rData.transactions.push(tx({ amount: 300000, date: '2026-12-08', categoryId: 'cat-grocery', note: 'Rashan' }))
  const rep = generateMonthlyReport(rData, '2026-12')
  eq('report income', rep.income, 8000000)
  eq('report expense', rep.expense, 1800000)
  eq('report saved', rep.saved, 6200000)
  eq('report top category', rep.topCategory.name, 'Food')
  eq('report top category amount', rep.topCategory.amount, 1500000)
  eq('report top category pct', rep.topCategory.pct, 83)
  eq('report biggest expense', rep.biggestExpense.label, 'Family dinner')
  eq('report biggest amount', rep.biggestExpense.amount, 900000)
  eq('report expense change', rep.expenseChange, 300000)
  eq('report expense change pct', rep.expenseChangePct, 20)
  check('report line mentions top category', rep.lines.some((l) => l.includes('Most money went on Food')))
  check('report tip present', rep.tip.startsWith('Tip:'))
  const repEmpty = generateMonthlyReport(rData, '2026-09')
  eq('empty month hasData false', repEmpty.hasData, false)
  eq('empty month lines empty', repEmpty.lines.length, 0)

  console.log('== Auto category ==')
  eq('match khana', matchCategoryId('khana khaya'), 'cat-food')
  eq('match bijli', matchCategoryId('bijli ka bill'), 'cat-utilities')
  eq('match petrol', matchCategoryId('petrol dalwaya'), 'cat-fuel')
  eq('match kiraya', matchCategoryId('ghar ka kiraya'), 'cat-rent')
  const validIds = rData.categories.map((c) => c.id)
  eq('keyword fallback via suggest', suggestCategoryId('petrol', [], validIds), 'cat-fuel')
  eq('unknown note -> null', suggestCategoryId('xyzabc', [], validIds), null)
  // History reuse: past expense note "Biryani night" was Food; new note "biryani" -> Food via history
  eq('history reuse (biryani)', suggestCategoryId('biryani', rData.transactions, validIds), 'cat-food')
  // History beats keyword: past "Rashan" was Grocery (keyword would also be Grocery) — use a custom case:
  const histData = baseData()
  histData.transactions.push(tx({ amount: 100000, date: '2026-12-01', categoryId: 'cat-shopping', note: 'Gift for amma' }))
  eq('history reuse (gift -> Shopping, not Family)', suggestCategoryId('gift wrapping', histData.transactions, validIds), 'cat-shopping')

  console.log('== Family budget ==')
  const fam = baseData()
  eq('migration default: one main member', fam.familyMembers.length, 1)
  eq('main member named from profile', fam.familyMembers[0].name, 'Test')
  fam.familyMembers.push({ id: 'm2', name: 'Amma', color: '#db2777', createdAt: 2 })
  fam.transactions.push(tx({ amount: 100000, date: '2026-12-03', categoryId: 'cat-food', memberId: 'm2' }))
  fam.transactions.push(tx({ amount: 50000, date: '2026-12-04', categoryId: 'cat-food', memberId: 'm2' }))
  fam.transactions.push(tx({ amount: 200000, date: '2026-12-05', categoryId: 'cat-fuel' })) // no memberId -> main
  fam.transactions.push(tx({ type: 'income', amount: 300000, date: '2026-12-01', categoryId: 'cat-other', memberId: 'm2' }))
  const famTotals = F.memberMonthTotals(fam, '2026-12')
  eq('amma spent', famTotals.find((t) => t.member.id === 'm2').spent, 150000)
  eq('amma income', famTotals.find((t) => t.member.id === 'm2').income, 300000)
  eq('amma top category', famTotals.find((t) => t.member.id === 'm2').topCategory.name, 'Food')
  eq('main spent (old tx defaults to main)', famTotals[0].spent, 200000)
  fam.familyMembers = fam.familyMembers.filter((m) => m.id !== 'm2')
  eq('removed member tx falls back to main', F.txMemberId(fam, fam.transactions[0]), fam.familyMembers[0].id)

  console.log('== Goal projection + monthly needed ==')
  const gData = baseData()
  const goal = { id: 'g1', name: 'Bike', targetAmount: 2000000, color: '#007D51', createdAt: new Date(2026, 10, 15).getTime() }
  gData.goals.push(goal)
  gData.transactions.push(tx({ type: 'goal', amount: 600000, date: '2026-11-15', goalId: 'g1', goalDirection: 'in' }))
  gData.transactions.push(tx({ type: 'goal', amount: 400000, date: '2026-12-01', goalId: 'g1', goalDirection: 'in' }))
  const proj = F.goalProjectedCompletion(gData, goal, TODAY)
  eq('goal completes by 14 Jan 2027', proj && localISO(proj), '2027-01-14')
  eq('goal monthly needed', F.goalMonthlyNeeded({ ...goal, targetDate: '2027-03-15' }, 500000, TODAY), 500000)
  eq('goal projection null when nothing saved', F.goalProjectedCompletion(baseData(), goal, TODAY), null)

  console.log('== Salary Day split + pay yourself first ==')
  const splitParts = [
    { id: 's1', name: 'Home', kind: 'percent', value: 40, categoryId: 'cat-grocery' },
    { id: 's2', name: 'Bills', kind: 'percent', value: 20, categoryId: 'cat-utilities' },
    { id: 's3', name: 'Savings', kind: 'percent', value: 20, goalId: 'g1' },
    { id: 's4', name: 'Personal', kind: 'percent', value: 20, categoryId: 'cat-shopping' },
  ]
  eq('split valid', F.validateSalarySplit(splitParts, 8000000), '')
  check('split not 100 rejected', F.validateSalarySplit(splitParts.slice(0, 3), 8000000).includes('100%'))
  const amts = F.salarySplitAmounts(splitParts, 8000001)
  eq('remainder goes to largest part', amts[0].amount, 3200001)
  eq('split totals salary exactly', amts.reduce((s, a) => s + a.amount, 0), 8000001)
  const sData = baseData()
  sData.salarySplit = splitParts
  const appliedBudgets = F.applySalarySplitBudgets(sData)
  eq('applied grocery budget', appliedBudgets['cat-grocery'], 3200000)
  const savingsFirst = F.salarySplitAmounts(splitParts, 8000000).filter((a) => a.part.goalId).reduce((s, a) => s + a.amount, 0)
  eq('savings first amount', savingsFirst, 1600000)
  const spendable = 8000000 - savingsFirst
  eq('spendable = salary - savings', spendable, 6400000)
  const paceSpendable = computePace({ ...sData, monthlyBudget: spendable }, TODAY)
  eq('pace uses spendable budget', paceSpendable.budget, 6400000)

  console.log('== Monthly share (WhatsApp) ==')
  const shareText = buildMonthlyShareText(rData, '2026-12')
  check('share has income', shareText.includes('Income: Rs 80,000'))
  check('share has spent', shareText.includes('Spent: Rs 18,000'))
  check('share has saved', shareText.includes('Saved: Rs 62,000'))
  check('share has top category', shareText.includes('Food'))
  const shareLink = whatsappShareLink(shareText)
  check('share link is wa.me', shareLink.startsWith('https://wa.me/?text='))
  check('share link encoded', shareLink.includes('%0A') && !shareLink.includes(' '))

  console.log('== OCR amount parse ==')
  eq('grand total line', parseReceiptAmount('Item A 200\nItem B 300\nGrand Total 1,250.00'), 125000)
  eq('total line wins over items', parseReceiptAmount('Burger 500\nFries 250\nTOTAL Rs 750'), 75000)
  eq('rs pattern fallback', parseReceiptAmount('Thank you\nRs 450'), 45000)
  eq('largest amount fallback', parseReceiptAmount('50\n1,999\n200'), 199900)
  eq('garbage -> null', parseReceiptAmount('hello world no numbers here'), null)
  eq('empty -> null', parseReceiptAmount(''), null)
  eq('tiny numbers only -> null', parseReceiptAmount('Qty 2\nQty 3'), null)

  console.log('== Qist tracker ==')
  const qData = baseData()
  const qist = { id: 'q1', name: 'Bike', totalPrice: 15000000, downPayment: 3000000, monthlyAmount: 1000000, totalQists: 12, startMonth: '2026-12', dueDay: 5, walletId: 'wallet-cash', createdAt: 1, payments: [] }
  qData.qists.push(qist)
  let qs = F.qistSummary(qist)
  eq('qist remaining at start', qs.remainingAmount, 12000000)
  eq('qist next due', qs.nextDueDate, '2026-12-05')
  const qpay1 = F.buildQistPayment(qist, 'wallet-cash', '2026-12-05')
  eq('qist payment amount', qpay1.amount, 1000000)
  eq('qist payment category', qpay1.tx.categoryId, 'cat-installment')
  qData.transactions.push(qpay1.tx)
  qist.payments.push({ id: uid(), qistNumber: 1, paidDate: '2026-12-05', amount: qpay1.amount, txId: qpay1.tx.id })
  const qpay2 = F.buildQistPayment(qist, 'wallet-cash', '2027-01-05')
  qData.transactions.push(qpay2.tx)
  qist.payments.push({ id: uid(), qistNumber: 2, paidDate: '2027-01-05', amount: qpay2.amount, txId: qpay2.tx.id })
  qs = F.qistSummary(qist)
  eq('qist paid amount incl down payment', qs.paidAmount, 5000000)
  eq('qist remaining after 2', qs.remainingAmount, 10000000)
  eq('qist remaining count', qs.remainingCount, 10)
  eq('qist next due after 2', qs.nextDueDate, '2027-02-05')
  eq('qist progress pct', qs.progressPct, 33)
  eq('wallet dropped by 2 qists', walletBalance(qData, 'wallet-cash'), 3000000 - 2000000)
  const lastQist = { id: 'q2', name: 'Mobile', totalPrice: 10000000, downPayment: 0, monthlyAmount: 3000000, totalQists: 4, startMonth: '2026-12', dueDay: 31, walletId: 'wallet-cash', createdAt: 1, payments: [1, 2, 3].map((n) => ({ id: `p${n}`, qistNumber: n, paidDate: '2026-12-01', amount: 3000000, txId: `t${n}` })) }
  eq('last qist is smaller remainder', F.buildQistPayment(lastQist, 'wallet-cash', '2027-03-31').amount, 1000000)
  eq('due day clamped to month end', F.qistDueDate(lastQist, 2), '2027-01-31')
  eq('due day clamped Feb', F.qistDueDate({ ...lastQist, startMonth: '2027-02' }, 1), '2027-02-28')
  const qTxCount = qData.transactions.length
  qData.qists = []
  eq('delete plan keeps transactions', qData.transactions.length, qTxCount)

  console.log('== Streak + no-spend ==')
  const stData = baseData()
  for (const d of ['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-13', '2026-12-14']) {
    stData.transactions.push(tx({ amount: 10000, date: d, categoryId: 'cat-food' }))
  }
  const streak = computeStreak(stData, TODAY)
  eq('streak current (today pending)', streak.current, 2)
  eq('streak best', streak.best, 4)
  eq('streak todayDone false', streak.todayDone, false)
  stData.transactions.push(tx({ amount: 10000, date: '2026-12-15', categoryId: 'cat-food' }))
  eq('streak current with today', computeStreak(stData, TODAY).current, 3)
  eq('week starts Monday', weekStart('2026-12-15'), '2026-12-14')
  const nsData = baseData()
  nsData.transactions.push(tx({ amount: 10000, date: '2026-11-30', categoryId: 'cat-food' })) // Mon Nov 30
  nsData.transactions.push(tx({ amount: 10000, date: '2026-12-14', categoryId: 'cat-food' })) // Mon this week
  let ns = noSpendStatus(nsData, TODAY)
  eq('no-spend not done yet (Mon spent, today pending)', ns.doneThisWeek, false)
  eq('no-spend today clean', ns.todayClean, true)
  eq('no-spend successful past weeks', ns.successfulWeeks, 2) // weeks of Nov 30 and Dec 7 both have zero days
  nsData.transactions.push(tx({ type: 'income', amount: 50000, date: '2026-12-15', categoryId: 'cat-other' }))
  eq('income does not break no-spend', noSpendStatus(nsData, TODAY).todayClean, true)
  nsData.transactions.push(tx({ amount: 10000, date: '2026-12-15', categoryId: 'cat-food' }))
  eq('expense breaks today clean', noSpendStatus(nsData, TODAY).todayClean, false)

  console.log('== Monthly score ==')
  const scData = baseData()
  scData.transactions.push(tx({ type: 'income', amount: 8000000, date: '2026-11-01', categoryId: 'cat-other' }))
  for (let d = 1; d <= 30; d++) scData.transactions.push(tx({ amount: 100000, date: `2026-11-${String(d).padStart(2, '0')}`, categoryId: 'cat-food' }))
  const goodScore = monthlyScore(scData, '2026-11', TODAY)
  eq('good month score', goodScore.score, 96)
  eq('good month grade', goodScore.grade, 'A')
  const badData = baseData()
  badData.transactions.push(tx({ type: 'income', amount: 8000000, date: '2026-11-01', categoryId: 'cat-other' }))
  for (let d = 1; d <= 30; d++) badData.transactions.push(tx({ amount: 400000, date: `2026-11-${String(d).padStart(2, '0')}`, categoryId: 'cat-food' }))
  const badScore = monthlyScore(badData, '2026-11', TODAY)
  eq('over-budget score', badScore.score, 25)
  eq('over-budget grade', badScore.grade, 'E')
  eq('score null when salary 0', monthlyScore({ ...scData, monthlyBudget: 0 }, '2026-11', TODAY), null)
  eq('score null empty month', monthlyScore(scData, '2026-09', TODAY), null)

  console.log('== Big expense + category limit ==')
  eq('big: 3x daily fires at exactly 20%', F.bigExpenseInfo(800000, 4000000, 190476).pctOfRemaining, 20)
  eq('big: small expense no warning', F.bigExpenseInfo(500000, 4000000, 190476), null)
  eq('big: 22.5% rounds to 23', F.bigExpenseInfo(900000, 4000000, 190476).pctOfRemaining, 23)
  eq('big: exactly 20% + under 3x daily = no warning', F.bigExpenseInfo(200000, 1000000, 500000), null)
  const clData = baseData()
  clData.budgets = { 'cat-food': 1000000 }
  clData.transactions.push(tx({ amount: 700000, date: '2026-12-03', categoryId: 'cat-food' }))
  eq('limit notice null at 70%', F.categoryLimitNotice(clData, 'cat-food', '2026-12'), null)
  clData.transactions.push(tx({ amount: 100000, date: '2026-12-04', categoryId: 'cat-food' }))
  const notice80 = F.categoryLimitNotice(clData, 'cat-food', '2026-12')
  eq('limit notice at 80%', notice80.pct, 80)
  eq('limit notice not over at 80%', notice80.over, false)
  clData.transactions.push(tx({ amount: 200000, date: '2026-12-05', categoryId: 'cat-food' }))
  eq('limit notice over at 100%', F.categoryLimitNotice(clData, 'cat-food', '2026-12').over, true)
  eq('limit notice null without budget', F.categoryLimitNotice(clData, 'cat-fuel', '2026-12'), null)

  console.log('== Round-Up Bachat ==')
  eq('roundup 430 -> 70 @100', F.roundUpDiff(43000, 100), 7000)
  eq('roundup exact multiple -> 0', F.roundUpDiff(50000, 100), 0)
  eq('roundup 431 -> 19 @50', F.roundUpDiff(43100, 50), 1900)
  const ruData = baseData()
  ruData.roundUp = { enabled: true, stepRs: 100, targetWalletId: 'wallet-bank' }
  const ruExpense = tx({ amount: 43000, date: '2026-12-05', categoryId: 'cat-food' })
  const ruTx = F.buildRoundUpTx(ruData, ruExpense)
  eq('roundup tx is transfer', ruTx.type, 'transfer')
  eq('roundup tx amount', ruTx.amount, 7000)
  ruData.transactions.push(ruExpense, ruTx)
  eq('roundup moves wallet money', walletBalance(ruData, 'wallet-bank'), 10000000 + 7000)
  eq('roundup does not count as spending', computePace(ruData, TODAY).spent, 43000)
  eq('roundup month total', F.roundUpSavedInMonth(ruData, '2026-12'), 7000)
  ruData.roundUp = { enabled: false, stepRs: 100, targetWalletId: 'wallet-bank' }
  eq('roundup off -> null', F.buildRoundUpTx(ruData, ruExpense), null)
  ruData.roundUp = { enabled: true, stepRs: 100 }
  eq('roundup no target -> null', F.buildRoundUpTx(ruData, ruExpense), null)
  ruData.goals.push({ id: 'g9', name: 'Hajj', targetAmount: 10000000, color: '#007D51', createdAt: 1 })
  ruData.roundUp = { enabled: true, stepRs: 100, targetGoalId: 'g9' }
  eq('roundup to goal type', F.buildRoundUpTx(ruData, ruExpense).type, 'goal')

  console.log('== Freemium plan ==')
  const now = Date.now()
  const trialData = { ...baseData(), trialStartedAt: now - 3600_000, lastSeenAt: now }
  eq('trial active unlocked', plan.paidUnlocked(trialData, now), true)
  eq('trial status', plan.getPlanInfo(trialData, now).status, 'trial')
  const expiredData = { ...baseData(), trialStartedAt: now - 49 * 3600_000, lastSeenAt: now }
  eq('trial expired locked', plan.paidUnlocked(expiredData, now), false)
  eq('expired status free', plan.getPlanInfo(expiredData, now).status, 'free')
  const clockData = { ...baseData(), trialStartedAt: now - 3600_000, lastSeenAt: now + 10 * 86400_000 }
  eq('clock backwards does not extend trial', plan.paidUnlocked(clockData, now), false)
  const paidData = { ...expiredData, paidUntil: '2099-01-01' }
  eq('paid unlocked', plan.paidUnlocked(paidData, now), true)
  eq('paid status', plan.getPlanInfo(paidData, now).status, 'paid')
  const bonusData = { ...expiredData, trialBonusDays: 2 }
  eq('referral bonus extends trial', plan.paidUnlocked(bonusData, now), true)
  // Activation code: build with the same algorithm as scripts/generate-code.mjs
  function makeCode(ymd) {
    const hex = createHash('sha256').update(`asaan-hisab-activation-v1|${ymd}`).digest('hex')
    const check = parseInt(hex.slice(0, 8), 16).toString(36).toUpperCase().padStart(6, '0').slice(-6)
    return `AH-${ymd}-${check}`
  }
  const goodCode = makeCode('20990101')
  const goodCheck = await plan.verifyActivationCode(goodCode, now)
  eq('valid code accepted', goodCheck.ok, true)
  eq('valid code expiry', goodCheck.expiry, '2099-01-01')
  eq('wrong checksum rejected', (await plan.verifyActivationCode('AH-20990101-ZZZZZZ', now)).ok, false)
  eq('expired code rejected', (await plan.verifyActivationCode(makeCode('20200101'), now)).ok, false)
  eq('garbage code rejected', (await plan.verifyActivationCode('hello', now)).ok, false)
  // Referral
  const refData = { ...baseData(), referralCode: 'AH-ABC234' }
  eq('referral format ok', plan.isValidReferralFormat('AH-XYZ789'), true)
  eq('referral format bad', plan.isValidReferralFormat('XYZ789'), false)
  eq('own code rejected', plan.checkReferralRedeem(refData, 'AH-ABC234').ok, false)
  eq('friend code accepted', plan.checkReferralRedeem(refData, 'AH-XYZ789').ok, true)
  eq('second redemption rejected', plan.checkReferralRedeem({ ...refData, referralRedeemed: true }, 'AH-XYZ789').ok, false)
  check('generated code format', plan.isValidReferralFormat(plan.generateReferralCode()))

  console.log('== Voice assistant ==')
  eq('parse balance roman urdu', parseQuestion('mera balance kitna hai'), 'balance')
  eq('parse today spent roman urdu', parseQuestion('aaj kitna kharch hua'), 'todaySpent')
  eq('parse daily limit roman urdu', parseQuestion('aaj kitna kharch kar sakta hon'), 'dailyLimit')
  eq('parse khata roman urdu', parseQuestion('kitna udhaar lena hai'), 'khata')
  eq('parse balance urdu script', parseQuestion('میرا بیلنس کتنا ہے'), 'balance')
  eq('parse month english', parseQuestion('how much spent this month'), 'monthSpent')
  eq('parse unknown', parseQuestion('tell me a joke'), 'unknown')
  const aData = baseData()
  aData.transactions.push(tx({ amount: 50000, date: '2026-12-15', categoryId: 'cat-food' }))
  aData.transactions.push(tx({ amount: 75000, date: '2026-12-15', categoryId: 'cat-fuel' }))
  check('answer balance figure', answerQuestion(aData, 'balance', TODAY).includes('Rs 128,750'))
  check('answer today spent figure', answerQuestion(aData, 'todaySpent', TODAY).includes('Rs 1,250'))
  eq('read-aloud text exact', todayExpensesSpeechText(aData, TODAY), 'Today you spent Rs 1,250. Food Rs 500. Fuel Rs 750.')
  eq('read-aloud empty day', todayExpensesSpeechText(baseData(), TODAY), 'No expenses today.')

  console.log('== Wapsi countdown ==')
  eq('countdown future', F.dueCountdown('2026-12-20', TODAY).label, '5 days left')
  eq('countdown today', F.dueCountdown('2026-12-15', TODAY).label, 'Due today')
  eq('countdown overdue', F.dueCountdown('2026-12-10', TODAY).label, '5 days late')
  eq('countdown overdue flag', F.dueCountdown('2026-12-10', TODAY).overdue, true)
  const wData = baseData()
  wData.people.push({ id: 'p1', name: 'Ali', phone: '0300-1234567', createdAt: 1 })
  wData.transactions.push(tx({ type: 'khata', amount: 100000, date: '2026-12-01', khataPersonId: 'p1', khataDirection: 'gave', dueDate: '2026-12-10' }))
  eq('person countdown overdue', F.personDueCountdown(wData, 'p1', TODAY).overdue, true)
  wData.transactions.push(tx({ type: 'khata', amount: 100000, date: '2026-12-12', khataPersonId: 'p1', khataDirection: 'received' }))
  eq('settled person no countdown', F.personDueCountdown(wData, 'p1', TODAY), null)

  console.log('== Kharcha calendar ==')
  const calData = baseData()
  calData.monthlyBudget = 3100000 // daily budget Rs 1,000 in Dec
  calData.transactions.push(tx({ amount: 40000, date: '2026-12-02', categoryId: 'cat-food' }))
  calData.transactions.push(tx({ amount: 80000, date: '2026-12-03', categoryId: 'cat-food' }))
  calData.transactions.push(tx({ amount: 150000, date: '2026-12-04', categoryId: 'cat-food' }))
  const cal = F.calendarDays(calData, '2026-12')
  eq('calendar day count', cal.length, 31)
  eq('calendar light bucket', cal[1].bucket, 'light')
  eq('calendar medium bucket', cal[2].bucket, 'medium')
  eq('calendar heavy bucket', cal[3].bucket, 'heavy')
  eq('calendar none bucket', cal[0].bucket, 'none')
  eq('calendar day total exact', cal[3].total, 150000)
  eq('expenses on day', F.expensesOnDay(calData, '2026-12-04').length, 1)

  console.log('== Budget snapshot + savings graph ==')
  const snap = F.snapshotBudgets({ ...baseData(), monthlyBudget: 5000000, budgets: { 'cat-food': 1000000 } }, '2026-11')
  eq('snapshot monthly budget exact', snap['2026-11'].monthlyBudget, 5000000)
  eq('snapshot category exact', snap['2026-11'].budgets['cat-food'], 1000000)
  const graph = F.monthlySavings(rData, 2, TODAY)
  eq('savings graph Nov saved', graph[0].saved, 6500000)
  eq('savings graph Dec saved', graph[1].saved, 6200000)
  eq('savings graph cumulative', graph[1].cumulative, 12700000)

  console.log('== Expense search with total ==')
  eq('keywords from roman urdu question', JSON.stringify(F.extractSearchKeywords('mobile par kitna kharch hua')), JSON.stringify(['mobile']))
  const sData2 = baseData()
  sData2.transactions.push(tx({ amount: 120000, date: '2026-12-02', categoryId: 'cat-shopping', note: 'Mobile cover' }))
  sData2.transactions.push(tx({ amount: 80000, date: '2026-12-03', categoryId: 'cat-utilities', note: 'Mobile bill' }))
  sData2.transactions.push(tx({ amount: 50000, date: '2026-12-04', categoryId: 'cat-food', note: 'Biryani' }))
  const found = F.searchExpenses(sData2, 'mobile par kitna kharch hua')
  eq('search matches count', found.matches.length, 2)
  eq('search total exact', found.total, 200000)
  eq('search by category name', F.searchExpenses(sData2, 'food').total, 50000)

  console.log('== Evening reminder ==')
  const evData = baseData()
  eq('remind when no expense today after 9pm', F.shouldRemindToday(evData, new Date(2026, 11, 15, 21, 30)), true)
  eq('no remind before time', F.shouldRemindToday(evData, new Date(2026, 11, 15, 20, 0)), false)
  evData.transactions.push(tx({ amount: 10000, date: '2026-12-15', categoryId: 'cat-food' }))
  eq('no remind when expense written', F.shouldRemindToday(evData, new Date(2026, 11, 15, 21, 30)), false)
  eq('no remind when off', F.shouldRemindToday({ ...baseData(), eveningReminder: { enabled: false, time: '21:00' } }, new Date(2026, 11, 15, 21, 30)), false)

  console.log('== Savings target ==')
  const tgData = baseData()
  tgData.savingsTarget = 1000000
  tgData.transactions.push(tx({ type: 'income', amount: 8000000, date: '2026-12-01', categoryId: 'cat-other' }))
  tgData.transactions.push(tx({ amount: 7500000, date: '2026-12-10', categoryId: 'cat-food' }))
  const tg = F.savingsTargetStatus(tgData, TODAY)
  eq('target saved so far', tg.saved, 500000)
  eq('target remaining', tg.remaining, 500000)
  eq('target daily needed (17 days left)', tg.dailyNeeded, 29412)
  eq('target not met', tg.met, false)
  tgData.transactions[1].amount = 6000000
  const tgMet = F.savingsTargetStatus(tgData, TODAY)
  eq('target met', tgMet.met, true)
  eq('target daily needed 0 when met', tgMet.dailyNeeded, 0)
  eq('no target -> null', F.savingsTargetStatus(baseData(), TODAY), null)

  console.log('== Month compare ==')
  const decSum = F.monthSummary(rData, '2026-12')
  const novSum = F.monthSummary(rData, '2026-11')
  eq('compare diff', decSum.expense - novSum.expense, 300000)
  eq('compare pct', Math.round((Math.abs(decSum.expense - novSum.expense) / novSum.expense) * 100), 20)

  console.log('== Google Drive backup ==')
  eq('drive not configured by default', drive.driveConfigured(), false)
  eq('backup file name with date', drive.backupFileName(new Date(2026, 11, 1)), 'asaan-hisab-backup-2026-12-01.json')
  check('list query filters folder + name', drive.buildListQuery('folder123').includes("'folder123' in parents") && drive.buildListQuery('folder123').includes("name contains 'asaan-hisab-backup'"))
  const uploadBody = drive.buildUploadBody('asaan-hisab-backup-2026-12-01.json', '{"vault":1}', 'folder123', 'BOUNDARY')
  check('upload body has metadata', uploadBody.includes('"parents":["folder123"]'))
  check('upload body has content', uploadBody.includes('{"vault":1}'))
  check('upload body has boundaries', uploadBody.includes('--BOUNDARY--'))
  // Mock fetch: folder search (empty) -> create folder -> upload -> list -> download
  const calls = []
  const mockFetch = async (url, init = {}) => {
    calls.push({ url, init })
    const json = (obj) => ({ ok: true, status: 200, json: async () => obj, text: async () => JSON.stringify(obj) })
    if (url.includes('upload/drive/v3/files')) return json({ id: 'file1', name: 'asaan-hisab-backup-2026-12-01.json', createdTime: '2026-12-01T00:00:00Z' })
    if (url.includes('alt=media')) return { ok: true, status: 200, json: async () => ({}), text: async () => '{"app":"asaan-hisab"}' }
    if (init.method === 'POST') return json({ id: 'folder123', name: 'Asaan Hisab Backups' })
    if (url.includes('orderBy')) return json({ files: [{ id: 'file1', name: 'asaan-hisab-backup-2026-12-01.json', createdTime: '2026-12-01T00:00:00Z' }] })
    return json({ files: [] })
  }
  const uploaded = await drive.uploadBackup('tok123', 'asaan-hisab-backup-2026-12-01.json', '{"vault":1}', mockFetch)
  eq('upload returns file id', uploaded.id, 'file1')
  check('upload used bearer token', calls.every((c) => c.init.headers?.Authorization === 'Bearer tok123'))
  check('upload used multipart', calls.some((c) => String(c.init.headers?.['Content-Type'] ?? '').startsWith('multipart/related')))
  const listed = await drive.listBackups('tok123', mockFetch)
  eq('list returns newest first list', listed.length, 1)
  eq('download returns text', await drive.downloadBackup('tok123', 'file1', mockFetch), '{"app":"asaan-hisab"}')
  // Backup file round-trip (same format as file export): encrypt -> JSON -> parse -> decrypt
  const driveData = baseData()
  driveData.transactions.push(tx({ amount: 1234500, date: '2026-12-02', categoryId: 'cat-food', note: 'Drive test' }))
  const vaultRecord = await encryptData(driveData, '1234')
  const fileContent = JSON.stringify({ app: 'asaan-hisab', version: 3, exportedAt: new Date().toISOString(), vault: vaultRecord }, null, 2)
  const parsedFile = JSON.parse(fileContent)
  const restored = await decryptData(parsedFile.vault, '1234')
  eq('drive backup round-trip keeps data', restored.transactions[0].note, 'Drive test')
  let wrongPinThrew = false
  try { await decryptData(parsedFile.vault, '9999') } catch { wrongPinThrew = true }
  eq('drive backup wrong PIN rejected', wrongPinThrew, true)

  console.log(`\nRESULT: ${passed} passed, ${failed} failed`)
  process.exit(failed > 0 ? 1 : 0)
}

main().catch((e) => { console.error(e); process.exit(1) })
