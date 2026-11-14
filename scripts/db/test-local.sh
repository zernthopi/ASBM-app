#!/usr/bin/env bash
# Teste migrations + config + droits sur un Postgres nu (sans Docker).
# Usage : PGURL=postgres://postgres@localhost:54329/postgres scripts/db/test-local.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${PGURL:?définir PGURL}"
BASE=asbm_test_$$
psql "$PGURL" -qtAc "create database $BASE" >/dev/null
trap 'psql "$PGURL" -qtAc "drop database if exists $BASE" >/dev/null' EXIT
URL="${PGURL%/*}/$BASE"
run() { psql "$URL" -q -v ON_ERROR_STOP=1 "$@"; }
run -f scripts/db/supabase-stub.sql
for f in supabase/migrations/*.sql; do run -f "$f"; done
npx tsx scripts/config/build.ts >/dev/null
run -f supabase/seed/config.sql
run -c "select public.generer_seances() as seances_generees"
status=0
for t in supabase/tests/*.sql; do
  out=$(psql "$URL" -X -q -tA -f "$t" 2>&1) || status=1
  echo "$out" | grep -E '^(not ok|ok|# )' || true
  echo "$out" | grep -q '^not ok' && status=1
  echo "$out" | grep -qi 'error' && { echo "$out" | grep -i error; status=1; }
done
exit $status
