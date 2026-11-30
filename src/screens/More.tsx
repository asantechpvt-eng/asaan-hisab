import { useEffect, useRef, useState } from 'react'
import type { BiometricConfig, FeatureView, VaultRecord } from '../lib/types'
import { useStore } from '../lib/store'
import { decryptData, isValidPin } from '../lib/crypto'
import { saveVault } from '../lib/db'
import { disableBiometric, enableBiometric, getBiometricConfig, isBiometricSupported } from '../lib/biometric'
import { paisaToInput, parseRupees } from '../lib/format'
import { uid } from '../lib/defaults'
import { Card, Field, GhostButton, Modal, PrimaryButton, inputCls } from '../components/ui'

const PALETTE = ['#007D51', '#130B59', '#e11d48', '#d97706', '#2563eb', '#7c3aed', '#0891b2', '#db2777', '#059669', '#6b7280']

const FEATURE_MENU: { view: FeatureView; title: string; sub: string; icon: string }[] = [
  { view: 'khata', title: 'Khata / Udhaar', sub: 'Track money given and received per person', icon: 'K' },
  { view: 'bills', title: 'Bills & Reminders', sub: 'Monthly bills, due dates and payment history', icon: 'B' },
  { view: 'goals', title: 'Savings Goals', sub: 'Save towards a target, step by step', icon: 'G' },
  { view: 'reports', title: 'Reports', sub: 'Category charts, trends and month comparison', icon: 'R' },
  { view: 'insights', title: 'Smart Insights', sub: 'Forecasts and tips from your own data', icon: 'S' },
]

const BACKUP_STALE_MS = 30 * 24 * 60 * 60 * 1000

