#!/usr/bin/env bash
set -Eeuo pipefail

summary="${GITHUB_STEP_SUMMARY:-/dev/null}"
: > "$summary"
printf '# Migration runtime validation\n\n' >> "$summary"
printf 'Target: ephemeral local Supabase stack only. No linked project, hosted URL, token, or secret is configured.\n\n' >> "$summary"

# Throwaway local CLI database (default local credentials, not a real secret).
DB_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres"

redact() {
  sed -E 's/sb_(publishable|secret)_[A-Za-z0-9_-]+/[REDACTED]/g; s/eyJ[A-Za-z0-9_-]{10,}(\.[A-Za-z0-9_-]+)*/[REDACTED]/g; s/[0-9a-f]{32,}/[REDACTED]/g'
}

fail_summary() {
  local code=$?
  printf '\n## Result: FAILED\n\nThe local migration runtime validation stopped at: `%s` (exit %s).\n' "${CURRENT_CHECK:-initialization}" "$code" >> "$summary"
  exit "$code"
}
trap fail_summary ERR

run_check() {
  local label="$1"
  shift
  CURRENT_CHECK="$label"
  printf '\n### %s\n' "$label"
  printf '\n### %s\n\n' "$label" >> "$summary"
  local output clean
  if output=$("$@" 2>&1); then
    clean=$(printf '%s\n' "$output" | redact)
    printf '%s\n' "$clean"
    printf '```text\n%s\n```\n\n' "$clean" >> "$summary"
  else
    local status=$?
    clean=$(printf '%s\n' "$output" | redact)
    printf '%s\n' "$clean"
    printf '**FAILED** (exit %s)\n\n```text\n%s\n```\n\n' "$status" "$clean" >> "$summary"
    return "$status"
  fi
}

run_sql() {
  local label="$1"
  local file="$2"
  run_check "$label" psql "$DB_URL" -X -v ON_ERROR_STOP=1 -f "$file"
}

run_local_start() {
  local label='Start disposable local Supabase stack'
  CURRENT_CHECK="$label"
  printf '\n### %s\n' "$label"
  printf '\n### %s\n\n' "$label" >> "$summary"
  local output clean
  if output=$(supabase start 2>&1); then
    printf 'Local stack started (output hidden to avoid printing local keys).\n'
    printf 'Local stack started (output hidden).\n\n' >> "$summary"
  else
    local status=$?
    clean=$(printf '%s\n' "$output" | redact)
    printf '%s\n' "$clean"
    printf '**FAILED** (exit %s)\n\n```text\n%s\n```\n\n' "$status" "$clean" >> "$summary"
    return "$status"
  fi
}

if ! command -v psql >/dev/null 2>&1; then
  sudo apt-get update -qq
  sudo apt-get install -y -qq postgresql-client
fi

run_check 'Supabase CLI version' supabase --version
run_local_start
run_check 'Reset local database through migration 007 only' supabase db reset --local --version 20261202120007 --no-seed
run_sql 'Migrations 001-007: PostGIS, Storage catalog, rate limit and document review checks' supabase/tests/step546b_pre008.sql
run_sql 'Seed synthetic legacy address for migration 008' supabase/tests/step546b_seed_legacy_address.sql
run_check 'Apply pending migration 008 alone to local stack' supabase migration up --local
run_sql 'Migration 008: address preservation, privacy, and grants contract checks' supabase/tests/step546b_post008.sql

CURRENT_CHECK='all checks'
printf '\n## Result: PASSED\n\nMigrations 001–007 ran on the disposable local stack; migration 008 was applied separately after seeding synthetic legacy address data. All SQL assertions passed.\n' >> "$summary"
printf '\nRuntime migration validation passed.\n'
