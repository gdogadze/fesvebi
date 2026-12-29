#!/usr/bin/env bash
# Prints the state of every ticket and open question in a milestone, in build order.
# Usage: tickets.sh M1
# State comes from GitHub on every run, so an interrupted loop continues where it stopped.
set -euo pipefail

milestone="${1:?usage: tickets.sh <milestone, e.g. M1>}"

issues=$(gh issue list --state all --limit 1000 --json number,title,state,labels,milestone,body)
# A fork can name its branch anything, so only branches of this repository count.
prs=$(gh pr list --state open --limit 100 --json number,headRefName,isCrossRepository)

printf '%s\n%s\n' "$issues" "$prs" | jq -rs --arg milestone "$milestone" '
  def is_question: any(.labels[]; .name == "question");
  def dependencies:
    (.body | split("### Depends on")) as $parts
    | if ($parts | length) < 2 then null
      else [$parts[1] | split("\n### ")[0] | scan("#([0-9]+)")[0] | tonumber] | unique end;
  def refs: map("#\(.)") | join(" ");

  .[0] as $issues | .[1] as $prs
  | ($issues | map({key: "\(.number)", value: .state}) | from_entries) as $states
  | [$prs[] | select(.isCrossRepository | not)
     | (.headRefName | capture("^[a-z]+/(?<n>[0-9]+)-")?) as $branch
     | {key: $branch.n, value: .number}] | from_entries as $open_prs
  | [$issues[] | select((.milestone.title // "") | startswith($milestone + " "))] | sort_by(.number) as $all
  | if ($all | length) == 0 then error("no issues in milestone \($milestone)") else . end
  | [$all[] | select(is_question | not) | . + {deps: dependencies}] as $tickets
  | ($tickets[]
     | [(.deps // [])[] | select($states["\(.)"] != "CLOSED")] as $open
     | if .state == "CLOSED" then "done      #\(.number) \(.title)"
       elif $open_prs["\(.number)"] then "in-pr     #\(.number) \(.title) -> PR \($open_prs["\(.number)"])"
       elif .deps == null then "unclear   #\(.number) \(.title) -> no \"Depends on\" section"
       elif ($open | length) > 0 then "waiting   #\(.number) \(.title) -> \($open | refs)"
       else "ready     #\(.number) \(.title)" end),
    ($all[] | select(is_question and .state == "OPEN") | .number as $q
     | "question  #\($q) \(.title) -> blocks \([$tickets[] | select((.deps // []) | index($q)) | .number] | refs)")
'
