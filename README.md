# Better Splitwise

A fast, mobile-first FinTech expense splitter built for daily friend hangouts with **Splitwise parity**, **NPCI-compliant UPI QR settlements**, **true personal spend analytics**, and **3 deployment targets** from one codebase:

1. **Web / PWA on Vercel** (`vercel.json` + `public/manifest.json` + `public/sw.js`)
2. **Android `.apk`** via Capacitor (`android/`)
3. **iOS `.ipa`** via Capacitor (`ios/`)

---

## Run Locally (Web / PWA)

```bash
npm install
npm run dev
```

Run tests and production build:

```bash
npm test
npm run build
```

---

## Deploy Web / PWA to Vercel

1. Push this repository to GitHub/GitLab/Bitbucket (or run `npx vercel --prod`).
2. Vercel auto-detects Vite (`npm run build` → `dist/`) and applies `vercel.json` headers for `sw.js`, `manifest.json`, and security headers.

---

## Build Android `.apk`

Prerequisites: Android Studio / Android SDK + JDK 17+.

```bash
npm run cap:sync
cd android
./gradlew assembleDebug
```

Output APK: `android/app/build/outputs/apk/debug/app-debug.apk`.

---

## Build iOS `.ipa`

Prerequisites: macOS with Xcode & CocoaPods.

```bash
npm run cap:sync
npx cap open ios
```

Or use the included GitHub Actions workflow `.github/workflows/build-mobile.yml` to build both `app-debug.apk` and `BetterSplitwise-unsigned.ipa` automatically in CI.

---

## Upgrade to Multi-Device Cloud Sync (Supabase)

Run `supabase/schema.sql` in your Supabase SQL Editor. It provisions integer-paise (`BIGINT`) tables and strict **Row-Level Security (RLS)** policies scoped by group membership (`public.is_group_member`).
