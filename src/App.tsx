import { useEffect, useState } from 'react'
import type { AppData, FeatureView } from './lib/types'
import { decryptData, decryptDataWithDeviceKey, encryptDataWithDeviceKey } from './lib/crypto'
import { deleteVault, ensureDeviceKeyRaw, loadDeviceKeyRaw, loadVault, saveVault } from './lib/db'
import { disableBiometric, getBiometricConfig, unlockWithBiometric } from './lib/biometric'
import { defaultWallets, migrateData, newAppData } from './lib/defaults'
import { billsNeedingAttention, personBalance, shouldRemindToday } from './lib/features'
import { computePace } from './lib/pace'
import { paidUnlocked } from './lib/plan'
import { formatPKR } from './lib/format'
import { StoreProvider, useStore, type VaultMode } from './lib/store'
import { LockScreen } from './screens/Auth'
import { HomeScreen } from './screens/Home'
import { AddTransaction } from './screens/AddTransaction'
import { ActivityScreen } from './screens/Activity'
import { BudgetsScreen } from './screens/Budgets'
import { WalletsScreen } from './screens/Wallets'
import { MoreScreen } from './screens/More'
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
import { LockedFeature, Logo, Modal } from './components/ui'
import { Icon, type IconName } from './components/icons'

type Tab = 'home' | 'activity' | 'budgets' | 'wallets' | 'more'
type Phase = 'loading' | 'locked' | 'ready' | 'error'

interface Session {
  data: AppData
  mode: VaultMode
  pin?: string
  salt?: string
  deviceKeyRaw?: Uint8Array
}

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'activity', label: 'History', icon: 'activity' },
  { id: 'budgets', label: 'Budget', icon: 'pie' },
  { id: 'wallets', label: 'Wallets', icon: 'wallet' },
  { id: 'more', label: 'Settings', icon: 'settings' },
]

const VIEW_TITLES: Record<FeatureView, string> = {
  khata: 'Udhaar (Money Lent/Borrowed)',
  committee: 'Committee (BC)',
  bills: 'Bills',
  goals: 'Savings Goals',
  zakat: 'How Much Zakat',
  salary: 'Salary Day',
  qist: 'Installments',
  calendar: 'Spending Calendar',
  reports: 'Reports',
  insights: 'Tips',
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
 * Wapsi (khata repayment) reminder: on the due date, remind the user once
 * per entry when the app opens. Paid Plan feature.
 */
function notifyWapsiDue(data: AppData) {
  try {
    if (!paidUnlocked(data)) return
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
    const today = new Date()
    const todayKey = `${today.getFullYear()}-${`${today.getMonth() + 1}`.padStart(2, '0')}-${`${today.getDate()}`.padStart(2, '0')}`
    for (const tx of data.transactions) {
      if (tx.type !== 'khata' || !tx.dueDate || tx.dueDate !== todayKey || !tx.khataPersonId) continue
      if (personBalance(data, tx.khataPersonId) === 0) continue
      const key = `asaan-hisab-wapsi-${tx.id}-${todayKey}`
      if (localStorage.getItem(key)) continue
      localStorage.setItem(key, '1')
      const person = data.people.find((p) => p.id === tx.khataPersonId)
      new Notification('Udhaar due today', {
        body: `${person?.name ?? 'Someone'} — ${formatPKR(tx.amount)} wapsi is due today. Open Asaan Hisab to remind them.`,
      })
    }
  } catch {
    // Notifications are best-effort only
  }
}

export default function App() {
  const [phase, setPhase] = useState<Phase>('loading')
  const [session, setSession] = useState<Session | null>(null)
  const [tab, setTab] = useState<Tab>('home')
  const [view, setView] = useState<FeatureView | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [addType, setAddType] = useState<'expense' | 'income'>('expense')
  const [bioAvailable, setBioAvailable] = useState(false)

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
      <div className="mx-auto flex min-h-screen w-full max-w-md flex-col bg-[#f5f8f6]">
        <main className="flex-1 px-5 pb-32 pt-6">
          {view ? (
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setView(null)}
                  aria-label="Back"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e6ece9] bg-white text-[#130B59] card-shadow transition active:scale-95"
                >
                  <Icon name="back" size={19} strokeWidth={2.2} />
                </button>
                <h1 className="text-[22px] font-extrabold tracking-tight text-[#222222]">{VIEW_TITLES[view]}</h1>
              </div>
              {view === 'khata' ? <PaidGate featureName="Udhaar (Money Lent/Borrowed)" onOpenPlan={() => goTab('more')}><KhataScreen /></PaidGate> : null}
              {view === 'committee' ? <PaidGate featureName="Committee (BC)" onOpenPlan={() => goTab('more')}><CommitteeScreen /></PaidGate> : null}
              {view === 'bills' ? <PaidGate featureName="Bills" onOpenPlan={() => goTab('more')}><BillsScreen /></PaidGate> : null}
              {view === 'goals' ? <PaidGate featureName="Savings Goals" onOpenPlan={() => goTab('more')}><GoalsScreen /></PaidGate> : null}
              {view === 'zakat' ? <PaidGate featureName="How Much Zakat" onOpenPlan={() => goTab('more')}><ZakatScreen /></PaidGate> : null}
              {view === 'salary' ? <PaidGate featureName="Salary Day" onOpenPlan={() => goTab('more')}><SalaryDayScreen onOpenSettings={() => goTab('more')} /></PaidGate> : null}
              {view === 'qist' ? <PaidGate featureName="Installments" onOpenPlan={() => goTab('more')}><QistScreen /></PaidGate> : null}
              {view === 'calendar' ? <PaidGate featureName="Spending Calendar" onOpenPlan={() => goTab('more')}><CalendarScreen /></PaidGate> : null}
              {view === 'reports' ? <PaidGate featureName="Reports" onOpenPlan={() => goTab('more')}><ReportsScreen /></PaidGate> : null}
              {view === 'insights' ? <PaidGate featureName="Tips" onOpenPlan={() => goTab('more')}><InsightsScreen /></PaidGate> : null}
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
              {tab === 'more' ? <MoreScreen onNavigate={setView} /> : null}
            </>
          )}
        </main>

        <nav className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-md border-t border-[#e6ece9] bg-white/95 shadow-[0_-8px_24px_rgba(19,11,89,0.06)] backdrop-blur" aria-label="Main navigation">
          <div className="relative grid grid-cols-6 px-1 pb-[env(safe-area-inset-bottom)]">
            {TABS.slice(0, 2).map((t) => (
              <NavButton key={t.id} tab={t} active={!view && tab === t.id} onClick={() => goTab(t.id)} />
            ))}
            <div aria-hidden="true" />
            {TABS.slice(2).map((t) => (
              <NavButton key={t.id} tab={t} active={!view && tab === t.id} onClick={() => goTab(t.id)} />
            ))}
            <button
              type="button"
              onClick={() => openAdd('expense')}
              aria-label="Add transaction"
              className="fab-shadow absolute -top-6 left-1/2 flex h-16 w-16 -translate-x-1/2 items-center justify-center rounded-full bg-[#007D51] text-white ring-[5px] ring-[#f5f8f6] transition active:scale-95"
            >
              <Icon name="plus" size={30} strokeWidth={2.4} />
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
      className={`flex min-w-0 flex-col items-center gap-1 px-0 py-3 text-[10px] font-bold transition ${active ? 'text-[#007D51]' : 'text-gray-400'}`}
    >
      <Icon name={tab.icon} size={22} strokeWidth={active ? 2.2 : 1.9} />
      <span className="whitespace-nowrap leading-none">{tab.label}</span>
    </button>
  )
}
