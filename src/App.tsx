import { useEffect, useRef, useState } from 'react'
import type { AppData, FeatureView } from './lib/types'
import { decryptData, decryptDataWithDeviceKey, encryptData, encryptDataWithDeviceKey } from './lib/crypto'
import { autoBackupDue, backupFileName, driveConfigured, driveConnectedBefore, markDriveConnected, requestDriveTokenSilent, uploadBackup } from './lib/drive'
import { deleteVault, ensureDeviceKeyRaw, loadDeviceKeyRaw, loadVault, saveVault } from './lib/db'
import { disableBiometric, getBiometricConfig, unlockWithBiometric } from './lib/biometric'
import { defaultWallets, migrateData, newAppData } from './lib/defaults'
import { billsNeedingAttention, oldUdhaarWarnings, personBalance, shouldRemindToday } from './lib/features'
import { computePace } from './lib/pace'
import { comingSoon } from './lib/coming'
import { paidUnlocked } from './lib/plan'
import { formatPKR } from './lib/format'
import { StoreProvider, useStore, type VaultMode } from './lib/store'
import { LockScreen } from './screens/Auth'
import { HomeScreen } from './screens/Home'
import { AddTransaction } from './screens/AddTransaction'
import { ActivityScreen } from './screens/Activity'
import { BudgetsScreen } from './screens/Budgets'
import { WalletsScreen } from './screens/Wallets'
import { AllFeaturesScreen, MoreScreen } from './screens/More'
import { KhataScreen } from './screens/Khata'
import { CommitteeScreen } from './screens/Committee'
import { BillsScreen } from './screens/Bills'
import { GoalsScreen } from './screens/Goals'
import { ZakatScreen } from './screens/Zakat'
import { SalaryDayScreen } from './screens/SalaryDay'
import { QistScreen } from './screens/Qist'
import { CalendarScreen } from './screens/Calendar'
import { ReportsScreen } from './screens/Reports'
import { InsightsScreen } from './screens/Insights'
import { LastPriceScreen } from './screens/LastPrice'
import { PromiseScreen } from './screens/Promise'
import { MonthCardScreen } from './screens/MonthCard'
import { ShopScreen } from './screens/Shop'
import { AsanAIScreen } from './screens/AsanAI'
import { SavingsCalculatorScreen } from './screens/SavingsCalculator'
import { GalleryScreen } from './screens/Gallery'
import { ChatScreen } from './screens/Chat'
import { GroupScreen } from './screens/Group'
import { ComingScreen } from './screens/Coming'
import { GullakScreen } from './screens/Gullak'
import { LadderScreen } from './screens/Ladder'
import { DayCardScreen } from './screens/DayCard'
import { YearCardScreen } from './screens/YearCard'
import { MonthVideoScreen } from './screens/MonthVideo'
import { MonthPdfScreen } from './screens/MonthPdf'
import { HelperScreen } from './screens/Helper'
import { RecurringScreen } from './screens/Recurring'
import { CardBillScreen } from './screens/CardBill'
import { WeekCardScreen } from './screens/WeekCard'
import { ExcelFileScreen } from './screens/ExcelFile'
import { NamazScreen } from './screens/Namaz'
import { RatesScreen } from './screens/Rates'
import { CricketScreen } from './screens/Cricket'
import { IdeasScreen } from './screens/Ideas'
import { DEFAULT_CITY, fetchNamazDay, formatTime12, namazCacheFresh, prayerDueNow, readNamazCache, writeNamazCache, type PrayerName } from './lib/namaz'
import { runRecurringRules } from './lib/recurring'
import { GoalCelebration } from './components/GoalCelebration'
import { goalsToCelebrate } from './lib/cards'
import { fetchNews, unseenNews } from './lib/news'
import { LockedFeature, Logo, Modal } from './components/ui'
import { Icon, type IconName } from './components/icons'

type Tab = 'home' | 'activity' | 'budgets' | 'wallets' | 'chat' | 'more'
type Phase = 'loading' | 'locked' | 'ready' | 'error'

interface Session {
  data: AppData
  mode: VaultMode
  pin?: string
  salt?: string
  deviceKeyRaw?: Uint8Array
}

// Bottom bar (owner-approved): Home, History, + (exact center), Chat,
// More. Settings lives inside More. Budget/Wallets stay reachable from
// Home (Details / Move Money) and More sections.
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'activity', label: 'History', icon: 'activity' },
  { id: 'chat', label: 'Chat', icon: 'chat' },
  { id: 'more', label: 'More', icon: 'grid' },
]

