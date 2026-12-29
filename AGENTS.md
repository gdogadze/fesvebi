# AGENTS.md — Fesvebi

Canonical rules for every coding agent (Claude Code, Codex, Cursor, …) and human contributor.
Source of truth for *what* to build: `docs/technical-design.md` (Georgian) and `docs/adr/`. For how the UI looks and what it says: `docs/design/README.md`. Product context: `fesvebi-prd.md`.

## What this is
A non-profit platform where donors fund cash scholarships at Georgian public schools. Donors pledge to a school's scholarship **round**, transfer money by bank **directly to the recipient** (school or partner), the recipient's accountant confirms receipt, and every lari is reported publicly through an append-only **ledger**. The platform never holds money.

## Repo map
```
apps/web        Next.js App Router — public pages (ISR), donor/school/operator panels
apps/api        NestJS — domain modules in src/modules/*, Prisma schema in prisma/
packages/shared Zod schemas, enums, money utils, round transitions table, permissions
packages/api-client  orval-generated — NEVER edit by hand (run `pnpm gen:api`)
packages/config tsconfig / eslint / prettier presets
docs/           technical design, ADRs, architecture.excalidraw, design/ (UI rules, screens, logo)
```

## Commands
```
pnpm install
docker compose up -d          # postgres, minio, mailpit
pnpm dev                      # web + api
pnpm lint | pnpm typecheck | pnpm format
pnpm test                     # unit + integration (Testcontainers needs Docker)
pnpm test:e2e                 # Playwright
pnpm gen:api                  # regenerate packages/api-client from OpenAPI
pnpm --filter api prisma migrate dev --name <name>
```
Run `pnpm lint && pnpm typecheck && pnpm test` before declaring work done.

## Non-negotiable invariants
1. **Money is `bigint` tetri.** Never `number`, `float`, `Decimal` for amounts. JSON carries money as a string. Use `packages/shared/money` for parsing/formatting.
2. **The ledger is append-only.** No UPDATE/DELETE on `ledger_entry` (a DB trigger enforces it). Fix mistakes with a `CORRECTION` entry.
3. **Only `LedgerService` writes ledger entries.** Other modules call it.
4. **Every financial write is idempotent** (`Idempotency-Key` header → unique `idempotencyKey`).
5. **Pending pledges never count** toward public totals. Public numbers come only from the ledger.
6. **Balances never go negative per fund origin** (`NEW`, `CARRIED`); carried funds are never carried again.
7. **No child personal data anywhere** — not in the DB, logs, fixtures, test names, screenshots or seed data. No names, IDs, photos, classes, family details.
8. **Round terms are frozen** once the first pledge exists.
9. **Every school-scoped query filters by `schoolId`** from the session's active organization. Add a cross-tenant test for every new school endpoint.
10. **All web UI text lives in `apps/web/messages/ka.json`.** No hard-coded Georgian or English strings in components. API errors return stable `code`s that the web translates. Email text, subject included, lives in the React Email templates of the `notifications` module; services pass only data.
11. Never log emails, IBANs, cookies, tokens or `publicName` (pino redact list).

## Principles
- **YAGNI:** build only what the current ticket needs. No speculative abstractions, options or layers. If you think something is missing, note it in the PR instead of building it.
- **DRY:** one definition per rule. Validation lives in Zod schemas in `packages/shared`, used by both web and api. The round transitions table lives in `packages/shared` and drives both API checks and UI buttons.
- **Clean code:** small functions, intention-revealing names, no dead code, no commented-out code, comments explain *why* not *what*. Prefer early returns. No `any`; no non-null `!` without a reason.
- Code, comments, identifiers, commits, PRs and issues are in **English**. UI copy is Georgian (in `ka.json`).

## Backend conventions (apps/api)
- One folder per module: `*.module.ts`, `*.controller.ts` (HTTP only), `*.service.ts` (logic, Prisma directly), `dto/`, `*.spec.ts`, `*.e2e-spec.ts`.
- No repository layer except `ledger` (`LedgerRepository`).
- Modules talk only via exported services; no circular imports.
- DTOs: `createZodDto(schemaFromShared)`. Response schemas are declared too.
- Guards: `@Public()`, `@RequirePlatformRole('OPERATOR')`, `@RequireSchoolRole(...)`. Default is authenticated.
- Mutations by school/operator users are audited (`@Audited('<entity>.<action>')`).
- Side effects (email, revalidate) go through domain events emitted **after** the transaction commits. Financial logic never depends on events.
- Error format: `{ type, title, status, code, detail?, errors? }`.

## Frontend conventions (apps/web)
- `app/` holds routes and composition only; logic lives in `src/features/<feature>/`.
- Public pages are Server Components with ISR + cache tags; panels are Client Components with TanStack Query hooks from `@fesvebi/api-client`.
- Forms: shadcn `<Form>` + react-hook-form + `zodResolver(sharedSchema)`.
- Before building or changing a page, open its screen in `docs/design/` (the README maps screens to routes and tickets).
- Colours: only theme classes (`bg-primary`, `text-muted-foreground`, …). The values live in the palette in `globals.css` and nowhere else; ESLint enforces it.
- shadcn components in `src/components/ui/` are generated — customize via the theme in `globals.css`, not by forking unless necessary.
- Mobile-first, WCAG AA: labels on every input, keyboard reachable, visible focus, `aria-live` for async status.
- Money: `formatGel(tetri)` / `parseGelToTetri(input)` only.

## Database
- Change `prisma/schema.prisma` and create a migration in the same PR. Triggers/CHECKs/indexes go in raw SQL migration files.
- Migrations are forward-only and backward-compatible with the previous deploy (expand → migrate → contract).

## Testing
- Financial code (ledger, donations, disbursements, refunds, carryover): **test first**, property tests with fast-check for invariants, coverage ≥ 90%.
- Every endpoint: integration test against real Postgres (Testcontainers) covering auth, cross-tenant access, validation, idempotency.
- Bug fixes ship with a regression test.
- Test data: use factories in `apps/api/test/factories`; never realistic child data.

## Workflow
- One GitHub issue = one branch = one PR. Branch: `<type>/<issue-number>-<slug>` (e.g. `feat/42-pledge-create`).
- Conventional Commits (`feat(donations): …`, `fix(ledger): …`). PR title is a Conventional Commit; squash merge.
- PR description: link the issue (`Closes #N`), what changed, how it was tested, any deviation from the design doc.
- If the design doc is wrong or incomplete, update `docs/technical-design.md` (and add/supersede an ADR for architectural changes) in the same PR, and say so.
- Never commit secrets; `.env.example` lists every variable.
