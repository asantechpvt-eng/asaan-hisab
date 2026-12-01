import { useEffect, useMemo, useState } from 'react'
import type { FeatureView } from '../lib/types'
import { useStore } from '../lib/store'
import { computePace, salaryWarning, spentByCategory, totalBalance } from '../lib/pace'
import { billsNeedingAttention, currentMonth, goalBalance, khataTotals, monthLabel, monthSummary, oldUdhaarWarnings, roundUpSavedInMonth, savingsTargetStatus, shiftMonth } from '../lib/features'
import { approvedNews, unseenNews } from '../lib/news'
import { comingSoon, comingTotal } from '../lib/coming'
import { todaysTip } from '../lib/tips'
import { monthSmsLink, monthSmsText } from '../lib/sms'
import { cardBillStatus } from '../lib/cardBill'
import { chatReady } from '../lib/chat'
import { DEFAULT_CITY, fetchNamazDay, formatTime12, namazCacheFresh, nextPrayer, readNamazCache, writeNamazCache, type NamazDay } from '../lib/namaz'
import { fetchRates, formatRateRs, readRatesCache, type RatesData } from '../lib/rates'
import { fetchCricket, matchScoreLine, readCricketCache, type CricketData } from '../lib/cricket'
import { PosOfferCard } from './Shop'
import { speechSupported, stopSpeaking, todayExpensesSpeechText } from '../lib/assistant'
import { speakUrdu, todayExpensesSpeechUrdu } from '../lib/urduSpeech'
import { generateInsights } from '../lib/insights'
import { generateMonthlyReport } from '../lib/report'
import { computeStreak, noSpendStatus } from '../lib/streak'
import { monthlyScore, scoreLine } from '../lib/score'
import { getPlanInfo, paidUnlocked } from '../lib/plan'
import { formatDateLabel, formatPKR, todayISO } from '../lib/format'
import { Avatar, Card, EmptyState, HeroCard, HeroPill, IconTile, MiniStat, ModeToggle, PaceRing, Pill, ProgressBar, SectionHeader } from '../components/ui'
import { Icon, type IconName } from '../components/icons'
import { DonutChart } from '../components/charts'
import { TxRow } from '../components/TxRow'

interface HomeProps {
  onOpenActivity: () => void
  onOpenBudgets: () => void
  onOpenWallets: () => void
  onOpenSettings: () => void
  onNavigate: (view: FeatureView) => void
  onAdd: (type: 'expense' | 'income') => void
}

