import { useEffect, useRef, useState } from 'react'
import type { BiometricConfig, FamilyMember, FeatureView, VaultRecord } from '../lib/types'
import { useStore } from '../lib/store'
import { decryptData, encryptData, isValidPin } from '../lib/crypto'
import { saveVault } from '../lib/db'
import { disableBiometric, enableBiometric, getBiometricConfig, isBiometricSupported } from '../lib/biometric'
import { formatDateLabel, formatPKR, paisaToInput, parseRupees } from '../lib/format'
import { uid } from '../lib/defaults'
import { ACTIVATION_WHATSAPP, APP_LINK, PLAN_PRICE_RS, REFERRAL_BONUS_DAYS, checkReferralRedeem, effectiveNow, getPlanInfo, paidUnlocked, verifyActivationCode } from '../lib/plan'
import { ASSISTANT_EXAMPLES, answerQuestion, parseQuestion } from '../lib/assistant'
import { speakUrdu, spokenAnswerUrdu } from '../lib/urduSpeech'
import { listenOnce, speechRecognitionAvailable } from '../lib/voice'
import { backupFileName, downloadBackup as downloadDriveBackup, driveConfigured, listBackups, markDriveConnected, requestDriveToken, uploadBackup, type DriveFileMeta } from '../lib/drive'
import { normalizePhonePK, whatsappLink } from '../lib/features'
import { ChatError, chatBlockedList, chatSetName, chatUnblock, type ChatUser } from '../lib/chat'
import { Avatar, Card, Field, GhostButton, HeroCard, HeroPill, IconTile, Modal, Pill, PrimaryButton, SectionHeader, SmallButton, inputCls } from '../components/ui'
import { categoryIcon, Icon, type IconName } from '../components/icons'

const PALETTE = ['#007D51', '#130B59', '#e11d48', '#d97706', '#2563eb', '#7c3aed', '#0891b2', '#db2777', '#059669', '#6b7280']

type FeatureMenuItem = { view: FeatureView; title: string; sub: string; icon: IconName; color: string }

/**
 * Every feature lives in ONE clear section (organization pass):
 * Money · People · Reports & Pictures · Shop · Help & More.
 * Nothing is scattered twice; Home keeps only daily essentials.
 */
const FEATURE_SECTIONS: { title: string; items: FeatureMenuItem[] }[] = [
  {
    title: 'Daily',
    items: [
      { view: 'namaz', title: 'Namaz Times', sub: 'Today’s prayer times and azan reminder', icon: 'moon', color: '#007D51' },
      { view: 'rates', title: "Today's Rates", sub: 'Dollar, gold and petrol rates', icon: 'trend', color: '#d97706' },
      { view: 'cricket', title: 'Live Cricket', sub: 'Live scores, updated every minute', icon: 'ball', color: '#130B59' },
      { view: 'ideas', title: 'Business Ideas', sub: '12 new earning ideas every day', icon: 'spark', color: '#db2777' },
    ],
  },
  {
    title: 'Money',
    items: [
      { view: 'salary', title: 'Salary Day', sub: 'Split your salary into budgets in one tap', icon: 'cash', color: '#007D51' },
      { view: 'bills', title: 'Bills', sub: 'Monthly bills and due dates', icon: 'receipt', color: '#7c3aed' },
      { view: 'recurring', title: 'Monthly Fixed Expenses', sub: 'Rent and internet, written automatically', icon: 'calendar', color: '#007D51' },
      { view: 'cardbill', title: 'Card Bill Money', sub: 'Keep money aside for the card bill', icon: 'card', color: '#130B59' },
      { view: 'goals', title: 'Savings Goals', sub: 'Save towards a target, step by step', icon: 'target', color: '#d97706' },
      { view: 'gullak', title: 'My Gullak', sub: 'Small daily savings, opens at month end', icon: 'piggy', color: '#059669' },
      { view: 'ladder', title: 'Savings Ladder', sub: 'Save a little more every month', icon: 'trend', color: '#4f46e5' },
      { view: 'calculator', title: 'Savings Calculator', sub: 'See what small daily saving becomes', icon: 'piggy', color: '#059669' },
      { view: 'coming', title: 'Coming Big Expenses', sub: 'Big costs coming — write them early', icon: 'calendar', color: '#b45309' },
      { view: 'qist', title: 'Installments', sub: 'Track monthly installments for bike, mobile…', icon: 'receipt', color: '#b45309' },
      { view: 'committee', title: 'Committee', sub: 'Monthly installments and whose turn it is', icon: 'users', color: '#0e7490' },
      { view: 'zakat', title: 'How Much Zakat', sub: 'Work out your zakat in seconds', icon: 'heart', color: '#65a30d' },
      { view: 'promise', title: 'My Promise', sub: 'Promise a limit and keep it', icon: 'shield', color: '#4f46e5' },
      { view: 'prices', title: 'Last Price', sub: 'Remember what things cost last time', icon: 'tag', color: '#0891b2' },
    ],
  },
  {
    title: 'People',
    items: [
      { view: 'khata', title: 'Money Given / Taken', sub: 'Track money given and received per person', icon: 'book', color: '#130B59' },
      { view: 'group', title: 'Group Money', sub: 'Shared expenses for trips and parties', icon: 'users', color: '#0e7490' },
      { view: 'chat', title: 'Chat', sub: 'Friends and messages in the app', icon: 'chat', color: '#007D51' },
    ],
  },
  {
    title: 'Reports & Pictures',
    items: [
      { view: 'reports', title: 'Reports', sub: 'Charts, salary card and month comparison', icon: 'chart', color: '#0891b2' },
      { view: 'calendar', title: 'Spending Calendar', sub: 'Heavy and light days, star days', icon: 'calendar', color: '#2563eb' },
      { view: 'insights', title: 'Tips', sub: 'Helpful tips from your own data', icon: 'spark', color: '#db2777' },
      { view: 'gallery', title: 'Expense Photos', sub: 'Your expense photos, month by month', icon: 'image', color: '#db2777' },
      { view: 'daycard', title: "Today's Expenses", sub: 'Today as a picture to share', icon: 'image', color: '#e11d48' },
      { view: 'monthcard', title: 'Month Card', sub: 'A picture of your month to share', icon: 'image', color: '#7c3aed' },
      { view: 'monthvideo', title: 'Month Video', sub: 'A short video of your month', icon: 'play', color: '#db2777' },
      { view: 'yearcard', title: 'Year Card', sub: 'Your whole year in one picture', icon: 'trophy', color: '#d97706' },
      { view: 'monthpdf', title: 'Month PDF', sub: 'Your month as a printable PDF', icon: 'download', color: '#2563eb' },
      { view: 'weekcard', title: 'Week Card', sub: 'Your last 7 days in one picture', icon: 'image', color: '#007D51' },
      { view: 'excelfile', title: 'Excel File', sub: 'Your month as a file for Excel', icon: 'download', color: '#059669' },
    ],
  },
  {
    title: 'Shop',
    items: [
      { view: 'shop', title: 'My Shop', sub: 'Shop sale, expenses and credit', icon: 'store', color: '#007D51' },
    ],
  },
  {
    title: 'Help & More',
    items: [
      { view: 'helper', title: 'Ask Helper', sub: 'Tell it what to do — it does it for you', icon: 'mic', color: '#130B59' },
      { view: 'asanai', title: 'About AsanAI', sub: 'Websites, shop software, videos and more', icon: 'megaphone', color: '#130B59' },
    ],
  },
]

/** All features in clear sections — Easypaisa-style rows (icon, label, line, arrow). */
function FeatureSectionList({ onNavigate }: { onNavigate: (view: FeatureView) => void }) {
  return (
    <>
      {FEATURE_SECTIONS.map((section) => (
        <div key={section.title}>
          <p className="px-1 text-[12px] font-extrabold uppercase tracking-[0.08em] text-gray-400">{section.title}</p>
          <Card className="mt-2 !p-1.5">
            <div className="divide-y divide-[#f0f4f1]">
              {section.items.map((item) => (
                <button key={item.view} type="button" onClick={() => onNavigate(item.view)} className="flex min-h-[58px] w-full items-center gap-3 px-2.5 py-2.5 text-left transition active:opacity-70">
                  <IconTile icon={item.icon} color={item.color} size={40} iconSize={19} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-bold leading-snug text-[#222222]">{item.title}</span>
                    <span className="mt-0.5 block truncate text-[13px] leading-snug text-gray-500">{item.sub}</span>
                  </span>
                  <Icon name="chevronRight" size={18} className="shrink-0 text-gray-300" strokeWidth={2.2} />
                </button>
              ))}
            </div>
          </Card>
        </div>
      ))}
    </>
  )
}

/** All Features page: every feature in one clear list. Tapping opens it. */
export function AllFeaturesScreen({ onNavigate }: { onNavigate: (view: FeatureView) => void }) {
  return (
    <div className="space-y-4">
      <FeatureSectionList onNavigate={onNavigate} />
    </div>
  )
}

const BACKUP_STALE_MS = 30 * 24 * 60 * 60 * 1000

function ChatProfileCard() {
  const { data, update } = useStore()
  const profile = data.chatProfile
  const [name, setName] = useState(profile?.displayName ?? '')
  const [blocked, setBlocked] = useState<ChatUser[]>([])
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!profile) return
    void chatBlockedList(profile).then(setBlocked).catch(() => undefined)
  }, [profile])

  if (!profile) return null

  async function saveName() {
    if (!name.trim() || !profile) return
    try {
      await chatSetName(profile, name.trim())
      await update({ ...data, chatProfile: { ...profile, displayName: name.trim() } })
      setMessage('Name saved.')
    } catch (e) {
      setMessage(e instanceof ChatError ? e.message : 'Something went wrong. Please try again.')
    }
  }

  async function unblock(userId: string) {
    if (!profile) return
    try {
      await chatUnblock(profile, userId)
      setBlocked(blocked.filter((b) => b.id !== userId))
    } catch (e) {
      setMessage(e instanceof ChatError ? e.message : 'Something went wrong. Please try again.')
    }
  }

  return (
    <Card>
      <div className="flex items-center gap-3">
        <Avatar name={profile.displayName} size={48} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-extrabold leading-snug text-[#222222]">{profile.displayName}</div>
          <div className="mt-0.5 text-[12px] text-gray-400">My Chat Profile</div>
        </div>
      </div>
      <div className="mt-4 space-y-3.5 border-t border-[#e6ece9] pt-4">
        <Field label="Display name">
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <GhostButton onClick={() => void saveName()}>Save Name</GhostButton>
        {blocked.length > 0 ? (
          <div>
            <div className="text-[13px] font-bold text-[#222222]">Blocked people</div>
            <div className="mt-2 space-y-2">
              {blocked.map((b) => (
                <div key={b.id} className="flex items-center gap-3 rounded-2xl bg-[#f8faf9] px-3.5 py-2.5">
                  <Avatar name={b.name} size={34} />
                  <span className="min-w-0 flex-1 truncate text-sm font-bold text-[#222222]">{b.name}</span>
                  <SmallButton onClick={() => void unblock(b.id)}>Unblock</SmallButton>
                </div>
              ))}
            </div>
          </div>
        ) : null}
        {message ? <p className="text-sm font-semibold text-[#14532d]">{message}</p> : null}
        <p className="text-xs leading-relaxed text-gray-400">Messages pass through the AsanAI server and are deleted after 30 days, or 7 days after being read.</p>
      </div>
    </Card>
  )
}

