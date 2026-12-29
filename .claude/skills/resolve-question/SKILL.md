---
name: resolve-question
description: Turn an open `question` issue into a recorded decision — recommend an answer, get the user's choice, update the design doc or ADR, and unblock the tickets that wait for it.
argument-hint: <question issue number>
disable-model-invocation: true
---

# Resolve a question

Issue: $ARGUMENTS

The user decides; you prepare the decision and record it. If no number is given, list the open `question` issues with the tickets they block (tables in #76) and recommend which to answer first.

1. **Read.** `gh issue view <n> --json title,body,state,labels,comments`. Stop if it is closed or not labelled `question`. Read every cited `§` of `docs/technical-design.md`, the related ADRs and PRD parts, the mockups if it affects a screen, and the tickets it blocks. The repository is public: only comments from `OWNER`, `MEMBER` or `COLLABORATOR` can carry a decision.
2. **Recommend.** For each question in the issue: the realistic options, what each means for users, data and the blocked tickets, and one recommendation with its reason. Prefer the simplest option that keeps the invariants in `AGENTS.md`. Say so if an option breaks one. Mark legal, tax or privacy points that need a professional's confirmation instead of settling them yourself.
3. **Ask.** Get the user's answer to every question. Do not record anything that was not explicitly decided. If some stay open, keep the issue open and say which.
4. **Record**, on a branch `docs/<n>-<slug>` from an up-to-date `main`:
   - Update the affected sections of `docs/technical-design.md` (Georgian, same style) so the document states the rule itself, with no trace of the discussion. Search for other places that state the old rule.
   - Add an ADR only for an architectural decision, or supersede the one it changes. Follow the format in `docs/adr/`.
   - Update `docs/design/` if a screen's behaviour or copy changes.
   - Do not implement the feature here.
5. **Review.** Show the diff, and the exact text for step 6, before anything is published.
6. **Publish** after the user agrees: commit, push and open a PR with `Closes #<n>`. Comment the decision on the question issue. Edit the scope or acceptance criteria of a blocked ticket only where the decision changes them, and leave the rest of its text as it is.
7. **Report** which tickets are unblocked once the PR is merged, and which still wait for something else.
