# 0005 — Better Auth inside NestJS; schools as organizations

- Status: Accepted · Date: 2026-12-21

## Decision
- Better Auth mounted in the NestJS API (`/api/auth/*`), Prisma adapter, same database.
- Donors: optional account via email and password, Google, or an email magic link. Guest donations allowed; guest pledges are linked on sign-up with the same verified email.
- Schools: Better Auth `organization` plugin — one organization per school; member roles `SCHOOL_ADMIN`, `SCHOOL_ACCOUNTANT`; invitation only.
- Operators: `user.platformRole = OPERATOR`, assigned by CLI; TOTP 2FA mandatory.

## Amendment (2026-12-30)
Email and password sign-in was added, because a link by email for every sign-in is too slow for regular users. A new address must be confirmed before the first session, and a password changes only through a link to the mailbox. Magic links stay as a second way in.

## Alternatives
Supabase Auth (no built-in org/role/invitation model; would split identity from our API), Clerk (third-party data custody, vendor lock-in), Passport + custom (more code).

## Consequences
+ Users stay in our DB; org/invite model out of the box; free.
− We own session security and upgrades.
