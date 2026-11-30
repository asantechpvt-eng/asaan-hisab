import { useEffect, useState } from 'react'
import type { AppData } from './lib/types'
import { decryptData } from './lib/crypto'
import { loadVault } from './lib/db'
import { StoreProvider } from './lib/store'
import { LockScreen, Onboarding } from './screens/Auth'
import { HomeScreen } from './screens/Home'
import { AddTransaction } from './screens/AddTransaction'
import { ActivityScreen } from './screens/Activity'
import { BudgetsScreen } from './screens/Budgets'
import { WalletsScreen } from './screens/Wallets'
import { MoreScreen } from './screens/More'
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

export default function App() {
  const [phase, setPhase] = useState<Phase>('loading')
  const [session, setSession] = useState<Session | null>(null)
  const [tab, setTab] = useState<Tab>('home')
  const [showAdd, setShowAdd] = useState(false)

  useEffect(() => {
    void loadVault().then((record) => setPhase(record ? 'locked' : 'onboarding'))
  }, [])

  async function unlock(pin: string): Promise<boolean> {
    const record = await loadVault()
    if (!record) {
      setPhase('onboarding')
      return false
    }
    try {
      const data = await decryptData(record, pin)
      setSession({ data, pin, salt: record.salt })
      setPhase('ready')
      return true
    } catch {
      return false
    }
  }

  function lock() {
    setSession(null)
    setTab('home')
    setPhase('locked')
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
          setSession({ data, pin, salt })
          setPhase('ready')
        }}
      />
    )
  }

  if (phase === 'locked' || !session) {
    return <LockScreen onUnlock={unlock} />
  }

  return (
    <StoreProvider initialData={session.data} pin={session.pin} salt={session.salt} onLock={lock}>
      <div className="mx-auto flex min-h-screen w-full max-w-md flex-col bg-[#f3f5f7]">
        <main className="flex-1 px-4 pb-28 pt-5">
          {tab === 'home' ? <HomeScreen onOpenActivity={() => setTab('activity')} /> : null}
          {tab === 'activity' ? <ActivityScreen /> : null}
          {tab === 'budgets' ? <BudgetsScreen /> : null}
          {tab === 'wallets' ? <WalletsScreen /> : null}
          {tab === 'more' ? <MoreScreen /> : null}
        </main>

        <nav className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-md border-t border-gray-200 bg-white/95 backdrop-blur" aria-label="Main navigation">
          <div className="relative grid grid-cols-5 px-1 pb-[env(safe-area-inset-bottom)]">
            {TABS.slice(0, 2).map((t) => (
              <NavButton key={t.id} tab={t} active={tab === t.id} onClick={() => setTab(t.id)} />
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
              <NavButton key={t.id} tab={t} active={tab === t.id} onClick={() => setTab(t.id)} />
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