const VIEW_TITLES: Record<FeatureView, string> = {
  khata: 'Money Given / Taken',
  committee: 'Committee',
  bills: 'Bills',
  goals: 'Savings Goals',
  zakat: 'How Much Zakat',
  salary: 'Salary Day',
  qist: 'Installments',
  calendar: 'Spending Calendar',
  reports: 'Reports',
  insights: 'Tips',
  prices: 'Last Price',
  promise: 'My Promise',
  monthcard: 'Month Card',
  shop: 'My Shop',
  asanai: 'About AsanAI',
  calculator: 'Savings Calculator',
  gallery: 'Expense Photos',
  chat: 'Chat',
  group: 'Group Money',
  coming: 'Coming Big Expenses',
  gullak: 'My Gullak',
  ladder: 'Savings Ladder',
  daycard: "Today's Expenses",
  monthvideo: 'Month Video',
  yearcard: 'Year Card',
  monthpdf: 'Month PDF',
  helper: 'Ask Helper',
  recurring: 'Monthly Fixed Expenses',
  cardbill: 'Card Bill Money',
  weekcard: 'Week Card',
  excelfile: 'Excel File',
  allfeatures: 'All Features',
  namaz: 'Namaz Times',
  rates: "Today's Rates",
  cricket: 'Live Cricket',
  ideas: 'Business Ideas',
}

/** Paid Plan gate: shows a clean locked state after the free trial. Data is never touched. */
function PaidGate({ featureName, onOpenPlan, children }: { featureName: string; onOpenPlan: () => void; children: React.ReactNode }) {
  const { data } = useStore()
  if (!paidUnlocked(data)) return <LockedFeature featureName={featureName} onOpenPlan={onOpenPlan} />
  return <>{children}</>
}

/** Local bill notifications (no server push): once per bill per due date, when the app opens. Paid Plan feature. */
function notifyDueBills(data: AppData) {
  try {
    if (!paidUnlocked(data)) return
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
    for (const { bill, due } of billsNeedingAttention(data)) {
      const key = `asaan-hisab-notified-${bill.id}-${due.dueDate}`
      if (localStorage.getItem(key)) continue
      localStorage.setItem(key, '1')
      const when = due.status === 'overdue' ? `was due on ${due.dueDate}` : due.daysLeft === 0 ? 'is due today' : `is due in ${due.daysLeft} day${due.daysLeft === 1 ? '' : 's'}`
      new Notification(`Bill reminder: ${bill.name}`, { body: `${bill.name} (${formatPKR(bill.amount)}) ${when}. Open Asaan Hisab to mark it paid.` })
    }
  } catch {
    // Notifications are best-effort only
  }
}

/**
 * Daily guidance notification (local only, no server push): once per day,
 * when the app opens, remind the user of today's safe spending amount.
 * Browsers cannot schedule a true background morning push without a
 * server, so this fires on first open each day.
 */
function notifyDailyGuidance(data: AppData) {
  try {
    if (!paidUnlocked(data)) return
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
    const pace = computePace(data)
    if (pace.budget <= 0) return
    const today = new Date()
    const key = `asaan-hisab-daily-${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`
    if (localStorage.getItem(key)) return
    localStorage.setItem(key, '1')
    const amount = formatPKR(Math.max(0, pace.dailyAllowance))
    new Notification('Asaan Hisab — today', {
      body: pace.willRunOutEarly
        ? `Today, try to stay under ${amount}. At this speed, money finishes before salary day.`
        : `Today, try to stay under ${amount}.`,
    })
  } catch {
    // Notifications are best-effort only
  }
}

/**
 * Evening reminder (local only): after the set time, if no expense was
 * written today, remind once per day when the app opens. Paid Plan feature.
 */
function notifyEveningReminder(data: AppData) {
  try {
    if (!paidUnlocked(data)) return
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
    if (!shouldRemindToday(data)) return
    const today = new Date()
    const key = `asaan-hisab-evening-${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`
    if (localStorage.getItem(key)) return
    localStorage.setItem(key, '1')
    new Notification('Asaan Hisab', { body: "Did you write today's expenses?" })
  } catch {
    // Notifications are best-effort only
  }
}

/**
 * Money-back (khata repayment) reminder: on the due date, remind the
 * user once per entry when the app opens. Paid Plan feature.
 */
function notifyWapsiDue(data: AppData) {
  try {
    if (!paidUnlocked(data)) return
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
    const today = new Date()
    const todayKey = `${today.getFullYear()}-${`${today.getMonth() + 1}`.padStart(2, '0')}-${`${today.getDate()}`.padStart(2, '0')}`
    for (const tx of data.transactions) {
      if (tx.type !== 'khata' || tx.shop || !tx.dueDate || tx.dueDate !== todayKey || !tx.khataPersonId) continue
      if (personBalance(data, tx.khataPersonId) === 0) continue
      const key = `asaan-hisab-wapsi-${tx.id}-${todayKey}`
      if (localStorage.getItem(key)) continue
      localStorage.setItem(key, '1')
      const person = data.people.find((p) => p.id === tx.khataPersonId)
      new Notification('Money back due today', {
        body: `${person?.name ?? 'Someone'} — ${formatPKR(tx.amount)} is due back today. Open Asaan Hisab to remind them.`,
      })
    }
  } catch {
    // Notifications are best-effort only
  }
}

