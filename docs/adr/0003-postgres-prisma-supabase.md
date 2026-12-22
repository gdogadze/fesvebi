# 0003 — PostgreSQL on Supabase with Prisma

- Status: Accepted · Date: 2026-12-21

## Context
MongoDB was considered. NestJS supports both well. The data is strongly relational (school → program → round → pledge → ledger entry → disbursement) and correctness depends on uniqueness, foreign keys, transactions and aggregate queries.

## Decision
- PostgreSQL, hosted on **Supabase** (free tier) — used for Postgres and Storage only. Supabase Auth, RLS and PostgREST are **not** used; all access goes through the NestJS API.
- Prisma as ORM; raw SQL migrations for triggers (append-only ledger/audit), CHECK constraints and `pg_trgm`.
- Local development uses plain Postgres in Docker.

## Consequences
+ DB-level guarantees for money invariants; simple reporting with SQL.
− Supabase Free has no automatic backups and pauses after 7 days of inactivity → nightly encrypted `pg_dump` via GitHub Actions to a private Cloudflare R2 bucket (ADR 0007).
