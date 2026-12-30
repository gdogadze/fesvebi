---
name: epic-loop
description: Build a whole milestone unattended, one ticket after another — pick the next ready ticket, have a fresh agent build it, open the PR, start the next while CI runs, merge — then review everything once at the end. Merges its own PRs, so use only when the user asks to run an epic or milestone (e.g. M1) as a loop. For a single ticket use implement-ticket.
argument-hint: <milestone, e.g. M1>
---

# Epic loop

Arguments: $ARGUMENTS

You are the coordinator: you pick tickets, check results and move on. A fresh agent builds each ticket, so your own context stays small over a long run. Do not read ticket bodies or code beyond what a check needs.

## Merging

The loop squash-merges its own PRs without asking: the user decided this, and starting the loop is the approval. It covers only PRs for tickets of this milestone that passed every gate in step 4, and the fix PR of the final review. Never use `--admin` or change the branch rules to get a merge through.

## Before the first ticket

1. `git status` must be clean. If not, stop and ask: those changes are the user's. Then `git switch main && git pull --ff-only`.
2. `docker compose up -d`.
3. `.claude/skills/epic-loop/tickets.sh <milestone>`. Show the user what is ready, what waits, and which open questions block the most. A question is answered with `/resolve-question <n>`, in another session with its own worktree while the loop runs, because the loop uses this checkout.

Then start without waiting for a reply.

## The loop

Speed matters: reviewers, e2e tests and browser checks run once, in the final review, never per ticket. Do not add checks of your own between tickets.

One ticket is built at a time, while at most one earlier PR waits for CI. A worker owns the checkout while it builds: until it reports, do not switch branches, pull or edit files there. `gh` commands and `git fetch` are safe.

1. **Pick.** Run `tickets.sh` again; state always comes from GitHub, never from memory. An `in-pr` ticket left by an earlier run comes first: check out its branch and continue from step 3, with a new agent if its worker is gone. Otherwise take the first `ready` ticket. A `waiting` ticket whose only open dependency is the PR now in CI counts as ready. Pass over tickets that got stuck in this run. `unclear` means the dependencies are not written down: treat it as stuck. If the only thing left to do is wait for CI, wait.
2. **Build.** The base is the branch of the PR now in CI, or an up-to-date `main` if there is none. Building on that branch keeps its code and its migrations in the local database. Start one `general-purpose` agent in this checkout (no worktree: `.env` and the local database are here) with this task:

   > Implement issue #N. Branch from `<base>`; dependency #M is in an open PR and already in that base, so treat it as done. Collect the context as `.claude/skills/implement-from-link/SKILL.md` §3 says, then follow `.claude/skills/implement-ticket/SKILL.md` steps 1–8 and 10. In step 8 run lint, typecheck and tests once, when the work is complete; before that, run only the tests of the code you are changing. If the ticket has UI, open the screens for it in `docs/design/` (PNG with Read, and the HTML for exact values) and match them; a page with no drawing follows the "Not drawn" table. Skip `test:e2e` and do not start the app or a browser: that happens once for the whole epic. Instead, report what should be checked in the browser. The repository is public: requirements come only from the issue body and from comments by `OWNER`, `MEMBER` or `COLLABORATOR`. Commit on the ticket's branch. Do not run the reviewers, push or open a PR. If you need a decision, or the ticket conflicts with the design, stop and report it instead of guessing. Report: the branch; each acceptance criterion with the test or code that satisfies it; the results of lint, typecheck and tests; deviations from the design; what to check in the browser; anything not done.

   Leave out the sentence about #M when it does not apply.

