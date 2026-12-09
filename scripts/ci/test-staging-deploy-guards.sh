#!/usr/bin/env bash
set -Eeuo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
# shellcheck source=scripts/ci/staging-deploy-guard.sh
source "$ROOT/scripts/ci/staging-deploy-guard.sh"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/migrations"
for file in 20261202120001_skillsetu_core.sql 20261202120002_phase2_security.sql 20261202120003_phase3_marketplace.sql 20261202120004_phase4_customer_photos.sql 20261202120005_phase4_1_photo_lifecycle.sql 20261202120006_phase4_step5_recommendations.sql 20261202120007_phase4_step5_1_private_job_location.sql 20261202120008_phase4_step5_3_security_remediation.sql; do
  printf '%s\n' "$file" > "$TMP/migrations/$file"
done
hash_for() { staging_guard_hash_migrations "$1"; }
write_control() {
  local mode="${1:-dry-run}" include="${2:-false}" up_to="${3:-20261202120007_phase4_step5_1_private_job_location.sql}" confirm="${4:-}" confirm_008="${5:-}"
  local dir="$6" hash_dir="${7:-$6/exposed}" hash
  hash="$(staging_guard_hash_migrations "$hash_dir")"
  cat > "$dir/control" <<EOF
MODE=$mode
PROJECT_REF=staging
INCLUDE_008=$include
APPLY_UP_TO=$up_to
MIGRATIONS_SHA256=$hash
CONFIRM=$confirm
CONFIRM_008=$confirm_008
EOF
}
expect_fail() {
  local name="$1"; shift
  if ("$@") >/dev/null 2>&1; then printf 'FAIL %s (unexpected pass)\n' "$name"; exit 1; else printf 'PASS %s\n' "$name"; fi
}
for required in schema_migrations bad_tables_without_history bad_unexpected_versions bad_noncontiguous_versions bad_nothing_new applied_versions to_apply_versions; do
  grep -q "$required" "$ROOT/supabase/tests/staging_preflight_readonly.sql" || { printf 'FAIL missing preflight guard %s\n' "$required"; exit 1; }
done
mkdir -p "$TMP/exposed"
staging_guard_prepare_migrations "$TMP/migrations" "$TMP/exposed" 20261202120007_phase4_step5_1_private_job_location.sql false
write_control dry-run false 20261202120007_phase4_step5_1_private_job_location.sql '' '' "$TMP"
trimmed_control="$TMP/trimmed-control"
sed -e 's/^MODE=.*/MODE=  dry-run  /' -e 's/^PROJECT_REF=.*/PROJECT_REF=  staging  /' -e 's/^INCLUDE_008=.*/INCLUDE_008= false  /' -e 's/^APPLY_UP_TO=.*/APPLY_UP_TO= 20261202120007_phase4_step5_1_private_job_location.sql  /' -e 's/^MIGRATIONS_SHA256=.*/MIGRATIONS_SHA256=  '"$(sed -n 's/^MIGRATIONS_SHA256=//p' "$TMP/control")"'  /' "$TMP/control" | sed 's/$/\r/' > "$trimmed_control"
staging_guard_validate_control "$trimmed_control" "$TMP/migrations" 'postgresql://postgres:pw@db.staging.supabase.co:5432/postgres' staging '' "$TMP/trimmed.env"
source "$TMP/trimmed.env"
[[ "$STAGING_EXPOSED_VERSIONS" == 20261202120001,20261202120002,20261202120003,20261202120004,20261202120005,20261202120006,20261202120007 ]] || { printf 'FAIL exposed version output\n'; exit 1; }
printf 'PASS trimmed-control-values-and-exposed-versions\n'
expect_fail wrong-ref staging_guard_validate_control "$TMP/control" "$TMP/migrations" 'postgresql://postgres:pw@db.actual.supabase.co:5432/postgres' wrong-ref '' "$TMP/out"
write_control dry-run false 20261202120007_phase4_step5_1_private_job_location.sql '' '' "$TMP"
printf '0' > "$TMP/control" # invalid hash/control stub
expect_fail wrong-hash staging_guard_validate_control "$TMP/control" "$TMP/migrations" 'postgresql://postgres:pw@db.staging.supabase.co:5432/postgres' staging '' "$TMP/out"
write_control dry-run false 20261202120007_phase4_step5_1_private_job_location.sql '' '' "$TMP"
expect_fail production-ref staging_guard_validate_control "$TMP/control" "$TMP/migrations" 'postgresql://postgres:pw@db.staging.supabase.co:5432/postgres' staging staging "$TMP/out"
write_control apply false 20261202120007_phase4_step5_1_private_job_location.sql '' '' "$TMP"
expect_fail missing-apply-confirm staging_guard_validate_control "$TMP/control" "$TMP/migrations" 'postgresql://postgres:pw@db.staging.supabase.co:5432/postgres' staging '' "$TMP/out"
mkdir -p "$TMP/exposed008"
staging_guard_prepare_migrations "$TMP/migrations" "$TMP/exposed008" 20261202120008_phase4_step5_3_security_remediation.sql true
write_control apply true 20261202120008_phase4_step5_3_security_remediation.sql APPLY-staging '' "$TMP" "$TMP/exposed008"
expect_fail 008-without-confirm staging_guard_validate_control "$TMP/control" "$TMP/migrations" 'postgresql://postgres:pw@db.staging.supabase.co:5432/postgres' staging '' "$TMP/out"
printf 'All staging deployment guard stubs passed.\n'