export function MoreScreen({ onNavigate }: { onNavigate: (view: FeatureView) => void }) {
  const { data, update, changePin, verifyPin, exportBackup, lock } = useStore()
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
    if (!name.trim()) return fail('Please enter your name.')
    const salaryPaisa = parseRupees(salary)
    if (Number.isNaN(salaryPaisa) || salaryPaisa <= 0) return fail('Please enter a valid salary amount.')
    const day = Number(cycleDay)
    if (!Number.isInteger(day) || day < 1 || day > 28) return fail('Cycle start day must be between 1 and 28.')
    await update({ ...data, profileName: name.trim(), salary: salaryPaisa, cycleDay: day })
    flash('Profile saved.')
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

  async function doExport() {
    try {
      const record = await exportBackup()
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
      flash('Encrypted backup downloaded. Keep it safe — it can only be opened with your PIN.')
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
      <h1 className="text-xl font-extrabold text-[#130B59]">More</h1>
      {message ? <div className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">{message}</div> : null}
      {error ? <div className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</div> : null}

      <Card className="!p-2">
        <div className="divide-y divide-gray-50">
          {FEATURE_MENU.map((item) => (
            <button key={item.view} type="button" onClick={() => onNavigate(item.view)} className="flex w-full items-center gap-3 px-2 py-3 text-left">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#007D51] text-sm font-extrabold text-white">{item.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-[#222222]">{item.title}</span>
                <span className="block truncate text-xs text-gray-500">{item.sub}</span>
              </span>
              <span className="text-lg text-gray-300">›</span>
            </button>
          ))}
        </div>
      </Card>

      <Card>
        <h2 className="font-bold text-[#222222]">Profile & Salary Cycle</h2>
        <div className="mt-3 space-y-3">
          <Field label="Your name">
            <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Monthly salary (Rs)">
              <input className={inputCls} value={salary} onChange={(e) => setSalary(e.target.value)} inputMode="decimal" />
            </Field>
            <Field label="Cycle starts on day">
              <select className={inputCls} value={cycleDay} onChange={(e) => setCycleDay(e.target.value)}>
                {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </Field>
          </div>
          <PrimaryButton onClick={() => void saveProfile()}>Save Profile</PrimaryButton>
        </div>
      </Card>

      <Card>
        <h2 className="font-bold text-[#222222]">Change PIN</h2>
        <div className="mt-3 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="New PIN (4-6 digits)">
              <input className={inputCls} type="password" inputMode="numeric" value={newPin} onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="••••" />
            </Field>
            <Field label="Confirm new PIN">
              <input className={inputCls} type="password" inputMode="numeric" value={newPin2} onChange={(e) => setNewPin2(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="••••" />
            </Field>
          </div>
          <GhostButton onClick={() => void doChangePin()}>Change PIN</GhostButton>
        </div>
      </Card>

      <Card>
        <h2 className="font-bold text-[#222222]">Fingerprint / Face Unlock</h2>
        {bioSupported === null ? (
          <p className="mt-1 text-sm text-gray-600">Checking this device…</p>
        ) : !bioSupported ? (
          <p className="mt-1 text-sm text-gray-600">Fingerprint unlock is not supported on this device or browser. Your PIN lock still protects your data.</p>
        ) : bioConfig ? (
          <div className="mt-2 space-y-3">
            <p className="text-sm text-gray-600">
              Fingerprint unlock is <span className="font-bold text-[#007D51]">on</span> for this device. It is a convenience lock — anyone whose fingerprint or face is registered on this device can open the app. Your PIN remains the main protection and always works as a backup.
            </p>
            <GhostButton danger onClick={() => { setBioPin(''); setBioModal('disable') }}>Turn Off Fingerprint Unlock</GhostButton>
          </div>
        ) : (
          <div className="mt-2 space-y-3">
            <p className="text-sm text-gray-600">
              Unlock with your fingerprint or face instead of typing the PIN. It is a convenience lock for this device — anyone whose fingerprint or face is registered on this device can open the app. Your PIN remains the main protection and always works as a backup.
            </p>
            <PrimaryButton onClick={() => { setBioPin(''); setBioModal('enable') }}>Turn On Fingerprint Unlock</PrimaryButton>
          </div>
        )}
      </Card>

      <Card>
        <h2 className="font-bold text-[#222222]">Categories</h2>
        <div className="mt-3 space-y-2">
          {data.categories.map((c) => (
            <div key={c.id} className="flex items-center gap-2 rounded-xl bg-gray-50 px-3 py-2">
              <span className="inline-block h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: c.color }} />
              <span className="flex-1 truncate font-medium text-[#222222]">{c.name}</span>
              <button type="button" onClick={() => { setRenameId(c.id); setRenameValue(c.name) }} className="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-[#130B59] border border-gray-200">Rename</button>
              {c.custom ? (
                <button type="button" onClick={() => void deleteCategory(c.id)} className="rounded-lg bg-red-50 px-2.5 py-1 text-xs font-bold text-red-700 border border-red-100">Delete</button>
              ) : null}
            </div>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <input className={inputCls} value={newCategory} onChange={(e) => setNewCategory(e.target.value)} placeholder="New category name" />
          <button type="button" onClick={() => void addCategory()} className="shrink-0 rounded-xl bg-[#007D51] px-4 font-bold text-white">Add</button>
        </div>
      </Card>

      <Card>
        <h2 className="font-bold text-[#222222]">Backup</h2>
        <p className="mt-1 text-sm text-gray-600">Your backup file is encrypted with your PIN. Cloud backup will be added in a later update.</p>
        <p className="mt-2 text-sm text-gray-700">Last backup: <span className="font-bold text-[#222222]">{lastBackupLabel}</span></p>
        {backupStale ? (
          <div className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800">
            No backup in the last 30 days. Back up now so your data stays safe if this device is lost or damaged.
          </div>
        ) : null}
        <div className="mt-3 space-y-2">
          <PrimaryButton onClick={() => void doExport()}>Back Up Now</PrimaryButton>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onImportFile(e.target.files?.[0])} />
          <GhostButton onClick={() => fileRef.current?.click()}>Import Backup</GhostButton>
        </div>
      </Card>

      <Card>
        <h2 className="font-bold text-[#222222]">About</h2>
        <p className="mt-1 text-sm text-gray-600">
          Asaan Hisab by <span className="font-semibold">AsanAI POS</span> — fully AI-integrated advanced software. We build every type of software.
        </p>
        <a href="https://asanaipos.com" target="_blank" rel="noreferrer" className="mt-2 inline-block font-semibold text-[#007D51]">asanaipos.com</a>
        <div className="mt-3"><GhostButton onClick={lock}>Lock App Now</GhostButton></div>
      </Card>

      {bioModal ? (
        <Modal title={bioModal === 'enable' ? 'Turn On Fingerprint Unlock' : 'Turn Off Fingerprint Unlock'} onClose={() => setBioModal(null)}>
          <div className="space-y-3">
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

      {renameId ? (
        <Modal title="Rename Category" onClose={() => setRenameId(null)}>
          <div className="space-y-3">
            <Field label="Category name">
              <input className={inputCls} value={renameValue} onChange={(e) => setRenameValue(e.target.value)} />
            </Field>
            <PrimaryButton onClick={() => void renameCategory()}>Save Name</PrimaryButton>
          </div>
        </Modal>
      ) : null}

      {importRecord ? (
        <Modal title="Import Backup" onClose={() => setImportRecord(null)}>
          <div className="space-y-3">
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
