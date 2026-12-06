<div align="center">

<img src="./assets/banner.svg" alt="Better Splitwise — FinTech Expense Splitter" width="100%" />

<br/><br/>

[![React](https://img.shields.io/badge/React-19-0f172a?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-0f172a?style=for-the-badge&logo=typescript&logoColor=3178C6)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-6-0f172a?style=for-the-badge&logo=vite&logoColor=646CFF)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-0f172a?style=for-the-badge&logo=tailwindcss&logoColor=38BDF8)](https://tailwindcss.com/)
[![Capacitor](https://img.shields.io/badge/Capacitor-7-0f172a?style=for-the-badge&logo=capacitor&logoColor=119EFF)](https://capacitorjs.com/)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres_RLS-0f172a?style=for-the-badge&logo=supabase&logoColor=3ECF8E)](https://supabase.com/)
[![Build Mobile](https://github.com/Tran-008/Better_Splitwise/actions/workflows/build-mobile.yml/badge.svg)](https://github.com/Tran-008/Better_Splitwise/actions/workflows/build-mobile.yml)

**A fast, mobile-first FinTech expense splitter built for daily friend hangouts — featuring integer-paise precision, NPCI-compliant UPI QR settlements, true personal spend analytics, and 3 deployment targets from one codebase.**

[Quick Start](#-run-locally-web--pwa) · [Architecture](#%EF%B8%8F-architecture) · [UPI & Security](#%EF%B8%8F-precision--security-guarantees) · [Mobile Builds](#-build-native-apps-android--ios) · [Cloud Sync](#-upgrade-to-multi-device-cloud-sync-supabase)

</div>

---

## ✨ Why Better Splitwise?

Most bill-splitting apps blur what **you actually spent** with money **you fronted for friends**, rely on floating-point math that drifts by paise, and lock basic features behind paywalls. **Better Splitwise** solves this with a strict integer-paise ledger and India-first UPI settlement rails.

| Capability | Details |
| :--- | :--- |
| 💰 **Zero-Drift Paise Engine** | Every monetary value is stored and split as integer paise (`1 INR = 100 paise` / `BIGINT` in Postgres) with deterministic remainder distribution. |
| 🔀 **4 Split Modes + Multi-Payer** | Supports **Equal**, **Exact**, **Percent**, and **Shares** splits, plus multi-payer bills and soft-deleted audit history. |
| 🕸️ **Graph Debt Simplification** | Toggle between **minimal transfers** (`simplifyDebts`) and **pairwise balances** per squad. |
| 📱 **NPCI-Compliant UPI QR & Intent** | Generates `upi://pay` deep links and scannable QR codes (`qrcode`) with strict `name@bank` VPA validation and query-injection sanitization. |
| 📊 **True Spend vs. Fronted Analytics** | Separates **Your Actual Spend** from **Fronted for Friends**, with weekly/monthly/custom ranges, category breakdowns (`Food`, `Chai/Snacks`, `Fuel/Ride`, `Hangout`, `Groceries`, `Stay/Rent`, `Other`), and budget caps. |
| 📤 **Formula-Safe CSV Export** | Neutralizes spreadsheet formula triggers (`=`, `+`, `-`, `@`) via `escapeCsvCell` in `src/engine/csv.ts`. |
| 🚀 **3 Targets, 1 Codebase** | Ships as an offline-ready **Web / PWA** (Vercel), **Android `.apk`**, and **iOS `.ipa`** via Capacitor 7 + GitHub Actions CI. |

---

## 🏗️ Architecture

<div align="center">
  <img src="./assets/architecture.svg" alt="Better Splitwise System Architecture" width="100%" />
</div>

### Project Structure

```text
Better_Splitwise/
├── src/
│   ├── engine/
│   │   ├── money.ts          # Integer-paise parsing, formatting & deterministic split math
│   │   ├── balances.ts       # Net balances, pairwise & simplified transfer graph
│   │   ├── analytics.ts      # Actual Spend vs. Fronted for Friends & category buckets
│   │   └── csv.ts            # Formula-injection-safe CSV export
│   ├── security/
│   │   ├── upi.ts            # NPCI-compliant upi://pay URI builder
│   │   └── validation.ts     # VPA regex guard, text sanitization & CSV escaping
│   ├── pages/                # HomeTab, HistoryTab, StatsTab, SquadTab
│   ├── components/           # AddExpenseSheet, UpiSettleSheet, BillDetailSheet, SpendChart
│   └── storage/              # Local persistence adapter & demo seed state
├── supabase/
│   └── schema.sql            # BIGINT Postgres tables + strict is_group_member() RLS
├── tests/
│   └── engine.test.mjs       # Unit tests for paise math, debt graph, UPI & CSV security
├── android/ & ios/           # Capacitor 7 native shells
└── .github/workflows/
    └── build-mobile.yml      # CI pipeline building Android APK, iOS IPA & GitHub Releases
```

---

## 🛡️ Precision & Security Guarantees

- **No floating-point drift:** `parseInrToPaise`, `splitEquallyPaise`, and `splitByWeightsPaise` operate strictly in integer paise and conserve the exact bill total down to the last paisa.
- **UPI parameter sanitization:** `buildUpiPaymentUri` validates VPAs (`^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$`), enforces `Number.isSafeInteger` bounds (`MAX_BILL_PAISE`), and strips unsafe punctuation from payee names and notes.
- **Audit-safe settlements:** Settlements are honor-system records that can be reverted with a reason (`reverted_at`, `reverted_by`, `revert_reason`) rather than silently deleted.
- **Verified by tests:**

```bash
npm test
```

> Covers `parseInrToPaise`, deterministic remainder splitting, weighted splits, multi-hop debt simplification, reverted settlements, `Actual Spend` vs. `Fronted for Friends` analytics, VPA/UPI injection blocking, and CSV neutralization.

---

## 🚀 Run Locally (Web / PWA)

```bash
git clone https://github.com/Tran-008/Better_Splitwise.git
cd Better_Splitwise
npm install
npm run dev
```

Run tests and production build:

```bash
npm test
npm run build
```

---

## 🌐 Deploy Web / PWA to Vercel

1. Import this repository in **Vercel** (or run `npx vercel --prod`).
2. Vercel auto-detects Vite (`npm run build` → `dist/`) and applies `vercel.json` caching/security headers for `public/sw.js` and `public/manifest.json`.

---

## 📱 Build Native Apps (Android & iOS)

<details>
<summary><b>🤖 Android <code>.apk</code> (Capacitor)</b></summary>

Prerequisites: Android Studio / Android SDK + JDK 17+.

```bash
npm run cap:sync
cd android
./gradlew assembleDebug
```

Output APK: `android/app/build/outputs/apk/debug/app-debug.apk`.

</details>

<details>
<summary><b>🍎 iOS <code>.ipa</code> (Capacitor)</b></summary>

Prerequisites: macOS with Xcode & CocoaPods.

```bash
npm run cap:sync
npx cap open ios
```

</details>

> **Automated CI:** Every push to `main` (or manual `workflow_dispatch`) triggers [`.github/workflows/build-mobile.yml`](.github/workflows/build-mobile.yml) to build both `BetterSplitwise.apk` and `BetterSplitwise-unsigned.ipa` and publish them as GitHub Release assets.

---

## ☁️ Upgrade to Multi-Device Cloud Sync (Supabase)

Run [`supabase/schema.sql`](supabase/schema.sql) in your Supabase SQL Editor. It provisions:
- Integer-paise `BIGINT` tables (`profiles`, `groups`, `group_members`, `expenses`, `expense_payers`, `expense_shares`, `settlements`)
- Strict **Row-Level Security (RLS)** policies scoped by `public.is_group_member(target_group_id)`

---

<div align="center">

Built by **[Tran-008](https://github.com/Tran-008)**

</div>