export function HomeScreen({ onOpenActivity, onOpenBudgets, onOpenWallets, onOpenSettings, onNavigate, onAdd }: HomeProps) {
  const { data, update } = useStore()
  const [hideAmounts, setHideAmounts] = useState(false)

  // Daily shortcuts (Namaz / Rates / Cricket): saved copies show at once,
  // fresh copies load quietly in the background.
  const namazCity = data.namazCity || DEFAULT_CITY
  const [namazDay, setNamazDay] = useState<NamazDay | null>(() => readNamazCache())
  const [rates, setRates] = useState<RatesData | null>(() => readRatesCache())
  const [cricket, setCricket] = useState<CricketData | null>(() => readCricketCache())
  useEffect(() => {
    if (!namazCacheFresh(readNamazCache(), namazCity)) {
      void fetchNamazDay(namazCity).then((day) => {
        if (day) {
          writeNamazCache(day)
          setNamazDay(day)
        }
      })
    }
    void fetchRates().then(setRates)
    void fetchCricket().then((next) => {
      if (next) setCricket(next)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [namazCity])
  const nextNamaz = namazDay ? nextPrayer(namazDay) : null
  const liveMatch = cricket?.matches.find((m) => m.status === 'live') ?? null
  const pace = useMemo(() => computePace(data), [data])
  const balance = useMemo(() => totalBalance(data), [data])
  const byCategory = useMemo(() => spentByCategory(data, pace.cycle), [data, pace.cycle])
  const dueBills = useMemo(() => billsNeedingAttention(data), [data])
  const khata = useMemo(() => khataTotals(data), [data])
  const topInsight = useMemo(() => generateInsights(data)[0], [data])
  const monthlyReport = useMemo(() => generateMonthlyReport(data, currentMonth()), [data])
  const topGoal = useMemo(() => {
    let best: { name: string; saved: number; target: number; pct: number; color: string } | null = null
    for (const g of data.goals) {
      const saved = goalBalance(data, g.id)
      const pct = g.targetAmount > 0 ? (saved / g.targetAmount) * 100 : 0
      if (!best || pct > best.pct) best = { name: g.name, saved, target: g.targetAmount, pct, color: g.color }
    }
    return best
  }, [data])
  const warnings = data.categories.filter((c) => {
    const limit = data.budgets[c.id]
    return limit && limit > 0 && (byCategory[c.id] ?? 0) / limit >= 0.8
  })
  const recent = [...data.transactions].sort((a, b) => b.createdAt - a.createdAt).slice(0, 5)
  const segments = data.categories
    .map((c) => ({ label: c.name, value: byCategory[c.id] ?? 0, color: c.color }))
    .filter((s) => s.value > 0)
    .sort((a, b) => b.value - a.value)
  const savedThisCycle = pace.income - pace.spent
  const todayLabel = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const statusTone = pace.status === 'Over Budget' ? 'red' : pace.status === 'Spending Too Fast' ? 'amber' : 'green'
  const masked = (value: string) => (hideAmounts ? 'Rs ••••' : value)
  const salaryDayLabel = pace.cycle.endExclusive.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  const cycleKey = `${pace.cycle.start.getFullYear()}-${String(pace.cycle.start.getMonth() + 1).padStart(2, '0')}-${String(pace.cycle.start.getDate()).padStart(2, '0')}`
  const salarySplitPending = data.salary > 0 && data.salarySplitAppliedFor !== cycleKey
  const unlocked = paidUnlocked(data)
  const plan = getPlanInfo(data)
  const streak = useMemo(() => computeStreak(data), [data])
  const noSpend = useMemo(() => noSpendStatus(data), [data])
  const score = useMemo(() => (unlocked ? monthlyScore(data, currentMonth()) : null), [data, unlocked])
  const roundUpSaved = useMemo(() => roundUpSavedInMonth(data, currentMonth()), [data])
  const savingsTarget = useMemo(() => (unlocked ? savingsTargetStatus(data) : null), [data, unlocked])
  const [speakText, setSpeakText] = useState('')
  const [speaking, setSpeaking] = useState(false)

  function listenToday() {
    const text = todayExpensesSpeechText(data)
    setSpeakText(text)
    if (speechSupported()) {
      setSpeaking(true)
      speakUrdu(todayExpensesSpeechUrdu(data))
      // Clear the "speaking" state when the voice finishes (best-effort).
      const check = window.setInterval(() => {
        if (!window.speechSynthesis.speaking) {
          setSpeaking(false)
          window.clearInterval(check)
        }
      }, 400)
    }
  }

  // Home quick actions: daily essentials only. Everything else lives
  // in its section in Settings (Money / People / Reports / Shop / Help).
  const quickActions: { label: string; icon: IconName; color: string; onClick: () => void }[] = [
    { label: 'Add Income', icon: 'arrowDown', color: '#007D51', onClick: () => onAdd('income') },
    { label: 'Add Expense', icon: 'arrowUp', color: '#e11d48', onClick: () => onAdd('expense') },
    { label: 'Move Money', icon: 'swap', color: '#2563eb', onClick: onOpenWallets },
    { label: 'Bills', icon: 'receipt', color: '#7c3aed', onClick: () => onNavigate('bills') },
    { label: 'Goals', icon: 'target', color: '#d97706', onClick: () => onNavigate('goals') },
    ...(chatReady() ? [{ label: 'Chat', icon: 'chat' as IconName, color: '#007D51', onClick: () => onNavigate('chat') }] : []),
    { label: 'Reports', icon: 'chart', color: '#0891b2', onClick: () => onNavigate('reports') },
    { label: 'All Features', icon: 'grid', color: '#130B59', onClick: () => onNavigate('allfeatures') },
  ]

  const warning = useMemo(() => (unlocked ? salaryWarning(data) : null), [data, unlocked])
  const newsItems = useMemo(() => approvedNews(data.newsCache ?? []), [data.newsCache])
  const newNews = useMemo(() => unseenNews(data.newsCache ?? [], data.newsSeenIds), [data.newsCache, data.newsSeenIds])
  const [showPosInfo, setShowPosInfo] = useState(false)

  // Month-end card: last finished month's result, shown once.
  const prevMonth = shiftMonth(currentMonth(), -1)
  const prevSummary = useMemo(() => monthSummary(data, prevMonth), [data, prevMonth])
  const showMonthEnd = unlocked && data.monthEndSeenFor !== prevMonth && (prevSummary.income > 0 || prevSummary.expense > 0)

  // Today's Tip (one per day, dismissible for the day)
  const todayKey = todayISO()
  const tip = useMemo(() => todaysTip(data), [data])
  const showTip = unlocked && data.tipSeenFor !== todayKey

  // Old money warning (30+ days, snooze respected)
  const oldWarnings = useMemo(() => (unlocked ? oldUdhaarWarnings(data) : []), [data, unlocked])

  // Coming big expenses: keep-aside total + near items
  const keepAside = useMemo(() => comingTotal(data), [data])
  const nearComing = useMemo(() => comingSoon(data), [data])

  // Savings Day
  const isSavingsDay = unlocked && data.savingsDay != null && new Date().getDay() === data.savingsDay

  // Only Expenses Mode: clean minimal screen — big Add Expense,
  // today's total, recent expenses. No pace hero, insights, shop or
  // chat entries. History stays reachable from the bottom tabs.
  if (data.onlyExpensesMode) {
    const todayTotal = data.transactions.filter((t) => t.type === 'expense' && t.date === todayKey).reduce((s, t) => s + t.amount, 0)
    const recentExpenses = [...data.transactions].filter((t) => t.type === 'expense').sort((a, b) => b.createdAt - a.createdAt).slice(0, 10)
    return (
      <div className="space-y-4">
        <header>
          <div className="text-[13px] font-medium text-gray-500">Hello,</div>
          <div className="truncate text-[22px] font-extrabold leading-tight tracking-tight text-[#222222]">{data.profileName || 'Welcome'}</div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold text-gray-400">
            <Icon name="calendar" size={12} strokeWidth={2.2} />
            {todayLabel}
          </div>
        </header>
        <HeroCard className="relative overflow-hidden">
          <div aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/10" />
          <div aria-hidden className="pointer-events-none absolute -bottom-14 -left-8 h-32 w-32 rounded-full bg-white/5" />
          <div className="relative">
            <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">Spent Today</div>
            <div className="mt-1.5 text-[34px] font-extrabold leading-none tracking-tight">{formatPKR(todayTotal)}</div>
          </div>
        </HeroCard>
        <button
          type="button"
          onClick={() => onAdd('expense')}
          className="flex w-full items-center justify-center gap-2.5 rounded-[20px] bg-[#007D51] px-4 py-5 text-lg font-extrabold text-white shadow-[0_10px_28px_rgba(0,125,81,0.35)] transition active:scale-[0.98]"
        >
          <Icon name="plus" size={24} strokeWidth={2.6} /> Add Expense
        </button>
        <Card>
          <SectionHeader title="Recent Expenses" actionLabel="See all" onAction={onOpenActivity} />
          {recentExpenses.length === 0 ? (
            <p className="mt-2 text-sm text-gray-500">No expenses yet. Tap Add Expense to write your first one.</p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {recentExpenses.map((t) => (
                <TxRow key={t.id} tx={t} />
              ))}
            </div>
          )}
        </Card>
        <button type="button" onClick={onOpenSettings} className="block w-full text-center text-sm font-bold text-[#007D51]">
          Full app is in Settings — Only Expenses Mode is on
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Greeting header */}
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[13px] font-medium text-gray-500">Hello,</div>
          <div className="truncate text-[22px] font-extrabold leading-tight tracking-tight text-[#222222]">{data.profileName || 'Welcome'}</div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold text-gray-400">
            <Icon name="calendar" size={12} strokeWidth={2.2} />
            {todayLabel}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2.5 pt-1">
          <Pill tone={statusTone}>{pace.status}</Pill>
          <span className="rounded-full shadow-[0_4px_14px_rgba(19,11,89,0.18)] ring-2 ring-white">
            <Avatar name={data.profileName} size={40} />
          </span>
        </div>
      </header>

      {/* Mode switch: Personal ⇄ My Shop — always visible */}
      <ModeToggle mode="personal" onChange={(m) => { if (m === 'shop') onNavigate('shop') }} />

      {/* Salary pace hero: "How much can I spend today?" (Paid Plan feature) */}
      {pace.budget > 0 && unlocked ? (
        <HeroCard className="relative overflow-hidden">
          <div aria-hidden className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-white/10" />
          <div aria-hidden className="pointer-events-none absolute -bottom-16 -left-10 h-36 w-36 rounded-full bg-white/5" />
          <div className="relative flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
              Today's Limit
            </div>
            <button
              type="button"
              onClick={() => setHideAmounts((h) => !h)}
              aria-label={hideAmounts ? 'Show amounts' : 'Hide amounts'}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/25 backdrop-blur-sm transition active:scale-95"
            >
              <Icon name={hideAmounts ? 'eyeOff' : 'eye'} size={18} />
            </button>
          </div>
          <div className="relative mt-1 flex items-center gap-4">
            <div className="min-w-0 flex-1">
              <div className="text-[34px] font-extrabold leading-none tracking-tight">{masked(formatPKR(Math.max(0, pace.dailyAllowance)))}</div>
              <div className="mt-2.5 text-[12px] font-medium leading-relaxed text-white/80">
                {masked(formatPKR(Math.max(0, pace.remaining)))} left · {pace.cycle.remainingDays} day{pace.cycle.remainingDays === 1 ? '' : 's'} left
                <br />
                Salary day: {salaryDayLabel} · Day {pace.cycle.elapsedDays} of {pace.cycle.totalDays}
              </div>
            </div>
            <div className="shrink-0">
              <PaceRing light pct={pace.spentPct} label={`${Math.round(pace.spentPct)}%`} sub="of budget spent" size={112} />
            </div>
          </div>
          {pace.willRunOutEarly ? (
            <div className={`relative mt-3.5 flex items-start gap-2.5 rounded-2xl px-3.5 py-3 text-[13px] font-semibold leading-relaxed text-white ${pace.remaining <= 0 ? 'bg-red-500/30' : 'bg-amber-400/25'}`}>
              <Icon name="alert" size={18} className="mt-0.5 shrink-0" strokeWidth={2.1} />
              <span>
                {pace.remaining <= 0
                  ? `Budget finished — you have spent ${formatPKR(-pace.remaining)} more than your budget. Salary day is ${salaryDayLabel}.`
                  : `At this speed, money will finish on ${pace.runOutDate ? pace.runOutDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '—'} — ${pace.runOutDaysEarly} day${pace.runOutDaysEarly === 1 ? '' : 's'} before salary day.`}
              </span>
            </div>
          ) : pace.spent > 0 ? (
            <div className="relative mt-3.5 flex items-start gap-2.5 rounded-2xl bg-white/15 px-3.5 py-3 text-[13px] font-semibold leading-relaxed text-white">
              <Icon name="check" size={18} className="mt-0.5 shrink-0" strokeWidth={2.2} />
              <span>On track — at this speed, money lasts till salary day ({salaryDayLabel}).</span>
            </div>
          ) : null}
          <div className="relative mt-4 grid grid-cols-2 gap-3 border-t border-white/15 pt-4">
            <HeroPill label="Total Balance" value={masked(formatPKR(balance))} icon="wallet" />
            <HeroPill label="Spent" value={masked(formatPKR(pace.spent))} icon="arrowUp" />
          </div>
        </HeroCard>
      ) : (
        <HeroCard className="relative overflow-hidden">
          <div aria-hidden className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-white/10" />
          <div aria-hidden className="pointer-events-none absolute -bottom-16 -left-10 h-36 w-36 rounded-full bg-white/5" />
          <div className="relative flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                Total Balance
              </div>
              <div className="mt-1.5 text-[34px] font-extrabold leading-none tracking-tight">{masked(formatPKR(balance))}</div>
              <div className="mt-2 text-[12px] font-medium leading-relaxed text-white/75">
                {pace.budget > 0
                  ? 'Daily limit and smart features are in the Paid Plan — see Settings.'
                  : 'Add your monthly income in Settings to see how much you can spend each day.'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setHideAmounts((h) => !h)}
              aria-label={hideAmounts ? 'Show amounts' : 'Hide amounts'}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/25 backdrop-blur-sm transition active:scale-95"
            >
              <Icon name={hideAmounts ? 'eyeOff' : 'eye'} size={18} />
            </button>
          </div>
          <div className="relative mt-4 grid grid-cols-2 gap-3 border-t border-white/15 pt-4">
            <HeroPill label="Income" value={masked(formatPKR(pace.income))} icon="arrowDown" />
            <HeroPill label="Expenses" value={masked(formatPKR(pace.spent))} icon="arrowUp" />
          </div>
        </HeroCard>
      )}

      {/* Quick Actions — daily essentials, up top */}
      <div>
        <div className="flex items-center gap-2 px-0.5">
          <Icon name="bolt" size={15} className="shrink-0 text-[#007D51]" strokeWidth={2.2} />
          <h2 className="text-[15px] font-extrabold tracking-tight text-[#222222]">Quick Actions</h2>
        </div>
        <Card className="mt-3 !p-3">
          <div className="grid grid-cols-4 gap-x-1 gap-y-4">
            {quickActions.map((a) => (
              <button key={a.label} type="button" onClick={a.onClick} className="flex flex-col items-center gap-1.5 py-0.5 transition active:scale-95">
                <IconTile icon={a.icon} color={a.color} size={44} iconSize={20} className="rounded-[14px] shadow-[0_6px_16px_rgba(19,11,89,0.12)]" />
                <span className="text-center text-[11px] font-semibold leading-tight text-[#222222]">{a.label}</span>
              </button>
            ))}
          </div>
        </Card>
      </div>

      {/* Special Features: what makes this app different — shown first */}
      <div>
        <div className="flex items-center gap-2 px-0.5">
          <Icon name="spark" size={15} className="shrink-0 text-[#007D51]" strokeWidth={2.2} />
          <h2 className="text-[15px] font-extrabold tracking-tight text-[#222222]">Special Features</h2>
          <span className="truncate text-[11px] font-semibold text-gray-400">only in this app</span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <button type="button" onClick={() => onNavigate('khata')} className="rounded-[20px] border border-[#e6ece9] bg-white p-4 text-left shadow-[0_6px_18px_rgba(19,11,89,0.06)] transition active:scale-[0.98]">
            <IconTile icon="book" color="#130B59" size={40} iconSize={19} />
            <span className="mt-3 block text-[14px] font-extrabold leading-tight text-[#222222]">Money Given / Taken</span>
            <span className="mt-0.5 block text-[11px] font-medium leading-snug text-gray-500">Udhaar record — who gave, who took</span>
          </button>
          <button type="button" onClick={() => onNavigate('committee')} className="rounded-[20px] border border-[#e6ece9] bg-white p-4 text-left shadow-[0_6px_18px_rgba(19,11,89,0.06)] transition active:scale-[0.98]">
            <IconTile icon="users" color="#0e7490" size={40} iconSize={19} />
            <span className="mt-3 block truncate text-[14px] font-extrabold leading-tight text-[#222222]">Committee</span>
            <span className="mt-0.5 block text-[11px] font-medium leading-snug text-gray-500">Monthly BC — full record</span>
          </button>
          <button type="button" onClick={() => onNavigate('shop')} className="rounded-[20px] border border-[#e6ece9] bg-white p-4 text-left shadow-[0_6px_18px_rgba(19,11,89,0.06)] transition active:scale-[0.98]">
            <IconTile icon="store" color="#007D51" size={40} iconSize={19} />
            <span className="mt-3 block truncate text-[14px] font-extrabold leading-tight text-[#222222]">My Shop</span>
            <span className="mt-0.5 block text-[11px] font-medium leading-snug text-gray-500">Shop money, kept separate</span>
          </button>
          <button type="button" onClick={() => onNavigate('helper')} className="rounded-[20px] border border-[#e6ece9] bg-white p-4 text-left shadow-[0_6px_18px_rgba(19,11,89,0.06)] transition active:scale-[0.98]">
            <IconTile icon="mic" color="#130B59" size={40} iconSize={19} />
            <span className="mt-3 block truncate text-[14px] font-extrabold leading-tight text-[#222222]">Ask Helper</span>
            <span className="mt-0.5 block text-[11px] font-medium leading-snug text-gray-500">Say it — it does it for you</span>
          </button>
        </div>
      </div>

      {/* Daily shortcuts: Namaz, Rates, Cricket — small and clean */}
      <div>
        <div className="flex items-center gap-2 px-0.5">
          <Icon name="clock" size={15} className="shrink-0 text-[#007D51]" strokeWidth={2.2} />
          <h2 className="text-[15px] font-extrabold tracking-tight text-[#222222]">Today</h2>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <button type="button" onClick={() => onNavigate('namaz')} className="rounded-[20px] border border-[#e6ece9] bg-white p-4 text-left shadow-[0_6px_18px_rgba(19,11,89,0.06)] transition active:scale-[0.98]">
            <IconTile icon="moon" color="#007D51" size={40} iconSize={19} />
            <span className="mt-3 block truncate text-[14px] font-extrabold leading-tight text-[#222222]">Namaz Times</span>
            <span className="mt-0.5 block truncate text-[12px] font-semibold leading-snug text-[#007D51]">
              {nextNamaz ? `Next: ${nextNamaz.name} · ${formatTime12(nextNamaz.time)}` : 'Tap to see times'}
            </span>
          </button>
          <button type="button" onClick={() => onNavigate('rates')} className="rounded-[20px] border border-[#e6ece9] bg-white p-4 text-left shadow-[0_6px_18px_rgba(19,11,89,0.06)] transition active:scale-[0.98]">
            <IconTile icon="trend" color="#d97706" size={40} iconSize={19} />
            <span className="mt-3 block truncate text-[14px] font-extrabold leading-tight text-[#222222]">Today’s Rates</span>
            <span className="mt-1 block space-y-0.5 text-[11px] font-semibold leading-snug text-gray-500">
              <span className="block truncate">Dollar {rates?.usdPkr ? formatRateRs(rates.usdPkr, 2) : '—'}</span>
              <span className="block truncate">Gold {rates?.goldTolaPkr ? formatRateRs(rates.goldTolaPkr) : '—'}</span>
              <span className="block truncate">Petrol {rates?.petrolPkr ? formatRateRs(rates.petrolPkr, 2) : '—'}</span>
            </span>
          </button>
        </div>
        <button type="button" onClick={() => onNavigate('cricket')} className="mt-3 block w-full rounded-[20px] border border-[#e6ece9] bg-white p-4 text-left shadow-[0_6px_18px_rgba(19,11,89,0.06)] transition active:scale-[0.99]">
          <span className="flex items-center gap-3">
            <IconTile icon="ball" color="#130B59" size={40} iconSize={19} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-extrabold leading-tight text-[#222222]">Live Cricket</span>
              <span className="mt-0.5 block truncate text-[12px] font-semibold leading-snug text-gray-500">
                {liveMatch ? matchScoreLine(liveMatch) : 'No live match right now'}
              </span>
            </span>
            {liveMatch ? <Pill tone="red">Live</Pill> : null}
            <Icon name="chevronRight" size={17} className="shrink-0 text-gray-300" strokeWidth={2.2} />
          </span>
        </button>
      </div>

      {/* Plan chip */}
      {plan.status === 'trial' ? (
        <button type="button" onClick={onOpenSettings} className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-full border border-amber-200 bg-amber-100 px-4 py-2 text-xs font-extrabold text-amber-800 shadow-sm transition active:scale-[0.99]">
          <Icon name="clock" size={14} strokeWidth={2.2} />
          Free trial — {plan.trialHoursLeft} hour{plan.trialHoursLeft === 1 ? '' : 's'} left · all features open
        </button>
      ) : plan.status === 'free' ? (
        <button type="button" onClick={onOpenSettings} className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-full border border-[#130B59]/15 bg-[#130B59]/10 px-4 py-2 text-xs font-extrabold text-[#130B59] shadow-sm transition active:scale-[0.99]">
          <Icon name="lock" size={14} strokeWidth={2.2} />
          Free plan — tap to unlock all features
        </button>
      ) : null}

      {/* One-time question: Do you run a shop? (asked once, never again) */}
      {data.runsShop === undefined ? (
        <Card className="!p-4">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#007D51]/10 text-[#007D51]">
              <Icon name="store" size={21} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-extrabold text-[#222222]">Do you run a shop?</div>
              <p className="mt-0.5 text-[13px] leading-relaxed text-gray-500">If yes, we will show you shop tools made for you.</p>
            </div>
            <button type="button" onClick={() => void update({ ...data, runsShop: false })} aria-label="No, hide this" className="shrink-0 rounded-full bg-gray-100 p-1.5 text-gray-500 transition active:scale-95">
              <Icon name="x" size={14} strokeWidth={2.2} />
            </button>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => { void update({ ...data, runsShop: true }); setShowPosInfo(true) }}
              className="rounded-full bg-[#007D51] px-4 py-3 text-sm font-extrabold text-white transition active:scale-[0.98]"
            >
              Yes, I Do
            </button>
            <button type="button" onClick={() => void update({ ...data, runsShop: false })} className="rounded-full bg-[#eef3f0] px-4 py-3 text-sm font-extrabold text-[#130B59] transition active:scale-[0.98]">
              No
            </button>
          </div>
        </Card>
      ) : null}
      {showPosInfo ? (
        <>
          <PosOfferCard />
          <button type="button" onClick={() => onNavigate('shop')} className="block w-full text-left">
            <div className="flex items-center gap-3.5 rounded-[20px] border border-[#007D51]/25 bg-[#e2f4ec] px-4 py-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#007D51] text-white">
                <Icon name="store" size={21} strokeWidth={2} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-extrabold text-[#14532d]">Try My Shop in this app</span>
                <span className="mt-0.5 block text-sm text-[#14532d]/70">Daily sale, shop expenses and shop credit.</span>
              </span>
              <Icon name="chevronRight" size={18} className="shrink-0 text-[#007D51]" strokeWidth={2.4} />
            </div>
          </button>
        </>
      ) : null}

      {/* Month-end card: last month's result, shown once (Paid Plan) */}
      {showMonthEnd ? (
        <Card className="!p-4">
          <div className="flex items-start gap-3">
            <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] ${prevSummary.savings >= 0 ? 'bg-[#007D51]/10 text-[#007D51]' : 'bg-amber-100 text-amber-700'}`}>
              <Icon name={prevSummary.savings >= 0 ? 'trophy' : 'info'} size={21} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-extrabold text-[#222222]">{prevSummary.savings >= 0 ? 'Well done!' : 'Last month is over'}</div>
              <p className="mt-0.5 text-[13px] leading-relaxed text-gray-600">
                {prevSummary.savings >= 0
                  ? `You saved ${formatPKR(prevSummary.savings)} in ${monthLabel(prevMonth)}.`
                  : `In ${monthLabel(prevMonth)} you spent ${formatPKR(-prevSummary.savings)} more than you earned.`}
              </p>
            </div>
            <button type="button" onClick={() => void update({ ...data, monthEndSeenFor: prevMonth })} aria-label="Hide" className="shrink-0 rounded-full bg-gray-100 p-1.5 text-gray-500 transition active:scale-95">
              <Icon name="x" size={14} strokeWidth={2.2} />
            </button>
          </div>
          {data.ownPhone ? (
            <a
              href={monthSmsLink(data.ownPhone, monthSmsText(data, prevMonth))}
              className="mt-3 flex items-center justify-center gap-2 rounded-full bg-[#007D51] px-4 py-2.5 text-sm font-extrabold text-white transition active:scale-[0.98]"
            >
              <Icon name="chat" size={16} strokeWidth={2.1} />
              Get Month SMS
            </a>
          ) : null}
          {data.ownPhone ? <p className="mt-1.5 text-center text-[11px] text-gray-400">The app will open your SMS — you tap Send.</p> : null}
        </Card>
      ) : null}

      {/* Salary-day warning: money in hand until salary day (Paid Plan) */}
      {warning && warning.visible ? (
        <div className="flex items-start gap-3 rounded-[20px] border border-amber-200 bg-amber-50 px-4 py-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-500 text-white">
            <Icon name="alert" size={21} strokeWidth={2} />
          </span>
          <div className="min-w-0">
            <div className="font-extrabold text-amber-900">Until Salary Day</div>
            <p className="mt-0.5 text-sm leading-relaxed text-amber-900/80">
              {warning.inHand <= 0
                ? `Salary in ${warning.daysToSalary} day${warning.daysToSalary === 1 ? '' : 's'}. No money is left in your wallets.`
                : `Salary in ${warning.daysToSalary} day${warning.daysToSalary === 1 ? '' : 's'}. You have ${formatPKR(warning.inHand)}. Spend max ${formatPKR(warning.dailyCap)} a day.`}
            </p>
            <p className="mt-1 text-[11px] font-medium text-amber-900/60">This is from money in your wallets. Today's Limit above is from your budget.</p>
          </div>
        </div>
      ) : null}

      {/* AsanAI News (only owner-approved items ever show) */}
      {newsItems.length > 0 ? (
        <button type="button" onClick={() => onNavigate('asanai')} className="block w-full text-left">
          <Card className="!p-4">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#007D51]/10 text-[#007D51]">
                <Icon name="megaphone" size={21} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-[15px] font-extrabold text-[#222222]">AsanAI News</span>
                  {newNews.length > 0 ? <Pill tone="green">New</Pill> : null}
                </div>
                <p className="mt-0.5 text-[13px] leading-relaxed text-gray-600">{newsItems[0].text}</p>
              </div>
              <Icon name="chevronRight" size={17} className="shrink-0 text-gray-300" strokeWidth={2.2} />
            </div>
          </Card>
        </button>
      ) : null}

      {/* Today's Tip (one per day, dismissible) */}
      {showTip ? (
        <Card className="!p-4">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#d97706]/10 text-[#d97706]">
              <Icon name="spark" size={21} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-extrabold text-[#222222]">Today’s Tip</div>
              <p className="mt-0.5 text-[13px] leading-relaxed text-gray-600">{tip}</p>
            </div>
            <button type="button" onClick={() => void update({ ...data, tipSeenFor: todayKey })} aria-label="Hide tip for today" className="shrink-0 rounded-full bg-gray-100 p-1.5 text-gray-500 transition active:scale-95">
              <Icon name="x" size={14} strokeWidth={2.2} />
            </button>
          </div>
        </Card>
      ) : null}

      {/* Old money warning: ask for it back (30+ days) */}
      {oldWarnings.length > 0 ? (
        <div className="rounded-[20px] border border-red-200 bg-red-50 px-4 py-4">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#e11d48] text-white">
              <Icon name="alert" size={21} strokeWidth={2} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-extrabold text-red-900">Ask for it back now</div>
              <p className="mt-0.5 text-sm text-red-900/80">
                {oldWarnings[0].name} owes you {formatPKR(oldWarnings[0].balance)} — {oldWarnings[0].ageDays} days old.
                {oldWarnings.length > 1 ? ` And ${oldWarnings.length - 1} more ${oldWarnings.length === 2 ? 'person' : 'people'}.` : ''}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => onNavigate('khata')} className="rounded-full bg-[#e11d48] px-4 py-2.5 text-sm font-extrabold text-white transition active:scale-95">Remind Them</button>
                <button
                  type="button"
                  onClick={() => {
                    const until = new Date(Date.now() + 7 * 86_400_000)
                    const untilKey = `${until.getFullYear()}-${`${until.getMonth() + 1}`.padStart(2, '0')}-${`${until.getDate()}`.padStart(2, '0')}`
                    void update({ ...data, udhaarWarnSnooze: { ...(data.udhaarWarnSnooze ?? {}), [oldWarnings[0].personId]: untilKey } })
                  }}
                  className="rounded-full bg-white px-4 py-2.5 text-sm font-extrabold text-red-800 transition active:scale-95"
                >
                  Remind Me in 7 Days
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Savings Day */}
      {isSavingsDay ? (
        <button type="button" onClick={() => onNavigate('gullak')} className="block w-full text-left">
          <div className="flex items-center gap-3.5 rounded-[20px] border border-[#007D51]/25 bg-[#e2f4ec] px-4 py-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#007D51] text-white">
              <Icon name="piggy" size={21} strokeWidth={2} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-extrabold text-[#14532d]">Today is your Savings Day</span>
              <span className="mt-0.5 block text-sm text-[#14532d]/70">Put a little money in your Gullak today.</span>
            </span>
            <Icon name="chevronRight" size={18} className="shrink-0 text-[#007D51]" strokeWidth={2.4} />
          </div>
        </button>
      ) : null}

      {/* Coming big expenses: keep aside (only when one is near) */}
      {keepAside > 0 && nearComing.length > 0 && unlocked ? (
        <button type="button" onClick={() => onNavigate('coming')} className="block w-full text-left">
          <Card className="!p-4">
            <div className="flex items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#b45309]/10 text-[#b45309]">
                <Icon name="calendar" size={21} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-extrabold text-[#222222]">Keep aside {formatPKR(keepAside)}</span>
                <span className="mt-0.5 block text-[13px] leading-relaxed text-gray-500">
                  {nearComing.length > 0 ? `Next: ${nearComing[0].name} on ${formatDateLabel(nearComing[0].date)}` : 'For coming big expenses'}
                </span>
              </span>
              <Icon name="chevronRight" size={17} className="shrink-0 text-gray-300" strokeWidth={2.2} />
            </div>
          </Card>
        </button>
      ) : null}

      {/* Salary Day prompt */}
      {salarySplitPending && unlocked ? (
        <button type="button" onClick={() => onNavigate('salary')} className="block w-full text-left">
          <div className="flex items-center gap-3.5 rounded-[20px] border border-[#130B59]/20 bg-[#eef0ff] px-4 py-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#130B59] text-white">
              <Icon name="cash" size={21} strokeWidth={2} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-extrabold text-[#130B59]">Salary Day — split your salary</span>
              <span className="mt-0.5 block text-sm text-[#130B59]/70">One tap sets this month's budgets from your split rules.</span>
            </span>
            <Icon name="chevronRight" size={18} className="shrink-0 text-[#130B59]" strokeWidth={2.4} />
          </div>
        </button>
      ) : null}

      {/* Set-income prompt (only until an income is saved in Settings) */}
      {data.salary <= 0 ? (
        <button type="button" onClick={onOpenSettings} className="block w-full text-left">
          <div className="flex items-center gap-3.5 rounded-[20px] border border-[#007D51]/25 bg-[#e2f4ec] px-4 py-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#007D51] text-white">
              <Icon name="cash" size={21} strokeWidth={2} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-extrabold text-[#14532d]">Add your monthly income to see how much you can spend each day</span>
              <span className="mt-0.5 block text-sm text-[#14532d]/75">Add it in Settings — it takes a few seconds, and you can change it anytime.</span>
            </span>
            <Icon name="chevronRight" size={18} className="shrink-0 text-[#007D51]" strokeWidth={2.4} />
          </div>
        </button>
      ) : null}

      {/* Card bill reminder: due soon (Paid Plan) */}
      {unlocked && cardBillStatus(data)?.dueSoon ? (
        <button type="button" onClick={() => onNavigate('cardbill')} className="block w-full text-left">
          <Card className="!p-4">
            <div className="flex items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#130B59]/10 text-[#130B59]">
                <Icon name="card" size={21} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-extrabold text-[#222222]">Card Bill Coming</span>
                <span className="mt-0.5 block text-[13px] leading-relaxed text-gray-500">
                  {(() => {
                    const cb = cardBillStatus(data)!
                    return `${formatPKR(cb.amount)} due ${formatDateLabel(cb.dueDate)} · ${formatPKR(cb.reserved)} kept aside`
                  })()}
                </span>
              </span>
              <Icon name="chevronRight" size={17} className="shrink-0 text-gray-300" strokeWidth={2.2} />
            </div>
          </Card>
        </button>
      ) : null}

      {/* Tinted mini stats */}
      <div className="grid grid-cols-3 gap-3">
        <MiniStat icon="arrowDown" label="Income" value={masked(formatPKR(pace.income))} sub="this month" bg="#e2f4ec" fg="#007D51" />
        <MiniStat icon="arrowUp" label="Expenses" value={masked(formatPKR(pace.spent))} sub="this month" bg="#fde8ee" fg="#e11d48" />
        <MiniStat icon="piggy" label="Saved" value={masked(formatPKR(savedThisCycle))} sub="income − spent" bg="#e3ebfd" fg="#2563eb" />
      </div>

      {/* Streak (free) + score / no-spend / round-up (Paid Plan) */}
      <div className="space-y-3">
        <div className="flex items-center gap-3 rounded-[18px] bg-[#fff4e5] px-4 py-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#d97706] text-white">
            <Icon name="flame" size={20} strokeWidth={2} />
          </span>
          <div className="min-w-0 flex-1 text-[13px] leading-relaxed text-[#7c4a03]">
            {streak.current > 0 ? (
              <>
                <span className="font-extrabold">Daily Streak: {streak.current} days</span> — keep it going{streak.todayDone ? '' : ' · add an entry today'}
                {streak.best > streak.current ? <span className="text-[#7c4a03]/70"> · best {streak.best} days</span> : null}
              </>
            ) : (
              <span className="font-bold">Add an entry today to start your streak</span>
            )}
          </div>
        </div>
        {unlocked && score ? (
          <button type="button" onClick={() => onNavigate('reports')} className="block w-full text-left">
            <div className="flex items-center gap-3 rounded-[18px] bg-[#f1eafd] px-4 py-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#7c3aed] text-white">
                <Icon name="target" size={20} strokeWidth={2} />
              </span>
              <div className="min-w-0 flex-1 text-[13px] leading-relaxed text-[#3b1d7a]">
                <span className="font-extrabold">Monthly Result: {score.score}/100</span> — {scoreLine(score.score)}
              </div>
              <Icon name="chevronRight" size={17} className="shrink-0 text-[#7c3aed]" strokeWidth={2.4} />
            </div>
          </button>
        ) : null}
        {unlocked ? (
          <div className="flex items-center gap-3 rounded-[18px] bg-[#e2f4ec] px-4 py-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#007D51] text-white">
              <Icon name="check" size={19} strokeWidth={2.2} />
            </span>
            <div className="min-w-0 flex-1 text-[13px] leading-relaxed text-[#14532d]">
              <span className="font-extrabold">One Day No Spend:</span>{' '}
              {noSpend.doneThisWeek
                ? `done this week (${noSpend.successDay ? formatDateLabel(noSpend.successDay) : ''})`
                : noSpend.todayClean
                  ? 'today is clean so far — one zero-spend day this week wins'
                  : 'try for one zero-spend day this week'}
              {noSpend.successfulWeeks > 0 ? <span className="text-[#14532d]/70"> · {noSpend.successfulWeeks} week{noSpend.successfulWeeks === 1 ? '' : 's'} won so far</span> : null}
            </div>
          </div>
        ) : null}
        {unlocked ? (
          <div className="rounded-[18px] bg-[#eef0ff] px-4 py-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#130B59] text-white">
                <Icon name="mic" size={19} strokeWidth={2} />
              </span>
              <div className="min-w-0 flex-1 text-[13px] font-extrabold text-[#130B59]">Listen to Spending</div>
              {speaking ? (
                <button type="button" onClick={() => { stopSpeaking(); setSpeaking(false) }} className="flex min-h-[40px] shrink-0 items-center rounded-full bg-[#e11d48] px-4 py-2 text-xs font-extrabold text-white transition active:scale-95">Stop</button>
              ) : (
                <button type="button" onClick={listenToday} className="flex min-h-[40px] shrink-0 items-center rounded-full bg-[#130B59] px-4 py-2 text-xs font-extrabold text-white transition active:scale-95">Listen</button>
              )}
            </div>
            {speakText ? <p className="mt-2.5 text-sm leading-relaxed text-[#130B59]/80">{speakText}</p> : null}
            {!speechSupported() ? <p className="mt-1.5 text-xs text-[#130B59]/60">Voice is not supported on this browser — the text above still shows.</p> : null}
          </div>
        ) : null}
        {unlocked && savingsTarget ? (
          <div className="rounded-[18px] bg-[#e2f4ec] px-4 py-3.5">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#007D51] text-white">
                <Icon name="piggy" size={20} strokeWidth={2} />
              </span>
              <div className="min-w-0 flex-1 text-[13px] leading-relaxed text-[#14532d]">
                <span className="font-extrabold">Save This Month: {formatPKR(savingsTarget.target)}</span>
                <div className="mt-0.5 text-xs text-[#14532d]/80">
                  Saved {formatPKR(Math.max(0, savingsTarget.saved))} · {savingsTarget.met ? 'Target reached — well done!' : `${formatPKR(savingsTarget.remaining)} left · save ${formatPKR(savingsTarget.dailyNeeded)}/day to reach it`}
                </div>
              </div>
            </div>
            <div className="mt-2.5"><ProgressBar pct={savingsTarget.pct} color="#007D51" /></div>
          </div>
        ) : null}
        {unlocked && data.roundUp?.enabled && roundUpSaved > 0 ? (
          <div className="flex items-center gap-3 rounded-[18px] bg-[#e3ebfd] px-4 py-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#2563eb] text-white">
              <Icon name="piggy" size={20} strokeWidth={2} />
            </span>
            <div className="min-w-0 flex-1 text-[13px] leading-relaxed text-[#1e3a8a]">
              <span className="font-extrabold">Small Savings this month: {formatPKR(roundUpSaved)}</span>
            </div>
          </div>
        ) : null}
      </div>

      {/* Budget alert strip */}
      <div className="flex items-center gap-3 rounded-[18px] bg-[#e2f4ec] px-4 py-3.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#007D51] text-white">
          <Icon name={warnings.length > 0 ? 'alert' : 'check'} size={19} strokeWidth={2.2} />
        </span>
        <div className="min-w-0 flex-1 text-[13px] leading-relaxed text-[#14532d]">
          {warnings.length > 0 ? (
            <>
              <span className="font-extrabold">Budget alert: </span>
              {warnings.map((c) => c.name).join(', ')} {warnings.length === 1 ? 'has' : 'have'} used 80% or more of the monthly limit.
            </>
          ) : (
            <>
              <span className="font-extrabold">{Math.round(pace.spentPct)}% used</span> — {formatPKR(Math.max(0, pace.remaining))} left for {pace.cycle.remainingDays} days.
            </>
          )}
        </div>
        <button type="button" onClick={onOpenBudgets} className="shrink-0 text-sm font-extrabold text-[#007D51]">Details</button>
      </div>

      {/* Monthly report (auto-written) */}
      {monthlyReport.hasData && unlocked ? (
        <button type="button" onClick={() => onNavigate('reports')} className="block w-full text-left">
          <Card className="!p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#007D51]">
                <Icon name="spark" size={15} /> This Month's Money · {monthlyReport.monthLabel}
              </span>
              <span className="flex items-center gap-0.5 text-xs font-bold text-gray-400">Full report <Icon name="chevronRight" size={13} strokeWidth={2.4} /></span>
            </div>
            <div className="mt-2 space-y-1">
              {monthlyReport.lines.slice(1, 3).map((line, i) => (
                <p key={i} className="text-sm leading-relaxed text-gray-700">{line}</p>
              ))}
            </div>
            <p className="mt-2 text-sm font-semibold text-[#14532d]">{monthlyReport.tip}</p>
          </Card>
        </button>
      ) : null}

      {/* Bills due strip */}
      {dueBills.length > 0 ? (
        <button type="button" onClick={() => onNavigate('bills')} className="block w-full text-left">
          <div className={`rounded-[18px] border px-4 py-3.5 ${dueBills.some((x) => x.due.status === 'overdue') ? 'border-red-200 bg-red-50' : 'border-amber-200 bg-amber-50'}`}>
            <div className="flex items-center gap-2 text-sm font-extrabold text-[#222222]">
              <Icon name="receipt" size={17} />
              {dueBills.length} bill{dueBills.length === 1 ? '' : 's'} due — tap to view
            </div>
            <div className="mt-1.5 space-y-0.5 text-sm text-gray-700">
              {dueBills.slice(0, 3).map(({ bill, due }) => (
                <div key={bill.id} className="flex justify-between gap-2">
                  <span className="truncate">{bill.name} · {formatDateLabel(due.dueDate)}</span>
                  <span className="shrink-0 font-bold">{formatPKR(bill.amount)}{due.status === 'overdue' ? ' · Overdue' : ''}</span>
                </div>
              ))}
            </div>
          </div>
        </button>
      ) : null}

      {/* Expense overview */}
      <Card>
        <SectionHeader title="Where Money Went" actionLabel="Reports" onAction={() => onNavigate('reports')} />
        {segments.length === 0 ? (
          <EmptyState icon="chart" title="No expenses yet" body="Your category breakdown will appear here once you add expenses." />
        ) : (
          <div className="mt-2">
            <DonutChart segments={segments.slice(0, 6)} centerLabel={formatPKR(pace.spent)} centerSub="spent this month" />
          </div>
        )}
      </Card>

      {/* Khata + goal mini cards */}
      {data.people.length > 0 || topGoal ? (
        <div className="grid grid-cols-2 gap-3">
          {data.people.length > 0 ? (
            <button type="button" onClick={() => onNavigate('khata')} className="block text-left">
              <Card className="!p-4">
                <div className="flex items-center gap-2">
                  <IconTile icon="book" color="#130B59" pastel size={32} iconSize={16} />
                  <span className="text-xs font-bold uppercase tracking-wide text-gray-400">Khata</span>
                </div>
                <div className="mt-2.5 text-sm">To get <span className="font-extrabold text-[#007D51]">{formatPKR(khata.receivable)}</span></div>
                <div className="text-sm">To pay <span className="font-extrabold text-red-600">{formatPKR(khata.payable)}</span></div>
              </Card>
            </button>
          ) : null}
          {topGoal ? (
            <button type="button" onClick={() => onNavigate('goals')} className="block text-left">
              <Card className="!p-4">
                <div className="flex items-center gap-2">
                  <IconTile icon="target" color={topGoal.color} pastel size={32} iconSize={16} />
                  <span className="truncate text-xs font-bold uppercase tracking-wide text-gray-400">{topGoal.name}</span>
                </div>
                <div className="mt-2.5 text-sm font-extrabold text-[#130B59]">
                  {formatPKR(topGoal.saved)} <span className="font-medium text-gray-400">of {formatPKR(topGoal.target)}</span>
                </div>
                <div className="mt-2"><ProgressBar pct={topGoal.pct} color={topGoal.color} /></div>
              </Card>
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Top insight */}
      {topInsight && unlocked ? (
        <button type="button" onClick={() => onNavigate('insights')} className="block w-full text-left">
          <Card className="!p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#007D51]">
                <Icon name="spark" size={15} /> Tips
              </span>
              <span className="flex items-center gap-0.5 text-xs font-bold text-gray-400">View all <Icon name="chevronRight" size={13} strokeWidth={2.4} /></span>
            </div>
            <div className="mt-2 font-extrabold text-[#222222]">{topInsight.title}</div>
            <p className="mt-0.5 line-clamp-2 text-sm leading-relaxed text-gray-600">{topInsight.body}</p>
          </Card>
        </button>
      ) : null}

      {/* Recent transactions */}
      <div>
        <SectionHeader title="Recent" actionLabel="View All" onAction={onOpenActivity} />
        <Card className="mt-3 !p-2">
          {recent.length === 0 ? (
            <EmptyState icon="receipt" title="No transactions yet" body="Tap the + button to add your first expense." />
          ) : (
            <div className="divide-y divide-[#f0f4f1] px-3">
              {recent.map((tx) => (
                <TxRow key={tx.id} tx={tx} />
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
