import { useEffect, useState } from 'react'
import type { AppData, FeatureView } from './lib/types'
import { decryptData } from './lib/crypto'
import { loadVault } from './lib/db'
import { disableBiometric, getBiometricConfig, unlockWithBiometric } from './lib/biometric'
import { migrateData } from './lib/defaults'
import { billsNeedingAttention } from './lib/features'
import { formatPKR } from './lib/format'
import { StoreProvider } from './lib/store'
import { LockScreen, Onboarding } from './screens/Auth'
import { HomeScreen } from './screens/Home'
import { AddTransaction } from './screens/AddTransaction'
import { ActivityScreen } from './screens/Activity'
import { BudgetsScreen } from './screens/Budgets'
import { WalletsScreen } from './screens/Wallets'
import { MoreScreen } from './screens/More'
import { KhataScreen } from './screens/Khata'
import { BillsScreen } from './screens/Bills'
import { GoalsScreen } from './screens/Goals'
import { ReportsScreen } from './screens/Reports'
import { InsightsScreen } from './screens/Insights'
import { Logo, Modal } from './components/ui'

type Tab = 'home' | 'activity' | 'budgets' | 'wallets' | 'more'
type Phase = 'loading' | 'onboarding' | 'locked' | 'ready'

interface Session {
  data: AppData
  pin: string
  salt: string
}

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'home', label: 'Home', icon: '⌂' },
  { id: 'activity', label: 'Activity', icon: '☰' },
  { id: 'budgets', label: 'Budgets', icon: '◔' },
  { id: 'wallets', label: 'Wallets', icon: '▣' },
  { id: 'more', label: 'More', icon: '•••' },
]

const VIEW_TITLES: Record<FeatureView, string> = {
  khata: 'Khata / Udhaar',
  bills: 'Bills & Reminders',
  goals: 'Savings Goals',
  reports: 'Reports',
  insights: 'Smart Insights',
}

/** Local bill notifications (no server push): once per bill per due date, when the app opens. */
function notifyDueBills(data: AppData) {
  try {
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

export default function App() {
  const [phase, setPhase] = useState<Phase>('loading')
  const [session, setSession] = useState<Session | null>(null)
  const [tab, setTab] = useState<Tab>('home')
  const [view, setView] = useState<FeatureView | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [bioAvailable, setBioAvailable] = useState(false)

  useEffect(() => {
    void loadVault().then((record) => setPhase(record ? 'locked' : 'onboarding'))
  }, [])

  useEffect(() => {
    if (phase !== 'locked') return
    let cancelled = false
    void getBiometricConfig().then((config) => {
      if (!cancelled) setBioAvailable(Boolean(config))
    })
    return () => { cancelled = true }
  }, [phase])

  useEffect(() => {
    if (phase === 'ready' && session) notifyDueBills(session.data)
  }, [phase, session])

  async function unlock(pin: string): Promise<boolean> {
    const record = await loadVault()
    if (!record) {
      setPhase('onboarding')
      return false
    }
    try {
      const data = migrateData(await decryptData(record, pin))
      setSession({ data, pin, salt: record.salt })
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

  if (phase === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-[#130B59] to-[#007D51]">
        <Logo light />
      </div>
    )
  }

  if (phase === 'onboarding') {
    return (
      <Onboarding
        onDone={(data, pin, salt) => {
          setSession({ data: migrateData(data), pin, salt })
          setPhase('ready')
        }}
      />
    )
  }

  if (phase === 'locked' || !session) {
    return <LockScreen onUnlock={unlock} biometricAvailable={bioAvailable} onBiometricUnlock={biometricUnlock} />
  }

  return (
    <StoreProvider initialData={session.data} pin={session.pin} salt={session.salt} onLock={lock}>
      <div className="mx-auto flex min-h-screen w-full max-w-md flex-col bg-[#f3f5f7]">
        <main className="flex-1 px-4 pb-28 pt-5">
          {view ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <button type="button" onClick={() => setView(null)} className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-bold text-[#130B59]">← Back</button>
                <h1 className="text-xl font-extrabold text-[#130B59]">{VIEW_TITLES[view]}</h1>
              </div>
              {view === 'khata' ? <KhataScreen /> : null}
              {view === 'bills' ? <BillsScreen /> : null}
              {view === 'goals' ? <GoalsScreen /> : null}
              {view === 'reports' ? <ReportsScreen /> : null}
              {view === 'insights' ? <InsightsScreen /> : null}
            </div>
          ) : (
            <>
              {tab === 'home' ? <HomeScreen onOpenActivity={() => goTab('activity')} onNavigate={setView} /> : null}
              {tab === 'activity' ? <ActivityScreen /> : null}
              {tab === 'budgets' ? <BudgetsScreen /> : null}
              {tab === 'wallets' ? <WalletsScreen /> : null}
              {tab === 'more' ? <MoreScreen onNavigate={setView} /> : null}
            </>
          )}
        </main>

        <nav className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-md border-t border-gray-200 bg-white/95 backdrop-blur" aria-label="Main navigation">
          <div className="relative grid grid-cols-5 px-1 pb-[env(safe-area-inset-bottom)]">
            {TABS.slice(0, 2).map((t) => (
              <NavButton key={t.id} tab={t} active={!view && tab === t.id} onClick={() => goTab(t.id)} />
            ))}
            <div className="flex items-start justify-center">
              <button
                type="button"
                onClick={() => setShowAdd(true)}
                aria-label="Add transaction"
                className="-mt-5 flex h-14 w-14 items-center justify-center rounded-full bg-[#007D51] text-3xl font-bold text-white shadow-lg ring-4 ring-white transition active:scale-95"
              >
                +
              </button>
            </div>
            {TABS.slice(2).map((t) => (
              <NavButton key={t.id} tab={t} active={!view && tab === t.id} onClick={() => goTab(t.id)} />
            ))}
          </div>
        </nav>

        {showAdd ? (
          <Modal title="Add Transaction" onClose={() => setShowAdd(false)}>
            <AddTransaction onDone={() => setShowAdd(false)} onCancel={() => setShowAdd(false)} />
          </Modal>
        ) : null}
      </div>
    </StoreProvider>
  )
}

function NavButton({ tab, active, onClick }: { tab: { id: Tab; label: string; icon: string }; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold ${active ? 'text-[#007D51]' : 'text-gray-500'}`}
    >
      <span className="text-xl leading-none">{tab.icon}</span>
      {tab.label}
    </button>
  )
}
