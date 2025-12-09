#!/usr/bin/env bash

# scripts/generate_pdf_and_xlsx.sh

# Run CSV->XLSX and pentest md->pdf conversion

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

LOG="$REPO_ROOT/evidence/logs/step_final_convert.log"

mkdir -p "$(dirname "$LOG")"

echo "START $(date -u +"%Y-%m-%dT%H:%M:%SZ")" > "$LOG"

cd "$REPO_ROOT"



# CSV -> XLSX

if python3 scripts/csv_to_xlsx.py >> "$LOG" 2>&1; then

  echo "CSV->XLSX OK" >> "$LOG"

else

  echo "CSV->XLSX FAILED" >> "$LOG"

  exit 2

fi



# MD -> PDF

if command -v pandoc >/dev/null 2>&1; then

  pandoc docs/security/pentest_scope.md -o docs/security/pentest_scope.pdf >> "$LOG" 2>&1 || true

  echo "MD->PDF attempt logged" >> "$LOG"

else

  echo "pandoc missing; skip MD->PDF" >> "$LOG"

fi



echo "END $(date -u +"%Y-%m-%dT%H:%M:%SZ")" >> "$LOG"

echo "WROTE LOG: $LOG"

