#!/usr/bin/env bash
set -Eeuo pipefail

usage() {
  printf 'Usage: %s APPLY_UP_TO [INCLUDE_008]\n' "$(basename "$0")" >&2
  printf 'Example: %s 20261202120007_phase4_step5_1_private_job_location.sql false\n' "$(basename "$0")" >&2
  exit 2
}

[[ $# -ge 1 && $# -le 2 ]] || usage
apply_up_to="$1"
include_008="${2:-false}"
[[ "$include_008" == true || "$include_008" == false ]] || usage

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
source "$root/scripts/ci/staging-deploy-guard.sh"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
staging_guard_prepare_migrations "$root/supabase/migrations" "$work/migrations" "$apply_up_to" "$include_008"
staging_guard_hash_migrations "$work/migrations"
