---
name: create-migration
description: Create a Prisma migration for apps/api safely, including raw SQL that Prisma does not generate (append-only triggers, CHECK constraints, pg_trgm and partial indexes), deploy compatibility and database tests. Use whenever schema.prisma changes or a trigger, CHECK or special index is needed.
argument-hint: <what changes>
---

# Create a migration

Change: $ARGUMENTS

Migrations run on staging at the end of the Render build, while the previous version still serves traffic. They only go forward.

1. **Design.** Read §6.2 of `docs/technical-design.md`, including the list of extra database protection below the schema sketch, and the ticket. Add only what the ticket needs. Money columns are `BigInt` tetri. No column may hold a child's data.
2. **Schema.** Edit `apps/api/prisma/schema.prisma`, then `pnpm --filter api prisma format`.
3. **Generate without applying.** Start Postgres with `docker compose up -d`, then:
   `pnpm --filter api prisma migrate dev --create-only --name <snake_case_name>`
   Use this for SQL-only migrations too; it creates an empty file. If Prisma wants to reset the database, stop and ask. Never edit a migration that is already on `main`; add a new one.
4. **Add the raw SQL** to the generated file. Use the real table and column names from the generated SQL or `@@map`/`@map`, and add a short comment on why it is there.
   - *Append-only table:* a function that raises an exception and a `BEFORE UPDATE OR DELETE` row trigger. `TRUNCATE` does not fire row triggers, so add a `BEFORE TRUNCATE` statement trigger as well. If an earlier migration already has the function, reuse it.
   - *CHECK* constraints for rules that must hold for each row.
   - *Search:* `CREATE EXTENSION IF NOT EXISTS pg_trgm` before the GIN index.
5. **Check compatibility** with the code that is live now:
   - A new required column needs a default, or goes nullable → backfill → `NOT NULL` in a later deploy.
   - Rename or drop in steps (expand → migrate → contract), never in one PR.
   - Adding a constraint must not fail on rows that already exist.
   - Name any statement that locks or rewrites a table that has data.
6. **Apply and check drift.** `pnpm --filter api prisma migrate dev`, then `pnpm --filter api prisma generate`. Read the SQL once more: Prisma may try to drop objects it does not know. CI runs `check:migrations` against an empty database.
7. **Test** against real Postgres with `createTestApp()` from `apps/api/test`. For each trigger or CHECK, prove that the forbidden statement fails through raw SQL, not only through Prisma, and that a valid insert works. Add or update the factory.
8. **Verify.** `pnpm lint && pnpm typecheck && pnpm test`.

Report the migration name, the raw SQL you added, and any follow-up migration that a later deploy needs.