/**
 * On-open alerts (local only, no background push — they appear when
 * the app opens): Daily Limit Alert once per day at the crossing,
 * old money warning per person (snooze respected), coming expense
 * reminder within 7 days, Savings Day reminder on the chosen day.
 * Paid Plan features.
 */
function notifyOnOpenAlerts(data: AppData): AppData | null {
  try {
    if (!paidUnlocked(data)) return null
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return null
    const today = new Date()
    const todayKey = `${today.getFullYear()}-${`${today.getMonth() + 1}`.padStart(2, '0')}-${`${today.getDate()}`.padStart(2, '0')}`
    let next: AppData | null = null

    // Daily Limit Alert: fire once per day when today's spending has
    // reached Today's Limit (the expense-save banner covers the exact
    // crossing moment; this covers opening the app after crossing).
    const alarm = data.dailyAlarm ?? { enabled: true }
    if (alarm.enabled && alarm.firedFor !== todayKey) {
      const pace = computePace(data)
      const spentToday = data.transactions.filter((t) => t.type === 'expense' && t.date === todayKey).reduce((s, t) => s + t.amount, 0)
      if (pace.dailyAllowance > 0 && spentToday >= pace.dailyAllowance) {
        new Notification('Daily Limit Alert', { body: `You have reached today's limit (${formatPKR(pace.dailyAllowance)}).` })
        next = { ...(next ?? data), dailyAlarm: { enabled: true, firedFor: todayKey } }
      }
    }

    // Old money warning: once per person until snoozed or settled.
    for (const w of oldUdhaarWarnings(data)) {
      const key = `asaan-hisab-oldudhaar-${w.personId}`
      if (localStorage.getItem(key) === todayKey) continue
      localStorage.setItem(key, todayKey)
      new Notification('Ask for it back now', { body: `${w.name} owes you ${formatPKR(w.balance)} — ${w.ageDays} days old. Open Asaan Hisab to remind them.` })
    }

    // Coming big expenses: once per item per day inside the window.
    for (const c of comingSoon(data)) {
      const key = `asaan-hisab-coming-${c.id}-${todayKey}`
      if (localStorage.getItem(key)) continue
      localStorage.setItem(key, '1')
      new Notification('Coming expense', { body: `${c.name} (${formatPKR(c.amount)}) is coming on ${c.date}.` })
    }

    // Savings Day: on the chosen weekday, once per day.
    if (data.savingsDay != null && today.getDay() === data.savingsDay) {
      const key = `asaan-hisab-savingsday-${todayKey}`
      if (!localStorage.getItem(key)) {
        localStorage.setItem(key, '1')
        new Notification('Savings Day', { body: 'Today is your Savings Day. Put a little money in your Gullak or a goal.' })
      }
    }
    return next
  } catch {
    return null
  }
}

/**
 * Runs inside the store: (1) shows the one-time "Goal Done!"
 * celebration when a goal reaches 100% (Paid Plan), and (2) fetches
 * AsanAI News on open, keeps an offline copy, and alerts once per new
 * approved item (alerts appear when the app opens — no background push).
 */
