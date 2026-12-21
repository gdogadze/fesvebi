@AGENTS.md

## Claude Code specifics
- To implement a GitHub issue, use the `implement-ticket` skill (`.claude/skills/implement-ticket`).
- Before opening a PR that touches `apps/api/src/modules/{ledger,donations,disbursements,refunds}` or money utilities, run the `ledger-reviewer` subagent on the diff.
- Before opening a PR that touches logging, file uploads, posts, public API responses, reports, seed data or email templates, run the `privacy-reviewer` subagent on the diff.
- Address every blocking finding from those reviewers before opening the PR; mention non-blocking ones in the PR description.
- Read the relevant section of `docs/technical-design.md` before planning; do not re-derive decisions recorded in `docs/adr/`.
