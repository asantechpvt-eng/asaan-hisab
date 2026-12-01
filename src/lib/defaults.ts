import type { AppData, Category, FamilyMember, SalarySplitPart, Wallet } from './types'

export function uid(): string {
  return crypto.randomUUID()
}

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat-food', name: 'Food', urduName: 'کھانا', color: '#e11d48', custom: false },
  { id: 'cat-grocery', name: 'Grocery', urduName: 'کریانہ', color: '#007D51', custom: false },
  { id: 'cat-transport', name: 'Transport', urduName: 'سفر', color: '#2563eb', custom: false },
  { id: 'cat-fuel', name: 'Fuel', urduName: 'پٹرول', color: '#d97706', custom: false },
  { id: 'cat-utilities', name: 'Utilities', urduName: 'بجلی گیس پانی', color: '#7c3aed', custom: false },
  { id: 'cat-rent', name: 'Rent', urduName: 'کرایہ', color: '#130B59', custom: false },
  { id: 'cat-mobile', name: 'Mobile & Internet', urduName: 'موبائل انٹرنیٹ', color: '#0891b2', custom: false },
  { id: 'cat-health', name: 'Health', urduName: 'صحت', color: '#dc2626', custom: false },
  { id: 'cat-education', name: 'Education', urduName: 'تعلیم', color: '#4f46e5', custom: false },
  { id: 'cat-shopping', name: 'Shopping', urduName: 'خریداری', color: '#db2777', custom: false },
  { id: 'cat-family', name: 'Family', urduName: 'گھر خاندان', color: '#059669', custom: false },
  { id: 'cat-committee', name: 'Committee', urduName: 'کمیٹی', color: '#0e7490', custom: false },
  { id: 'cat-zakat', name: 'Zakat', urduName: 'زکوٰۃ', color: '#65a30d', custom: false },
  { id: 'cat-installment', name: 'Installment', urduName: 'قسط', color: '#b45309', custom: false },
  { id: 'cat-other', name: 'Other', urduName: 'دیگر', color: '#6b7280', custom: false },
]

/** Ids of the built-in categories added after Phase 1 (backfilled on migration). */
export const COMMITTEE_CATEGORY_ID = 'cat-committee'
export const ZAKAT_CATEGORY_ID = 'cat-zakat'
export const INSTALLMENT_CATEGORY_ID = 'cat-installment'

/** The main family member (the device owner). Older transactions without a memberId belong to them. */
export const MAIN_MEMBER_ID = 'member-main'

export function defaultFamilyMembers(profileName = ''): FamilyMember[] {
  return [{ id: MAIN_MEMBER_ID, name: profileName.trim() || 'Me', color: '#007D51', createdAt: 0 }]
}

/** Starter Salary Day split — fully editable by the user. */
export function defaultSalarySplit(): SalarySplitPart[] {
  return [
    { id: 'split-home', name: 'Home & Food', kind: 'percent', value: 40, categoryId: 'cat-grocery' },
    { id: 'split-bills', name: 'Bills', kind: 'percent', value: 20, categoryId: 'cat-utilities' },
    { id: 'split-savings', name: 'Savings', kind: 'percent', value: 20 },
    { id: 'split-personal', name: 'Personal', kind: 'percent', value: 20, categoryId: 'cat-shopping' },
  ]
}

export function defaultWallets(): Wallet[] {
  return [
    { id: 'wallet-cash', name: 'Cash', kind: 'cash', startingBalance: 0 },
    { id: 'wallet-bank', name: 'Bank', kind: 'bank', startingBalance: 0 },
    { id: 'wallet-easypaisa', name: 'Easypaisa', kind: 'easypaisa', startingBalance: 0 },
    { id: 'wallet-jazzcash', name: 'JazzCash', kind: 'jazzcash', startingBalance: 0 },
  ]
}

export function newAppData(input: {
  profileName: string
  salary: number
  cycleDay: number
  wallets: Wallet[]
}): AppData {
  return {
    version: 4,
    profileName: input.profileName,
    salary: input.salary,
    cycleDay: input.cycleDay,
    monthlyBudget: input.salary,
    wallets: input.wallets,
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    transactions: [],
    budgets: {},
    people: [],
    bills: [],
    goals: [],
    committees: [],
    familyMembers: defaultFamilyMembers(input.profileName),
    salarySplit: defaultSalarySplit(),
    qists: [],
    priceItems: [],
    promises: [],
    groups: [],
    comingExpenses: [],
    medals: [],
    recurringRules: [],
  }
}

/**
 * Upgrade decrypted data of any older shape to the current AppData (v4).
 * Older blobs simply gain the new empty collections (and the two newer
 * built-in categories) — no existing record is touched, so nothing is lost.
 */
const CATEGORY_PALETTE = ['#007D51', '#130B59', '#e11d48', '#d97706', '#2563eb', '#7c3aed', '#0891b2', '#db2777', '#059669', '#6b7280']

