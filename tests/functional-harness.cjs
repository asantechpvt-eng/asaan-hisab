/**
 * Functional harness for Asaan Hisab lib logic (no browser needed).
 *
 * Run:
 *   npx tsc --ignoreConfig src/lib/types.ts src/lib/defaults.ts src/lib/format.ts src/lib/pace.ts \
 *     src/lib/features.ts src/lib/insights.ts src/lib/zakat.ts src/lib/voice.ts src/lib/crypto.ts \
 *     src/lib/report.ts src/lib/share.ts src/lib/ocr.ts src/lib/streak.ts src/lib/score.ts \
 *     src/lib/plan.ts src/lib/assistant.ts src/lib/drive.ts src/lib/prices.ts src/lib/promises.ts \
 *     src/lib/cards.ts src/lib/sharedKhata.ts src/lib/shop.ts src/lib/news.ts src/lib/savingsCalc.ts \
 *     src/lib/groups.ts src/lib/coming.ts src/lib/gullak.ts src/lib/tips.ts src/lib/helper.ts \
 *     src/lib/sms.ts src/lib/photoStamp.ts src/lib/urduSpeech.ts src/lib/chat.ts src/lib/recurring.ts \
 *     src/lib/cardBill.ts src/lib/excelExport.ts \
 *     src/screens/Gallery.tsx \
 *     --outDir /tmp/ah-test --module commonjs --target es2022 \
 *     --moduleResolution bundler --skipLibCheck
 *   node tests/functional-harness.cjs /tmp/ah-test/lib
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
  eq('version bumped to 4', m.version, 4)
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
  const nowMs = Date.parse('2026-12-01T12:00:00.000Z')
  eq('auto backup due when never done', drive.autoBackupDue({}, nowMs), true)
  eq('auto backup due after 7 hours', drive.autoBackupDue({ lastAutoBackupAt: '2026-12-01T05:00:00.000Z' }, nowMs), true)
  eq('auto backup not due after 1 hour', drive.autoBackupDue({ lastAutoBackupAt: '2026-12-01T11:00:00.000Z' }, nowMs), false)
  eq('auto backup never when turned off', drive.autoBackupDue({ autoBackup: false }, nowMs), false)
  eq('auto backup off stays off even when old', drive.autoBackupDue({ autoBackup: false, lastAutoBackupAt: '2026-11-01T00:00:00.000Z' }, nowMs), false)
  eq('auto backup due with bad date', drive.autoBackupDue({ lastAutoBackupAt: 'not-a-date' }, nowMs), true)
  eq('auto backup gap is 6 hours', drive.AUTO_BACKUP_GAP_MS, 6 * 60 * 60 * 1000)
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


  // ================= v1.5.0 =================
  const prices = lib('prices.js')
  const promises = lib('promises.js')
  const cards = lib('cards.js')
  const sharedKhata = lib('sharedKhata.js')
  const shop = lib('shop.js')
  const news = lib('news.js')
  const { savingsCalc } = lib('savingsCalc.js')
  const groups = lib('groups.js')
  const coming = lib('coming.js')
  const gullak = lib('gullak.js')
  const tips = lib('tips.js')
  const helper = lib('helper.js')
  const sms = lib('sms.js')
  const { stampTextLines } = lib('photoStamp.js')
  const urdu = lib('urduSpeech.js')
  const chatLib = lib('chat.js')
  const { salaryWarning } = lib('pace.js')

  console.log('== Migration v3 -> v4 (lossless) ==')
  const v3 = baseData()
  v3.version = 3
  v3.transactions.push(tx({ amount: 50000, categoryId: 'cat-food', note: 'keep me' }))
  delete v3.priceItems; delete v3.promises; delete v3.groups; delete v3.comingExpenses; delete v3.medals
  const v3cat = v3.categories.find((c) => c.id === 'cat-food')
  delete v3cat.urduName; delete v3cat.color
  const migrated = migrateData(JSON.parse(JSON.stringify(v3)))
  eq('v4 version', migrated.version, 4)
  eq('v4 keeps transactions', migrated.transactions.length, 1)
  eq('v4 keeps note', migrated.transactions[0].note, 'keep me')
  eq('v4 priceItems default', Array.isArray(migrated.priceItems) && migrated.priceItems.length === 0, true)
  eq('v4 promises default', Array.isArray(migrated.promises) && migrated.promises.length === 0, true)
  eq('v4 groups default', Array.isArray(migrated.groups) && migrated.groups.length === 0, true)
  eq('v4 coming default', Array.isArray(migrated.comingExpenses) && migrated.comingExpenses.length === 0, true)
  eq('v4 medals default', Array.isArray(migrated.medals) && migrated.medals.length === 0, true)
  const migCat = migrated.categories.find((c) => c.id === 'cat-food')
  eq('v4 colour backfilled', migCat.color, '#e11d48')
  eq('v4 urduName backfilled', migCat.urduName, 'کھانا')
  eq('v4 ownPhone default undefined', migrated.ownPhone, undefined)
  eq('v4 onlyExpensesMode default undefined', migrated.onlyExpensesMode, undefined)

  console.log('== Last Price ==')
  let pd = baseData()
  let r1 = prices.addPriceEntry(pd, 'Sugar 1kg', 16000, '2026-12-01', 1000)
  pd = r1.data
  eq('price first add no last', r1.lastPriceBefore, null)
  let r2 = prices.addPriceEntry(pd, '  sugar 1kg ', 18000, '2026-12-10', 2000)
  pd = r2.data
  eq('price matched same item', r2.created, false)
  eq('price last before exact', r2.lastPriceBefore, 16000)
  const sugar = prices.findPriceItem(pd, 'Sugar 1kg')
  const change = prices.priceChange(sugar)
  eq('price diff exact', change.diff, 2000)
  eq('price pct exact', change.pct, 12.5)
  eq('compare text exact', prices.compareText(18000, 16000), 'Last time Rs 160 — now Rs 180. Rs 20 more.')
  eq('compare text less', prices.compareText(15000, 16000), 'Last time Rs 160 — now Rs 150. Rs 10 less.')
  eq('price search finds', prices.searchPriceItems(pd, 'sug').length, 1)
  eq('price search empty', prices.searchPriceItems(pd, 'xyz').length, 0)

  console.log('== My Promise ==')
  const prd = baseData()
  prd.transactions.push(
    tx({ amount: 40000, categoryId: 'cat-food', date: '2026-12-03', note: 'lunch' }),
    tx({ amount: 30000, categoryId: 'cat-food', date: '2026-12-10', note: 'dinner' }),
    tx({ amount: 90000, categoryId: 'cat-fuel', date: '2026-12-10', note: 'petrol' }),
    tx({ amount: 20000, categoryId: 'cat-other', date: '2026-12-12', note: 'chai at dhaba' }),
  )
  const foodPromise = { id: 'p1', name: 'Food limit', categoryId: 'cat-food', limit: 100000, period: 'month', startDate: '2026-12-01', createdAt: 1 }
  const fs = promises.promiseStatus(prd, foodPromise, TODAY)
  eq('promise spent exact', fs.spent, 70000)
  eq('promise remaining exact', fs.remaining, 30000)
  eq('promise kept', fs.broken, false)
  const tightPromise = { ...foodPromise, id: 'p2', limit: 60000 }
  const ts = promises.promiseStatus(prd, tightPromise, TODAY)
  eq('promise broken over limit', ts.broken, true)
  eq('promise over exact', ts.over, 10000)
  const kwPromise = { id: 'p3', name: 'Chai limit', keyword: 'chai', limit: 10000, period: 'month', startDate: '2026-12-01', createdAt: 1 }
  eq('promise keyword spent', promises.promiseStatus(prd, kwPromise, TODAY).spent, 20000)
  const weekPromise = { id: 'p4', name: 'Week food', categoryId: 'cat-food', limit: 50000, period: 'week', startDate: '2026-12-14', createdAt: 1 }
  const ws = promises.promiseStatus(prd, weekPromise, TODAY)
  eq('promise week range start (Mon)', ws.periodStart, '2026-12-14')
  eq('promise week range end (Sun)', ws.periodEnd, '2026-12-20')
  eq('promise week spent zero (entries outside week)', ws.spent, 0)

  console.log('== Month Card + Goal Done ==')
  const mcd = baseData()
  mcd.transactions.push(
    tx({ type: 'income', amount: 8000000, date: '2026-12-01', categoryId: undefined, note: 'Salary' }),
    tx({ amount: 100000, categoryId: 'cat-food', date: '2026-12-02' }),
    tx({ amount: 50000, categoryId: 'cat-fuel', date: '2026-12-03' }),
    tx({ amount: 25000, categoryId: 'cat-food', date: '2026-12-04' }),
  )
  const mc = cards.monthCardData(mcd, '2026-12', TODAY)
  eq('month card spent exact', mc.spent, 175000)
  eq('month card income exact', mc.income, 8000000)
  eq('month card saved exact', mc.saved, 7825000)
  eq('month card top category', mc.topCategoryName, 'Food')
  eq('month card top amount', mc.topCategoryAmount, 125000)
  const goalData = baseData()
  const bikeGoal = { id: 'g1', name: 'Bike', targetAmount: 100000, createdAt: 1 }
  goalData.goals.push(bikeGoal)
  goalData.transactions.push(tx({ type: 'goal', amount: 100000, date: '2026-12-05', goalId: 'g1', goalDirection: 'in' }))
  eq('goal ready to celebrate', cards.goalsToCelebrate(goalData).length, 1)
  const celebrated = cards.markGoalCelebrated(goalData, 'g1', TODAY)
  eq('goal celebrated once', cards.goalsToCelebrate(celebrated).length, 0)
  eq('medal added once', celebrated.medals.length, 1)
  const celebrated2 = cards.markGoalCelebrated(celebrated, 'g1', TODAY)
  eq('medal not duplicated', celebrated2.medals.length, 1)
  eq('goal card amount exact', cards.goalCardData(goalData, bikeGoal, TODAY).saved, 100000)

  console.log('== Shared Khata round-trip ==')
  const sender = baseData()
  sender.profileName = 'Ahmed'
  const bilal = { id: 'person-bilal', name: 'Bilal', createdAt: 1 }
  sender.people.push(bilal)
  sender.transactions.push(
    tx({ id: 'k1', type: 'khata', amount: 200000, date: '2026-12-01', khataPersonId: 'person-bilal', khataDirection: 'gave', note: 'loan' }),
    tx({ id: 'k2', type: 'khata', amount: 50000, date: '2026-12-05', khataPersonId: 'person-bilal', khataDirection: 'received', note: 'part back' }),
  )
  const file = sharedKhata.buildSharedKhata(sender, 'person-bilal')
  eq('shared file entries', file.entries.length, 2)
  const statement = sharedKhata.sharedKhataStatement(sender, 'person-bilal')
  check('statement has balance Rs 1,500', statement.includes('1,500'))
  const decoded = sharedKhata.decodeSharedKhata(sharedKhata.encodeSharedKhata(file))
  eq('encode/decode round-trip', decoded.entries.length, 2)
  const receiver = baseData()
  receiver.profileName = 'Bilal'
  const preview = sharedKhata.previewSharedKhataImport(receiver, decoded, 'wallet-cash')
  eq('preview new entries', preview.newEntries, 2)
  eq('preview balance after (mirror, to pay)', preview.balanceAfter, -150000)
  const imported = sharedKhata.importSharedKhata(receiver, decoded, 'wallet-cash')
  eq('import added', imported.added, 2)
  const ahmedPerson = imported.data.people.find((p) => p.name === 'Ahmed')
  eq('import mirrors balance', personBalance(imported.data, ahmedPerson.id), -150000)
  const imported2 = sharedKhata.importSharedKhata(imported.data, decoded, 'wallet-cash')
  eq('second import adds nothing', imported2.added, 0)
  eq('second import balance same', personBalance(imported2.data, ahmedPerson.id), -150000)

  console.log('== Voice: where did money go ==')
  eq('parse roman urdu', parseQuestion('paisa kahan gaya'), 'whereMoneyWent')
  eq('parse urdu script', parseQuestion('پیسہ کہاں گیا'), 'whereMoneyWent')
  eq('parse english', parseQuestion('where did my money go'), 'whereMoneyWent')
  const wmg = answerQuestion(mcd, 'whereMoneyWent', TODAY)
  check('answer names Food Rs 1,250', wmg.includes('Food') && wmg.includes('1,250'))
  check('answer total Rs 1,750', wmg.includes('1,750'))
  eq('empty month honest', answerQuestion(baseData(), 'whereMoneyWent', TODAY), 'No spending this month yet.')

  console.log('== Salary warning ==')
  const swd = baseData() // Cash 30,000 + Bank 100,000 = Rs 130,000 in hand, cycleDay 1
  const sw = salaryWarning(swd, new Date(2026, 11, 27)) // Dec 27 → Jan 1 salary in 5 days (27..31 + Jan 1 = 6 days incl today)
  eq('salary days exact', sw.daysToSalary, 5)
  eq('salary in hand exact', sw.inHand, 13000000)
  eq('salary cap floor exact', sw.dailyCap, Math.floor(13000000 / 5))
  eq('salary visible near payday', sw.visible, true)
  const noSalary = baseData(); noSalary.salary = 0
  eq('salary hidden when salary 0', salaryWarning(noSalary, TODAY), null)

  console.log('== Shop Mode ==')
  const shopd = baseData()
  const cust = { id: 'person-cust', name: 'Customer', createdAt: 1 }
  shopd.people.push(cust)
  shopd.transactions.push(
    ...shop.buildShopSale(shopd, { amount: 500000, date: '2026-12-15', note: 'day sale', saleType: 'cash' }),
    ...shop.buildShopSale(shopd, { amount: 200000, date: '2026-12-10', note: 'goods', saleType: 'udhaar', personId: 'person-cust' }),
    shop.buildShopExpense(shopd, { amount: 100000, date: '2026-12-10', note: 'stock', category: 'Stock' }),
    shop.buildShopCredit(shopd, { personId: 'person-cust', direction: 'received', amount: 50000, date: '2026-12-12', note: 'paid back' }),
  )
  const ss = shop.shopSummary(shopd, '2026-12', TODAY)
  eq('shop today sale exact', ss.todaySale, 500000)
  eq('shop month sale exact', ss.monthSale, 700000)
  eq('shop month expenses exact', ss.monthExpenses, 100000)
  eq('shop profit exact', ss.profit, 600000)
  eq('shop outstanding exact', ss.outstanding, 150000)
  eq('shop cash exact (cash sale + paid back - expenses)', ss.shopCash, 450000)
  eq('shop credit not in personal khata', personBalance(shopd, 'person-cust'), 0)
  eq('shop does not move personal wallet', walletBalance(shopd, 'wallet-cash'), 3000000)
  const paceShop = computePace(shopd, TODAY)
  eq('shop does not count in pace spent', paceShop.spent, 0)
  eq('video kind youtube', shop.videoKind('https://www.youtube.com/watch?v=abc123'), 'youtube')
  eq('video kind empty', shop.videoKind(''), null)

  console.log('== News feed (owner approval rule) ==')
  const feed = news.parseNewsFeed([
    { id: 'n2', date: '2026-12-02', text: 'Newer approved', approved: true },
    { id: 'n1', date: '2026-12-01', text: 'Older approved', approved: true },
    { id: 'n3', date: '2026-12-03', text: 'Not approved', approved: false },
    { id: 'bad', text: 42 },
  ])
  eq('feed parse drops bad items', feed.length, 3)
  const approved = news.approvedNews(feed)
  eq('approved only', approved.length, 2)
  eq('approved newest first', approved[0].id, 'n2')
  eq('seed items all unapproved', news.DEFAULT_NEWS.every((n) => n.approved === false), true)
  eq('unseen detection', news.unseenNews(feed, ['n1']).length, 1)
  eq('unseen excludes unapproved', news.unseenNews(feed, []).length, 2)

  console.log('== Savings calculator ==')
  eq('100/day per year', savingsCalc(10000, 'day').perYear, 3650000)
  eq('100/day per month', savingsCalc(10000, 'day').perMonth, Math.round(3650000 / 12))
  eq('100/day 5 years', savingsCalc(10000, 'day').per5Years, 18250000)
  eq('500/week per year', savingsCalc(50000, 'week').perYear, 2600000)
  eq('1000/month per year', savingsCalc(100000, 'month').perYear, 1200000)
  eq('1000/month per month exact', savingsCalc(100000, 'month').perMonth, 100000)

  console.log('== Udhaar age + warnings ==')
  eq('age exact days', F.udhaarAgeDays('2026-11-15', TODAY), 30)
  eq('30 days not red', F.isOldUdhaar(30), false)
  eq('31 days red', F.isOldUdhaar(31), true)
  const aged = baseData()
  const old = { id: 'person-old', name: 'Old Bhai', createdAt: 1 }
  aged.people.push(old)
  aged.transactions.push(tx({ type: 'khata', amount: 100000, date: '2026-11-10', khataPersonId: 'person-old', khataDirection: 'gave' }))
  eq('person age oldest open', F.personUdhaarAge(aged, 'person-old', TODAY), 35)
  eq('old warning fires', F.oldUdhaarWarnings(aged, TODAY).length, 1)
  aged.udhaarWarnSnooze = { 'person-old': '2026-12-20' }
  eq('snooze respected', F.oldUdhaarWarnings(aged, TODAY).length, 0)
  aged.udhaarWarnSnooze = { 'person-old': '2026-12-10' }
  eq('snooze expired fires again', F.oldUdhaarWarnings(aged, TODAY).length, 1)
  aged.transactions.push(tx({ type: 'khata', amount: 100000, date: '2026-12-14', khataPersonId: 'person-old', khataDirection: 'received' }))
  eq('settled no age', F.personUdhaarAge(aged, 'person-old', TODAY), null)
  eq('settled no warning', F.oldUdhaarWarnings(aged, TODAY).length, 0)

  console.log('== Busiest day + spending time ==')
  const wd = baseData()
  wd.transactions.push(
    tx({ amount: 30000, categoryId: 'cat-food', date: '2026-12-11' }), // Friday
    tx({ amount: 20000, categoryId: 'cat-food', date: '2026-12-04' }), // Friday
    tx({ amount: 10000, categoryId: 'cat-food', date: '2026-12-14' }), // Monday
  )
  const busiest = F.busiestDay(wd, 3, TODAY)
  eq('busiest is Friday', busiest.day, 'Fri')
  eq('busiest total exact', busiest.total, 50000)
  eq('day part 4am night', F.dayPartOf(new Date(2026, 11, 15, 4, 0).getTime()), 'Night')
  eq('day part 5am morning', F.dayPartOf(new Date(2026, 11, 15, 5, 0).getTime()), 'Morning')
  eq('day part 12pm afternoon', F.dayPartOf(new Date(2026, 11, 15, 12, 0).getTime()), 'Afternoon')
  eq('day part 5pm evening', F.dayPartOf(new Date(2026, 11, 15, 17, 0).getTime()), 'Evening')
  eq('day part 9pm night', F.dayPartOf(new Date(2026, 11, 15, 21, 0).getTime()), 'Night')
  eq('no time excluded', F.dayPartOf(0), null)

  console.log('== Year savings + household ==')
  const yd = baseData()
  for (let m = 1; m <= 12; m++) {
    const ym = `2026-${String(m).padStart(2, '0')}`
    yd.transactions.push(tx({ type: 'income', amount: 100000, date: `${ym}-01`, categoryId: undefined }))
    yd.transactions.push(tx({ amount: 60000, categoryId: 'cat-food', date: `${ym}-05` }))
  }
  const yearSavings = F.monthlySavings(yd, 12, TODAY)
  eq('year savings 12 months', yearSavings.length, 12)
  eq('year savings each month exact', yearSavings.every((s) => s.saved === 40000), true)
  eq('year cumulative exact', yearSavings[yearSavings.length - 1].cumulative, 480000)
  const famH = baseData()
  famH.familyMembers.push({ id: 'm2', name: 'Wife', color: '#db2777', createdAt: 1 })
  famH.transactions.push(
    tx({ amount: 70000, categoryId: 'cat-food', date: '2026-12-03' }),
    tx({ amount: 30000, categoryId: 'cat-grocery', date: '2026-12-04', memberId: 'm2' }),
  )
  const household = F.householdSummary(famH, '2026-12')
  eq('household total exact', household.total, 100000)
  eq('household shares sum to total', household.shares.reduce((s, x) => s + x.spent, 0), 100000)
  eq('household pct exact', household.shares.find((s) => s.memberId === 'm2').pct, 30)

  console.log('== Group Money ==')
  const shares = groups.equalShares(10000, ['a', 'b', 'c'])
  eq('equal split remainder first members', `${shares.a},${shares.b},${shares.c}`, '3334,3333,3333')
  eq('equal split sums exact', shares.a + shares.b + shares.c, 10000)
  const group = {
    id: 'grp1', name: 'Trip', createdAt: 1,
    members: [{ id: 'a', name: 'Ali' }, { id: 'b', name: 'Bilal' }, { id: 'c', name: 'Chand' }],
    expenses: [groups.buildGroupExpense({ id: 'ge1', paidBy: 'a', amount: 90000, note: 'food', date: '2026-12-10', memberIds: ['a', 'b', 'c'] })],
    settles: [],
  }
  const balances = groups.groupBalances(group)
  eq('group balances net zero', balances.reduce((s, b) => s + b.balance, 0), 0)
  eq('payer balance exact', balances.find((b) => b.memberId === 'a').balance, 60000)
  const suggestions = groups.settleSuggestions(group)
  eq('settle suggestions count', suggestions.length, 2)
  eq('settle suggestion amounts', suggestions.every((s) => s.amount === 30000 && s.to === 'a'), true)
  eq('custom shares ok', groups.customSharesOk(10000, { a: 5000, b: 5000 }), true)
  eq('custom shares bad sum', groups.customSharesOk(10000, { a: 5000, b: 4000 }), false)

  console.log('== Coming expenses ==')
  const cd = baseData()
  cd.comingExpenses.push(
    { id: 'c1', name: 'School fees', amount: 1500000, date: '2026-12-22', createdAt: 1 },
    { id: 'c2', name: 'Eid shopping', amount: 2000000, date: '2027-03-20', createdAt: 1 },
    { id: 'c3', name: 'Bike repair', amount: 300000, date: '2026-12-10', createdAt: 1 },
  )
  eq('coming total exact', coming.comingTotal(cd), 3800000)
  eq('coming sorted soonest first', coming.comingSorted(cd)[0].id, 'c3')
  eq('days until exact', coming.daysUntil('2026-12-22', TODAY), 7)
  eq('coming soon within 7 days (incl past)', coming.comingSoon(cd, TODAY).length, 2)

  console.log('== Gullak ==')
  const gd = baseData()
  gd.transactions.push(gullak.buildGullakDeposit({ amount: 20000, walletId: 'wallet-cash', date: '2026-12-05' }))
  gd.transactions.push(gullak.buildGullakDeposit({ amount: 10000, walletId: 'wallet-cash', date: '2026-12-06' }))
  eq('gullak balance exact', gullak.gullakBalance(gd), 30000)
  eq('gullak wallet down', walletBalance(gd, 'wallet-cash'), 3000000 - 30000)
  eq('gullak not in pace spent', computePace(gd, TODAY).spent, 0)
  const gst = gullak.gullakStatus(gd, TODAY)
  eq('gullak locked mid-cycle', gst.locked, true)
  eq('gullak days left exact', gst.daysLeft, 16)
  const openTxs = gullak.buildGullakOpen(gd, { walletId: 'wallet-cash', date: '2026-12-15' })
  gd.transactions.push(...openTxs)
  eq('gullak opened to zero', gullak.gullakBalance(gd), 0)
  eq('gullak wallet restored', walletBalance(gd, 'wallet-cash'), 3000000)
  eq('gullak empty open no txs', gullak.buildGullakOpen(gd, { walletId: 'wallet-cash', date: '2026-12-15' }).length, 0)

  console.log('== Biggest purchase + repeat + salary card ==')
  const bd = baseData()
  bd.transactions.push(
    tx({ amount: 99900, categoryId: 'cat-other', date: '2026-12-08', note: 'too old' }),
    tx({ amount: 50000, categoryId: 'cat-food', date: '2026-12-09', note: 'boundary in' }),
    tx({ amount: 40000, categoryId: 'cat-food', date: '2026-12-15', note: 'today' }),
  )
  eq('biggest in 7 days (day -7 out, day -6 in)', F.biggestPurchase(bd, TODAY).note, 'boundary in')
  const rd = baseData()
  rd.transactions.push(
    tx({ amount: 10000, categoryId: 'cat-food', date: '2026-12-13', note: 'Chai' }),
    tx({ amount: 10000, categoryId: 'cat-food', date: '2026-12-14', note: 'chai' }),
    tx({ amount: 50000, categoryId: 'cat-fuel', date: '2026-12-14', note: 'petrol' }),
  )
  const freq = F.frequentExpenses(rd)
  eq('frequent grouped case-insensitive', freq.length, 1)
  eq('frequent count exact', freq[0].count, 2)
  const repeat = F.buildRepeatExpense(rd.transactions[0], '2026-12-15')
  eq('repeat amount exact', repeat.amount, 10000)
  eq('repeat today date', repeat.date, '2026-12-15')
  rd.transactions.push(repeat)
  eq('repeat counts in pace', computePace(rd, TODAY).spent, 10000 + 10000 + 50000 + 10000)
  const sc = baseData()
  sc.transactions.push(
    tx({ type: 'income', amount: 8000000, date: '2026-12-01', categoryId: undefined }),
    tx({ amount: 100000, categoryId: 'cat-food', date: '2026-12-05' }),
    tx({ type: 'goal', amount: 50000, date: '2026-12-06', goalId: 'g1', goalDirection: 'in' }),
    tx({ type: 'khata', amount: 20000, date: '2026-12-07', khataPersonId: 'px', khataDirection: 'gave' }),
  )
  const salaryCardData = F.salaryCard(sc, TODAY)
  eq('salary card income', salaryCardData.income, 8000000)
  eq('salary card spent', salaryCardData.spent, 100000)
  eq('salary card saved', salaryCardData.saved, 50000)
  eq('salary card udhaar given', salaryCardData.udhaarGiven, 20000)
  eq('salary card left exact', salaryCardData.left, 8000000 - 100000 - 50000 - 20000)

  console.log('== Savings ladder + tips ==')
  const ld = baseData()
  ld.savingsLadder = { startAmount: 100000, stepAmount: 10000, startMonth: '2026-10' }
  ld.transactions.push(
    tx({ type: 'income', amount: 500000, date: '2026-10-01', categoryId: undefined }),
    tx({ amount: 380000, categoryId: 'cat-food', date: '2026-10-05' }),
    tx({ type: 'income', amount: 500000, date: '2026-11-01', categoryId: undefined }),
    tx({ amount: 400000, categoryId: 'cat-food', date: '2026-11-05' }),
  )
  const ladder = F.savingsLadder(ld, TODAY)
  eq('ladder month 1 target', ladder[0].target, 100000)
  eq('ladder month 2 target rises', ladder[1].target, 110000)
  eq('ladder actual month 1', ladder[0].actual, 120000)
  eq('ladder met month 1', ladder[0].met, true)
  eq('ladder missed month 2', ladder[1].met, false)
  eq('tip same day same', tips.tipForDate(TODAY) === tips.tipForDate(TODAY), true)
  check('tip next day different', tips.tipForDate(TODAY) !== tips.tipForDate(new Date(2026, 11, 16)))
  const tipData = baseData()
  tipData.transactions.push(tx({ amount: 90000, categoryId: 'cat-food', date: '2026-12-03' }), tx({ amount: 10000, categoryId: 'cat-fuel', date: '2026-12-04' }))
  check('data tip picks top category', (tips.dataTip(tipData, TODAY) ?? '').includes('Food'))

  console.log('== Star days + year card + day card + video frames ==')
  const std = baseData()
  std.monthlyBudget = 3100000 // Dec: 31 days → daily limit Rs 1,000 = 100000 paisa
  std.transactions.push(
    tx({ amount: 50000, categoryId: 'cat-food', date: '2026-12-02' }),
    tx({ amount: 150000, categoryId: 'cat-food', date: '2026-12-03' }),
    tx({ amount: 20000, categoryId: 'cat-food', date: '2026-12-04' }),
  )
  const starMap = new Map(F.starDaysInMonth(std, '2026-12', TODAY).map((s) => [s.date, s.star]))
  eq('within limit star', starMap.get('2026-12-02'), true)
  eq('over limit no star', starMap.get('2026-12-03'), false)
  eq('zero spend day star', starMap.get('2026-12-01'), true)
  const least = F.leastSpendingDay(std, '2026-12', TODAY)
  eq('least spending day (tie -> earliest)', least.date, '2026-12-01')
  const noBudget = baseData(); noBudget.monthlyBudget = 0
  eq('no budget no stars', F.starCountInMonth(noBudget, '2026-12', TODAY), 0)
  const yc = cards.yearCardData(yd, 2026, TODAY)
  eq('year card income exact', yc.income, 1200000)
  eq('year card spent exact', yc.spent, 720000)
  eq('year card saved exact', yc.saved, 480000)
  eq('year card top category', yc.topCategoryName, 'Food')
  const dc = cards.dayCardData(bd, '2026-12-15')
  eq('day card items', dc.items.length, 1)
  eq('day card total exact', dc.total, 40000)
  eq('day card empty day', cards.dayCardData(bd, '2026-12-01').items.length, 0)
  const frames = cards.monthVideoFrames(mcd, '2026-12', TODAY)
  check('video frames have spent figure', frames.some((f) => f.lines.some((l) => l.includes('1,750'))))
  check('video frames empty month honest', cards.monthVideoFrames(baseData(), '2026-12', TODAY).some((f) => f.lines.some((l) => l.includes('No entries'))))

  console.log('== Daily limit alarm + note search + gallery grouping ==')
  eq('crossed at exact reach', F.dailyLimitCrossed(50000, 50000, 100000), true)
  eq('not crossed below', F.dailyLimitCrossed(50000, 40000, 100000), false)
  eq('already over no fire', F.dailyLimitCrossed(120000, 10000, 100000), false)
  eq('limit zero no fire', F.dailyLimitCrossed(0, 10000, 0), false)
  const nd = baseData()
  nd.transactions.push(tx({ amount: 15000, categoryId: 'cat-food', date: '2026-12-05', note: 'biryani party' }))
  eq('note searchable', F.searchExpenses(nd, 'biryani').matches.length, 1)
  const galleryMod = lib('../screens/Gallery.js')
  const gd2 = baseData()
  gd2.transactions.push(
    tx({ amount: 1000, categoryId: 'cat-food', date: '2026-12-03', receiptId: 'r1' }),
    tx({ amount: 2000, categoryId: 'cat-food', date: '2026-11-03', receiptId: 'r2' }),
    tx({ amount: 3000, categoryId: 'cat-food', date: '2026-12-04' }),
  )
  eq('gallery groups by month', galleryMod.expensePhotosInMonth(gd2.transactions, '2026-12').length, 1)

  console.log('== Ask Helper ==')
  const hd = baseData()
  hd.transactions.push(
    tx({ amount: 10000, categoryId: 'cat-food', date: '2026-12-15', note: 'chai' }),
    tx({ amount: 50000, categoryId: 'cat-fuel', date: '2026-12-15', note: 'petrol' }),
  )
  const beforeCount = hd.transactions.length
  const h1 = helper.parseHelperCommand('chai 100', hd)
  eq('helper chai is confirm', h1.kind, 'confirm')
  check('helper chai detail has Rs 100', h1.detail.includes('100'))
  eq('helper parse does not write', hd.transactions.length, beforeCount)
  const afterChai = h1.apply(hd)
  eq('helper confirm writes one', afterChai.transactions.length, beforeCount + 1)
  eq('helper chai amount exact', afterChai.transactions[afterChai.transactions.length - 1].amount, 10000)
  const h2 = helper.parseHelperCommand('add 500 petrol', hd)
  eq('helper petrol category', h2.apply(hd).transactions.at(-1).categoryId, 'cat-fuel')
  const h3 = helper.parseHelperCommand('add 1,500 petrol', hd)
  eq('helper comma amount', h3.apply(hd).transactions.at(-1).amount, 150000)
  const h4 = helper.parseHelperCommand('2k petrol', hd)
  eq('helper k amount', h4.apply(hd).transactions.at(-1).amount, 200000)
  const h5 = helper.parseHelperCommand('add 50000 salary', hd)
  eq('helper income type', h5.apply(hd).transactions.at(-1).type, 'income')
  const h6 = helper.parseHelperCommand('Ali ko 2000 udhaar', hd)
  const afterUdhaar = h6.apply(hd)
  eq('helper udhaar person created', afterUdhaar.people.some((p) => p.name === 'Ali'), true)
  eq('helper udhaar amount', afterUdhaar.transactions.at(-1).amount, 200000)
  const h7 = helper.parseHelperCommand('balance kitna hai?', hd)
  eq('helper balance is answer', h7.kind, 'answer')
  check('helper balance figure', h7.text.includes('129,400'))
  const h8 = helper.parseHelperCommand('food par kitna kharch hua?', hd)
  check('helper category total exact', h8.text.includes('Rs 100'))
  const h9 = helper.parseHelperCommand('delete last expense', hd)
  eq('helper delete is confirm', h9.kind, 'confirm')
  check('helper delete shows exact entry', /petrol|Fuel|chai|Food/.test(h9.detail) && h9.detail.includes('2026-12-15'))
  eq('helper delete applies', h9.apply(hd).transactions.length, beforeCount - 1)
  const h10 = helper.parseHelperCommand('delete chai', hd)
  eq('helper delete by match', h10.apply(hd).transactions.some((t) => t.note === 'chai'), false)
  const h11 = helper.parseHelperCommand('set food budget 15000', hd)
  eq('helper budget set', h11.apply(hd).budgets['cat-food'], 1500000)
  const h12 = helper.parseHelperCommand('open reports', hd)
  eq('helper open screen', h12.kind === 'open' && h12.view === 'reports', true)
  const h13 = helper.parseHelperCommand('how to add a bill?', hd)
  check('helper how-to answer', h13.kind === 'answer' && h13.text.includes('Bills'))
  const h14 = helper.parseHelperCommand('what can you do?', hd)
  check('helper capabilities list', h14.kind === 'answer' && h14.text.includes('Add expense'))
  const h15 = helper.parseHelperCommand('xyzzy plugh', hd)
  eq('helper unknown honest', h15.kind, 'unknown')
  eq('helper no writes happened on hd', hd.transactions.length, beforeCount)

  console.log('== Month SMS + photo stamp + urdu names ==')
  const smsText = sms.monthSmsText(mcd, '2026-12')
  check('sms income figure', smsText.includes('80,000'))
  check('sms spent figure', smsText.includes('1,750'))
  check('sms top category', smsText.includes('Food'))
  eq('sms link format', sms.monthSmsLink('0300 1234567', 'hello world'), 'sms:+923001234567?&body=hello%20world')
  const stampLines = stampTextLines(150000, 'Food', '15 Dec 2026')
  eq('stamp amount line', stampLines[0], 'Rs 1,500')
  eq('stamp sub line', stampLines[1], 'Food · 15 Dec 2026')
  const fresh = newAppData({ profileName: 'T', salary: 1, cycleDay: 1, wallets: defaultWallets() })
  eq('urdu name default food', fresh.categories.find((c) => c.id === 'cat-food').urduName, 'کھانا')
  eq('urdu name default fuel', fresh.categories.find((c) => c.id === 'cat-fuel').urduName, 'پٹرول')

  console.log('== Urdu speech ==')
  eq('urdu words 500', urdu.urduNumberWords(500), 'پانچ سو')
  eq('urdu words 2500', urdu.urduNumberWords(2500), 'دو ہزار پانچ سو')
  eq('urdu words 150000', urdu.urduNumberWords(150000), 'ایک لاکھ پچاس ہزار')
  eq('urdu words 100', urdu.urduNumberWords(100), 'ایک سو')
  eq('spoken amount', urdu.spokenAmountUrdu(50000), 'پانچ سو روپے')
  const spokenToday = urdu.spokenAnswerUrdu(hd, 'todaySpent', TODAY)
  check('spoken today has urdu figure', spokenToday.includes('چھ سو روپے'))
  const spokenWmg = urdu.spokenAnswerUrdu(mcd, 'whereMoneyWent', TODAY)
  check('spoken where-money-went has urdu', /[\u0600-\u06FF]/.test(spokenWmg) && spokenWmg.includes('ایک ہزار دو سو پچاس'))
  eq('chunk sentences', urdu.chunkSentences('ایک۔ دو۔ تین۔').length, 3)
  const fakeVoices = [
    { name: 'English US', lang: 'en-US' },
    { name: 'Urdu Basic', lang: 'ur-PK' },
    { name: 'Google Urdu', lang: 'ur-PK' },
  ]
  eq('voice picker prefers natural urdu', urdu.pickUrduVoice(fakeVoices).name, 'Google Urdu')
  eq('voice picker none', urdu.pickUrduVoice([{ name: 'English', lang: 'en-US' }]), null)

  console.log('== Chat client helpers (pure) ==')
  eq('normalize 03xx', chatLib.normalizeChatPhone('0300 1234567'), '+923001234567')
  eq('normalize +92 spaced', chatLib.normalizeChatPhone('+92 300 1234567'), '+923001234567')
  eq('normalize 92 no plus', chatLib.normalizeChatPhone('923001234567'), '+923001234567')
  check('invite text has link', chatLib.inviteText().includes('https://asantechpvt-eng.github.io/asaan-hisab/'))
  check('invite whatsapp format', chatLib.inviteWhatsAppLink('0300 1234567').startsWith('https://wa.me/923001234567?text='))
  check('invite sms format', chatLib.inviteSmsLink('0300 1234567').startsWith('sms:+923001234567?&body='))
  const hash = await chatLib.hashPhone('+923001234567')
  eq('hash is sha256 of normalized', hash, createHash('sha256').update('+923001234567').digest('hex'))

  console.log('== Only Expenses Mode (logic) ==')
  const om = migrateData({ ...JSON.parse(JSON.stringify(baseData())), onlyExpensesMode: true })
  eq('mode persists in migration', om.onlyExpensesMode, true)
  om.transactions.push(tx({ amount: 25000, categoryId: 'cat-food', date: '2026-12-15' }))
  eq('mode expense counts in pace when off', computePace({ ...om, onlyExpensesMode: false }, TODAY).spent, 25000)

  console.log('== Freemium gates (v1.5.0 features use paidUnlocked) ==')
  const freeData150 = baseData()
  freeData150.trialStartedAt = Date.now() - 10 * 24 * 60 * 60 * 1000
  freeData150.paidUntil = undefined
  eq('free after trial locked', plan.paidUnlocked(freeData150), false)
  const trialData150 = baseData()
  trialData150.trialStartedAt = Date.now()
  eq('trial unlocked', plan.paidUnlocked(trialData150), true)
  const paidData150 = baseData()
  paidData150.paidUntil = '2027-12-31'
  eq('paid unlocked', plan.paidUnlocked(paidData150), true)

  console.log('== Monthly Fixed Expenses (recurring) ==')
  const recurring = lib('recurring.js')
  const recd = baseData()
  const rentRule = { id: 'rule-rent', name: 'House Rent', amount: 2500000, categoryId: 'cat-rent', walletId: 'wallet-bank', dayOfMonth: 5, startMonth: '2026-12', active: true, generatedMonths: [], createdAt: 1 }
  recd.recurringRules.push(rentRule)
  const beforeDay = recurring.runRecurringRules(recd, new Date(2026, 11, 4))
  eq('recurring before day creates none', beforeDay.created.length, 0)
  const onDay = recurring.runRecurringRules(recd, new Date(2026, 11, 5))
  eq('recurring on day creates one', onDay.created.length, 1)
  eq('recurring entry date exact', onDay.created[0].date, '2026-12-05')
  eq('recurring entry tagged auto', onDay.created[0].tags.includes('auto'), true)
  const reopen = recurring.runRecurringRules(onDay.data, new Date(2026, 11, 20))
  eq('recurring reopen no dup', reopen.created.length, 0)
  eq('recurring counts in pace', computePace(onDay.data, TODAY).spent, 2500000)
  // Deleted auto entry is not recreated
  const afterDelete = { ...onDay.data, transactions: onDay.data.transactions.filter((t) => !t.recurringId) }
  eq('recurring deleted not recreated', recurring.runRecurringRules(afterDelete, new Date(2026, 11, 25)).created.length, 0)
  // Backfill missed months
  const backfillData = baseData()
  backfillData.recurringRules.push({ ...rentRule, id: 'rule-bf', startMonth: '2026-09', generatedMonths: [] })
  const backfill = recurring.runRecurringRules(backfillData, TODAY)
  eq('recurring backfill Sep-Dec = 4', backfill.created.length, 4)
  eq('recurring backfill dates', backfill.created.map((t) => t.date).join(','), '2026-09-05,2026-10-05,2026-11-05,2026-12-05')
  // Paused rule creates nothing
  const pausedData = baseData()
  pausedData.recurringRules.push({ ...rentRule, id: 'rule-paused', active: false })
  eq('recurring paused creates none', recurring.runRecurringRules(pausedData, TODAY).created.length, 0)
  eq('recurring next date after generated', recurring.nextRecurringDate(onDay.data.recurringRules[0], new Date(2026, 11, 20)), '2027-01-05')
  eq('recurring next date paused null', recurring.nextRecurringDate({ ...rentRule, active: false }, TODAY), null)


  const cardBillLib = lib('cardBill.js')
  const excelLib = lib('excelExport.js')

  console.log('== Labels ==')
  const labd = baseData()
  labd.transactions.push(
    tx({ amount: 30000, categoryId: 'cat-food', date: '2026-12-03', note: 'lunch', tags: ['Outside'] }),
    tx({ amount: 20000, categoryId: 'cat-food', date: '2026-12-04', note: 'dinner', tags: ['Outside', 'Friend'] }),
    tx({ amount: 10000, categoryId: 'cat-grocery', date: '2026-12-05', note: 'milk', tags: ['Home'] }),
    tx({ amount: 5000, categoryId: 'cat-food', date: '2026-11-05', note: 'old', tags: ['Outside'] }),
  )
  const lt = F.labelTotals(labd, '2026-12')
  eq('label Outside total exact', lt.find((l) => l.label === 'Outside').total, 50000)
  eq('label Friend total exact', lt.find((l) => l.label === 'Friend').total, 20000)
  eq('label Home total exact', lt.find((l) => l.label === 'Home').total, 10000)
  eq('label filter by tag', labd.transactions.filter((t) => t.tags.includes('Outside')).length, 3)
  check('label searchable in Find Spending', F.searchExpenses(labd, 'Outside').matches.length >= 2)
  check('allLabels has defaults + custom', F.allLabels(labd).includes('Home') && F.allLabels(labd).includes('Outside'))

  console.log('== Card Bill Money ==')
  const cbd = baseData()
  cbd.cardBill = { amount: 4500000, dueDate: '2026-12-18' }
  cbd.transactions.push(cardBillLib.buildReserveAdd({ amount: 2000000, walletId: 'wallet-cash', date: '2026-12-10' }))
  eq('card bill reserved exact', cardBillLib.cardBillReserved(cbd), 2000000)
  eq('card bill wallet down', walletBalance(cbd, 'wallet-cash'), 3000000 - 2000000)
  eq('card bill not in pace spent', computePace(cbd, TODAY).spent, 0)
  const cbs = cardBillLib.cardBillStatus(cbd, TODAY)
  eq('card bill days left exact', cbs.daysLeft, 3)
  eq('card bill pct exact', cbs.pct, 44)
  eq('card bill due soon', cbs.dueSoon, true)
  const releases = cardBillLib.buildReserveRelease(cbd, { walletId: 'wallet-cash', date: '2026-12-15' })
  cbd.transactions.push(...releases)
  eq('card bill released to zero', cardBillLib.cardBillReserved(cbd), 0)
  eq('card bill wallet restored', walletBalance(cbd, 'wallet-cash'), 3000000)
  eq('card bill status null without bill', cardBillLib.cardBillStatus(baseData(), TODAY), null)

  console.log('== Excel File (CSV) ==')
  const csv = excelLib.monthCsv(mcd, '2026-12')
  check('csv summary income', csv.includes('Income (Rs),80000.00'))
  check('csv summary spent', csv.includes('Spent (Rs),1750.00'))
  check('csv header row', csv.includes('Date,Type,Category,Note,Wallet,Amount (Rs)'))
  check('csv expense row exact', csv.includes('2026-12-02,Expense,Food,,Cash,1000.00'))
  eq('csv filename', excelLib.monthCsvFileName('2026-12'), 'asaan-hisab-2026-12.csv')

  console.log('== Week Card ==')
  const wcd = baseData()
  wcd.transactions.push(
    tx({ amount: 10000, categoryId: 'cat-food', date: '2026-12-09', note: 'day -6' }),
    tx({ amount: 99900, categoryId: 'cat-other', date: '2026-12-08', note: 'day -7 out' }),
    tx({ amount: 30000, categoryId: 'cat-food', date: '2026-12-15', note: 'today big' }),
    tx({ amount: 5000, categoryId: 'cat-fuel', date: '2026-12-15', note: 'today small' }),
  )
  const wc = cards.weekCardData(wcd, TODAY)
  eq('week card total exact (7 days)', wc.total, 45000)
  eq('week card 7 days', wc.days.length, 7)
  eq('week card today total', wc.days[6].total, 35000)
  eq('week card top category', wc.topCategoryName, 'Food')
  eq('week card biggest exact', wc.biggestAmount, 30000)

  console.log(`\nRESULT: ${passed} passed, ${failed} failed`)
  process.exit(failed > 0 ? 1 : 0)
}

main().catch((e) => { console.error(e); process.exit(1) })