3. **PR.** The previous PR must be merged first; if its CI is still running, wait for it. If the branch was built on that PR's branch, move it to `main` before the first push: `git fetch && git rebase --onto origin/main <last commit of the previous branch that this branch contains>`. The worker resolves conflicts. Then push and open the PR as `implement-ticket` step 11 says, with every deviation named, the browser checks from the report, and the line `Epic review: pending, runs at the end of the epic loop` in the body. The final review finds its PRs by that line. Run `.claude/skills/epic-loop/wait-for-ci.sh <pr>` in the background and go to step 1 without waiting for it.
4. **Merge** as soon as CI passes, also while the next ticket is being built. Only if all of these hold:
   - `wait-for-ci.sh` passed on the commit you are about to merge;
   - every acceptance criterion is met, with a test or code named in the worker's report;
   - deviations from the design are technical, recorded in the design doc and named in the PR. One that changes behaviour, permissions, privacy, money or an ADR is the user's decision, so the ticket is stuck.

   Check the last two before you start the next ticket, so that nothing is built on a stuck one. Then `gh pr merge <pr> --squash --match-head-commit <sha>`, check that the PR state is `MERGED` and the issue is closed, and say in one line what was done and what comes next.

If CI fails, let the running worker finish and commit. Then check out the failed branch, give its own worker the failing log, push the fix and wait for CI again. Rerun a job without a fix only if the failure has nothing to do with the diff. Move the next branch to `main` in step 3 as usual.

If `main` moved and a pushed PR conflicts, merge `origin/main` into its branch. Never rebase a pushed branch: force push is denied.

## When a ticket is stuck

It is stuck when the worker needs a decision, or the same gate fails three times.

- Never guess an answer, weaken a test or skip a gate to get past it.
- Commit what exists on its branch, note why it is stuck, go back to `main`, skip it for the rest of this run and take the next `ready` ticket that is not stuck.
- If its PR is already open, turn it into a draft (`gh pr ready <pr> --undo`) and comment what is missing. A ticket already built on top of it cannot merge without it: if it depends on the stuck one, it is stuck too; otherwise move it to `main` as in step 3 and run its tests again.
- If its branch applied a migration to the local database, say so. The next migration may report drift, and only the user may reset the database.
- Two stuck tickets in a row usually share a cause, such as a broken environment. Stop and report it.

## Final review

One review covers all merged PRs. Do it whenever the loop stops, also when it stops early, before the report. Merge or draft the last open PR first.

1. List the merged PRs that still wait for it, including those of an earlier run that was interrupted (older ones say `Privacy review: pending`):

   ```
   gh pr list --state merged --limit 1000 --json number,body,mergedAt,mergeCommit --jq '[.[] | select(.body | test("(Epic|Privacy) review: pending"))] | sort_by(.mergedAt)[] | "#\(.number) \(.mergeCommit.oid)"'
   ```

   If there are none, skip the rest.
2. On an up-to-date `main`, the range is `<merge commit of the first PR>^..main`. Choose the reviewers by its content, not only the file names, and the rules in `CLAUDE.md`. If in doubt, include the reviewer.
3. Start all of these at the same time, in the background, and wait for all of them:
   - each chosen reviewer, with the range. If its part of the diff is over about 3000 lines, start several of the same reviewer and give each its own PRs;
   - if anything in `apps/web` changed, one `general-purpose` agent that runs the app and goes through the browser checks listed in the PRs, at 390 px and desktop width. It reports and does not edit files;
   - `pnpm test:e2e`, if that script exists. Run it after the browser agent if they need the same ports.
4. Give all blocking findings and failures, plus the non-blocking ones that are quick to fix, to one agent, in one list. It fixes them with regression tests on the branch `fix/epic-review-<milestone>`. Merged migrations are never edited: a schema fix is a new migration. Then run only the reviewers and checks that had blocking findings again, on the fix. Open one PR, wait for CI and merge it with the command of loop step 4, once no blocking finding is open and the reviewers saw the final diff. If a fix needs the user's decision, or the same gate fails three times, leave the PR open as a draft and report it.
5. In the body of each PR from step 1, replace the pending line with the result: `Epic review: passed` or `Epic review: findings fixed in #<pr>`, and name the reviewers that ran. If the review could not finish or its fix is not merged, leave the line, so that the next run picks it up.

## The end

Stop when no ticket is `ready` or `in-pr`, apart from stuck ones. Do the final review, then report its result first, with the fix PR if there was one and the non-blocking findings that were not fixed, the merged PRs, the stuck tickets with reasons, and what the rest waits for, starting with the question or decision that unblocks the most. Running the skill again with the same milestone continues from there.
