#!/usr/bin/env bash
set -Eeuo pipefail

staging_guard_die() {
  printf 'GUARD_FAIL: %s\n' "$*" >&2
  exit 1
}

staging_guard_parse_project_ref() {
  python3 - "$1" <<'PY'
import sys
from urllib.parse import urlparse

value = sys.argv[1]
parsed = urlparse(value)
host = (parsed.hostname or "").lower()
parts = host.split(".")
if len(parts) >= 4 and parts[0] == "db" and parts[1] and parts[2] == "supabase" and parts[3] == "co":
    print(parts[1])
    raise SystemExit(0)
username = parsed.username or ""
if username.startswith("postgres.") and username.split(".", 1)[1]:
    print(username.split(".", 1)[1])
    raise SystemExit(0)
raise SystemExit("cannot parse Supabase project ref from database URL")
PY
}

staging_guard_read_control() {
  local file="$1"
  local key value
  [[ -s "$file" ]] || staging_guard_die "control file is missing or empty"
  while IFS='=' read -r key value || [[ -n "$key" ]]; do
    key="${key//[[:space:]]/}"
    [[ -z "$key" || "${key:0:1}" == "#" ]] && continue
    printf '%s=%s\n' "$key" "$value"
  done < "$file"
}

staging_guard_control_value() {
  local key="$1" file="$2"
  awk -F= -v wanted="$key" '$1 == wanted { sub(/^[^=]*=/, ""); print; found=1; exit } END { if (!found) exit 2 }' "$file"
}

staging_guard_hash_migrations() {
  local dir="$1" manifest result
  manifest="$(mktemp)"
  find "$dir" -maxdepth 1 -type f -name '*.sql' -printf '%f\n' | sort | while IFS= read -r file; do
    printf '%s  %s\n' "$(sha256sum "$dir/$file" | awk '{print $1}')" "$file"
  done > "$manifest"
  result="$(sha256sum "$manifest" | awk '{print $1}')"
  rm -f "$manifest"
  printf '%s\n' "$result"
}

staging_guard_validate_control() {
  local control="$1" migrations="$2" db_url="$3" staging_ref="$4" production_ref="${5:-}" output="$6"
  local project_ref mode include_008 apply_up_to expected_hash actual_hash parsed_ref confirm confirm_008
  project_ref="$(staging_guard_control_value PROJECT_REF "$control")"
  mode="$(staging_guard_control_value MODE "$control")"
  include_008="$(staging_guard_control_value INCLUDE_008 "$control")"
  apply_up_to="$(staging_guard_control_value APPLY_UP_TO "$control")"
  expected_hash="$(staging_guard_control_value MIGRATIONS_SHA256 "$control")"
  confirm="$(staging_guard_control_value CONFIRM "$control" 2>/dev/null || true)"
  confirm_008="$(staging_guard_control_value CONFIRM_008 "$control" 2>/dev/null || true)"

  [[ "$mode" == preflight || "$mode" == dry-run || "$mode" == apply ]] || staging_guard_die "MODE must be preflight, dry-run, or apply"
  [[ "$include_008" == true || "$include_008" == false ]] || staging_guard_die "INCLUDE_008 must be true or false"
  [[ -n "$apply_up_to" ]] || staging_guard_die "APPLY_UP_TO must not be empty"
  [[ -f "$migrations/$apply_up_to" ]] || staging_guard_die "APPLY_UP_TO names no migration file: $apply_up_to"
  [[ "$apply_up_to" =~ ^[0-9]{14}_[a-z0-9_]+\.sql$ ]] || staging_guard_die "APPLY_UP_TO must be a migration filename"
  [[ -n "$project_ref" && "$project_ref" != REPLACE_ME ]] || staging_guard_die "PROJECT_REF is empty or still a placeholder"
  [[ -n "$staging_ref" ]] || staging_guard_die "vars.STAGING_PROJECT_REF is empty"
  [[ "$project_ref" == "$staging_ref" ]] || staging_guard_die "control PROJECT_REF does not match vars.STAGING_PROJECT_REF"
  parsed_ref="$(staging_guard_parse_project_ref "$db_url")" || staging_guard_die "could not parse project ref from STAGING_DB_URL"
  [[ "$parsed_ref" == "$staging_ref" ]] || staging_guard_die "database URL ref does not match vars.STAGING_PROJECT_REF"
  [[ -z "$production_ref" || "$production_ref" != "$parsed_ref" ]] || staging_guard_die "staging ref matches vars.PRODUCTION_PROJECT_REF"
  [[ -n "$expected_hash" ]] || staging_guard_die "MIGRATIONS_SHA256 must not be empty"
  if [[ "$mode" == apply ]]; then
    [[ "$confirm" == "APPLY-$parsed_ref" ]] || staging_guard_die "MODE=apply requires CONFIRM=APPLY-$parsed_ref"
  fi
  if [[ "$include_008" == true ]]; then
    [[ "$apply_up_to" == 20261202120008_* ]] || staging_guard_die "INCLUDE_008=true requires APPLY_UP_TO to be migration 008"
    [[ "$confirm_008" == YES ]] || staging_guard_die "INCLUDE_008=true requires CONFIRM_008=YES"
  fi

  local exposed_dir
  exposed_dir="$(mktemp -d)"
  staging_guard_prepare_migrations "$migrations" "$exposed_dir" "$apply_up_to" "$include_008"
  actual_hash="$(staging_guard_hash_migrations "$exposed_dir")"
  [[ "$actual_hash" == "$expected_hash" ]] || staging_guard_die "MIGRATIONS_SHA256 does not match exposed migrations"
  {
    printf 'STAGING_PROJECT_REF=%s\n' "$parsed_ref"
    printf 'STAGING_MODE=%s\n' "$mode"
    printf 'STAGING_APPLY_UP_TO=%s\n' "$apply_up_to"
    printf 'STAGING_INCLUDE_008=%s\n' "$include_008"
    printf 'STAGING_MIGRATIONS_SHA256=%s\n' "$actual_hash"
    printf 'STAGING_EXPOSED_MIGRATIONS=%s\n' "$(find "$exposed_dir" -maxdepth 1 -type f -name '*.sql' -printf '%f\n' | sort | paste -sd, -)"
    printf 'STAGING_EXPOSED_DIR=%s\n' "$exposed_dir"
  } > "$output"
}

staging_guard_prepare_migrations() {
  local source="$1" destination="$2" apply_up_to="$3" include_008="$4" file version
  mkdir -p "$destination"
  while IFS= read -r file; do
    version="${file%%_*}"
    if [[ "$version" -le "${apply_up_to%%_*}" ]]; then
      if [[ "$file" == 20261202120008_* && "$include_008" != true ]]; then
        continue
      fi
      cp "$source/$file" "$destination/$file"
    fi
  done < <(find "$source" -maxdepth 1 -type f -name '*.sql' -printf '%f\n' | sort)
  find "$destination" -maxdepth 1 -type f -name '*.sql' | grep -q . || staging_guard_die "no migrations exposed"
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  staging_guard_die "source this file; it provides workflow guard functions"
fi