export function MoreScreen({ onNavigate }: { onNavigate: (view: FeatureView) => void }) {
  const { data, vaultMode, update, setPin, changePin, removePin, verifyPin, exportBackup, lock } = useStore()
  const [name, setName] = useState(data.profileName)
  const [salary, setSalary] = useState(paisaToInput(data.salary))
  const [cycleDay, setCycleDay] = useState(String(data.cycleDay))
  const [newPin, setNewPin] = useState('')
  const [newPin2, setNewPin2] = useState('')
  const [newCategory, setNewCategory] = useState('')
  const [renameId, setRenameId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [renameUrdu, setRenameUrdu] = useState('')
  const [renameColor, setRenameColor] = useState(PALETTE[0])
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [importRecord, setImportRecord] = useState<VaultRecord | null>(null)
  const [importPin, setImportPin] = useState('')
  const [bioSupported, setBioSupported] = useState<boolean | null>(null)
  const [bioConfig, setBioConfig] = useState<BiometricConfig | undefined>(undefined)
  const [bioModal, setBioModal] = useState<'enable' | 'disable' | null>(null)
  const [bioPin, setBioPin] = useState('')
  const [bioBusy, setBioBusy] = useState(false)
  const [removePinModal, setRemovePinModal] = useState(false)
  const [removePinValue, setRemovePinValue] = useState('')
  const [exportPinModal, setExportPinModal] = useState(false)
  const [exportPin, setExportPin] = useState('')
  const [exportPin2, setExportPin2] = useState('')
  const [memberModal, setMemberModal] = useState<{ existing?: FamilyMember } | null>(null)
  const [memberName, setMemberName] = useState('')
  const [memberColor, setMemberColor] = useState(PALETTE[1])
  const fileRef = useRef<HTMLInputElement>(null)
  const plan = getPlanInfo(data)
  const unlocked = paidUnlocked(data)
  const [codeInput, setCodeInput] = useState('')
  const [codeBusy, setCodeBusy] = useState(false)
  const [inviteInput, setInviteInput] = useState('')
  const [savingsTargetInput, setSavingsTargetInput] = useState(data.savingsTarget ? paisaToInput(data.savingsTarget) : '')
  const [showPayHelp, setShowPayHelp] = useState(false)
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [assistantText, setAssistantText] = useState('')
  const [assistantAnswer, setAssistantAnswer] = useState('')
  const [assistantSpoken, setAssistantSpoken] = useState('')
  const [assistantListening, setAssistantListening] = useState(false)
  const [assistantError, setAssistantError] = useState('')
  const [notifPermission, setNotifPermission] = useState<string>(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported')
  const [driveBusy, setDriveBusy] = useState(false)
  const [drivePinModal, setDrivePinModal] = useState(false)
  const [drivePinPurpose, setDrivePinPurpose] = useState<'backup' | 'auto' | 'whatsapp'>('backup')
  const [showExportChoices, setShowExportChoices] = useState(false)
  const [drivePin, setDrivePin] = useState('')
  const [drivePin2, setDrivePin2] = useState('')
  const [driveFiles, setDriveFiles] = useState<DriveFileMeta[] | null>(null)
  const [lastDriveBackup, setLastDriveBackup] = useState<string | null>(() => {
    try { return localStorage.getItem('asaan-hisab-drive-backup-at') } catch { return null }
  })
  const driveTokenRef = useRef<string>('')

  async function getDriveToken(): Promise<string> {
    if (!driveTokenRef.current) {
      driveTokenRef.current = await requestDriveToken()
      markDriveConnected()
      if (data.driveNeedsTap) await update({ ...data, driveNeedsTap: false })
    }
    return driveTokenRef.current
  }

  async function uploadToDrive(record: VaultRecord, extra?: Partial<typeof data>) {
    const content = JSON.stringify({ app: 'asaan-hisab', version: 4, exportedAt: new Date().toISOString(), vault: record }, null, 2)
    const token = await getDriveToken()
    await uploadBackup(token, backupFileName(), content)
    const at = new Date().toISOString()
    try { localStorage.setItem('asaan-hisab-drive-backup-at', at) } catch { /* best-effort */ }
    setLastDriveBackup(at)
    await update({ ...data, ...extra, lastBackupAt: at, driveNeedsTap: false })
    flash('Backed up to Google Drive. The file is encrypted — only your PIN can open it.')
  }

  async function startDriveBackup() {
    if (driveBusy) return
    setError('')
    if (vaultMode === 'device') {
      setDrivePin('')
      setDrivePin2('')
      setDrivePinPurpose('backup')
      setDrivePinModal(true)
      return
    }
    setDriveBusy(true)
    try {
      await uploadToDrive(await exportBackup())
    } catch (e) {
      fail(e instanceof Error && e.message ? e.message : 'Google Drive backup failed. Please try again.')
    } finally {
      setDriveBusy(false)
    }
  }

  async function confirmDriveBackupWithPin() {
    if (!isValidPin(drivePin)) return fail('Backup PIN must be 4 to 6 digits.')
    if (drivePin !== drivePin2) return fail('Backup PINs do not match.')
    setDriveBusy(true)
    try {
      if (drivePinPurpose === 'auto') {
        // Save the PIN once (inside the encrypted vault) so auto backup can work.
        await update({ ...data, autoBackup: true, driveBackupPin: drivePin })
        flash('Auto Backup is on. Your backup PIN is saved on this phone only.')
      } else if (drivePinPurpose === 'whatsapp') {
        await update({ ...data, driveBackupPin: drivePin })
        await shareBackupFile(await encryptData(data, drivePin))
      } else {
        await uploadToDrive(await encryptData(data, drivePin), { driveBackupPin: drivePin })
      }
      setDrivePinModal(false)
      setDrivePin('')
      setDrivePin2('')
    } catch (e) {
      fail(e instanceof Error && e.message ? e.message : 'Google Drive backup failed. Please try again.')
    } finally {
      setDriveBusy(false)
    }
  }

  async function toggleAutoBackup() {
    const turningOn = data.autoBackup === false
    if (!turningOn) {
      await update({ ...data, autoBackup: false })
      return
    }
    if (vaultMode === 'device' && !data.driveBackupPin) {
      setDrivePin('')
      setDrivePin2('')
      setDrivePinPurpose('auto')
      setDrivePinModal(true)
      return
    }
    await update({ ...data, autoBackup: true })
    flash('Auto Backup is on. Backup will be made by itself when you open the app.')
  }

  /** Share the encrypted backup file (WhatsApp via the phone share sheet). */
  async function shareBackupFile(record: VaultRecord) {
    const content = JSON.stringify({ app: 'asaan-hisab', version: 4, exportedAt: new Date().toISOString(), vault: record }, null, 2)
    const fileName = backupFileName()
    const file = new File([content], fileName, { type: 'application/json' })
    if (typeof navigator !== 'undefined' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Asaan Hisab Backup' })
        await update({ ...data, lastBackupAt: new Date().toISOString() })
        flash('Choose WhatsApp and send the backup file.')
      } catch {
        // User closed the share sheet — nothing sent, no error needed.
      }
      return
    }
    // Fallback: download the file, then open WhatsApp with a ready message.
    await downloadBackup(record)
    const number = normalizePhonePK(data.backupWhatsAppNumber ?? '')
    if (number) {
      window.open(whatsappLink(number, 'Assalam-o-Alaikum. This is my Asaan Hisab backup file. I have downloaded it — I am attaching it here.'), '_blank')
      flash('Backup file downloaded. WhatsApp is open — attach the file and send.')
    } else {
      flash('Backup file downloaded. Open WhatsApp and send this file.')
    }
  }

  async function sendBackupOnWhatsApp() {
    if (driveBusy) return
    setError('')
    if (vaultMode === 'device' && !data.driveBackupPin) {
      setDrivePin('')
      setDrivePin2('')
      setDrivePinPurpose('whatsapp')
      setDrivePinModal(true)
      return
    }
    setDriveBusy(true)
    try {
      const record = vaultMode === 'pin' ? await exportBackup() : await encryptData(data, data.driveBackupPin as string)
      await shareBackupFile(record)
    } catch (e) {
      fail(e instanceof Error && e.message ? e.message : 'Could not make the backup file. Please try again.')
    } finally {
      setDriveBusy(false)
    }
  }

  async function startDriveRestore() {
    if (driveBusy) return
    setError('')
    setDriveBusy(true)
    try {
      const token = await getDriveToken()
      const files = await listBackups(token)
      if (files.length === 0) {
        fail('No backups found in your Google Drive yet.')
        return
      }
      setDriveFiles(files)
    } catch (e) {
      fail(e instanceof Error && e.message ? e.message : 'Could not load Google Drive backups.')
    } finally {
      setDriveBusy(false)
    }
  }

  async function pickDriveFile(file: DriveFileMeta) {
    setDriveBusy(true)
    try {
      const token = await getDriveToken()
      const text = await downloadDriveBackup(token, file.id)
      const parsed = JSON.parse(text) as { vault?: VaultRecord }
      if (!parsed.vault?.salt || !parsed.vault?.iv || !parsed.vault?.ciphertext) throw new Error('bad file')
      setDriveFiles(null)
      setImportRecord(parsed.vault)
      setImportPin('')
    } catch {
      fail('This Drive file is not a valid Asaan Hisab backup.')
    } finally {
      setDriveBusy(false)
    }
  }
  const roundUp = data.roundUp ?? { enabled: false, stepRs: 100 as const }
  const evening = data.eveningReminder ?? { enabled: true, time: '21:00' }

  async function applyCode() {
    if (codeBusy) return
    setCodeBusy(true)
    try {
      const result = await verifyActivationCode(codeInput, effectiveNow(data))
      if (!result.ok || !result.expiry) {
        fail(result.error ?? 'This code is not valid.')
        return
      }
      await update({ ...data, paidUntil: result.expiry })
      setCodeInput('')
      flash(`Paid plan active till ${formatDateLabel(result.expiry)}. All features are unlocked.`)
    } finally {
      setCodeBusy(false)
    }
  }

  async function askAssistant(question: string) {
    const q = question.trim()
    if (!q) return
    const intent = parseQuestion(q)
    const answer = answerQuestion(data, intent)
    setAssistantAnswer(answer)
    // Voice answers are always in Urdu (screen text stays English).
    const spoken = spokenAnswerUrdu(data, intent)
    setAssistantSpoken(spoken)
    speakUrdu(spoken)
  }

  async function listenAssistant() {
    if (assistantListening) return
    setAssistantError('')
    setAssistantListening(true)
    try {
      let transcript: string
      try {
        transcript = await listenOnce('ur-PK')
      } catch {
        transcript = await listenOnce('en-US')
      }
      setAssistantText(transcript)
      await askAssistant(transcript)
    } catch (e) {
      setAssistantError(e instanceof Error ? e.message : 'Could not hear. Please type your question.')
    } finally {
      setAssistantListening(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const [supported, config] = await Promise.all([isBiometricSupported(), getBiometricConfig()])
      if (!cancelled) {
        setBioSupported(supported)
        setBioConfig(config)
      }
    })()
    return () => { cancelled = true }
  }, [])

  function flash(msg: string) {
    setError('')
    setMessage(msg)
  }
  function fail(msg: string) {
    setMessage('')
    setError(msg)
  }

  async function saveProfile() {
    const salaryPaisa = salary.trim() ? parseRupees(salary) : 0
    if (Number.isNaN(salaryPaisa) || salaryPaisa < 0) return fail('Please enter a valid monthly income amount.')
    const day = Number(cycleDay)
    if (!Number.isInteger(day) || day < 1 || day > 28) return fail('Cycle start day must be between 1 and 28.')
    // Keep the monthly budget in step with income while it has never been
    // customised on the Budgets screen (budget unset, or still equal to the old income).
    const monthlyBudget = data.monthlyBudget <= 0 || data.monthlyBudget === data.salary ? salaryPaisa : data.monthlyBudget
    await update({ ...data, profileName: name.trim(), salary: salaryPaisa, cycleDay: day, monthlyBudget })
    flash('Profile saved.')
  }

  async function doSetPin() {
    if (!isValidPin(newPin)) return fail('PIN must be 4 to 6 digits.')
    if (newPin !== newPin2) return fail('PINs do not match. Please enter the same PIN again.')
    await setPin(newPin)
    setNewPin('')
    setNewPin2('')
    flash('PIN set. The app will ask for this PIN next time you open it.')
  }

  async function confirmRemovePin() {
    const ok = await removePin(removePinValue)
    if (!ok) return fail('Incorrect PIN. PIN was not removed.')
    // The wrapped fingerprint PIN no longer applies once there is no PIN.
    await disableBiometric()
    setBioConfig(undefined)
    setRemovePinModal(false)
    setRemovePinValue('')
    flash('PIN removed. The app will now open directly, without a PIN.')
  }

  async function doChangePin() {
    if (!isValidPin(newPin)) return fail('New PIN must be 4 to 6 digits.')
    if (newPin !== newPin2) return fail('New PINs do not match.')
    const hadBiometric = Boolean(bioConfig)
    await changePin(newPin)
    setNewPin('')
    setNewPin2('')
    if (hadBiometric) {
      // The wrapped PIN belongs to the old PIN — fingerprint unlock must be set up again.
      await disableBiometric()
      setBioConfig(undefined)
      flash('PIN changed. Fingerprint unlock was turned off — turn it on again with your new PIN.')
    } else {
      flash('PIN changed. Use the new PIN next time you open the app.')
    }
  }

  async function confirmEnableBiometric() {
    if (bioBusy) return
    setBioBusy(true)
    try {
      if (!(await verifyPin(bioPin))) {
        fail('Incorrect PIN. Fingerprint unlock was not turned on.')
        return
      }
      await enableBiometric(bioPin, data.profileName)
      setBioConfig(await getBiometricConfig())
      setBioModal(null)
      setBioPin('')
      flash('Fingerprint / Face Unlock is on. Your PIN still works as a backup.')
    } catch (e) {
      fail(e instanceof Error && e.message ? e.message : 'Fingerprint setup failed. Please try again.')
    } finally {
      setBioBusy(false)
    }
  }

  async function confirmDisableBiometric() {
    if (bioBusy) return
    setBioBusy(true)
    try {
      if (!(await verifyPin(bioPin))) {
        fail('Incorrect PIN. Fingerprint unlock was not turned off.')
        return
      }
      await disableBiometric()
      setBioConfig(undefined)
      setBioModal(null)
      setBioPin('')
      flash('Fingerprint / Face Unlock is off. Unlock with your PIN.')
    } finally {
      setBioBusy(false)
    }
  }

  async function saveMember() {
    const value = memberName.trim()
    if (!value) return fail('Please enter the member name.')
    if (memberModal?.existing) {
      await update({ ...data, familyMembers: data.familyMembers.map((m) => (m.id === memberModal.existing!.id ? { ...m, name: value, color: memberColor } : m)) })
      flash('Member updated.')
    } else {
      await update({ ...data, familyMembers: [...data.familyMembers, { id: uid(), name: value, color: memberColor, createdAt: Date.now() }] })
      flash(`Family member "${value}" added.`)
    }
    setMemberModal(null)
  }

  async function removeMember(member: FamilyMember) {
    if (data.familyMembers.length <= 1) return fail('At least one family member is needed.')
    await update({ ...data, familyMembers: data.familyMembers.filter((m) => m.id !== member.id) })
    flash(`${member.name} removed. Their old entries now show under the main member.`)
  }

  async function addCategory() {
    const value = newCategory.trim()
    if (!value) return fail('Please enter a category name.')
    if (data.categories.some((c) => c.name.toLowerCase() === value.toLowerCase())) return fail('A category with this name already exists.')
    const color = PALETTE[data.categories.length % PALETTE.length]
    await update({ ...data, categories: [...data.categories, { id: uid(), name: value, color, custom: true }] })
    setNewCategory('')
    flash(`Category "${value}" added.`)
  }

  async function renameCategory() {
    if (!renameId) return
    const value = renameValue.trim()
    if (!value) return fail('Category name cannot be empty.')
    await update({ ...data, categories: data.categories.map((c) => (c.id === renameId ? { ...c, name: value, color: renameColor, urduName: renameUrdu.trim() || undefined } : c)) })
    setRenameId(null)
    flash('Category saved.')
  }

  async function deleteCategory(id: string) {
    const inUse = data.transactions.some((t) => t.categoryId === id)
    if (inUse) return fail('This category is used by existing transactions and cannot be deleted. Rename it instead.')
    const budgets = { ...data.budgets }
    delete budgets[id]
    await update({ ...data, categories: data.categories.filter((c) => c.id !== id), budgets })
    flash('Category deleted.')
  }

  async function downloadBackup(record: VaultRecord) {
    const blob = new Blob([JSON.stringify({ app: 'asaan-hisab', version: 4, exportedAt: new Date().toISOString(), vault: record }, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `asaan-hisab-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    await update({ ...data, lastBackupAt: new Date().toISOString() })
  }

  async function doExport() {
    // PIN-less mode: the on-device vault key cannot leave this device, so the
    // backup file is encrypted with a backup PIN chosen here instead.
    if (vaultMode === 'device') {
      setExportPin('')
      setExportPin2('')
      setExportPinModal(true)
      return
    }
    try {
      await downloadBackup(await exportBackup())
      flash('Encrypted backup downloaded. Keep it safe — it can only be opened with your PIN.')
    } catch {
      fail('Backup export failed. Please try again.')
    }
  }

  async function confirmExportWithPin() {
    if (!isValidPin(exportPin)) return fail('Backup PIN must be 4 to 6 digits.')
    if (exportPin !== exportPin2) return fail('Backup PINs do not match.')
    try {
      await downloadBackup(await encryptData(data, exportPin))
      setExportPinModal(false)
      setExportPin('')
      setExportPin2('')
      flash('Encrypted backup downloaded. Keep it safe — it can only be opened with the backup PIN you just set.')
    } catch {
      fail('Backup export failed. Please try again.')
    }
  }

  async function onImportFile(file: File | undefined) {
    if (!file) return
    try {
      const parsed = JSON.parse(await file.text()) as { vault?: VaultRecord }
      if (!parsed.vault?.salt || !parsed.vault?.iv || !parsed.vault?.ciphertext) throw new Error('bad file')
      setImportRecord(parsed.vault)
      setImportPin('')
    } catch {
      fail('This file is not a valid Asaan Hisab backup.')
    }
  }

  async function confirmImport() {
    if (!importRecord) return
    if (importRecord.mode === 'device') {
      // A raw PIN-less vault can only be opened with that device's key.
      // Backups exported by the app are always PIN-protected, so this file
      // did not come from a normal export.
      setImportRecord(null)
      return fail('This backup was saved without a PIN on another device and cannot be opened here. Import cancelled.')
    }
    try {
      await decryptData(importRecord, importPin)
    } catch {
      return fail('Incorrect PIN for this backup file. Import cancelled.')
    }
    await saveVault(importRecord)
    // The imported vault has its own PIN — any wrapped fingerprint PIN is stale.
    await disableBiometric()
    setImportRecord(null)
    lock()
  }

  const lastBackupAt = data.lastBackupAt
  const backupStale = !lastBackupAt || Date.now() - Date.parse(lastBackupAt) > BACKUP_STALE_MS
  const lastBackupLabel = lastBackupAt
    ? new Date(lastBackupAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    : 'Never'

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#007D51]/10 text-[#007D51]">
          <Icon name="settings" size={22} strokeWidth={2} />
        </span>
        <h1 className="text-[24px] font-extrabold tracking-tight text-[#222222]">Settings</h1>
      </div>
      {message ? <div className="rounded-2xl bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-800">{message}</div> : null}
      {error ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{error}</div> : null}

      {/* Profile header */}
      <HeroCard navy>
        <div className="flex items-center gap-3.5">
          <Avatar name={data.profileName} size={56} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-xl font-extrabold tracking-tight">{data.profileName || 'Welcome'}</div>
            <div className="text-sm text-white/70">All data stays on this phone</div>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <HeroPill label="Monthly income" value={formatPKR(data.salary)} icon="cash" />
          <HeroPill label="Salary day" value={`Day ${data.cycleDay}`} icon="calendar" />
        </div>
      </HeroCard>

      {/* Chat profile (moved here from the Chats screen — owner order) */}
      {data.chatProfile ? <ChatProfileCard /> : null}

      {/* Settings list (Easypaisa style): clear sections, one row per
          setting — icon, clear label, small line, arrow. */}
      <FeatureSectionList onNavigate={onNavigate} />

      {/* Ask by voice */}
      <button type="button" onClick={() => setAssistantOpen(true)} className="block w-full text-left">
        <Card className="!p-1.5">
          <div className="flex min-h-[58px] items-center gap-3 px-2.5 py-2.5">
            <IconTile icon="mic" color="#130B59" size={40} iconSize={19} />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold leading-snug text-[#222222]">Ask by Voice</span>
              <span className="mt-0.5 block truncate text-[13px] leading-snug text-gray-500">"Mera balance kitna hai?" — ask and hear the answer</span>
            </span>
            {!unlocked ? <Pill tone="navy">Paid</Pill> : null}
            <Icon name="chevronRight" size={18} className="shrink-0 text-gray-300" strokeWidth={2.2} />
          </div>
        </Card>
      </button>

      {/* Plan */}
      <Card>
        <SectionHeader title="Your Plan" />
        <div className="mt-3 flex items-center gap-2.5">
          {plan.status === 'paid' ? (
            <Pill tone="green">Paid plan active till {plan.paidUntil ? formatDateLabel(plan.paidUntil) : ''}</Pill>
          ) : plan.status === 'trial' ? (
            <Pill tone="amber">Free trial — {plan.trialHoursLeft} hour{plan.trialHoursLeft === 1 ? '' : 's'} left</Pill>
          ) : (
            <Pill tone="neutral">Free plan</Pill>
          )}
        </div>
        <p className="mt-2.5 text-sm leading-relaxed text-gray-600">
          {plan.status === 'paid'
            ? 'All features are unlocked, and your app is ad-free. Thank you for supporting AsanAI.'
            : plan.status === 'trial'
              ? 'Everything is free during your 2-day trial, with no ads. After that, basic money tracking stays free and full features are Rs 2,000/month.'
              : 'Basic money tracking (entries, balance, wallets, history) is free forever. Full features — money list, committee, installments, reports, voice and more — are Rs 2,000/month, with no ads.'}
        </p>
        <div className="mt-3.5 space-y-2.5">
          <Field label="Activation code">
            <input className={inputCls} value={codeInput} onChange={(e) => setCodeInput(e.target.value)} placeholder="AH-20270101-XXXXXX" autoCapitalize="characters" />
          </Field>
          <PrimaryButton onClick={() => void applyCode()} disabled={codeBusy || !codeInput.trim()}>
            {codeBusy ? 'Checking…' : 'Activate'}
          </PrimaryButton>
          <GhostButton onClick={() => setShowPayHelp(true)}>How to Pay (Rs {PLAN_PRICE_RS.toLocaleString('en-PK')}/month)</GhostButton>
        </div>

        <div className="mt-5 border-t border-[#e6ece9] pt-4">
          <div className="font-extrabold text-[#222222]">Share App</div>
          <p className="mt-1 text-sm leading-relaxed text-gray-600">Send Asaan Hisab to a friend — no code needed.</p>
          <button
            type="button"
            onClick={() => {
              const text = `Try Asaan Hisab — a free app to track your daily money on your phone. ${APP_LINK}`
              if (typeof navigator.share === 'function') {
                void navigator.share({ title: 'Asaan Hisab', text, url: APP_LINK }).catch(() => window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank'))
              } else {
                window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank')
              }
            }}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-[#007D51] px-5 py-3 font-extrabold text-white transition active:scale-[0.99]"
          >
            <Icon name="share" size={17} strokeWidth={2.1} /> Share App
          </button>
        </div>

        <div className="mt-5 border-t border-[#e6ece9] pt-4">
          <div className="font-extrabold text-[#222222]">Invite a Friend</div>
          <p className="mt-1 text-sm leading-relaxed text-gray-600">
            Share Asaan Hisab with a friend. When your friend enters your invite code, they get {REFERRAL_BONUS_DAYS} extra free trial days.
          </p>
          {data.referralCode ? (
            <div className="mt-3 flex items-center gap-2">
              <span className="flex-1 rounded-2xl bg-[#f8faf9] px-3.5 py-2.5 text-center font-extrabold tracking-widest text-[#130B59]">{data.referralCode}</span>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`Try Asaan Hisab — simple money app: ${APP_LINK} My invite code is ${data.referralCode} — enter it in Settings to get ${REFERRAL_BONUS_DAYS} extra free days.`)}`}
                target="_blank"
                rel="noreferrer"
                className="flex shrink-0 items-center gap-1.5 rounded-full bg-[#25D366] px-4 py-2.5 text-sm font-extrabold text-white transition active:scale-95"
              >
                <Icon name="chat" size={15} strokeWidth={2.1} /> Share
              </a>
            </div>
          ) : null}
          {data.referralRedeemed ? (
            <p className="mt-2.5 text-xs font-semibold text-[#007D51]">Invite code used — {REFERRAL_BONUS_DAYS} extra trial days added.</p>
          ) : (
            <div className="mt-3 flex gap-2">
              <input className={inputCls} value={inviteInput} onChange={(e) => setInviteInput(e.target.value)} placeholder="Friend's code (AH-XXXXXX)" autoCapitalize="characters" />
              <button
                type="button"
                onClick={() => {
                  const check = checkReferralRedeem(data, inviteInput)
                  if (!check.ok) return fail(check.error ?? 'This invite code is not valid.')
                  void update({ ...data, referralRedeemed: true, trialBonusDays: (data.trialBonusDays ?? 0) + REFERRAL_BONUS_DAYS }).then(() => {
                    setInviteInput('')
                    flash(`${REFERRAL_BONUS_DAYS} extra trial days added. Enjoy!`)
                  })
                }}
                className="shrink-0 rounded-full bg-[#007D51] px-5 font-extrabold text-white transition active:scale-95"
              >
                Use
              </button>
            </div>
          )}
        </div>
      </Card>

      {/* Monthly savings target */}
      <Card>
        <SectionHeader title="Save This Month" />
        <p className="mt-1 px-0.5 text-xs leading-relaxed text-gray-400">
          Set how much you want to save each salary month. Home shows your progress and the daily amount still needed.
        </p>
        {!unlocked ? (
          <p className="mt-3 flex items-center gap-2 rounded-2xl bg-[#f5f8f6] px-3.5 py-2.5 text-sm font-semibold text-gray-500">
            <Icon name="lock" size={16} /> This is a Paid Plan feature.
          </p>
        ) : (
          <div className="mt-3.5 flex gap-2">
            <input className={inputCls} value={savingsTargetInput} onChange={(e) => setSavingsTargetInput(e.target.value)} inputMode="decimal" placeholder="e.g. 10000 (leave blank for none)" />
            <button
              type="button"
              onClick={() => {
                const value = savingsTargetInput.trim() ? parseRupees(savingsTargetInput) : 0
                if (Number.isNaN(value) || value < 0) return fail('Please enter a valid savings target.')
                void update({ ...data, savingsTarget: value > 0 ? value : undefined }).then(() => flash(value > 0 ? 'Savings target saved.' : 'Savings target removed.'))
              }}
              className="shrink-0 rounded-full bg-[#007D51] px-5 font-extrabold text-white transition active:scale-95"
            >
              Save
            </button>
          </div>
        )}
      </Card>

      {/* Round-Up Bachat */}
      <Card>
        <SectionHeader title="Small Savings" />
        <p className="mt-1 px-0.5 text-xs leading-relaxed text-gray-400">
          On every expense, the small leftover goes to savings by itself. Example: Rs 430 expense, round to 100 → Rs 70 saved.
        </p>
        {!unlocked ? (
          <p className="mt-3 flex items-center gap-2 rounded-2xl bg-[#f5f8f6] px-3.5 py-2.5 text-sm font-semibold text-gray-500">
            <Icon name="lock" size={16} /> This is a Paid Plan feature.
          </p>
        ) : (
          <div className="mt-3.5 space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-bold text-[#222222]">Turn on</span>
              <button
                type="button"
                onClick={() => void update({ ...data, roundUp: { ...roundUp, enabled: !roundUp.enabled } })}
                className={`h-8 w-14 rounded-full p-1 transition ${roundUp.enabled ? 'bg-[#007D51]' : 'bg-gray-200'}`}
                aria-label="Toggle Small Savings"
              >
                <span className={`block h-6 w-6 rounded-full bg-white shadow transition-transform ${roundUp.enabled ? 'translate-x-6' : ''}`} />
              </button>
            </div>
            {roundUp.enabled ? (
              <>
                <Field label="Round up to nearest">
                  <div className="grid grid-cols-3 gap-2">
                    {([10, 50, 100] as const).map((step) => (
                      <button
                        key={step}
                        type="button"
                        onClick={() => void update({ ...data, roundUp: { ...roundUp, stepRs: step } })}
                        className={`rounded-full py-2.5 text-sm font-extrabold transition ${roundUp.stepRs === step ? 'bg-[#007D51] text-white' : 'bg-[#eef3f0] text-gray-600'}`}
                      >
                        Rs {step}
                      </button>
                    ))}
                  </div>
                </Field>
                <Field label="Savings go to">
                  <select
                    className={inputCls}
                    value={roundUp.targetGoalId ? `goal:${roundUp.targetGoalId}` : roundUp.targetWalletId ? `wallet:${roundUp.targetWalletId}` : ''}
                    onChange={(e) => {
                      const v = e.target.value
                      const next = v.startsWith('goal:')
                        ? { ...roundUp, targetGoalId: v.slice(5), targetWalletId: undefined }
                        : v.startsWith('wallet:')
                          ? { ...roundUp, targetWalletId: v.slice(7), targetGoalId: undefined }
                          : { ...roundUp, targetWalletId: undefined, targetGoalId: undefined }
                      void update({ ...data, roundUp: next })
                    }}
                  >
                    <option value="">Choose wallet or goal…</option>
                    {data.wallets.map((w) => (
                      <option key={w.id} value={`wallet:${w.id}`}>Wallet: {w.name}</option>
                    ))}
                    {data.goals.map((g) => (
                      <option key={g.id} value={`goal:${g.id}`}>Goal: {g.name}</option>
                    ))}
                  </select>
                </Field>
                {!roundUp.targetWalletId && !roundUp.targetGoalId ? (
                  <p className="text-xs font-semibold text-amber-700">Pick a wallet or goal — small saving starts after that.</p>
                ) : null}
              </>
            ) : null}
          </div>
        )}
      </Card>

      {/* Evening reminder */}
      <Card>
        <SectionHeader title="Night Reminder" />
        <p className="mt-1 px-0.5 text-xs leading-relaxed text-gray-400">
          Every evening, if you wrote no expense today, the app reminds you: "Did you write today's expenses?" It appears when you open the app after the set time.
        </p>
        {!unlocked ? (
          <p className="mt-3 flex items-center gap-2 rounded-2xl bg-[#f5f8f6] px-3.5 py-2.5 text-sm font-semibold text-gray-500">
            <Icon name="lock" size={16} /> This is a Paid Plan feature.
          </p>
        ) : (
          <div className="mt-3.5 space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-bold text-[#222222]">Turn on</span>
              <button
                type="button"
                onClick={() => void update({ ...data, eveningReminder: { ...evening, enabled: !evening.enabled } })}
                className={`h-8 w-14 rounded-full p-1 transition ${evening.enabled ? 'bg-[#007D51]' : 'bg-gray-200'}`}
                aria-label="Toggle evening reminder"
              >
                <span className={`block h-6 w-6 rounded-full bg-white shadow transition-transform ${evening.enabled ? 'translate-x-6' : ''}`} />
              </button>
            </div>
            {evening.enabled ? (
              <>
                <Field label="Reminder time">
                  <input className={inputCls} type="time" value={evening.time} onChange={(e) => void update({ ...data, eveningReminder: { ...evening, time: e.target.value || '21:00' } })} />
                </Field>
                {notifPermission === 'granted' ? (
                  <p className="text-xs font-semibold text-[#007D51]">Notifications are allowed on this device.</p>
                ) : notifPermission === 'denied' ? (
                  <p className="text-xs font-semibold text-amber-700">Notifications are blocked for this app. Allow them in your browser/device settings to get the reminder.</p>
                ) : notifPermission === 'unsupported' ? (
                  <p className="text-xs font-semibold text-amber-700">Notifications are not supported on this browser.</p>
                ) : (
                  <GhostButton
                    onClick={() => {
                      void Notification.requestPermission().then((p) => setNotifPermission(p))
                    }}
                  >
                    Allow Notifications
                  </GhostButton>
                )}
              </>
            ) : null}
          </div>
        )}
      </Card>

      {/* Daily Limit Alert + Savings Day + Only Expenses Mode */}
      <Card>
        <SectionHeader title="Daily Limit Alert" />
        <p className="mt-1 px-0.5 text-xs leading-relaxed text-gray-400">
          When today’s spending reaches today’s limit, the app tells you at once — once a day. It appears when you add the expense, or when you open the app.
        </p>
        <div className="mt-3.5 flex items-center justify-between gap-3">
          <span className="text-sm font-bold text-[#222222]">Turn on</span>
          <button
            type="button"
            onClick={() => void update({ ...data, dailyAlarm: { ...(data.dailyAlarm ?? { enabled: true }), enabled: !(data.dailyAlarm?.enabled ?? true) } })}
            className={`h-8 w-14 rounded-full p-1 transition ${(data.dailyAlarm?.enabled ?? true) ? 'bg-[#007D51]' : 'bg-gray-200'}`}
            aria-label="Toggle daily limit alert"
          >
            <span className={`block h-6 w-6 rounded-full bg-white shadow transition-transform ${(data.dailyAlarm?.enabled ?? true) ? 'translate-x-6' : ''}`} />
          </button>
        </div>
      </Card>

      <Card>
        <SectionHeader title="Savings Day" />
        <p className="mt-1 px-0.5 text-xs leading-relaxed text-gray-400">
          Pick one day of the week as your Savings Day. On that day the app reminds you to put money in your Gullak or a goal. Off until you pick a day.
        </p>
        <div className="mt-3.5 flex flex-wrap gap-2">
          {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((day, i) => (
            <button
              key={day}
              type="button"
              onClick={() => void update({ ...data, savingsDay: data.savingsDay === i ? undefined : i })}
              className={`flex min-h-[40px] items-center rounded-full px-3.5 py-2 text-sm font-bold transition active:scale-95 ${data.savingsDay === i ? 'bg-[#007D51] text-white' : 'bg-[#eef3f0] text-gray-600'}`}
            >
              {day.slice(0, 3)}
            </button>
          ))}
        </div>
        {data.savingsDay != null ? (
          <p className="mt-2.5 text-xs font-semibold text-[#007D51]">Your Savings Day is {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][data.savingsDay]}. Tap it again to turn off.</p>
        ) : null}
      </Card>

      <Card>
        <SectionHeader title="Only Expenses Mode" />
        <p className="mt-1 px-0.5 text-xs leading-relaxed text-gray-400">
          A clean, simple screen: one big Add Expense button, today’s total and your recent expenses. Everything else stays hidden on the main screen while this is on. Turn it off any time to get the full app back.
        </p>
        <div className="mt-3.5 flex items-center justify-between gap-3">
          <span className="text-sm font-bold text-[#222222]">Turn on</span>
          <button
            type="button"
            onClick={() => void update({ ...data, onlyExpensesMode: !data.onlyExpensesMode })}
            className={`h-8 w-14 rounded-full p-1 transition ${data.onlyExpensesMode ? 'bg-[#007D51]' : 'bg-gray-200'}`}
            aria-label="Toggle only expenses mode"
          >
            <span className={`block h-6 w-6 rounded-full bg-white shadow transition-transform ${data.onlyExpensesMode ? 'translate-x-6' : ''}`} />
          </button>
        </div>
      </Card>

      {/* Your number for the Month Summary SMS */}
      <Card>
        <SectionHeader title="Month Summary SMS" />
        <p className="mt-1 px-0.5 text-xs leading-relaxed text-gray-400">
          At month end the app can open your SMS app with the month summary ready, addressed to your own number. You tap Send — it is free, from your own SIM.
        </p>
        <div className="mt-3.5">
          <Field label="Your phone number">
            <input
              className={inputCls}
              inputMode="tel"
              value={data.ownPhone ?? ''}
              onChange={(e) => void update({ ...data, ownPhone: e.target.value || undefined })}
              placeholder="03XX-XXXXXXX"
            />
          </Field>
        </div>
      </Card>

      {/* My Medals */}
      <Card>
        <SectionHeader title={`My Medals (${data.medals.length})`} />
        {data.medals.length === 0 ? (
          <p className="mt-1 px-0.5 text-xs leading-relaxed text-gray-400">Finish a savings goal and you will earn a medal here.</p>
        ) : (
          <div className="mt-3.5 space-y-2">
            {[...data.medals].sort((a, b) => (a.date < b.date ? 1 : -1)).map((m) => (
              <div key={m.id} className="flex items-center gap-3 rounded-2xl bg-[#f8faf9] px-3.5 py-2.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#d97706]/15 text-[#d97706]">
                  <Icon name="trophy" size={20} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-[#222222]">{m.goalName}</div>
                  <div className="text-xs text-gray-400">{m.date}</div>
                </div>
                <span className="shrink-0 text-sm font-extrabold text-[#222222]">{formatPKR(m.amount)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Family members (same-device profiles) */}
      <Card>
        <SectionHeader title="Family Money" />
        <p className="mt-1 px-0.5 text-xs leading-relaxed text-gray-400">
          Family members share this phone's money record — each person's spending shows separately. No separate accounts, everything stays on this device.
        </p>
        {!unlocked ? (
          <p className="mt-3 flex items-center gap-2 rounded-2xl bg-[#f5f8f6] px-3.5 py-2.5 text-sm font-semibold text-gray-500">
            <Icon name="lock" size={16} /> Family Budget is a Paid Plan feature. Your members and their entries are safe.
          </p>
        ) : null}
        <div className={`mt-3.5 space-y-2 ${unlocked ? '' : 'pointer-events-none opacity-50'}`}>
          {data.familyMembers.map((m, i) => (
            <div key={m.id} className="flex items-center gap-3 rounded-2xl bg-[#f8faf9] px-3 py-2.5">
              <Avatar name={m.name} size={38} />
              <span className="flex-1 truncate font-semibold text-[#222222]">
                {m.name}
                {i === 0 ? <span className="ml-1.5 text-[11px] font-bold text-gray-400">(main)</span> : null}
              </span>
              <SmallButton onClick={() => { setMemberName(m.name); setMemberColor(m.color); setMemberModal({ existing: m }) }}>Edit</SmallButton>
              {data.familyMembers.length > 1 ? (
                <SmallButton tone="danger" onClick={() => void removeMember(m)}>Remove</SmallButton>
              ) : null}
            </div>
          ))}
        </div>
        <div className="mt-3.5">
          <GhostButton onClick={() => { setMemberName(''); setMemberColor(PALETTE[data.familyMembers.length % PALETTE.length]); setMemberModal({}) }}>Add Family Member</GhostButton>
        </div>
      </Card>

      <Card>
        <SectionHeader title="Your Details" />
        <div className="mt-4 space-y-3.5">
          <Field label="Your name">
            <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ahmed" autoComplete="name" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Monthly income (Rs)">
              <input className={inputCls} value={salary} onChange={(e) => setSalary(e.target.value)} inputMode="decimal" placeholder="e.g. 80000" />
            </Field>
            <Field label="Salary day of month">
              <select className={inputCls} value={cycleDay} onChange={(e) => setCycleDay(e.target.value)}>
                {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </Field>
          </div>
          <PrimaryButton onClick={() => void saveProfile()}>Save</PrimaryButton>
        </div>
      </Card>

      {vaultMode === 'device' ? (
        <Card>
          <SectionHeader title="Set PIN" />
          <p className="mt-2 text-sm leading-relaxed text-gray-600">
            The app currently opens without a PIN. Set a PIN to lock your data — you will be asked for it every time the app opens. Your data stays encrypted on this device either way.
          </p>
          <div className="mt-4 space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Create PIN (4-6 digits)">
                <input className={inputCls} type="password" inputMode="numeric" value={newPin} onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="••••" />
              </Field>
              <Field label="Confirm PIN">
                <input className={inputCls} type="password" inputMode="numeric" value={newPin2} onChange={(e) => setNewPin2(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="••••" />
              </Field>
            </div>
            <PrimaryButton onClick={() => void doSetPin()}>Set PIN</PrimaryButton>
          </div>
        </Card>
      ) : (
        <Card>
          <SectionHeader title="Change PIN" />
          <div className="mt-4 space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <Field label="New PIN (4-6 digits)">
                <input className={inputCls} type="password" inputMode="numeric" value={newPin} onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="••••" />
              </Field>
              <Field label="Confirm new PIN">
                <input className={inputCls} type="password" inputMode="numeric" value={newPin2} onChange={(e) => setNewPin2(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="••••" />
              </Field>
            </div>
            <GhostButton onClick={() => void doChangePin()}>Change PIN</GhostButton>
            <GhostButton danger onClick={() => { setRemovePinValue(''); setRemovePinModal(true) }}>Remove PIN</GhostButton>
          </div>
        </Card>
      )}

      <Card>
        <div className="flex items-center gap-3.5">
          <IconTile icon="fingerprint" color="#007D51" pastel size={46} iconSize={21} />
          <SectionHeader title="Fingerprint / Face Unlock" />
        </div>
        {vaultMode === 'device' ? (
          <p className="mt-2 text-sm leading-relaxed text-gray-600">
            Fingerprint unlock works with a PIN — it unlocks the app instead of typing the PIN. Set a PIN above first, then you can turn fingerprint unlock on here.
          </p>
        ) : bioSupported === null ? (
          <p className="mt-2 text-sm text-gray-600">Checking this device…</p>
        ) : !bioSupported ? (
          <p className="mt-2 text-sm leading-relaxed text-gray-600">Fingerprint unlock is not supported on this device or browser. Your PIN lock still protects your data.</p>
        ) : bioConfig ? (
          <div className="mt-2 space-y-3.5">
            <p className="text-sm leading-relaxed text-gray-600">
              Fingerprint unlock is <span className="font-bold text-[#007D51]">on</span> for this device. It is a convenience lock — anyone whose fingerprint or face is registered on this device can open the app. Your PIN remains the main protection and always works as a backup.
            </p>
            <GhostButton danger onClick={() => { setBioPin(''); setBioModal('disable') }}>Turn Off Fingerprint Unlock</GhostButton>
          </div>
        ) : (
          <div className="mt-2 space-y-3.5">
            <p className="text-sm leading-relaxed text-gray-600">
              Unlock with your fingerprint or face instead of typing the PIN. It is a convenience lock for this device — anyone whose fingerprint or face is registered on this device can open the app. Your PIN remains the main protection and always works as a backup.
            </p>
            <PrimaryButton onClick={() => { setBioPin(''); setBioModal('enable') }}>Turn On Fingerprint Unlock</PrimaryButton>
          </div>
        )}
      </Card>

      <Card>
        <SectionHeader title="Categories" />
        <div className="mt-4 space-y-2">
          {data.categories.map((c) => (
            <div key={c.id} className="flex items-center gap-3 rounded-2xl bg-[#f8faf9] px-3 py-2.5">
              <IconTile icon={categoryIcon(c.id, c.name)} color={c.color} pastel size={36} iconSize={17} />
              <span className="min-w-0 flex-1 truncate font-semibold text-[#222222]">
                {c.name}
                {c.urduName ? <span dir="rtl" className="ml-2 text-xs font-semibold text-gray-400">{c.urduName}</span> : null}
              </span>
              <SmallButton onClick={() => { setRenameId(c.id); setRenameValue(c.name); setRenameColor(c.color); setRenameUrdu(c.urduName ?? '') }}>Edit</SmallButton>
              {c.custom ? (
                <SmallButton tone="danger" onClick={() => void deleteCategory(c.id)}>Delete</SmallButton>
              ) : null}
            </div>
          ))}
        </div>
        <div className="mt-3.5 flex gap-2">
          <input className={inputCls} value={newCategory} onChange={(e) => setNewCategory(e.target.value)} placeholder="New category name" />
          <button type="button" onClick={() => void addCategory()} className="shrink-0 rounded-full bg-[#007D51] px-5 font-extrabold text-white shadow-[0_6px_16px_rgba(0,125,81,0.35)] transition active:scale-95">Add</button>
        </div>
      </Card>

      <Card>
        <div className="flex items-center gap-3.5">
          <IconTile icon="shield" color="#130B59" pastel size={46} iconSize={21} />
          <SectionHeader title="Backup" />
        </div>
        <p className="mt-2 text-sm leading-relaxed text-gray-600">
          {vaultMode === 'device'
            ? 'Your backup file is locked with a backup PIN you choose. Only that PIN can open it.'
            : 'Your backup file is locked with your PIN. Only your PIN can open it.'}
        </p>
        <p className="mt-2 text-sm text-gray-700">Last backup: <span className="font-bold text-[#222222]">{lastBackupLabel}</span></p>
        {backupStale ? (
          <div className="mt-2.5 flex items-start gap-2.5 rounded-2xl bg-amber-50 px-3.5 py-2.5 text-sm font-semibold text-amber-800">
            <Icon name="alert" size={17} className="mt-0.5 shrink-0" />
            No backup in the last 30 days. Back up now so your data stays safe if this device is lost or damaged.
          </div>
        ) : null}
        <div className="mt-3.5 divide-y divide-[#f0f4f1] rounded-2xl border border-[#e6ece9]">
          <button type="button" onClick={() => setShowExportChoices(!showExportChoices)} className="flex min-h-[58px] w-full items-center gap-3 px-3 py-2.5 text-left transition active:opacity-70">
            <IconTile icon="download" color="#007D51" size={40} iconSize={19} />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold leading-snug text-[#222222]">Export Backup</span>
              <span className="mt-0.5 block text-[13px] leading-snug text-gray-500">Save file, Google Drive or WhatsApp</span>
            </span>
            <Icon name="chevronRight" size={18} className={`shrink-0 text-gray-300 transition-transform ${showExportChoices ? 'rotate-90' : ''}`} strokeWidth={2.2} />
          </button>
          {showExportChoices ? (
            <div className="space-y-2.5 bg-[#f9fbfa] px-3 py-3">
              <GhostButton onClick={() => void doExport()}>Save File</GhostButton>
              <GhostButton onClick={() => void startDriveBackup()}>
                {driveBusy ? 'Please wait…' : 'Google Drive'}
              </GhostButton>
              <Field label="WhatsApp number (for backup)">
                <input
                  className={inputCls}
                  inputMode="tel"
                  value={data.backupWhatsAppNumber ?? ''}
                  onChange={(e) => void update({ ...data, backupWhatsAppNumber: e.target.value || undefined })}
                  placeholder="0300 1234567"
                />
              </Field>
              <PrimaryButton onClick={() => void sendBackupOnWhatsApp()} disabled={driveBusy}>
                {driveBusy ? 'Please wait…' : 'Send Backup on WhatsApp'}
              </PrimaryButton>
              <p className="text-[13px] leading-relaxed text-gray-500">The backup file opens in the share list — pick WhatsApp and send. If sharing is not available, the file downloads and WhatsApp opens so you can attach it.</p>
            </div>
          ) : null}
          <button type="button" onClick={() => fileRef.current?.click()} className="flex min-h-[58px] w-full items-center gap-3 px-3 py-2.5 text-left transition active:opacity-70">
            <IconTile icon="upload" color="#130B59" size={40} iconSize={19} />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold leading-snug text-[#222222]">Import Backup</span>
              <span className="mt-0.5 block text-[13px] leading-snug text-gray-500">Restore from a backup file</span>
            </span>
            <Icon name="chevronRight" size={18} className="shrink-0 text-gray-300" strokeWidth={2.2} />
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onImportFile(e.target.files?.[0])} />
        </div>

        <div className="mt-5 border-t border-[#e6ece9] pt-4">
          <div className="font-extrabold text-[#222222]">Google Drive Backup</div>
          {!unlocked ? (
            <p className="mt-2 flex items-center gap-2 rounded-2xl bg-[#f5f8f6] px-3.5 py-2.5 text-sm font-semibold text-gray-500">
              <Icon name="lock" size={16} /> Google Drive backup is a Paid Plan feature. File backup above stays free.
            </p>
          ) : !driveConfigured() ? (
            <p className="mt-2 text-sm leading-relaxed text-gray-600">
              Google Drive backup is not set up yet. File backup above works as normal.
            </p>
          ) : (
            <div className="mt-2.5 space-y-2.5">
              <p className="text-sm leading-relaxed text-gray-600">
                Your encrypted backup file goes to a folder named "Asaan Hisab Backups" in your own Google Drive. Only your PIN can open it.
              </p>
              <div className="flex min-h-[58px] items-center gap-3 rounded-2xl border border-[#e6ece9] px-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold leading-snug text-[#222222]">Auto Backup</span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-gray-500">Backup by itself when you open the app</span>
                </span>
                <button
                  type="button"
                  onClick={() => void toggleAutoBackup()}
                  aria-label="Auto Backup"
                  className={`h-8 w-14 shrink-0 rounded-full p-1 transition ${data.autoBackup !== false ? 'bg-[#007D51]' : 'bg-gray-200'}`}
                >
                  <span className={`block h-6 w-6 rounded-full bg-white shadow transition-transform ${data.autoBackup !== false ? 'translate-x-6' : ''}`} />
                </button>
              </div>
              {data.lastAutoBackupAt ? (
                <p className="text-sm text-gray-700">Last auto backup: <span className="font-bold text-[#222222]">{new Date(data.lastAutoBackupAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span></p>
              ) : null}
              {data.driveNeedsTap ? (
                <p className="rounded-2xl bg-amber-50 px-3.5 py-2.5 text-sm font-semibold text-amber-800">Drive backup needs one tap. Tap Back Up to Google Drive once — after that, auto backup will work by itself.</p>
              ) : null}
              {vaultMode === 'device' && data.autoBackup !== false && !data.driveBackupPin ? (
                <p className="text-[13px] leading-relaxed text-gray-500">Auto Backup needs a Backup PIN saved once. Turn Auto Backup off and on again to set it.</p>
              ) : null}
              {lastDriveBackup ? (
                <p className="text-sm text-gray-700">Last Drive backup: <span className="font-bold text-[#222222]">{new Date(lastDriveBackup).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span></p>
              ) : null}
              <PrimaryButton onClick={() => void startDriveBackup()} disabled={driveBusy}>
                {driveBusy ? 'Please wait…' : 'Back Up to Google Drive'}
              </PrimaryButton>
              <GhostButton onClick={() => void startDriveRestore()}>Restore from Google Drive</GhostButton>
            </div>
          )}
        </div>
      </Card>

      <Card>
        <SectionHeader title="About" />
        <p className="mt-2 text-sm leading-relaxed text-gray-600">
          Asaan Hisab by <span className="font-semibold">AsanAI POS</span> — fully AI-integrated advanced software. We build every type of software.
        </p>
        <a href="https://asanaipos.com" target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 font-bold text-[#007D51]">
          asanaipos.com <Icon name="chevronRight" size={14} strokeWidth={2.4} />
        </a>
        {vaultMode === 'pin' ? (
          <div className="mt-3.5"><GhostButton onClick={lock}>Lock App</GhostButton></div>
        ) : null}
      </Card>

      {showPayHelp ? (
        <Modal title="How to Pay" onClose={() => setShowPayHelp(false)}>
          <div className="space-y-3 text-sm leading-relaxed text-gray-700">
            <p>The Paid Plan is <span className="font-bold">Rs {PLAN_PRICE_RS.toLocaleString('en-PK')} per month</span>. To activate:</p>
            <ol className="list-decimal space-y-1.5 pl-5">
              <li>Pay Rs {PLAN_PRICE_RS.toLocaleString('en-PK')} by JazzCash, Easypaisa or bank transfer.</li>
              <li>Send the payment screenshot to AsanAI on WhatsApp.</li>
              <li>You will get an activation code. Enter it in Settings → Your Plan.</li>
            </ol>
            {ACTIVATION_WHATSAPP ? (
              <a
                href={`https://wa.me/${ACTIVATION_WHATSAPP}?text=${encodeURIComponent('Assalam-o-Alaikum, I want to activate the Asaan Hisab Paid Plan (Rs 2,000/month).')}`}
                target="_blank"
                rel="noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#25D366] px-5 py-3 font-extrabold text-white"
              >
                <Icon name="chat" size={18} strokeWidth={2.1} /> Message AsanAI on WhatsApp
              </a>
            ) : (
              <p className="rounded-2xl bg-[#f5f8f6] px-3.5 py-2.5 font-semibold text-gray-600">Contact AsanAI on WhatsApp to activate.</p>
            )}
            <GhostButton onClick={() => setShowPayHelp(false)}>Close</GhostButton>
          </div>
        </Modal>
      ) : null}

      {assistantOpen ? (
        <Modal title="Ask by Voice" onClose={() => setAssistantOpen(false)}>
          {!unlocked ? (
            <div className="space-y-3 text-center">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#130B59]/10 text-[#130B59]">
                <Icon name="lock" size={26} />
              </span>
              <p className="text-sm font-semibold text-gray-600">Ask by Voice is a Paid Plan feature. Activate in Settings → Your Plan.</p>
              <GhostButton onClick={() => setAssistantOpen(false)}>Close</GhostButton>
            </div>
          ) : (
            <div className="space-y-3.5">
              {speechRecognitionAvailable() ? (
                <button
                  type="button"
                  onClick={() => void listenAssistant()}
                  disabled={assistantListening}
                  className={`flex w-full items-center justify-center gap-2 rounded-full px-5 py-3.5 font-extrabold text-white transition active:scale-[0.99] disabled:opacity-70 ${assistantListening ? 'bg-[#e11d48]' : 'bg-[#130B59]'}`}
                >
                  <Icon name="mic" size={19} strokeWidth={2.1} />
                  {assistantListening ? 'Listening… speak now' : 'Tap and Ask'}
                </button>
              ) : (
                <p className="rounded-2xl bg-[#f5f8f6] px-3.5 py-2.5 text-sm font-semibold text-gray-500">Voice is not supported on this browser — type your question below.</p>
              )}
              <div className="flex gap-2">
                <input className={inputCls} value={assistantText} onChange={(e) => setAssistantText(e.target.value)} placeholder="e.g. mera balance kitna hai" />
                <button type="button" onClick={() => void askAssistant(assistantText)} className="shrink-0 rounded-full bg-[#007D51] px-5 font-extrabold text-white transition active:scale-95">Ask</button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ASSISTANT_EXAMPLES.map((ex) => (
                  <button key={ex} type="button" onClick={() => { setAssistantText(ex); void askAssistant(ex) }} className="flex min-h-[40px] items-center rounded-full bg-[#eef3f0] px-3 py-1.5 text-xs font-bold text-[#130B59] transition active:scale-95">
                    {ex}
                  </button>
                ))}
              </div>
              {assistantError ? <div className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">{assistantError}</div> : null}
              {assistantAnswer ? (
                <div className="rounded-2xl bg-[#e2f4ec] px-4 py-3.5">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-[#007D51]">Answer</div>
                  <p className="mt-1 text-[15px] font-bold leading-relaxed text-[#14532d]">{assistantAnswer}</p>
                  <button type="button" onClick={() => speakUrdu(assistantSpoken || assistantAnswer)} className="mt-2 text-sm font-extrabold text-[#007D51]">Hear again (Urdu voice)</button>
                  <p className="mt-1 text-[11px] text-gray-400">Voice answers are in Urdu. Voice quality depends on your phone's Urdu voice.</p>
                </div>
              ) : null}
              <GhostButton onClick={() => setAssistantOpen(false)}>Close</GhostButton>
            </div>
          )}
        </Modal>
      ) : null}

      {memberModal ? (
        <Modal title={memberModal.existing ? 'Edit Family Member' : 'Add Family Member'} onClose={() => setMemberModal(null)}>
          <div className="space-y-3.5">
            <Field label="Name">
              <input className={inputCls} value={memberName} onChange={(e) => setMemberName(e.target.value)} placeholder="e.g. Amma" autoFocus />
            </Field>
            <div>
              <div className="mb-2.5 text-sm font-bold text-[#222222]">Colour</div>
              <div className="flex flex-wrap gap-2.5">
                {PALETTE.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Colour ${c}`}
                    onClick={() => setMemberColor(c)}
                    className={`h-10 w-10 rounded-full transition ${memberColor === c ? 'scale-110 ring-2 ring-[#130B59] ring-offset-2' : ''}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
            <PrimaryButton onClick={() => void saveMember()}>{memberModal.existing ? 'Save Changes' : 'Add Member'}</PrimaryButton>
            <GhostButton onClick={() => setMemberModal(null)}>Cancel</GhostButton>
          </div>
        </Modal>
      ) : null}

      {bioModal ? (
        <Modal title={bioModal === 'enable' ? 'Turn On Fingerprint Unlock' : 'Turn Off Fingerprint Unlock'} onClose={() => setBioModal(null)}>
          <div className="space-y-3.5">
            <p className="text-sm text-gray-700">
              {bioModal === 'enable'
                ? 'Enter your PIN to confirm, then follow the fingerprint prompt on this device.'
                : 'Enter your PIN to confirm turning fingerprint unlock off.'}
            </p>
            <Field label="Your PIN">
              <input className={inputCls} type="password" inputMode="numeric" value={bioPin} onChange={(e) => setBioPin(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="••••" />
            </Field>
            <PrimaryButton onClick={() => void (bioModal === 'enable' ? confirmEnableBiometric() : confirmDisableBiometric())} disabled={bioBusy || bioPin.length < 4}>
              {bioBusy ? 'Please wait…' : bioModal === 'enable' ? 'Verify PIN & Set Up' : 'Verify PIN & Turn Off'}
            </PrimaryButton>
            <GhostButton onClick={() => setBioModal(null)}>Cancel</GhostButton>
          </div>
        </Modal>
      ) : null}

      {removePinModal ? (
        <Modal title="Remove PIN" onClose={() => setRemovePinModal(false)}>
          <div className="space-y-3.5">
            <p className="text-sm text-gray-700">Enter your current PIN to remove it. The app will then open directly without a PIN, and fingerprint unlock will be turned off. Your data stays encrypted on this device.</p>
            <Field label="Current PIN">
              <input className={inputCls} type="password" inputMode="numeric" value={removePinValue} onChange={(e) => setRemovePinValue(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="••••" />
            </Field>
            <PrimaryButton onClick={() => void confirmRemovePin()} disabled={removePinValue.length < 4}>Verify & Remove PIN</PrimaryButton>
            <GhostButton onClick={() => setRemovePinModal(false)}>Cancel</GhostButton>
          </div>
        </Modal>
      ) : null}

      {exportPinModal ? (
        <Modal title="Protect Backup With a PIN" onClose={() => setExportPinModal(false)}>
          <div className="space-y-3.5">
            <p className="text-sm text-gray-700">Choose a backup PIN for this file. You will need it to import the backup later — keep it safe, it cannot be recovered.</p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Backup PIN (4-6 digits)">
                <input className={inputCls} type="password" inputMode="numeric" value={exportPin} onChange={(e) => setExportPin(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="••••" />
              </Field>
              <Field label="Confirm backup PIN">
                <input className={inputCls} type="password" inputMode="numeric" value={exportPin2} onChange={(e) => setExportPin2(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="••••" />
              </Field>
            </div>
            <PrimaryButton onClick={() => void confirmExportWithPin()}>Encrypt & Download Backup</PrimaryButton>
            <GhostButton onClick={() => setExportPinModal(false)}>Cancel</GhostButton>
          </div>
        </Modal>
      ) : null}

      {drivePinModal ? (
        <Modal title="Protect Backup With a PIN" onClose={() => setDrivePinModal(false)}>
          <div className="space-y-3.5">
            <p className="text-sm text-gray-700">
              {drivePinPurpose === 'auto'
                ? 'Choose a backup PIN once. It stays saved on this phone so auto backup can lock your file by itself. You will need this PIN to restore — keep it safe, it cannot be recovered.'
                : 'Choose a backup PIN for this file. You will need it to restore the backup later — keep it safe, it cannot be recovered.'}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Backup PIN (4-6 digits)">
                <input className={inputCls} type="password" inputMode="numeric" value={drivePin} onChange={(e) => setDrivePin(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="••••" />
              </Field>
              <Field label="Confirm backup PIN">
                <input className={inputCls} type="password" inputMode="numeric" value={drivePin2} onChange={(e) => setDrivePin2(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="••••" />
              </Field>
            </div>
            <PrimaryButton onClick={() => void confirmDriveBackupWithPin()} disabled={driveBusy}>
              {driveBusy ? 'Please wait…' : drivePinPurpose === 'auto' ? 'Save PIN & Turn On Auto Backup' : drivePinPurpose === 'whatsapp' ? 'Make Backup File' : 'Encrypt & Back Up to Drive'}
            </PrimaryButton>
            <GhostButton onClick={() => setDrivePinModal(false)}>Cancel</GhostButton>
          </div>
        </Modal>
      ) : null}

      {driveFiles ? (
        <Modal title="Restore from Google Drive" onClose={() => setDriveFiles(null)}>
          <div className="space-y-2.5">
            <p className="text-sm text-gray-700">Pick a backup. Restoring replaces all current data on this device.</p>
            {driveFiles.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => void pickDriveFile(f)}
                disabled={driveBusy}
                className="flex w-full items-center gap-3 rounded-2xl bg-[#f8faf9] px-3.5 py-3 text-left transition active:scale-[0.99] disabled:opacity-50"
              >
                <IconTile icon="download" color="#007D51" pastel size={38} iconSize={18} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-[#222222]">{f.name}</span>
                  {f.createdTime ? <span className="block text-xs text-gray-400">{new Date(f.createdTime).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</span> : null}
                </span>
              </button>
            ))}
            <GhostButton onClick={() => setDriveFiles(null)}>Cancel</GhostButton>
          </div>
        </Modal>
      ) : null}

      {renameId ? (
        <Modal title="Edit Category" onClose={() => setRenameId(null)}>
          <div className="space-y-3.5">
            <Field label="Category name">
              <input className={inputCls} value={renameValue} onChange={(e) => setRenameValue(e.target.value)} />
            </Field>
            <Field label="Urdu name (small label)">
              <input className={inputCls} dir="rtl" value={renameUrdu} onChange={(e) => setRenameUrdu(e.target.value)} placeholder="اردو نام" />
            </Field>
            <Field label="Colour">
              <div className="flex flex-wrap gap-2">
                {PALETTE.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setRenameColor(c)}
                    aria-label={`Colour ${c}`}
                    className={`h-10 w-10 rounded-full transition active:scale-95 ${renameColor === c ? 'ring-2 ring-[#130B59] ring-offset-2' : ''}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </Field>
            <PrimaryButton onClick={() => void renameCategory()}>Save</PrimaryButton>
          </div>
        </Modal>
      ) : null}

      {importRecord ? (
        <Modal title="Import Backup" onClose={() => setImportRecord(null)}>
          <div className="space-y-3.5">
            <p className="text-sm text-gray-700">Enter the PIN of this backup file. Importing will replace all current data on this device.</p>
            <Field label="Backup PIN">
              <input className={inputCls} type="password" inputMode="numeric" value={importPin} onChange={(e) => setImportPin(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="••••" />
            </Field>
            <PrimaryButton onClick={() => void confirmImport()}>Verify & Import</PrimaryButton>
            <GhostButton onClick={() => setImportRecord(null)}>Cancel</GhostButton>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
