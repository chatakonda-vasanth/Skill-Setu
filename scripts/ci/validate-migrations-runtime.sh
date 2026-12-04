#!/usr/bin/env bash
set -Eeuo pipefail

summary="${GITHUB_STEP_SUMMARY:-/dev/null}"
: > "$summary"
printf '# Migration runtime validation\n\n' >> "$summary"
printf 'Target: ephemeral local Supabase stack only. No linked project or hosted database is configured.\n\n' >> "$summary"

CURRENT_CHECK='initialization'
FAILURE_SUMMARY_WRITTEN=false
LOCAL_DB_URL=''

redact() {
  sed -E \
    -e 's/sb_(publishable|secret)_[A-Za-z0-9_-]+/[REDACTED_SUPABASE_KEY]/g' \
    -e 's/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}(\.[A-Za-z0-9_-]{10,})?/[REDACTED_JWT]/g' \
    -e 's#postgres(ql)?://[^[:space:]"'"'"'<>]+#[REDACTED_DB_URL]#g' \
    -e 's/((ANON_KEY|SERVICE_ROLE_KEY|JWT_SECRET|POSTGRES_PASSWORD|DB_URL)[[:space:]]*[=:][[:space:]]*)[^[:space:]]+/\1[REDACTED_VALUE]/Ig'
}

fail_summary() {
  local code=$?
  if [[ "$FAILURE_SUMMARY_WRITTEN" != true ]]; then
    printf '\n## Result: FAILED\n\nFailed check: `%s` (exit %s).\n' "$CURRENT_CHECK" "$code" >> "$summary"
  fi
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
    printf '**FAILED: %s** (exit %s). Captured output follows; PostgreSQL diagnostics are preserved except credential-like values, which are redacted.\n\n```text\n%s\n```\n\n' "$label" "$status" "$clean" >> "$summary"
    FAILURE_SUMMARY_WRITTEN=true
    return "$status"
  fi
}

run_sql() {
  local label="$1"
  local file="$2"
  if [[ -z "$LOCAL_DB_URL" ]]; then
    CURRENT_CHECK='Capture local database connection for psql'
    return 1
  fi
  run_check "$label" psql "$LOCAL_DB_URL" -X -v ON_ERROR_STOP=1 -f "$file"
}

run_local_start() {
  local label='Start disposable local Supabase stack'
  CURRENT_CHECK="$label"
  printf '\n### %s\n' "$label"
  printf '\n### %s\n\n' "$label" >> "$summary"
  # Supabase CLI startup output contains local API keys; suppress it entirely.
  if supabase start >/dev/null 2>&1; then
    printf 'Local stack started; CLI output suppressed to prevent key disclosure.\n'
    printf 'Local stack started; CLI output suppressed to prevent key disclosure.\n\n' >> "$summary"
  else
    local status=$?
    printf '**FAILED** (exit %s); CLI output suppressed to prevent key disclosure.\n\n' "$status" >> "$summary"
    FAILURE_SUMMARY_WRITTEN=true
    return "$status"
  fi
}

load_local_database_url_and_mask_values() {
  CURRENT_CHECK='Capture and mask local Supabase environment values'
  local env_output line name value
  if ! env_output=$(supabase status -o env 2>/dev/null); then
    printf 'Could not obtain local Supabase environment values; status output was suppressed.\n' >> "$summary"
    return 1
  fi

  while IFS= read -r line; do
    [[ "$line" == *=* ]] || continue
    name="${line%%=*}"
    value="${line#*=}"
    value="${value#\"}"
    value="${value%\"}"
    if [[ -n "$value" && "${GITHUB_ACTIONS:-}" == 'true' ]]; then
      # Register all CLI-provided local values (including JWT keys and DB_URL) with Actions.
      printf '::add-mask::%s\n' "$value"
    fi
    if [[ "$name" == 'DB_URL' ]]; then
      LOCAL_DB_URL="$value"
    fi
  done <<< "$env_output"
  unset env_output

  if [[ -z "$LOCAL_DB_URL" ]]; then
    printf 'Supabase status did not provide DB_URL; all CLI output remained suppressed.\n' >> "$summary"
    return 1
  fi
  printf 'Local database connection captured and masked; status output was not displayed.\n'
  printf 'Local database connection captured and masked; status output was not displayed.\n\n' >> "$summary"
}

if ! command -v psql >/dev/null 2>&1; then
  run_check 'Update package index for PostgreSQL client' sudo apt-get update -qq
  run_check 'Install PostgreSQL client' sudo apt-get install -y -qq postgresql-client
fi

run_check 'Supabase CLI version' supabase --version
run_local_start
load_local_database_url_and_mask_values
run_check 'PostgreSQL client version' psql --version
run_check 'Reset local database through migration 007 only' supabase db reset --local --version 20261202120007 --no-seed
run_sql 'Migrations 001-007: PostGIS, Storage catalog, rate limit and document review checks' supabase/tests/step546b_pre008.sql
run_sql 'Seed synthetic legacy address for migration 008' supabase/tests/step546b_seed_legacy_address.sql
run_check 'Apply pending migration 008 alone to local stack' supabase migration up --local
run_sql 'Migration 008: address preservation, privacy, and grants contract checks' supabase/tests/step546b_post008.sql

CURRENT_CHECK='all checks'
printf '\n## Result: PASSED\n\nMigrations 001–007 ran on the disposable local stack; migration 008 was applied separately after seeding synthetic legacy address data. All SQL assertions passed.\n' >> "$summary"
printf '\nRuntime migration validation passed.\n'