function AppWatchers() {
  const { data, update, vaultMode, exportBackup } = useStore()
  const [celebratingId, setCelebratingId] = useState<string | null>(null)
  const unlocked = paidUnlocked(data)
  const toCelebrate = unlocked ? goalsToCelebrate(data) : []
  const celebrating = toCelebrate.find((g) => g.id === celebratingId) ?? toCelebrate[0] ?? null

  // Automatic Drive backup: runs by itself on app open and after data
  // changes (only when Drive was connected once, plan unlocked, and the
  // last auto backup is over 6 hours old). Silent sign-in only — if it
  // fails, a gentle "needs one tap" note appears in Settings, no popups.
  const dataRef = useRef(data)
  dataRef.current = data
  const vaultModeRef = useRef(vaultMode)
  vaultModeRef.current = vaultMode
  const autoBusyRef = useRef(false)
  const autoFailedRef = useRef(false)

  const attemptAutoBackup = async () => {
    const d = dataRef.current
    if (autoBusyRef.current || autoFailedRef.current) return
    if (!paidUnlocked(d) || !driveConfigured() || !driveConnectedBefore()) return
    if (d.driveNeedsTap) return
    if (!autoBackupDue(d, Date.now())) return
    // Device mode needs the Backup PIN saved once (Settings → Drive card).
    if (vaultModeRef.current === 'device' && !d.driveBackupPin) return
    autoBusyRef.current = true
    try {
      const token = await requestDriveTokenSilent()
      const record = vaultModeRef.current === 'pin'
        ? await exportBackup()
        : await encryptData(dataRef.current, dataRef.current.driveBackupPin as string)
      const content = JSON.stringify({ app: 'asaan-hisab', version: 4, exportedAt: new Date().toISOString(), vault: record }, null, 2)
      await uploadBackup(token, backupFileName(), content)
      const at = new Date().toISOString()
      markDriveConnected()
      try { localStorage.setItem('asaan-hisab-drive-backup-at', at) } catch { /* best-effort */ }
      await update({ ...dataRef.current, lastAutoBackupAt: at, lastBackupAt: at, driveNeedsTap: false })
    } catch {
      autoFailedRef.current = true
      if (!dataRef.current.driveNeedsTap) {
        await update({ ...dataRef.current, driveNeedsTap: true })
      }
    } finally {
      autoBusyRef.current = false
    }
  }

  // Auto backup when the app opens (after the other open-time updates).
  useEffect(() => {
    const t = window.setTimeout(() => { void attemptAutoBackup() }, 2500)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Auto backup after data changes (debounced; 6-hour gap still applies).
  useEffect(() => {
    const t = window.setTimeout(() => { void attemptAutoBackup() }, 20000)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      // Monthly Fixed Expenses: auto-write this month's fixed costs.
      if (unlocked) {
        const recurring = runRecurringRules(data)
        if (recurring.created.length > 0 && !cancelled) await update(recurring.data)
      }
      const alertNext = notifyOnOpenAlerts(data)
      if (alertNext && !cancelled) await update(alertNext)
      const fetched = await fetchNews()
      if (cancelled || !fetched) return
      const same = JSON.stringify(fetched) === JSON.stringify(data.newsCache ?? [])
      const next = same ? data : { ...data, newsCache: fetched }
      if (!same) await update(next)
      // One alert per new approved item, when the app opens.
      try {
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          for (const item of unseenNews(fetched, data.newsSeenIds)) {
            const key = `asaan-hisab-news-${item.id}`
            if (localStorage.getItem(key)) continue
            localStorage.setItem(key, '1')
            new Notification('AsanAI News', { body: item.text })
          }
        }
      } catch {
        // Notifications are best-effort only
      }
    })()
    return () => { cancelled = true }
    // Run once when the app opens (data is the freshly loaded vault).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!celebrating) return null
  return (
    <GoalCelebration
      goal={celebrating}
      onClose={() => setCelebratingId(toCelebrate.find((g) => g.id !== celebrating.id)?.id ?? null)}
    />
  )
}

/**
 * Azan reminder (free for everyone): while the app is open, at prayer
 * time it shows a banner + a notification (if allowed). There is no
 * background push — the reminder works when the app is open.
 * Today's times are kept fresh on the phone (fetched on open if stale).
 */
function AzanReminder() {
  const { data } = useStore()
  const [due, setDue] = useState<{ name: PrayerName; time: string } | null>(null)
  const city = data.namazCity || DEFAULT_CITY
  const enabled = data.azanReminder !== false

  // Keep today's times on the phone so the reminder can work.
  useEffect(() => {
    if (!enabled) return
    if (namazCacheFresh(readNamazCache(), city)) return
    void fetchNamazDay(city).then((day) => {
      if (day) writeNamazCache(day)
    })
  }, [city, enabled])

  useEffect(() => {
    if (!enabled) return
    const check = () => {
      const day = readNamazCache()
      if (!day || !namazCacheFresh(day, city)) return
      const name = prayerDueNow(day)
      if (!name) return
      const key = `asaan-hisab-azan-${day.dateISO}-${name}`
      try {
        if (localStorage.getItem(key)) return
        localStorage.setItem(key, '1')
      } catch {
        return
      }
      setDue({ name, time: day.timings[name] })
      try {
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          new Notification(`Namaz time: ${name}`, { body: `${name} time is ${formatTime12(day.timings[name])} in ${city}.` })
        }
      } catch {
        // notifications are best-effort
      }
    }
    check()
    const t = window.setInterval(check, 20_000)
    return () => window.clearInterval(t)
  }, [city, enabled])

  if (!due) return null
  return (
    <div className="fixed inset-x-0 top-0 z-50 mx-auto w-full max-w-md px-4 pt-4">
      <button
        type="button"
        onClick={() => setDue(null)}
        className="flex w-full items-center gap-3 rounded-[20px] bg-[#007D51] px-4 py-3.5 text-left text-white shadow-[0_16px_36px_rgba(0,125,81,0.4)] transition active:scale-[0.99]"
      >
        <Icon name="moon" size={22} strokeWidth={2} />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-extrabold">Namaz time: {due.name}</span>
          <span className="block text-[12px] font-medium text-white/80">
            {formatTime12(due.time)} · {city} — tap to close
          </span>
        </span>
        <Icon name="x" size={17} strokeWidth={2.2} />
      </button>
    </div>
  )
}

