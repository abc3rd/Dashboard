# Play Store Adherence Checklist — UCP Governor Kit Android (`com.omegaui.governorkit`)

**Date:** 2026-12-17 EST · **Publisher:** Omega UI, LLC · **Level Up Games Program:** N/A (skipped — non-game utility)

| Play Check | Status | Details / Next Step |
|---|---|---|
| Target API 36 | **DONE** | `compileSdk = 36.1`, `targetSdk = 36`, `minSdk = 26` in `app/build.gradle.kts` |
| Bilingual Strings (Spanish-first) | **DONE** | Full English (`res/values/strings.xml`) + Spanish (`res/values-es/strings.xml`); tested against forbidden copy (`forever free` / `always here`) |
| Deep Links Configured | **DONE** | `ucpgovernor://{gate,ledger,report,play}` + `https://governor.omegaui.com/{gate,ledger,report,play}` verified via `adb shell am start` on API 36 emulator |
| Deep Link App Links Server File | **OWED BEFORE RELEASE** | Publish `https://governor.omegaui.com/.well-known/assetlinks.json` with Play App Signing SHA-256 once Brad approves creating the Play Console app entry |
| Secrets / API Keys Hygiene | **DONE** | 0 API keys, 0 secrets, 0 network permissions in bundle (`allowBackup="false"`) |
| Copy & Entity Compliance | **DONE** | Entity name `Omega UI, LLC` only; uses "Given freely today", "Free to start", "Here to help" |
| Release Upload Key & Play Console App | **NEEDS BRAD** | No Play submission or new signing key created without Brad's explicit approval of the exact release |
| Protected with Play / Play Integrity | **OWED IN PLAY CONSOLE** | Enable Play App Signing + Play Integrity status after app record is created in Play Console |
| Declarations (Data Safety, Location, Trader, External Apps) | **OWED IN PLAY CONSOLE** | No location collected, no personal data collected/shared off-device (offline deterministic tool), Omega UI LLC trader profile |
| Pre-review & Android Vitals / LMK Review | **OWED IN PLAY CONSOLE** | Run Pre-launch report + Play Console embedded deep-link emulator before production rollout |
