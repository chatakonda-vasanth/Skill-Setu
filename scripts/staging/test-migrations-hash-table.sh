#!/usr/bin/env bash
set -Eeuo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TABLE="$ROOT/supabase/staging/HASH_TABLE.txt"
HELPER="$ROOT/scripts/staging/compute-migrations-hash.sh"

count=0
while IFS= read -r line || [[ -n "$line" ]]; do
  [[ -z "$line" ]] && continue
  apply_up_to="${line#APPLY_UP_TO=}"
  apply_up_to="${apply_up_to%% *}"
  expected="${line##*MIGRATIONS_SHA256=}"
  include_008=false
  [[ "$line" == *'INCLUDE_008=true'* ]] && include_008=true
  actual="$("$HELPER" "$apply_up_to" "$include_008")"
  [[ "$actual" == "$expected" ]] || {
    printf 'FAIL %s expected=%s actual=%s\n' "$apply_up_to" "$expected" "$actual" >&2
    exit 1
  }
  printf 'PASS %s %s\n' "$apply_up_to" "$actual"
  count=$((count + 1))
done < "$TABLE"

[[ "$count" -eq 8 ]] || { printf 'FAIL expected 8 hash-table entries, got %s\n' "$count" >&2; exit 1; }
printf 'All migration hash-table entries passed.\n'
