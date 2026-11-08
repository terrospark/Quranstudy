#!/usr/bin/env bash
# Runs the database tests with psql. Every test file raises an exception on failure.
#   Supabase local:  ./supabase/run-tests.sh postgresql://postgres:postgres@127.0.0.1:54322/postgres
#   Plain Postgres:  SHIM=1 ./supabase/run-tests.sh postgresql://postgres@localhost:5432/jariya_test
set -euo pipefail
DB_URL="${1:?usage: run-tests.sh <database-url>}"
DIR="$(cd "$(dirname "$0")" && pwd)"
if [[ "${SHIM:-0}" == "1" ]]; then
  psql "$DB_URL" -q -v ON_ERROR_STOP=1 -f "$DIR/tests/local/00_supabase_shim.sql"
  for m in "$DIR"/migrations/*.sql; do psql "$DB_URL" -q -v ON_ERROR_STOP=1 -f "$m"; done
fi
for t in "$DIR"/tests/database/*.test.sql; do
  echo "• $(basename "$t")"
  psql "$DB_URL" -q -v ON_ERROR_STOP=1 -f "$t"
done
echo "All database tests passed."
