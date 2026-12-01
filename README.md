# Asaan Hisab

Personal budgeting app by **AsanAI POS** (AsanTech) — [asanaipos.com](https://asanaipos.com)

Asaan Hisab helps you plan a full salary month: set your salary and cycle start day, record expenses in seconds, and always know how much you can safely spend per day. All data is **encrypted on your device** — no account, no server, no paid services.

## Features

### Phase 1 — Core budgeting
- **Monthly Budget Pace Cockpit** — SVG progress ring (spent vs budget), remaining daily allowance, pace status (On Track / Spending Fast / Over Budget)
- **Fast expense / income entry** — big amount input, category chips, wallet picker, date, note, tags, receipt photo attach with thumbnail
- **Activity** — transactions grouped by date, search, filters (type / category / wallet / month), edit and delete with confirmation, filter totals
- **Budgets** — overall salary-based monthly budget plus per-category limits, amber warning at 80%, red at 100%+
- **Wallets** — Cash, Bank, Easypaisa, JazzCash + custom wallets, live balances, transfers between wallets
- **Settings** — profile, salary & cycle day, change PIN, category manager (add / rename / delete custom)
- **Encrypted backup** — export/import a PIN-encrypted JSON backup file (cloud backup planned for a later phase)
- **Security** — PIN lock on every open; all data stored as one AES-256-GCM encrypted blob in IndexedDB (key derived from your PIN via PBKDF2, 150,000 iterations, Web Crypto)
- **PWA** — installable, works fully offline after first load (service worker app-shell caching)
- Currency: PKR, formatted as `Rs 12,500`. Amounts are stored in paisa integers for exact maths.

### Phase 2 — Khata, bills, goals, reports
- **Udhaar (Money Lent/Borrowed)** — people list with phone, per-person ledger (I Gave / I Received), running balance (they owe me / I owe them), total receivable + payable, settle-up, entry edit/delete, one-tap "Copy Reminder" text for WhatsApp (never auto-sent). Khata movements update wallet balances but are **not** counted as expense/income, so budget pace stays clean.
- **Bills & Reminders** — recurring monthly bills (amount, due day, category, wallet, reminder days), next-due + days-left + overdue badges, **Mark Paid** creates a real expense for that cycle, full payment history, Home banner for due/overdue bills, optional browser notifications (local only, no server push).
- **Savings Goals** — target amount + optional target date + colour, add money from a wallet / withdraw back (recorded as goal transfers, not expenses), progress ring + %, remaining amount, "save Rs X/month to reach on time".
- **Reports** — month picker, category donut chart, daily spending trend line, category × week heatmap, this-month vs last-month comparison (income / expense / saved + per-category deltas), top 5 expenses. All charts are hand-rolled SVG — no chart library, no paid services.

### Phase 3 (local) — Smart Insights
- **Smart Insights** — rule-based insights computed on-device from your own data (no AI API, nothing leaves the phone): month-end forecast at current pace, fastest-growing category vs last month, categories at risk of exceeding their limit, unusually large single expenses (3× category average), saving suggestions ("cutting Food by 10% saves Rs X"), bills-due summary, khata pending summary. Every insight shows the exact numbers behind it.
- **Home upgrades** — quick actions (Khata / Bills / Goals / Reports), bills-due strip, khata summary card, top-goal progress, top insight card.

### v1.2.0 — Fingerprint unlock, Android APK, backup health
- **Fingerprint / Face Unlock** (More → Fingerprint / Face Unlock) — WebAuthn platform authenticator with user verification required. Enabling asks for the PIN once, registers the device credential, and stores only a *wrapped* (encrypted) copy of the PIN. The lock screen then offers "Use Fingerprint / Face Unlock" with the PIN pad always available as fallback. Turning it off also requires the PIN. Changing the PIN or importing a backup automatically turns fingerprint unlock off (the wrapped copy belongs to the old PIN/vault). Browsers/devices without a platform authenticator simply hide the option.
- **Backup health** — the Backup card shows the last backup date and warns when no backup has been exported in 30+ days. "Back Up Now" exports the same PIN-encrypted backup file. Still no cloud code.
- **Android app** — Capacitor Android project (`android/`, appId `com.asanai.asaanhisab`, app name "Asaan Hisab", launcher icons generated from the PWA icon with brand-green `#007D51` adaptive background) plus a GitHub Actions workflow that builds a debug APK on every push to `main`.

#### Fingerprint unlock — honest security note
Fingerprint unlock is a **convenience lock, not a replacement for the PIN**. The PIN remains the root of security: the vault key is always derived from the PIN (PBKDF2 → AES-256-GCM).
- On browsers that support the WebAuthn **PRF extension**, the wrapped PIN is encrypted with a key derived (HKDF) from the PRF output, which only the registered authenticator can produce after fingerprint/face verification — the wrapped copy is cryptographically bound to that authenticator.
- On browsers **without PRF**, the wrapped PIN is encrypted with a random device key stored in IndexedDB, and a successful fingerprint/face check gates unwrapping. Anyone whose fingerprint or face is registered on the device can open the app, and this mode adds no cryptographic strength beyond that biometric check. The app says this plainly on the settings card.
- The PIN itself is never stored — only the wrapped copy. If the PIN is forgotten, fingerprint unlock cannot recover the data either.

### v1.3.0 — Premium design rework

Visual pass only — no feature, data, encryption, or flow changes. The UI now follows a premium fintech design language in the AsanAI brand colours (`#007D51` green, `#130B59` navy, `#222222` ink):

- Deep emerald gradient hero cards (Total Balance, Budgets, Wallets, Khata, Goals) with translucent inner stat pills and an eye toggle to hide amounts on Home.
- White content cards with thin borders, soft shadows, and generous spacing; bold headings with grey secondary text; pill badges and pill buttons.
- Colourful rounded-square icon tiles (hand-drawn inline SVG glyphs — no emoji, no icon fonts, fully offline) for categories, wallets, quick actions, and menu rows.
- Home recomposed: greeting + date → balance hero → tinted Income/Expenses/Savings mini-cards → 8-action Quick Actions grid → mint budget-alert strip → budget pace ring → expense-overview donut → recent transactions.
- Bottom navigation with SVG icons and a large protruding circular "+" button; restyled onboarding and a glass PIN pad on the lock screen.
- All charts remain hand-rolled SVG (donut, trend with gradient fill, heatmap, pace rings).

### v1.4.0 — Salary pace hero, committee, smart features, freemium

Everything below runs on-device (free/open-source only — no paid APIs, no server). Simple plain-English labels throughout ("History", "Budget", "Settings", "Tips", "You can spend today").

- **Today's Limit** (salary pace hero) on Home: "Today, try to stay under Rs X", pace ring, days left, and a run-out warning with the exact date ("At this speed, money will finish on 22 Dec — 10 days before salary day").
- **Committee (BC)** tracking: members + turn order, month-by-month schedule, Mark Paid (real expense) / Mark Received (real income), totals. Deleting a committee keeps its transactions.
- **Udhaar (Money Lent/Borrowed)** verified end-to-end, plus one-tap WhatsApp reminder (wa.me link — the user taps Send; nothing auto-sends), optional Days Left to Get Money Back (repayment due dates) with countdown labels ("3 days left", "Due today", "5 days late"), a due-date local reminder, and a per-entry WhatsApp remind button.
- **Speak to Add** (voice entry) ("500 khana") via the browser Web Speech API — fills the form for confirmation, never auto-saves. **Category Picked for You** (auto category) from note keywords (English + Roman Urdu) and your own history.
- **Smart (on-device) features**: This Month's Money (monthly report) written from your data, daily guidance line + local notification, Monthly Result (monthly score) /100 with grade (budget 40 + saving 30 + daily discipline 20 + regular entries 10), Big Expense warning (>20% of remaining budget or >3× daily allowance), Spend Limit notices at 80%/100%, month compare, One Day No Spend (no-spend challenge) (one zero-expense day per week, Mon–Sun), Daily Streak.
- **Family Money** (family budget): member profiles on the same device; "Who spent?" picker; per-member totals in Reports.
- **Salary Day + Save First**: split rules (% or fixed); savings (goal) parts apply first and the rest becomes the spending budget pace uses. **Copy Last Month** (budget copy): one tap copies last month's budget (snapshots are kept per month).
- **Savings Goals + Save for Eid** (event planner): presets (Eid, Wedding, School Fees), monthly-needed preview, projected completion date, countdown.
- **Installments** (qist tracker): installments with paid/remaining, next due date, Mark Paid creates a real expense.
- **Photo of Bill** (scan bill): Tesseract.js (lazy-loaded only on tap; OCR engine/language data load from its free CDN on first use, graceful fallback to typing) reads the total and pre-fills the amount — never auto-saves.
- **How Much Zakat** (zakat calculator): nisab-based (gold 87.48g / silver 612.36g, 2.5%), auto-fills from wallets + khata, rates entered by the user.
- **Spending Calendar**: month view coloured by daily spending; tap a day for its expenses. **Savings Growth**: monthly saved (income − expenses) bars + cumulative line. **Find Spending** (expense search with total) (understands "mobile par kitna kharch hua").
- **Small Savings** (round-up): leftover change on every expense moves to a wallet/goal automatically (transfer — never double-counted as spending).
- **Night Reminder** (evening reminder): "Did you write today's expenses?" after a set time when no expense was written (fires on app open — browsers have no true background push without a server).
- **Ask by Voice**: ask in Urdu/Roman Urdu/English ("mera balance kitna hai") and hear the answer (browser speech; audio never leaves the device through our code). **Listen to Spending** (listen to today's expenses) reads the day aloud.
- **Save This Month** (monthly savings target) with daily amount still needed.
- **Invite a Friend**: each install has an invite code; a friend entering it gets +2 trial days (once per install). The inviter's bonus is granted by the owner with an activation code — there is no server to auto-verify it, and the UI copy says so honestly.

#### Freemium plan

2-day free trial (everything unlocked) → Rs 2,000/month. Free forever: manual income/expense entry, balance, wallets, History + basic totals, streak, basic bill due strip on Home, file backup/import. Paid: everything else listed above. Locked features show a clean lock screen; user data is never hidden or deleted. Trial maths uses a max-seen timestamp, so turning the clock back cannot extend the trial.

**Activation codes**: format `AH-YYYYMMDD-XXXXXX` (expiry date + checksum from an app secret — deters casual sharing, not determined crackers; accepted v1). The owner generates codes with:

```bash
node scripts/generate-code.mjs 30          # valid 30 days
node scripts/generate-code.mjs 2027-01-31  # valid until a date
```

Payment instructions point to WhatsApp via `ACTIVATION_WHATSAPP` in `src/lib/plan.ts` (empty by default — fill with the AsanAI number, format `923xx…`).

#### Google Drive backup (optional)

Settings → Backup → Google Drive Backup uploads the **encrypted** backup file to a visible "Asaan Hisab Backups" folder in the user's own Drive (scope `drive.file`, token in memory only). One-time free setup: Google Cloud Console → create project → enable **Google Drive API** → OAuth consent screen → **Credentials → OAuth client ID (Web application)** → authorized JavaScript origins `https://asantechpvt-eng.github.io` and `http://localhost:5173` → paste the client ID into `GOOGLE_CLIENT_ID` in `src/lib/drive.ts`. Until then the section shows "not set up yet" and file backup works as normal.

## Tech stack

Vite + React + TypeScript + Tailwind CSS v4, `idb` for IndexedDB, `vite-plugin-pwa` for the manifest + service worker, Capacitor 9 for the Android app (`com.asanai.asaanhisab`).

## Run locally

```bash
npm install
npm run dev
```

Open the printed URL (default http://localhost:5173). First run shows onboarding: name, PIN, salary, cycle start day, wallet starting balances.

## Live preview

**https://asantechpvt-eng.github.io/asaan-hisab/**

Open it in any browser (phone or PC) to check the app — no install needed. Every push to `main` auto-deploys the latest build via GitHub Actions (`.github/workflows/deploy-pages.yml`, built with `VITE_BASE=/asaan-hisab/`). The preview is the same encrypted offline-first app: data stays in that browser's local storage only.

## Production build

```bash
npm run build    # runs tsc -b (type check) then vite build
npm run preview  # serve the production build locally
```

Output goes to `dist/`. Deploy `dist/` to any static host over HTTPS.

## Install as PWA

1. Open the deployed site in Chrome/Android (or Safari on iOS).
2. Use **Add to Home Screen / Install app**.
3. The app then opens full-screen and works offline.

## Android APK

The Android project lives in `android/` (Capacitor, appId `com.asanai.asaanhisab`, app name "Asaan Hisab", `versionName 1.4.0`).

### Download the APK from GitHub Actions (easiest)

Every push to `main` runs the **Build Android APK** workflow (`.github/workflows/build-apk.yml`), which builds a debug APK and uploads it as an artifact:

1. Open the repository on GitHub → **Actions** tab.
2. Open the latest **Build Android APK** run (green tick = success).
3. Scroll to **Artifacts** and download **AsaanHisab-debug.apk** (a zip containing `app-debug.apk`).
4. Copy the APK to the phone and install it (allow "install from unknown sources" if Android asks).

You can also start a build manually: Actions → Build Android APK → **Run workflow**.

### Build a release APK later on a Windows PC

A signed release build (for sharing widely or Play Store) is done locally:

1. Install **Android Studio** (includes JDK 17 + Android SDK) and **Node.js 22**.
2. Clone this repo, then in the project folder:
   ```bash
   npm ci
   npm run build
   npx cap sync android
   ```
3. Open the `android/` folder in Android Studio and let Gradle sync.
4. **Build → Generate Signed App Bundle / APK → APK**, create a keystore when asked (keep the keystore file and its passwords safe — losing them means you cannot update the app later), choose the `release` build type, and finish.
5. The signed APK appears in `android/app/build/outputs/apk/release/`.

### Rebuild after web changes (any machine with JDK 17 + Android SDK)

```bash
npm run build
npx cap sync android
cd android && ./gradlew assembleDebug   # debug APK in app/build/outputs/apk/debug/
```

## Data & privacy notes

- No server, no login, no analytics, no paid APIs.
- Receipt photos are stored as blobs in IndexedDB on the device (separate store from the encrypted vault).
- Fingerprint unlock stores only a wrapped copy of the PIN (see the honest security note above) — the PIN itself is never stored anywhere.
- If the PIN is forgotten, encrypted data cannot be recovered — export a backup regularly.

## Project structure

```
src/
  lib/         types, crypto (PBKDF2 + AES-GCM), IndexedDB, pace logic, formatting, store,
               features (khata / bills / goals / reports maths), insights (rule-based Smart Insights),
               biometric (WebAuthn fingerprint unlock, PRF + device-key fallback),
               data migration (v1 -> v2, lossless)
  components/  shared UI (cards, pace ring, modal, transaction row), charts (SVG donut / trend / heatmap / rings)
  screens/     Auth (onboarding + lock), Home, AddTransaction, Activity, Budgets, Wallets, More,
               Khata, Bills, Goals, Reports, Insights
public/icons/  PWA icons (192 / 512)
```

## Data versioning

App data is versioned (`version: 4`). Older backups/vaults (versions 1–3) load safely: new
collections (`priceItems`, `promises`, `groups`, `comingExpenses`, `medals`, `recurringRules`, …)
default sensibly, category colours and Urdu names are backfilled, and every existing record is
kept as-is (lossless migration in `migrateData`).

## AsanAI News (owner-controlled)

News comes from `public/news.json`, served with the app's GitHub Pages site. To publish news:
the owner tells the agent the news → the agent edits `public/news.json` (add an item with a new
`id`, `date`, simple-English `text`, and `approved: true`) → push. **News must never go out
without the owner's permission** — items with `approved: false` never show in the app. The app
fetches the file on open (plain GET, no user data sent), caches it for offline use, and shows a
"New" badge + local alert for newly approved items.

## Chat server

Friends & Chat runs on `server/chat-server/` (Node, no dependencies — see its README for deploy
steps: Docker or systemd + Caddy). Set `CHAT_SERVER_URL` in `src/lib/chat.ts` to the deployed
URL. Honest limits: phone numbers are claimed, not SMS-verified (no free SMS); messages pass
through the server over TLS (not end-to-end encrypted); messages are kept up to 30 days (7 days
after read). Everything else in the app stays fully offline and encrypted on-device.

## Ask Helper

"Ask Helper" (Settings → Help & More) understands typed/spoken commands on-device (English,
Roman Urdu, Urdu script) — no AI service, works offline. Every action that changes money first
shows a confirm card; nothing happens without the user tapping Confirm. Voice answers are always
spoken in Urdu (best Urdu voice on the device, `ur-PK`); on-screen text stays simple English.
