import { useEffect, useRef, useState } from 'react'
import type { BiometricConfig, FeatureView, VaultRecord } from '../lib/types'
import { useStore } from '../lib/store'
import { decryptData, encryptData, isValidPin } from '../lib/crypto'
import { saveVault } from '../lib/db'
import { disableBiometric, enableBiometric, getBiometricConfig, isBiometricSupported } from '../lib/biometric'
import { formatPKR, paisaToInput, parseRupees } from '../lib/format'
import { uid } from '../lib/defaults'
import { Avatar, Card, Field, GhostButton, HeroCard, HeroPill, IconTile, Modal, PrimaryButton, SectionHeader, SmallButton, inputCls } from '../components/ui'
import { categoryIcon, Icon, type IconName } from '../components/icons'

const PALETTE = ['#007D51', '#130B59', '#e11d48', '#d97706', '#2563eb', '#7c3aed', '#0891b2', '#db2777', '#059669', '#6b7280']

const FEATURE_MENU: { view: FeatureView; title: string; sub: string; icon: IconName; color: string }[] = [
  { view: 'khata', title: 'Khata / Udhaar', sub: 'Track money given and received per person', icon: 'book', color: '#130B59' },
  { view: 'bills', title: 'Bills & Reminders', sub: 'Monthly bills, due dates and payment history', icon: 'receipt', color: '#7c3aed' },
  { view: 'goals', title: 'Savings Goals', sub: 'Save towards a target, step by step', icon: 'target', color: '#d97706' },
  { view: 'reports', title: 'Reports', sub: 'Category charts, trends and month comparison', icon: 'chart', color: '#0891b2' },
  { view: 'insights', title: 'Smart Insights', sub: 'Forecasts and tips from your own data', icon: 'spark', color: '#db2777' },
]

const BACKUP_STALE_MS = 30 * 24 * 60 * 60 * 1000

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
  const fileRef = useRef<HTMLInputElement>(null)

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
    await update({ ...data, categories: data.categories.map((c) => (c.id === renameId ? { ...c, name: value } : c)) })
    setRenameId(null)
    flash('Category renamed.')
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
    const blob = new Blob([JSON.stringify({ app: 'asaan-hisab', version: 2, exportedAt: new Date().toISOString(), vault: record }, null, 2)], {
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
    <div className="space-y-5">
      <h1 className="text-[24px] font-extrabold tracking-tight text-[#222222]">More</h1>
      {message ? <div className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{message}</div> : null}
      {error ? <div className="rounded-2xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{error}</div> : null}

      {/* Profile header */}
      <HeroCard navy>
        <div className="flex items-center gap-3.5">
          <Avatar name={data.profileName} size={56} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-xl font-extrabold tracking-tight">{data.profileName || 'Welcome'}</div>
            <div className="text-sm text-white/70">Asaan Hisab member</div>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <HeroPill label="Monthly income" value={formatPKR(data.salary)} icon="cash" />
          <HeroPill label="Cycle starts" value={`Day ${data.cycleDay}`} icon="calendar" />
        </div>
      </HeroCard>

      {/* Features menu */}
      <Card className="!p-2">
        <div className="divide-y divide-[#f0f4f1]">
          {FEATURE_MENU.map((item) => (
            <button key={item.view} type="button" onClick={() => onNavigate(item.view)} className="flex w-full items-center gap-3.5 px-3 py-3.5 text-left transition active:opacity-70">
              <IconTile icon={item.icon} color={item.color} pastel size={46} iconSize={21} />
              <span className="min-w-0 flex-1">
                <span className="block font-extrabold text-[#222222]">{item.title}</span>
                <span className="block truncate text-xs text-gray-400">{item.sub}</span>
              </span>
              <Icon name="chevronRight" size={17} className="shrink-0 text-gray-300" strokeWidth={2.2} />
            </button>
          ))}
        </div>
      </Card>

      <Card>
        <SectionHeader title="Profile & Budget" />
        <div className="mt-4 space-y-3.5">
          <Field label="Your name">
            <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ahmed" autoComplete="name" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Monthly income (Rs)">
              <input className={inputCls} value={salary} onChange={(e) => setSalary(e.target.value)} inputMode="decimal" placeholder="e.g. 80000" />
            </Field>
            <Field label="Salary cycle starts on day">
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
              <span className="flex-1 truncate font-semibold text-[#222222]">{c.name}</span>
              <SmallButton onClick={() => { setRenameId(c.id); setRenameValue(c.name) }}>Rename</SmallButton>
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
            ? 'Your backup file will be encrypted with a backup PIN you choose when you back up. Cloud backup will be added in a later update.'
            : 'Your backup file is encrypted with your PIN. Cloud backup will be added in a later update.'}
        </p>
        <p className="mt-2 text-sm text-gray-700">Last backup: <span className="font-bold text-[#222222]">{lastBackupLabel}</span></p>
        {backupStale ? (
          <div className="mt-2.5 flex items-start gap-2.5 rounded-2xl bg-amber-50 px-3.5 py-2.5 text-sm font-semibold text-amber-800">
            <Icon name="alert" size={17} className="mt-0.5 shrink-0" />
            No backup in the last 30 days. Back up now so your data stays safe if this device is lost or damaged.
          </div>
        ) : null}
        <div className="mt-3.5 space-y-2.5">
          <PrimaryButton onClick={() => void doExport()}>Back Up Now</PrimaryButton>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onImportFile(e.target.files?.[0])} />
          <GhostButton onClick={() => fileRef.current?.click()}>Import Backup</GhostButton>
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
          <div className="mt-3.5"><GhostButton onClick={lock}>Lock App Now</GhostButton></div>
        ) : null}
      </Card>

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

      {renameId ? (
        <Modal title="Rename Category" onClose={() => setRenameId(null)}>
          <div className="space-y-3.5">
            <Field label="Category name">
              <input className={inputCls} value={renameValue} onChange={(e) => setRenameValue(e.target.value)} />
            </Field>
            <PrimaryButton onClick={() => void renameCategory()}>Save Name</PrimaryButton>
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
