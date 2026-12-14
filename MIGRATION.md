# Deterministic Dashboard — sovereign migration (2026-12-13)
- Front-end off Base44: @base44/sdk + vite plugin removed; plain Vite + React alias; zero "base44" strings in src and dist (verified by grep).
- Repo: abc3rd/Dashboard. Frozen base branch base-2026-12-13 @ a4a48ac; work branch sovereign-2026-12-13, merged to main after verification.
- Auth/data: Supabase omega-team-room (nrvxfjnpfiuutuuepjxj), tables detdash_query_logs (46 rows), detdash_router_packets (1), detdash_subscriptions (19), detdash_users (7). RLS authenticated-only (anon denied, verified 401). Row id column renamed base44_id -> legacy_id (data preserved); compat layer src/api/sovereignClient.js maps id<->legacy_id and coerces text columns.
- Login: /login magic-link + password (Supabase Auth). Magenta marker bar + Omega badge.
- ucpRouter reimplemented in compat layer: getPacket/updatePacket/info from detdash_router_packets; ask routes by packet rules, calls /api/invoke-llm (GEMINI_API_KEY or ANTHROPIC_API_KEY in Vercel env, server-side only), logs to detdash_query_logs when signed in. Free-tier quota is NOT server-enforced in this build (phase two).
- create-checkout (Wix payments) and deleteAccount: loud phase-two errors, nothing charged/sent.
- Storage bucket detdash-vault (private, authenticated policies).
- Env in Vercel: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY. Optional GEMINI_API_KEY for ask.
