# 0007 — Free-tier hosting

- Status: Accepted · Date: 2026-12-21

## Decision
Vercel Hobby (web), Render Free (API), Supabase Free (Postgres + Storage; staging and production projects), Resend (email), Sentry (errors), Cloudflare Turnstile (anti-spam), GitHub Actions (CI, nightly backups, hourly jobs tick). Vercel and Render deploy through their own Git integrations.

## Known constraints (checked 2026-12)
- Vercel Hobby is for non-commercial use only — get written confirmation for this non-profit before production; fallback: Cloudflare Workers via OpenNext.
- Render Free sleeps after 15 min idle (~1 min wake), 750 h/month per workspace, no background workers → scheduled work runs from GitHub Actions; correctness never depends on cron.
- Render Free blocks outbound SMTP ports (25, 465, 587) → the API sends email through Resend's HTTP API; SMTP is only for local Mailpit.
- Render Free has no pre-deploy command → migrations and the seed run as the last build steps; if one fails, the deploy is cancelled.
- Vercel custom environments are a paid feature → the project's Production environment tracks `main` and serves as staging until H-07.
- Supabase Free: 500 MB DB, 1 GB storage, pauses after 7 days idle, no automatic backups → nightly encrypted `pg_dump` + monthly restore test. Dumps go to a private Cloudflare R2 bucket, not GitHub artifacts, because the repository is public. Staging only until H-07.

## Upgrade path
The only expected paid step is Render Starter if cold starts hurt real donors.
