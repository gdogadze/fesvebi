---
name: implement-ticket
description: Implement one Fesvebi GitHub issue end to end — read the issue and design, plan, test first, implement, verify, run reviewers, open a PR. Use when asked to implement, work on, or pick up an issue/ticket number.
---

# Implement a ticket

Input: a GitHub issue number (e.g. `#42`). One issue → one branch → one PR.

1. **Read.** `gh issue view <n>`. Read the sections of `docs/technical-design.md` and ADRs it references, and the code in the modules it touches. If the ticket has UI, read `docs/design/README.md` and open the screens the issue lists. Check that the issues it depends on are closed; if not, stop and say which.
2. **Branch.** `git switch -c <type>/<n>-<slug>` from an up-to-date `main`.
3. **Plan.** Write a short plan: schema changes, shared schemas, API, UI, tests. Keep to the issue's scope (YAGNI). If the issue conflicts with the design doc, stop and ask.
4. **Shared first.** Add/adjust Zod schemas, enums and pure helpers in `packages/shared` with unit tests.
5. **Test first** for logic: write failing unit/property/integration tests for the acceptance criteria, then implement until green. Financial code must follow the ledger rules in `AGENTS.md`.
6. **API.** Prisma migration if needed (`create-migration` skill) → service → controller with guards, `createZodDto`, `@Audited` → integration tests (auth, cross-tenant, validation, idempotency). Then `pnpm gen:api`.
7. **Web.** Route + feature components using generated hooks and shared schemas; strings in `messages/ka.json`; mobile-first and accessible. Match the screens in `docs/design/`.
8. **Verify.** `pnpm lint && pnpm typecheck && pnpm test` (and `pnpm test:e2e` if a user flow changed). Run the app and exercise the flow if UI changed.
9. **Review.** Run the `ledger-reviewer`, `privacy-reviewer` and `ui-reviewer` subagents that apply per `CLAUDE.md`. Fix blocking findings.
10. **Docs.** If behaviour differs from the design doc, update it (and ADRs) in this PR.
11. **PR.** Conventional Commit title; body: `Closes #<n>`, summary, how tested, deviations, reviewer results. Do not merge.
