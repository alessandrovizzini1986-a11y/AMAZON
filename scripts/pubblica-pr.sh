#!/bin/bash
# Pubblica il ramo su cui si è: push, pull request verso main, attesa del controllo «build-and-test», squash merge.
# Uso: scripts/pubblica-pr.sh "titolo" <file con il corpo della PR>   (il commit è già fatto; serve gh con accesso al repo)
# Se il controllo fallisce non unisce niente e lo dice: si corregge e si rilancia. Nel corpo niente importi né nomi di persone.
set -e
cd "$(git rev-parse --show-toplevel)"
REPO=alessandrovizzini1986-a11y/AMAZON
RAMO=$(git rev-parse --abbrev-ref HEAD)
[ "$RAMO" = "main" ] && { echo "Sei su main: crea prima un ramo."; exit 1; }
[ -f "$2" ] || { echo "Manca il file con il corpo della PR."; exit 1; }
T=$(mktemp)
git push -q -u origin "$RAMO"
python3 - "$1" "$2" "$RAMO" "$T" <<'PY'
import json, sys
json.dump({"title": sys.argv[1], "head": sys.argv[3], "base": "main", "body": open(sys.argv[2]).read().rstrip()}, open(sys.argv[4], "w"))
PY
N=$(gh api repos/$REPO/pulls --method POST --input "$T" --jq .number); echo "PR $N"; H=$(git rev-parse HEAD)
for i in $(seq 1 60); do
  r=$(gh api repos/$REPO/commits/$H/check-runs --jq '[.check_runs[]|select(.name=="build-and-test")|.status+":"+(.conclusion//"")]|join(",")')
  case "$r" in completed:*) break;; esac; sleep 15
done
echo "$r"
[ "$r" = "completed:success" ] || { echo "Il controllo non è passato: niente unito."; exit 2; }
gh api repos/$REPO/pulls/$N/merge --method PUT -f merge_method=squash -f sha=$H --jq .merged
git fetch -q origin main && git diff --quiet HEAD origin/main && git checkout -q -B "$RAMO" origin/main && git push -q --force-with-lease -u origin "$RAMO" && git log --oneline -1
