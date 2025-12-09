#!/usr/bin/env bash

# scripts/git_snapshot_and_tag.sh

# Idempotent: initializes repo if needed, commits all files, creates branch snapshot/release,

# tags with timestamp, and writes branch+commit to evidence/logs/step_00_setup.log

#

# Usage:

#   bash scripts/git_snapshot_and_tag.sh

#

# Requires: git installed. Safe to run multiple times.



set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

LOG_DIR="$REPO_ROOT/evidence/logs"

mkdir -p "$LOG_DIR"



cd "$REPO_ROOT"



# init git if missing

if [ ! -d ".git" ]; then

  git init

  echo "$(date -u +"%Y-%m-%dT%H:%M:%SZ") - git init done" >> "$LOG_DIR/step_00_setup.log"

fi



# set user if not set (local-only)

git config user.email >/dev/null 2>&1 || git config user.email "auto@local"

git config user.name >/dev/null 2>&1 || git config user.name "Auto Snapshot"



# add all changes

git add -A

# commit if changes present

if git diff --cached --quiet; then

  echo "$(date -u +"%Y-%m-%dT%H:%M:%SZ") - No changes to commit" >> "$LOG_DIR/step_00_setup.log"

else

  git commit -m "chore(snapshot): evidence pack snapshot $(date -u +"%Y-%m-%dT%H:%M:%SZ")"

  echo "$(date -u +"%Y-%m-%dT%H:%M:%SZ") - Committed snapshot" >> "$LOG_DIR/step_00_setup.log"

fi



# create or checkout snapshot branch

BRANCH="snapshot/release"

git checkout -B "$BRANCH"

CURRENT_COMMIT=$(git rev-parse HEAD)

git_tag="snapshot-$(date -u +%Y%m%d-%H%M%S)"

# create tag (force update if exists)

git tag -f "$git_tag" "$CURRENT_COMMIT"



# write final details

{

  echo "branch: $BRANCH"

  echo "commit: $CURRENT_COMMIT"

  echo "tag: $git_tag"

  echo "timestamp: $(date -u +"%Y-%m-%dT%H:%M:%SZ")"

} >> "$LOG_DIR/step_00_setup.log"



echo "WROTE: $LOG_DIR/step_00_setup.log"

echo "branch: $BRANCH"

echo "commit: $CURRENT_COMMIT"

echo "tag: $git_tag"

