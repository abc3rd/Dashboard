# Deterministic Dashboard — sovereign migration (2026-12-13)
- Front-end off Base44: @base44/sdk + vite plugin removed; plain Vite + React alias; zero "base44" strings in src and dist (verified by grep).
- Repo: abc3rd/Dashboard. Frozen base branch base-2026-12-13 @ a4a48ac; work branch sovereign-2026-12-13, merged to main after verification.
- Auth/data: Supabase omega-team-room (nrvxfjnpfiuutuuepjxj), tables detdash_query_logs (46 rows), detdash_router_packets (1), detdash_subscriptions (19), detdash_users (7). RLS authenticated-only (anon denied, verified 401). Row id column renamed base44_id -> legacy_id (data preserved); compat layer src/api/sovereignClient.js maps id<->legacy_id and coerces text columns.
- Login: /login magic-link + password (Supabase Auth). Magenta marker bar + Omega badge.
- ucpRouter reimplemented in compat layer: getPacket/updatePacket/info from detdash_router_packets; ask routes by packet rules, calls /api/invoke-llm (GEMINI_API_KEY or ANTHROPIC_API_KEY in Vercel env, server-side only), logs to detdash_query_logs when signed in. Free-tier quota is NOT server-enforced in this build (phase two).
- create-checkout (Wix payments) and deleteAccount: loud phase-two errors, nothing charged/sent.
- Storage bucket detdash-vault (private, authenticated policies).
- Env in Vercel: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY. Optional GEMINI_API_KEY for ask.
- LIVE 2026-12-13: https://deterministic-dashboard-cloud-connects.vercel.app and https://deterministic-dashboard.omegaui.com (custom domain attached in Vercel, resolves, 200 verified). Vercel project deterministic-dashboard prj_vwaN1NUme0O4XS3QIuF8JnAH2wX8 git-linked abc3rd/Dashboard main; deployment dpl_LDejuWmWQYJzSsTYV2RgEij52pJU @ merge c7ef2b7 (PR #2). Routes verified 200: / /login /Home /PerformanceMonitoring /RouterPacket /UcpApiDocs /About /Contact /Pricing /ThankYou /PrivacyPolicy /Terms /WhitePaper. Live main bundle: 0 base44 refs, Supabase host present, magenta marker + badge. /api/invoke-llm returns honest 503 until GEMINI_API_KEY set.
- Leftover: empty Vercel project deterministic-dashboard-inline (prj_tRayvNV0clqppsMz4t4LSzpx0vSn) created before git-link; delete in dashboard. GEMINI_API_KEY/ANTHROPIC_API_KEY needed for ask. Free-tier quota not server-enforced. Checkout/deleteAccount phase two.

## Answers, the free limit and account deletion

`api/invoke-llm.js` counts every question on the server before the AI is called:
10 a day per person or visitor without a paid plan, and `ROUTER_TOTAL_DAILY`
(default 300) for everyone together. `api/delete-account.js` removes a signed-in
person's profile, questions, files and unfinished checkouts.

Both stay off until these are set in the Vercel project:

- `GEMINI_API_KEY` (or `ANTHROPIC_API_KEY`)
- `SUPABASE_SERVICE_ROLE_KEY`, the secret key of the Supabase project that holds the `detdash_` tables

Before turning on the paid plan, check that signed-in people can't write to
`detdash_subscriptions` themselves, since an active row there lifts the limit.