const INTRO_SLIDES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'home', title: 'Welcome to Asaan Hisab', text: 'Your daily money, simple and clear. No tension, no confusion.' },
  { icon: 'chart', title: 'Know your limit', text: 'See how much you can spend today. Your money stays in control.' },
  { icon: 'chat', title: 'Udhaar and friends', text: 'Keep udhaar records safe. Chat with friends in the app.' },
  { icon: 'target', title: 'Save every month', text: 'Small savings daily. Big money at month end.' },
]

/** First-start intro: 4 welcome screens, then add mobile number
 *  (no OTP). Skip is always visible — the app opens directly. */
function IntroScreens() {
  const { data, update } = useStore()
  const [step, setStep] = useState(0)
  const [phone, setPhone] = useState(data.ownPhone ?? '')
  if (data.introSeen) return null

  const finish = (withPhone: boolean) => {
    const clean = phone.replace(/[^\d+]/g, '')
    void update({ ...data, introSeen: true, ownPhone: withPhone && clean ? clean : data.ownPhone })
  }
  const isNumberStep = step >= INTRO_SLIDES.length
  const slide = INTRO_SLIDES[Math.min(step, INTRO_SLIDES.length - 1)]

  return (
    <div className="fixed inset-0 z-50 mx-auto flex w-full max-w-md flex-col bg-[#f5f8f6] px-6 pb-10 pt-6">
      <div className="flex items-center justify-between">
        <Logo />
        <button type="button" onClick={() => finish(false)} className="rounded-full px-4 py-2 text-sm font-extrabold text-[#007D51] transition active:scale-95">
          Skip
        </button>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <span className="flex h-24 w-24 items-center justify-center rounded-[28px] bg-[#007D51] text-white shadow-[0_16px_36px_rgba(0,125,81,0.35)]">
          <Icon name={isNumberStep ? 'phone' : slide.icon} size={44} strokeWidth={1.8} />
        </span>
        <h1 className="mt-7 text-[26px] font-extrabold leading-tight tracking-tight text-[#222222]">
          {isNumberStep ? 'Add your mobile number' : slide.title}
        </h1>
        <p className="mt-2 max-w-[300px] text-[15px] font-medium leading-relaxed text-gray-500">
          {isNumberStep ? 'Your number stays on this phone. No code, no SMS.' : slide.text}
        </p>
        {isNumberStep ? (
          <input
            className="mt-6 w-full max-w-[300px] rounded-2xl border border-[#e6ece9] bg-white px-4 py-3.5 text-center text-lg font-bold text-[#222222] outline-none focus:border-[#007D51]"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0300 1234567"
          />
        ) : null}
      </div>

      <div className="mb-6 flex items-center justify-center gap-2">
        {[...INTRO_SLIDES, null].map((_, i) => (
          <span key={i} className={`h-2 rounded-full transition-all ${i === step ? 'w-6 bg-[#007D51]' : 'w-2 bg-[#d8e2dd]'}`} />
        ))}
      </div>

      {isNumberStep ? (
        <button type="button" onClick={() => finish(true)} className="w-full rounded-[20px] bg-[#007D51] px-4 py-4 text-base font-extrabold text-white shadow-[0_10px_28px_rgba(0,125,81,0.35)] transition active:scale-[0.98]">
          Add Number
        </button>
      ) : (
        <button type="button" onClick={() => setStep(step + 1)} className="w-full rounded-[20px] bg-[#007D51] px-4 py-4 text-base font-extrabold text-white shadow-[0_10px_28px_rgba(0,125,81,0.35)] transition active:scale-[0.98]">
          Next
        </button>
      )}
    </div>
  )
}

