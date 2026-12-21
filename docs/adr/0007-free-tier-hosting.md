# 0007 — Free-tier hosting

- Status: Accepted · Date: 2026-12-21

## Decision
Vercel Hobby (web), Render Free (API), Supabase Free (Postgres + Storage; staging and production projects), Resend (email), Sentry (errors), Cloudflare Turnstile (anti-spam), GitHub Actions (CI, deploys, nightly backups, hourly jobs tick).

## Known constraints (checked 2026-12)
- Vercel Hobby is for non-commercial use only — get written confirmation for this non-profit before production; fallback: Cloudflare Workers via OpenNext.
- Render Free sleeps after 15 min idle (~1 min wake), 750 h/month per workspace, no background workers → scheduled work runs from GitHub Actions; correctness never depends on cron.
- Supabase Free: 500 MB DB, 1 GB storage, pauses after 7 days idle, no automatic backups → nightly encrypted `pg_dump` + monthly restore test.

## Upgrade path
The only expected paid step is Render Starter if cold starts hurt real donors.
