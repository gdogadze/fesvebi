#!/usr/bin/env bash
# Waits until the required checks of a pull request finish.
# Usage: wait-for-ci.sh <pr>. Exit 0: all passed. Exit 1: failed, conflict or timeout.
# `gh pr checks --watch` is not enough: GitHub registers the `CI` check only after the other jobs
# finish, so the watch can end before that check exists.
set -euo pipefail

pr="${1:?usage: wait-for-ci.sh <pr number>}"
required=("CI" "PR title")
attempts="${CI_WAIT_ATTEMPTS:-90}"

result_of() {
  jq -r --arg name "$1" '[.[] | select(.name == $name) | .bucket][0] // "pending"' <<<"$checks"
}

for ((i = 0; i < attempts; i++)); do
  # A pending or failed check makes gh exit non-zero although the output is valid.
  checks=$(gh pr checks "$pr" --json name,bucket 2>/dev/null || true)
  checks="${checks:-[]}"

  passed=0
  for name in "${required[@]}"; do
    case "$(result_of "$name")" in
      pass) passed=$((passed + 1)) ;;
      pending) ;;
      *) echo "failed: $name"; gh pr checks "$pr" || true; exit 1 ;;
    esac
  done
  if ((passed == ${#required[@]})); then echo "passed"; exit 0; fi

  # GitHub does not run the checks of a PR that conflicts with its base.
  if [ "$(gh pr view "$pr" --json mergeable --jq .mergeable 2>/dev/null || true)" = CONFLICTING ]; then
    echo "conflict with the base branch"; exit 1
  fi
  sleep 20
done
echo "timeout: required checks did not finish"; exit 1
