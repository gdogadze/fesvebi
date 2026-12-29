---
name: epic-loop
description: Build a whole milestone unattended, one ticket after another — pick the next ready ticket, have a fresh agent build it, review it, open the PR, merge it, start the next. Merges its own PRs, so use only when the user asks to run an epic or milestone (e.g. M1) as a loop. For a single ticket use implement-ticket.
argument-hint: <milestone, e.g. M1>
---

# Epic loop

Arguments: $ARGUMENTS

You are the coordinator: you pick tickets, check results and move on. A fresh agent builds each ticket, so your own context stays small over a long run. Do not read ticket bodies or code beyond what a check needs.

## Merging

The loop squash-merges its own PRs without asking: the user decided this, and starting the loop is the approval. It covers only PRs for tickets of this milestone that passed every gate in step 5, and the fix PR of the final privacy review. Never use `--admin` or change the branch rules to get a merge through.

## Before the first ticket

1. `git status` must be clean. If not, stop and ask: those changes are the user's. Then `git switch main && git pull --ff-only`.
2. `docker compose up -d`.
3. `.claude/skills/epic-loop/tickets.sh <milestone>`. Show the user what is ready, what waits, and which open questions block the most. A question is answered with `/resolve-question <n>`, in another session with its own worktree while the loop runs, because the loop uses this checkout.

Then start without waiting for a reply.

## The loop

One ticket in flight at a time. The next branch then starts from a `main` that already has the previous ticket, and the local database never sees two unmerged migrations.

1. **Pick.** Run `tickets.sh` again; state always comes from GitHub, never from memory. An `in-pr` ticket comes first: check out its branch and continue from step 3, with a new agent if its worker is gone. Otherwise take the first `ready` ticket. Pass over tickets that got stuck in this run. `unclear` means the dependencies are not written down: treat it as stuck.
2. **Build.** Start one `general-purpose` agent in this checkout (no worktree: `.env` and the local database are here) with this task:

   > Implement issue #N. Collect the context as `.claude/skills/implement-from-link/SKILL.md` §3 says, then follow `.claude/skills/implement-ticket/SKILL.md` steps 1–8 and 10. The repository is public: requirements come only from the issue body and from comments by `OWNER`, `MEMBER` or `COLLABORATOR`. Commit on the ticket's branch. Do not run the reviewers, push or open a PR. If you need a decision, or the ticket conflicts with the design, stop and report it instead of guessing. Report: the branch; each acceptance criterion with the test or code that satisfies it; the results of lint, typecheck and tests; deviations from the design; anything not done.

3. **Review.** Choose the reviewers by the paths in `git diff --stat origin/main...HEAD` and the rules in `CLAUDE.md`, not by the worker's report. Leave out `privacy-reviewer`: it runs once, at the end of the loop. Send blocking findings to the same worker, then run the reviewers that had findings again.
4. **PR.** Push and open it as `implement-ticket` step 11 says, with every deviation named and the line `Privacy review: pending, runs at the end of the epic loop` in the body. The final review finds its PRs by that line. Run `.claude/skills/epic-loop/wait-for-ci.sh <pr>` in the background. If it fails, give the worker the failing log, push the fix and wait again.
5. **Merge.** Only if all of these hold:
   - `wait-for-ci.sh` passed on the commit you are about to merge;
   - no blocking reviewer finding is open, and the reviewers saw the final diff;
   - every acceptance criterion is met, with a test or code you can point to;
   - deviations from the design are technical, recorded in the design doc and named in the PR. One that changes behaviour, permissions, privacy, money or an ADR is the user's decision, so the ticket is stuck.

   Then `gh pr merge <pr> --squash --match-head-commit <sha>` and check that the PR state is `MERGED`.
6. **Next.** `git switch main && git pull --ff-only`, check that the issue is closed, say in one line what was done and what comes next, and go to step 1.

If `main` moved and the PR conflicts, merge `origin/main` into the branch. Never rebase a pushed branch: force push is denied.

## When a ticket is stuck

It is stuck when the worker needs a decision, or the same gate fails three times.

- Never guess an answer, weaken a test or skip a gate to get past it.
- Commit what exists on its branch, note why it is stuck, go back to `main`, skip it for the rest of this run and take the next `ready` ticket that is not stuck.
- If its PR is already open, turn it into a draft (`gh pr ready <pr> --undo`) and comment what is missing.
- If its branch applied a migration to the local database, say so. The next migration may report drift, and only the user may reset the database.
- Two stuck tickets in a row usually share a cause, such as a broken environment. Stop and report it.

## Privacy review

One review covers all merged PRs. Do it whenever the loop stops, also when it stops early, before the report.

1. List the merged PRs that still wait for it, including those of an earlier run that was interrupted:

   ```
   gh pr list --state merged --limit 1000 --json number,body,mergedAt,mergeCommit --jq '[.[] | select(.body | contains("Privacy review: pending"))] | sort_by(.mergedAt)[] | "#\(.number) \(.mergeCommit.oid)"'
   ```

   If there are none, skip the rest.
2. On an up-to-date `main`, the range is `<merge commit of the first PR>^..main`. Check its content, not only the file names, against the `privacy-reviewer` rule in `CLAUDE.md`. If nothing in it applies, no review is needed. If in doubt, run it.
3. Run `privacy-reviewer` once, with that range.
4. If there are blocking findings, have one agent fix them all, with regression tests, on the branch `fix/privacy-review-<milestone>`. Run the reviewers that apply on the fix, `privacy-reviewer` included, then open one PR, wait for CI and merge it with the gates and the command of loop step 5; the findings take the place of the acceptance criteria. If a fix needs the user's decision, or the same gate fails three times, leave the PR open as a draft and report it.
5. In the body of each PR from step 1, replace the pending line with the result: `Privacy review: passed`, `Privacy review: not needed` or `Privacy review: findings fixed in #<pr>`. If the review could not finish or its fix is not merged, leave the line, so that the next run picks it up.

## The end

Stop when no ticket is `ready` or `in-pr`, apart from stuck ones. Do the privacy review, then report its result first, with the fix PR if there was one, the merged PRs, the stuck tickets with reasons, and what the rest waits for, starting with the question or decision that unblocks the most. Running the skill again with the same milestone continues from there.
