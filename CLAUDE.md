@AGENTS.md

## Claude Code specifics
- To implement a GitHub issue by number, use the `implement-ticket` skill. For a link to an issue, epic or milestone, use `implement-from-link`.
- To build a whole milestone unattended, ticket after ticket, use the `epic-loop` skill. It merges its own PRs once every gate passes; no other skill merges.
- For every change to `schema.prisma` or raw SQL, use the `create-migration` skill.
- Before opening a PR that touches `apps/api/src/modules/{ledger,donations,disbursements,refunds}` or money utilities, run the `ledger-reviewer` subagent on the diff.
- Before opening a PR that touches logging, file uploads, posts, public API responses, reports, seed data or email templates, run the `privacy-reviewer` subagent on the diff.
- Before opening a PR that changes pages, components, styles or texts in `apps/web`, run the `ui-reviewer` subagent on the diff.
- Address every blocking finding from those reviewers before opening the PR; mention non-blocking ones in the PR description.
- Exception: ticket PRs of the `epic-loop` skill merge without these reviewers. All of them run once, on everything the loop merged, when the loop ends.
- Read the relevant section of `docs/technical-design.md` before planning; do not re-derive decisions recorded in `docs/adr/`.