export function migrateData(raw: unknown): AppData {
  const d = (raw ?? {}) as Partial<AppData> & { version?: number }
  const categories: Category[] = (Array.isArray(d.categories) ? [...d.categories] : DEFAULT_CATEGORIES.map((c) => ({ ...c }))).map((c, i) => ({
    ...c,
    // Older data may miss a colour — give the built-in default, else a palette colour.
    color:
      typeof c.color === 'string' && c.color
        ? c.color
        : (DEFAULT_CATEGORIES.find((def) => def.id === c.id)?.color ?? CATEGORY_PALETTE[i % CATEGORY_PALETTE.length]),
    // Urdu names: fill built-in defaults when missing (lossless).
    urduName:
      typeof c.urduName === 'string' && c.urduName
        ? c.urduName
        : DEFAULT_CATEGORIES.find((def) => def.id === c.id)?.urduName,
  }))
  // Backfill built-in categories added in later versions (Committee, Zakat)
  // when an older blob does not have them yet. A user's own category with
  // the same name counts as present, so we never create a duplicate.
  for (const def of DEFAULT_CATEGORIES) {
    if (def.id !== COMMITTEE_CATEGORY_ID && def.id !== ZAKAT_CATEGORY_ID && def.id !== INSTALLMENT_CATEGORY_ID) continue
    const present = categories.some((c) => c.id === def.id || c.name.toLowerCase() === def.name.toLowerCase())
    if (!present) {
      const otherIdx = categories.findIndex((c) => c.id === 'cat-other')
      if (otherIdx >= 0) categories.splice(otherIdx, 0, { ...def })
      else categories.push({ ...def })
    }
  }
  return {
    version: 4,
    profileName: d.profileName ?? '',
    salary: d.salary ?? 0,
    cycleDay: d.cycleDay ?? 1,
    monthlyBudget: d.monthlyBudget ?? d.salary ?? 0,
    wallets: Array.isArray(d.wallets) ? d.wallets : defaultWallets(),
    categories,
    transactions: Array.isArray(d.transactions) ? d.transactions : [],
    budgets: d.budgets && typeof d.budgets === 'object' ? d.budgets : {},
    people: Array.isArray(d.people) ? d.people : [],
    bills: Array.isArray(d.bills) ? d.bills.map((b) => ({ ...b, payments: Array.isArray(b.payments) ? b.payments : [] })) : [],
    goals: Array.isArray(d.goals) ? d.goals : [],
    committees: Array.isArray(d.committees)
      ? d.committees.map((c) => ({
          ...c,
          members: Array.isArray(c.members) ? c.members : [],
          payments: Array.isArray(c.payments) ? c.payments : [],
          receipts: Array.isArray(c.receipts) ? c.receipts : [],
        }))
      : [],
    // Older data has no family members: everyone belongs to the main member.
    familyMembers:
      Array.isArray(d.familyMembers) && d.familyMembers.length > 0 ? d.familyMembers : defaultFamilyMembers(d.profileName ?? ''),
    salarySplit: Array.isArray(d.salarySplit) ? d.salarySplit : defaultSalarySplit(),
    salarySplitAppliedFor: typeof d.salarySplitAppliedFor === 'string' ? d.salarySplitAppliedFor : undefined,
    qists: Array.isArray(d.qists)
      ? d.qists.map((q) => ({ ...q, payments: Array.isArray(q.payments) ? q.payments : [] }))
      : [],
    priceItems: Array.isArray(d.priceItems)
      ? d.priceItems.map((p) => ({ ...p, entries: Array.isArray(p.entries) ? p.entries : [] }))
      : [],
    promises: Array.isArray(d.promises) ? d.promises : [],
    shopName: typeof d.shopName === 'string' ? d.shopName : undefined,
    runsShop: typeof d.runsShop === 'boolean' ? d.runsShop : undefined,
    newsCache: Array.isArray(d.newsCache) ? d.newsCache : undefined,
    newsSeenIds: Array.isArray(d.newsSeenIds) ? d.newsSeenIds.filter((x): x is string => typeof x === 'string') : undefined,
    monthEndSeenFor: typeof d.monthEndSeenFor === 'string' ? d.monthEndSeenFor : undefined,
    groups: Array.isArray(d.groups)
      ? d.groups.map((g) => ({
          ...g,
          members: Array.isArray(g.members) ? g.members : [],
          expenses: Array.isArray(g.expenses) ? g.expenses : [],
          settles: Array.isArray(g.settles) ? g.settles : [],
        }))
      : [],
    comingExpenses: Array.isArray(d.comingExpenses) ? d.comingExpenses : [],
    udhaarWarnSnooze: d.udhaarWarnSnooze && typeof d.udhaarWarnSnooze === 'object' ? d.udhaarWarnSnooze : undefined,
    dailyAlarm:
      d.dailyAlarm && typeof d.dailyAlarm === 'object'
        ? { enabled: d.dailyAlarm.enabled !== false, firedFor: typeof d.dailyAlarm.firedFor === 'string' ? d.dailyAlarm.firedFor : undefined }
        : undefined,
    chatProfile:
      d.chatProfile && typeof d.chatProfile === 'object' && typeof d.chatProfile.userId === 'string' && typeof d.chatProfile.token === 'string'
        ? {
            userId: d.chatProfile.userId,
            phone: typeof d.chatProfile.phone === 'string' ? d.chatProfile.phone : '',
            displayName: typeof d.chatProfile.displayName === 'string' ? d.chatProfile.displayName : '',
            token: d.chatProfile.token,
          }
        : undefined,
    savingsLadder:
      d.savingsLadder && typeof d.savingsLadder === 'object' && typeof d.savingsLadder.startMonth === 'string'
        ? {
            startAmount: typeof d.savingsLadder.startAmount === 'number' ? d.savingsLadder.startAmount : 0,
            stepAmount: typeof d.savingsLadder.stepAmount === 'number' ? d.savingsLadder.stepAmount : 0,
            startMonth: d.savingsLadder.startMonth,
          }
        : undefined,
    tipSeenFor: typeof d.tipSeenFor === 'string' ? d.tipSeenFor : undefined,
    savingsDay: typeof d.savingsDay === 'number' && d.savingsDay >= 0 && d.savingsDay <= 6 ? d.savingsDay : undefined,
    medals: Array.isArray(d.medals) ? d.medals : [],
    recurringRules: Array.isArray(d.recurringRules)
      ? d.recurringRules.map((r) => ({ ...r, generatedMonths: Array.isArray(r.generatedMonths) ? r.generatedMonths : [] }))
      : [],
    onlyExpensesMode: typeof d.onlyExpensesMode === 'boolean' ? d.onlyExpensesMode : undefined,
    ownPhone: typeof d.ownPhone === 'string' && d.ownPhone ? d.ownPhone : undefined,
    introSeen: typeof d.introSeen === 'boolean' ? d.introSeen : undefined,
    cardBill:
      d.cardBill && typeof d.cardBill.amount === 'number' && typeof d.cardBill.dueDate === 'string'
        ? { amount: d.cardBill.amount, dueDate: d.cardBill.dueDate }
        : undefined,
    trialStartedAt: typeof d.trialStartedAt === 'number' ? d.trialStartedAt : undefined,
    paidUntil: typeof d.paidUntil === 'string' ? d.paidUntil : undefined,
    lastSeenAt: typeof d.lastSeenAt === 'number' ? d.lastSeenAt : undefined,
    roundUp:
      d.roundUp && typeof d.roundUp === 'object'
        ? {
            enabled: Boolean(d.roundUp.enabled),
            stepRs: d.roundUp.stepRs === 10 || d.roundUp.stepRs === 50 ? d.roundUp.stepRs : 100,
            targetWalletId: typeof d.roundUp.targetWalletId === 'string' ? d.roundUp.targetWalletId : undefined,
            targetGoalId: typeof d.roundUp.targetGoalId === 'string' ? d.roundUp.targetGoalId : undefined,
          }
        : undefined,
    eveningReminder:
      d.eveningReminder && typeof d.eveningReminder === 'object'
        ? { enabled: Boolean(d.eveningReminder.enabled), time: typeof d.eveningReminder.time === 'string' ? d.eveningReminder.time : '21:00' }
        : undefined,
    budgetHistory: d.budgetHistory && typeof d.budgetHistory === 'object' ? d.budgetHistory : undefined,
    referralCode: typeof d.referralCode === 'string' ? d.referralCode : undefined,
    referralRedeemed: typeof d.referralRedeemed === 'boolean' ? d.referralRedeemed : undefined,
    trialBonusDays: typeof d.trialBonusDays === 'number' ? d.trialBonusDays : undefined,
    savingsTarget: typeof d.savingsTarget === 'number' ? d.savingsTarget : undefined,
    lastBackupAt: typeof d.lastBackupAt === 'string' ? d.lastBackupAt : undefined,
    autoBackup: typeof d.autoBackup === 'boolean' ? d.autoBackup : undefined,
    lastAutoBackupAt: typeof d.lastAutoBackupAt === 'string' ? d.lastAutoBackupAt : undefined,
    driveBackupPin: typeof d.driveBackupPin === 'string' && d.driveBackupPin ? d.driveBackupPin : undefined,
    driveNeedsTap: typeof d.driveNeedsTap === 'boolean' ? d.driveNeedsTap : undefined,
    backupWhatsAppNumber: typeof d.backupWhatsAppNumber === 'string' && d.backupWhatsAppNumber ? d.backupWhatsAppNumber : undefined,
    namazCity: typeof d.namazCity === 'string' && d.namazCity ? d.namazCity : undefined,
    azanReminder: typeof d.azanReminder === 'boolean' ? d.azanReminder : undefined,
  }
}
