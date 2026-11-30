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
- **Khata / Udhaar** — people list with phone, per-person ledger (I Gave / I Received), running balance (they owe me / I owe them), total receivable + payable, settle-up, entry edit/delete, one-tap "Copy Reminder" text for WhatsApp (never auto-sent). Khata movements update wallet balances but are **not** counted as expense/income, so budget pace stays clean.
- **Bills & Reminders** — recurring monthly bills (amount, due day, category, wallet, reminder days), next-due + days-left + overdue badges, **Mark Paid** creates a real expense for that cycle, full payment history, Home banner for due/overdue bills, optional browser notifications (local only, no server push).
- **Savings Goals** — target amount + optional target date + colour, add money from a wallet / withdraw back (recorded as goal transfers, not expenses), progress ring + %, remaining amount, "save Rs X/month to reach on time".
- **Reports** — month picker, category donut chart, daily spending trend line, category × week heatmap, this-month vs last-month comparison (income / expense / saved + per-category deltas), top 5 expenses. All charts are hand-rolled SVG — no chart library, no paid services.

### Phase 3 (local) — Smart Insights
- **Smart Insights** — rule-based insights computed on-device from your own data (no AI API, nothing leaves the phone): month-end forecast at current pace, fastest-growing category vs last month, categories at risk of exceeding their limit, unusually large single expenses (3× category average), saving suggestions ("cutting Food by 10% saves Rs X"), bills-due summary, khata pending summary. Every insight shows the exact numbers behind it.
- **Home upgrades** — quick actions (Khata / Bills / Goals / Reports), bills-due strip, khata summary card, top-goal progress, top insight card.

## Tech stack

Vite + React + TypeScript + Tailwind CSS v4, `idb` for IndexedDB, `vite-plugin-pwa` for the manifest + service worker. Capacitor config is ready for a future Android APK (`com.asanai.asaanhisab`).

## Run locally

```bash
npm install
npm run dev
```

Open the printed URL (default http://localhost:5173). First run shows onboarding: name, PIN, salary, cycle start day, wallet starting balances.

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

## Future Android APK (Capacitor)

Capacitor is configured (`capacitor.config.ts`, appId `com.asanai.asaanhisab`, webDir `dist`). When ready:

```bash
npm run build
npx cap add android
npx cap sync
npx cap open android   # build the APK/AAB in Android Studio
```

## Data & privacy notes

- No server, no login, no analytics, no paid APIs in Phase 1.
- Receipt photos are stored as blobs in IndexedDB on the device (separate store from the encrypted vault).
- If the PIN is forgotten, encrypted data cannot be recovered — export a backup regularly.

## Project structure

```
src/
  lib/         types, crypto (PBKDF2 + AES-GCM), IndexedDB, pace logic, formatting, store,
               features (khata / bills / goals / reports maths), insights (rule-based Smart Insights),
               data migration (v1 -> v2, lossless)
  components/  shared UI (cards, pace ring, modal, transaction row), charts (SVG donut / trend / heatmap / rings)
  screens/     Auth (onboarding + lock), Home, AddTransaction, Activity, Budgets, Wallets, More,
               Khata, Bills, Goals, Reports, Insights
public/icons/  PWA icons (192 / 512)
```

## Data versioning

App data is versioned (`version: 2`). Phase 1 backups/vaults (version 1) load safely: the new
collections (`people`, `bills`, `goals`) default to empty and every existing record is kept as-is.
