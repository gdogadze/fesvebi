# 0002 — Monorepo with Next.js web and NestJS API

- Status: Accepted · Date: 2026-12-21

## Decision
pnpm workspaces + Turborepo with `apps/web` (Next.js App Router), `apps/api` (NestJS), `packages/shared` (Zod schemas, enums, money, state-machine table), `packages/api-client` (generated), `packages/config`.

The browser only talks to the web origin; Next.js `rewrites` proxy `/api/*` to the API, so auth cookies are first-party.

## Why not Next.js only
Financial logic (ledger, reconciliation, future provider webhooks) benefits from NestJS modules, DI and guards, and from a backend that is independent of the UI framework. The team knows NestJS.

## Consequences
+ Clear boundaries; shared types; independent deploys.
− Two deployables; API cold starts on free hosting (mitigated by ISR on public pages).