export default function App() {
  const [phase, setPhase] = useState<Phase>('loading')
  const [session, setSession] = useState<Session | null>(null)
  const [tab, setTab] = useState<Tab>('home')
  const [view, setView] = useState<FeatureView | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [addType, setAddType] = useState<'expense' | 'income'>('expense')
  const [bioAvailable, setBioAvailable] = useState(false)

  // Every tab/page opens from the top — scroll never carries across.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab, view])

  useEffect(() => {
    void (async () => {
      try {
        const record = await loadVault()
        if (!record) {
          // First launch: create a PIN-less vault with defaults and open
          // straight on Home. Name, income and PIN are set later in Settings.
          const data = newAppData({ profileName: '', salary: 0, cycleDay: 1, wallets: defaultWallets() })
          const raw = await ensureDeviceKeyRaw()
          await saveVault(await encryptDataWithDeviceKey(data, raw))
          setSession({ data, mode: 'device', deviceKeyRaw: raw })
          setPhase('ready')
          return
        }
        if (record.mode === 'device') {
          const raw = await loadDeviceKeyRaw()
          if (!raw) {
            setPhase('error')
            return
          }
          const data = migrateData(await decryptDataWithDeviceKey(record, raw))
          setSession({ data, mode: 'device', deviceKeyRaw: raw })
          setPhase('ready')
          return
        }
        // PIN vault (including legacy records without a mode field).
        setPhase('locked')
      } catch {
        setPhase('error')
      }
    })()
  }, [])

  useEffect(() => {
    if (phase !== 'locked') return
    let cancelled = false
    void (async () => {
      // Safety: if the vault on disk is PIN-less, never sit on the lock screen.
      const record = await loadVault().catch(() => undefined)
      if (record?.mode === 'device') {
        const raw = await loadDeviceKeyRaw().catch(() => undefined)
        if (raw) {
          try {
            const data = migrateData(await decryptDataWithDeviceKey(record, raw))
            if (!cancelled) {
              setSession({ data, mode: 'device', deviceKeyRaw: raw })
              setPhase('ready')
            }
            return
          } catch {
            // fall through to the lock screen / biometric check
          }
        }
      }
      const config = await getBiometricConfig()
      if (!cancelled) setBioAvailable(Boolean(config))
    })()
    return () => { cancelled = true }
  }, [phase])

  useEffect(() => {
    if (phase === 'ready' && session) {
      notifyDueBills(session.data)
      notifyDailyGuidance(session.data)
      notifyEveningReminder(session.data)
      notifyWapsiDue(session.data)
    }
  }, [phase, session])

  async function unlock(pin: string): Promise<boolean> {
    const record = await loadVault()
    if (!record) {
      setPhase('error')
      return false
    }
    if (record.mode === 'device') {
      // PIN-less vault — open with the device key instead of a PIN.
      const raw = await loadDeviceKeyRaw()
      if (!raw) return false
      try {
        const data = migrateData(await decryptDataWithDeviceKey(record, raw))
        setSession({ data, mode: 'device', deviceKeyRaw: raw })
        setPhase('ready')
        return true
      } catch {
        return false
      }
    }
    try {
      const data = migrateData(await decryptData(record, pin))
      setSession({ data, mode: 'pin', pin, salt: record.salt })
      setPhase('ready')
      return true
    } catch {
      return false
    }
  }

  async function biometricUnlock(): Promise<boolean> {
    try {
      const pin = await unlockWithBiometric()
      const ok = await unlock(pin)
      if (!ok) {
        // Wrapped PIN no longer opens the vault (e.g. PIN changed elsewhere) — drop the stale config.
        await disableBiometric()
        setBioAvailable(false)
      }
      return ok
    } catch {
      return false
    }
  }

  function lock() {
    setSession(null)
    setTab('home')
    setView(null)
    setPhase('locked')
  }

  function goTab(next: Tab) {
    setView(null)
    setTab(next)
  }

  function openAdd(type: 'expense' | 'income') {
    setAddType(type)
    setShowAdd(true)
  }

  if (phase === 'loading') {
    return (
      <div className="auth-gradient flex min-h-screen items-center justify-center">
        <Logo light />
      </div>
    )
  }

  if (phase === 'error') {
    return (
      <div className="auth-gradient flex min-h-screen flex-col items-center justify-center px-5 py-10 text-center">
        <Logo light />
        <h1 className="mt-6 text-[22px] font-extrabold tracking-tight text-white">Your saved data could not be opened</h1>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-white/75">
          The encrypted data on this device appears to be damaged or its key is missing. If you have a backup file, start fresh and import it from Settings.
        </p>
        <button
          type="button"
          onClick={() => void deleteVault().then(() => window.location.reload())}
          className="mt-7 rounded-full bg-white px-8 py-3.5 font-extrabold text-[#007D51] shadow-[0_10px_28px_rgba(0,0,0,0.3)] transition active:scale-95"
        >
          Start Fresh
        </button>
      </div>
    )
  }

  if (phase === 'locked' || !session) {
    return <LockScreen onUnlock={unlock} biometricAvailable={bioAvailable} onBiometricUnlock={biometricUnlock} />
  }

  return (
    <StoreProvider initialData={session.data} initialMode={session.mode} pin={session.pin} salt={session.salt} deviceKeyRaw={session.deviceKeyRaw} onLock={lock}>
      <AppWatchers />
      <AzanReminder />
      <IntroScreens />
      <div className="mx-auto flex min-h-screen w-full max-w-md flex-col bg-[#f5f8f6]">
        {!view ? (
          <header className="flex items-center px-5 pt-5">
            <Logo />
          </header>
        ) : null}
        <main className="flex-1 px-5 pb-32 pt-6">
          {view ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setView(null)}
                  aria-label="Back"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#e6ece9] bg-white text-[#130B59] card-shadow transition active:scale-95"
                >
                  <Icon name="back" size={19} strokeWidth={2.2} />
                </button>
                <h1 className="min-w-0 truncate text-[20px] font-extrabold tracking-tight text-[#222222]">{VIEW_TITLES[view]}</h1>
              </div>
              {view === 'khata' ? <PaidGate featureName="Money Given / Taken" onOpenPlan={() => goTab('more')}><KhataScreen /></PaidGate> : null}
              {view === 'committee' ? <PaidGate featureName="Committee" onOpenPlan={() => goTab('more')}><CommitteeScreen /></PaidGate> : null}
              {view === 'bills' ? <PaidGate featureName="Bills" onOpenPlan={() => goTab('more')}><BillsScreen /></PaidGate> : null}
              {view === 'goals' ? <PaidGate featureName="Savings Goals" onOpenPlan={() => goTab('more')}><GoalsScreen /></PaidGate> : null}
              {view === 'zakat' ? <PaidGate featureName="How Much Zakat" onOpenPlan={() => goTab('more')}><ZakatScreen /></PaidGate> : null}
              {view === 'salary' ? <PaidGate featureName="Salary Day" onOpenPlan={() => goTab('more')}><SalaryDayScreen onOpenSettings={() => goTab('more')} /></PaidGate> : null}
              {view === 'qist' ? <PaidGate featureName="Installments" onOpenPlan={() => goTab('more')}><QistScreen /></PaidGate> : null}
              {view === 'calendar' ? <PaidGate featureName="Spending Calendar" onOpenPlan={() => goTab('more')}><CalendarScreen /></PaidGate> : null}
              {view === 'reports' ? <PaidGate featureName="Reports" onOpenPlan={() => goTab('more')}><ReportsScreen /></PaidGate> : null}
              {view === 'insights' ? <PaidGate featureName="Tips" onOpenPlan={() => goTab('more')}><InsightsScreen /></PaidGate> : null}
              {view === 'prices' ? <PaidGate featureName="Last Price" onOpenPlan={() => goTab('more')}><LastPriceScreen /></PaidGate> : null}
              {view === 'promise' ? <PaidGate featureName="My Promise" onOpenPlan={() => goTab('more')}><PromiseScreen /></PaidGate> : null}
              {view === 'monthcard' ? <PaidGate featureName="Month Card" onOpenPlan={() => goTab('more')}><MonthCardScreen /></PaidGate> : null}
              {view === 'shop' ? <PaidGate featureName="My Shop" onOpenPlan={() => goTab('more')}><ShopScreen onBackToPersonal={() => setView(null)} /></PaidGate> : null}
              {view === 'calculator' ? <PaidGate featureName="Savings Calculator" onOpenPlan={() => goTab('more')}><SavingsCalculatorScreen onOpenGoals={() => setView('goals')} /></PaidGate> : null}
              {view === 'gallery' ? <PaidGate featureName="Expense Photos" onOpenPlan={() => goTab('more')}><GalleryScreen /></PaidGate> : null}
              {view === 'chat' ? <PaidGate featureName="Chat" onOpenPlan={() => goTab('more')}><ChatScreen /></PaidGate> : null}
              {view === 'group' ? <PaidGate featureName="Group Money" onOpenPlan={() => goTab('more')}><GroupScreen /></PaidGate> : null}
              {view === 'coming' ? <PaidGate featureName="Coming Big Expenses" onOpenPlan={() => goTab('more')}><ComingScreen /></PaidGate> : null}
              {view === 'gullak' ? <PaidGate featureName="My Gullak" onOpenPlan={() => goTab('more')}><GullakScreen /></PaidGate> : null}
              {view === 'ladder' ? <PaidGate featureName="Savings Ladder" onOpenPlan={() => goTab('more')}><LadderScreen /></PaidGate> : null}
              {view === 'daycard' ? <PaidGate featureName="Today's Expenses" onOpenPlan={() => goTab('more')}><DayCardScreen /></PaidGate> : null}
              {view === 'monthvideo' ? <PaidGate featureName="Month Video" onOpenPlan={() => goTab('more')}><MonthVideoScreen onOpenMonthCard={() => setView('monthcard')} /></PaidGate> : null}
              {view === 'yearcard' ? <PaidGate featureName="Year Card" onOpenPlan={() => goTab('more')}><YearCardScreen /></PaidGate> : null}
              {view === 'monthpdf' ? <PaidGate featureName="Month PDF" onOpenPlan={() => goTab('more')}><MonthPdfScreen /></PaidGate> : null}
              {view === 'helper' ? <PaidGate featureName="Ask Helper" onOpenPlan={() => goTab('more')}><HelperScreen onNavigate={setView} /></PaidGate> : null}
              {view === 'recurring' ? <PaidGate featureName="Monthly Fixed Expenses" onOpenPlan={() => goTab('more')}><RecurringScreen /></PaidGate> : null}
              {view === 'cardbill' ? <PaidGate featureName="Card Bill Money" onOpenPlan={() => goTab('more')}><CardBillScreen /></PaidGate> : null}
              {view === 'weekcard' ? <PaidGate featureName="Week Card" onOpenPlan={() => goTab('more')}><WeekCardScreen /></PaidGate> : null}
              {view === 'excelfile' ? <PaidGate featureName="Excel File" onOpenPlan={() => goTab('more')}><ExcelFileScreen /></PaidGate> : null}
              {view === 'asanai' ? <AsanAIScreen /> : null}
              {view === 'allfeatures' ? <AllFeaturesScreen onNavigate={setView} /> : null}
              {view === 'namaz' ? <NamazScreen /> : null}
              {view === 'rates' ? <RatesScreen /> : null}
              {view === 'cricket' ? <CricketScreen /> : null}
              {view === 'ideas' ? <IdeasScreen /> : null}
            </div>
          ) : (
            <>
              {tab === 'home' ? (
                <HomeScreen
                  onOpenActivity={() => goTab('activity')}
                  onOpenBudgets={() => goTab('budgets')}
                  onOpenWallets={() => goTab('wallets')}
                  onOpenSettings={() => goTab('more')}
                  onNavigate={setView}
                  onAdd={openAdd}
                />
              ) : null}
              {tab === 'activity' ? <ActivityScreen /> : null}
              {tab === 'budgets' ? <BudgetsScreen /> : null}
              {tab === 'wallets' ? <WalletsScreen /> : null}
              {tab === 'chat' ? <PaidGate featureName="Chat" onOpenPlan={() => goTab('more')}><ChatScreen /></PaidGate> : null}
              {tab === 'more' ? <MoreScreen onNavigate={setView} /> : null}
            </>
          )}
        </main>

        <nav className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-md border-t border-[#e6ece9] bg-white/95 shadow-[0_-8px_24px_rgba(19,11,89,0.06)] backdrop-blur" aria-label="Main navigation">
          {/* Exact center: left tab group and right tab group are both
              flex-1 (equal width), with a fixed 76px spacer between
              them — so the spacer (and the + button in it) sits at the
              mathematical center of the nav. The spacer is wider than
              the button (56px + 5px ring each side = 66px), so the
              button never covers Budget or History at 360–390px. */}
          <div className="relative flex px-1 pb-[env(safe-area-inset-bottom)]">
            <div className="flex flex-1">
              {TABS.slice(0, 2).map((t) => (
                <NavButton key={t.id} tab={t} active={!view && tab === t.id} onClick={() => goTab(t.id)} />
              ))}
            </div>
            <div aria-hidden="true" className="w-[76px] shrink-0" />
            <div className="flex flex-1">
              {TABS.slice(2).map((t) => (
                <NavButton key={t.id} tab={t} active={!view && tab === t.id} onClick={() => goTab(t.id)} />
              ))}
            </div>
            <button
              type="button"
              onClick={() => openAdd('expense')}
              aria-label="Add transaction"
              className="fab-shadow absolute -top-5 left-1/2 z-10 flex h-14 w-14 -translate-x-1/2 items-center justify-center rounded-full bg-[#007D51] text-white ring-[5px] ring-[#f5f8f6] transition active:scale-95"
            >
              <Icon name="plus" size={28} strokeWidth={2.4} />
            </button>
          </div>
        </nav>

        {showAdd ? (
          <Modal title={addType === 'income' ? 'Add Income' : 'Add Expense'} onClose={() => setShowAdd(false)}>
            <AddTransaction initialType={addType} onDone={() => setShowAdd(false)} onCancel={() => setShowAdd(false)} />
          </Modal>
        ) : null}
      </div>
    </StoreProvider>
  )
}

function NavButton({ tab, active, onClick }: { tab: { id: Tab; label: string; icon: IconName }; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`flex min-w-0 flex-1 flex-col items-center gap-1 px-0 py-3 text-[10px] font-bold transition ${active ? 'text-[#007D51]' : 'text-gray-400'}`}
    >
      <Icon name={tab.icon} size={22} strokeWidth={active ? 2.2 : 1.9} />
      <span className="whitespace-nowrap leading-none">{tab.label}</span>
    </button>
  )
}
