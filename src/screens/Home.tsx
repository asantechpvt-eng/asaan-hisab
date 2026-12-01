import { useMemo, useState } from 'react'
import type { FeatureView } from '../lib/types'
import { useStore } from '../lib/store'
import { computePace, spentByCategory, totalBalance } from '../lib/pace'
import { billsNeedingAttention, currentMonth, goalBalance, khataTotals, roundUpSavedInMonth, savingsTargetStatus } from '../lib/features'
import { speakAnswer, speechSupported, stopSpeaking, todayExpensesSpeechText } from '../lib/assistant'
import { generateInsights } from '../lib/insights'
import { generateMonthlyReport } from '../lib/report'
import { computeStreak, noSpendStatus } from '../lib/streak'
import { monthlyScore, scoreLine } from '../lib/score'
import { getPlanInfo, paidUnlocked } from '../lib/plan'
import { formatDateLabel, formatPKR } from '../lib/format'
import { Avatar, Card, EmptyState, HeroCard, HeroPill, IconTile, MiniStat, PaceRing, Pill, ProgressBar, SectionHeader } from '../components/ui'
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
  const { data } = useStore()
  const [hideAmounts, setHideAmounts] = useState(false)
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
      speakAnswer(text)
      // Clear the "speaking" state when the voice finishes (best-effort).
      const check = window.setInterval(() => {
        if (!window.speechSynthesis.speaking) {
          setSpeaking(false)
          window.clearInterval(check)
        }
      }, 400)
    }
  }

  const quickActions: { label: string; icon: IconName; color: string; onClick: () => void }[] = [
    { label: 'Add Income', icon: 'arrowDown', color: '#007D51', onClick: () => onAdd('income') },
    { label: 'Add Expense', icon: 'arrowUp', color: '#e11d48', onClick: () => onAdd('expense') },
    { label: 'Move Money', icon: 'swap', color: '#2563eb', onClick: onOpenWallets },
    { label: 'Udhaar', icon: 'book', color: '#130B59', onClick: () => onNavigate('khata') },
    { label: 'Committee', icon: 'users', color: '#0e7490', onClick: () => onNavigate('committee') },
    { label: 'Bills', icon: 'receipt', color: '#7c3aed', onClick: () => onNavigate('bills') },
    { label: 'Goals', icon: 'target', color: '#d97706', onClick: () => onNavigate('goals') },
    { label: 'Reports', icon: 'chart', color: '#0891b2', onClick: () => onNavigate('reports') },
    { label: 'Tips', icon: 'spark', color: '#db2777', onClick: () => onNavigate('insights') },
  ]

  return (
    <div className="space-y-5">
      {/* Greeting header */}
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium text-gray-500">Salam,</div>
          <div className="truncate text-[24px] font-extrabold leading-tight tracking-tight text-[#222222]">{data.profileName || 'Welcome'}</div>
          <div className="mt-0.5 text-xs font-medium text-gray-400">{todayLabel}</div>
        </div>
        <div className="flex shrink-0 items-center gap-2 pt-1">
          <Pill tone={statusTone}>{pace.status}</Pill>
          <Avatar name={data.profileName} size={42} />
        </div>
      </header>

      {/* Plan chip */}
      {plan.status === 'trial' ? (
        <button type="button" onClick={onOpenSettings} className="flex w-full items-center justify-center gap-2 rounded-full bg-amber-100 px-4 py-2 text-xs font-extrabold text-amber-800 transition active:scale-[0.99]">
          <Icon name="clock" size={14} strokeWidth={2.2} />
          Free trial — {plan.trialHoursLeft} hour{plan.trialHoursLeft === 1 ? '' : 's'} left · all features open
        </button>
      ) : plan.status === 'free' ? (
        <button type="button" onClick={onOpenSettings} className="flex w-full items-center justify-center gap-2 rounded-full bg-[#130B59]/10 px-4 py-2 text-xs font-extrabold text-[#130B59] transition active:scale-[0.99]">
          <Icon name="lock" size={14} strokeWidth={2.2} />
          Free plan — tap to unlock all features
        </button>
      ) : null}

      {/* Salary pace hero: "How much can I spend today?" (Paid Plan feature) */}
      {pace.budget > 0 && unlocked ? (
        <HeroCard>
          <div className="flex items-start justify-between gap-3">
            <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">Today's Limit</div>
            <button
              type="button"
              onClick={() => setHideAmounts((h) => !h)}
              aria-label={hideAmounts ? 'Show amounts' : 'Hide amounts'}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-sm transition active:scale-95"
            >
              <Icon name={hideAmounts ? 'eyeOff' : 'eye'} size={19} />
            </button>
          </div>
          <div className="mt-1 flex items-center gap-4">
            <div className="min-w-0 flex-1">
              <div className="text-[36px] font-extrabold leading-none tracking-tight">{masked(formatPKR(Math.max(0, pace.dailyAllowance)))}</div>
              <div className="mt-2 text-xs font-medium leading-relaxed text-white/80">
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
            <div className={`mt-3.5 flex items-start gap-2.5 rounded-2xl px-3.5 py-3 text-sm font-semibold text-white ${pace.remaining <= 0 ? 'bg-red-500/30' : 'bg-amber-400/25'}`}>
              <Icon name="alert" size={18} className="mt-0.5 shrink-0" strokeWidth={2.1} />
              <span>
                {pace.remaining <= 0
                  ? `Budget finished — you have spent ${formatPKR(-pace.remaining)} more than your budget. Salary day is ${salaryDayLabel}.`
                  : `At this speed, money will finish on ${pace.runOutDate ? pace.runOutDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '—'} — ${pace.runOutDaysEarly} day${pace.runOutDaysEarly === 1 ? '' : 's'} before salary day.`}
              </span>
            </div>
          ) : pace.spent > 0 ? (
            <div className="mt-3.5 flex items-start gap-2.5 rounded-2xl bg-white/15 px-3.5 py-3 text-sm font-semibold text-white">
              <Icon name="check" size={18} className="mt-0.5 shrink-0" strokeWidth={2.2} />
              <span>On track — at this speed, money lasts till salary day ({salaryDayLabel}).</span>
            </div>
          ) : null}
          <div className="mt-4 grid grid-cols-2 gap-3">
            <HeroPill label="Total Balance" value={masked(formatPKR(balance))} icon="wallet" />
            <HeroPill label="Spent" value={masked(formatPKR(pace.spent))} icon="arrowUp" />
          </div>
        </HeroCard>
      ) : (
        <HeroCard>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">Total Balance</div>
              <div className="mt-1.5 text-[34px] font-extrabold leading-none tracking-tight">{masked(formatPKR(balance))}</div>
              <div className="mt-2 text-xs font-medium text-white/75">
                {pace.budget > 0
                  ? 'Daily limit and smart features are in the Paid Plan — see Settings.'
                  : 'Add your monthly income in Settings to see how much you can spend each day.'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setHideAmounts((h) => !h)}
              aria-label={hideAmounts ? 'Show amounts' : 'Hide amounts'}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-sm transition active:scale-95"
            >
              <Icon name={hideAmounts ? 'eyeOff' : 'eye'} size={19} />
            </button>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <HeroPill label="Income" value={masked(formatPKR(pace.income))} icon="arrowDown" />
            <HeroPill label="Expenses" value={masked(formatPKR(pace.spent))} icon="arrowUp" />
          </div>
        </HeroCard>
      )}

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
          <div className="min-w-0 flex-1 text-sm text-[#7c4a03]">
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
              <div className="min-w-0 flex-1 text-sm text-[#3b1d7a]">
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
            <div className="min-w-0 flex-1 text-sm text-[#14532d]">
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
              <div className="min-w-0 flex-1 text-sm font-extrabold text-[#130B59]">Listen to Spending</div>
              {speaking ? (
                <button type="button" onClick={() => { stopSpeaking(); setSpeaking(false) }} className="shrink-0 rounded-full bg-[#e11d48] px-4 py-2 text-xs font-extrabold text-white transition active:scale-95">Stop</button>
              ) : (
                <button type="button" onClick={listenToday} className="shrink-0 rounded-full bg-[#130B59] px-4 py-2 text-xs font-extrabold text-white transition active:scale-95">Listen</button>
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
              <div className="min-w-0 flex-1 text-sm text-[#14532d]">
                <span className="font-extrabold">Save This Month: {formatPKR(savingsTarget.target)}</span>
                <div className="mt-0.5 text-xs text-[#14532d]/80">
                  Saved {formatPKR(Math.max(0, savingsTarget.saved))} · {savingsTarget.met ? 'Target reached — MashaAllah!' : `${formatPKR(savingsTarget.remaining)} left · save ${formatPKR(savingsTarget.dailyNeeded)}/day to reach it`}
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
            <div className="min-w-0 flex-1 text-sm text-[#1e3a8a]">
              <span className="font-extrabold">Small Savings this month: {formatPKR(roundUpSaved)}</span>
            </div>
          </div>
        ) : null}
      </div>

      {/* Quick actions */}
      <Card>
        <SectionHeader title="Quick Actions" />
        <div className="mt-4 grid grid-cols-3 gap-x-2 gap-y-4">
          {quickActions.map((a) => (
            <button key={a.label} type="button" onClick={a.onClick} className="flex flex-col items-center gap-2 transition active:scale-95">
              <IconTile icon={a.icon} color={a.color} size={52} iconSize={24} className="rounded-[16px] shadow-sm" />
              <span className="text-center text-[11px] font-bold leading-tight text-[#222222]">{a.label}</span>
            </button>
          ))}
        </div>
      </Card>

      {/* Budget alert strip */}
      <div className="flex items-center gap-3 rounded-[18px] bg-[#e2f4ec] px-4 py-3.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#007D51] text-white">
          <Icon name={warnings.length > 0 ? 'alert' : 'check'} size={19} strokeWidth={2.2} />
        </span>
        <div className="min-w-0 flex-1 text-sm text-[#14532d]">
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
