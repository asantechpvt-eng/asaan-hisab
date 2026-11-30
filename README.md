# Asaan Hisab

Personal budgeting app by **AsanAI POS** (AsanTech) — [asanaipos.com](https://asanaipos.com)

Asaan Hisab helps you plan a full salary month: set your salary and cycle start day, record expenses in seconds, and always know how much you can safely spend per day. All data is **encrypted on your device** — no account, no server, no paid services.

## Features (Phase 1)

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
  lib/         types, crypto (PBKDF2 + AES-GCM), IndexedDB, pace logic, formatting, store
  components/  shared UI (cards, pace ring, modal, transaction row)
  screens/     Auth (onboarding + lock), Home, AddTransaction, Activity, Budgets, Wallets, More
public/icons/  PWA icons (192 / 512)
```
