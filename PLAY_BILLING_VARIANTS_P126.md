# Deterministic Dashboard (`com.omegaui.deterministicdashboard`) — Google Play Billing Variants (Prompt 126)

**Status:** Both variants built, verified, and staged for Brad's decision before Internal Testing upload. **Zero external Stripe checkout exists inside the Android TWA in either variant.**

## Recommendation: Ship **Variant A (Reader-Account / No In-App Purchase)** First

| Criterion | **Variant A — Reader-Account (RECOMMENDED)** | **Variant B — Native Google Play Billing (TWA Digital Goods API)** |
|---|---|---|
| **Google Play Payments Policy** | Compliant as a multi-platform/reader utility: `AndroidUpgradeNotice.jsx` hides all purchase buttons and external checkout links inside Android TWA (`isAndroidTWA()`). Users with an existing Omega Access account sign in to use it. | Compliant via Google Play Billing (`com.google.androidbrowserhelper:billing:1.2.0` + Chromium Digital Goods API + Play Billing Library). |
| **External Stripe Checkout in Android TWA** | **Blocked / Absent** (5-layer `isAndroidTWA()` guard + `ExternalLinkProvider.jsx` blocks `purpose === 'checkout'` + `sovereignClient.js` has no live Stripe call). | **Blocked / Absent** (all Android purchases routed exclusively through Play Billing `https://play.google.com/billing`). |
| **Android TWA Branch & Verified AAB** | `abc3rd/omega-app-builds` branch `feat/p126-dd-variant-a-reader-2026-12-19` (`startUrl: /?platform=android`, NO `BILLING` permission). | `abc3rd/omega-app-builds` branch `feat/p126-dd-variant-b-play-billing-2026-12-19` (`androidbrowserhelper:billing:1.2.0` + `DelegationService` + `com.android.vending.BILLING`). |
| **Play Console Setup Required** | Reviewer demo account with active Omega Access entitlement in Play Console -> App access. Zero SKU setup. | Create Play Console Subscription SKUs (`omega_access_monthly`, `omega_access_annual`), enroll in 15% service fee tier, configure Play RTDN Pub/Sub webhook, and build server-side `purchases.subscriptionsv2.get` token verification endpoint in `api/`. |
| **Google Play Fee** | **0%** (no in-app purchases sold inside Android app). | **15%** (under Google Play's $1M reduced fee program; 30% standard above $1M). |
| **Time to Internal Testing Upload** | **Immediate** (ready as soon as Brad signs AAB & inserts Play App Signing SHA-256). | **Blocked on Phase 2 backend** (Play Console SKUs + RTDN + server receipt verifier not yet built). |

## Critical Guard Verified in `abc3rd/Dashboard`
- `src/lib/platform.js` detects Android TWA via 5 layers: (1) `?platform=android` query param, (2) `android-app://` referrer, (3) `display-mode: standalone/fullscreen`, (4) Android WebView `; wv)` user agent, and (5) persisted `localStorage` flag.
- `src/pages/Pricing.jsx` renders `AndroidUpgradeNotice` instead of plan purchase buttons whenever `isAndroidTWA()` is `true`.
- `src/components/ucp/ExternalLinkProvider.jsx` blocks any external link with `purpose === 'checkout'` when `isAndroidTWA()` is `true`.
- Variant A updates `omega-app-builds/apps/deterministicdashboard/app.json` to launch `https://deterministic-dashboard.omegaui.com/?platform=android` so Layer 1 fires deterministically on first frame.

## Decision Needed From Brad
- **Pick Variant A (Recommended):** Merge `feat/p126-dd-variant-a-reader-2026-12-19` in `omega-app-builds`, sign the Variant A AAB, upload to Internal Testing with a pre-provisioned Play Reviewer demo account.
- **Or Pick Variant B:** Confirm exact Subscription SKU IDs and monthly/annual USD prices, authorize Play Console Payments profile + RTDN Pub/Sub webhook setup, and we will wire the backend receipt verifier before Internal Testing upload.
