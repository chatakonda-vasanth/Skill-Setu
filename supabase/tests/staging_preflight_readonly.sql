\set ON_ERROR_STOP on
SET default_transaction_read_only = on;

SELECT current_setting('server_version') AS server_version,
  EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'postgis') AS postgis_available,
  coalesce((SELECT format_type(a.atttypid, a.atttypmod) FROM pg_attribute a WHERE a.attrelid = to_regclass('storage.objects') AND a.attname = 'owner_id' AND NOT a.attisdropped), 'n/a') AS storage_owner_id_type;

SELECT CASE WHEN to_regclass('supabase_migrations.schema_migrations') IS NOT NULL THEN 'true' ELSE 'false' END AS history_exists \gset preflight_

\if :preflight_history_exists
  WITH exposed AS (
    SELECT unnest(string_to_array(:'exposed_versions', ',')) AS version
  ),
  applied AS (
    SELECT version::text AS version
    FROM supabase_migrations.schema_migrations
  ),
  expected_prefix AS (
    SELECT version FROM exposed ORDER BY version LIMIT (SELECT count(*) FROM applied)
  ),
  to_apply AS (
    SELECT e.version FROM exposed e LEFT JOIN applied a USING (version) WHERE a.version IS NULL ORDER BY e.version
  )
  SELECT
    CASE WHEN (SELECT count(*) FROM applied) = 0
          AND (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')) > 0
         THEN 'true' ELSE 'false' END AS bad_tables_without_history,
    CASE WHEN EXISTS (SELECT 1 FROM applied a LEFT JOIN exposed e USING (version) WHERE e.version IS NULL) THEN 'true' ELSE 'false' END AS bad_unexpected_versions,
    CASE WHEN EXISTS (SELECT 1 FROM applied a LEFT JOIN expected_prefix e USING (version) WHERE e.version IS NULL) THEN 'true' ELSE 'false' END AS bad_noncontiguous_versions,
    CASE WHEN NOT EXISTS (SELECT 1 FROM to_apply) THEN 'true' ELSE 'false' END AS bad_nothing_new,
    coalesce((SELECT string_agg(version, ',' ORDER BY version) FROM applied), '') AS applied_versions,
    coalesce((SELECT string_agg(version, ',' ORDER BY version) FROM to_apply), '') AS to_apply_versions,
    (SELECT count(*)::integer FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')) AS application_table_count
  \gset preflight_
\else
  WITH exposed AS (
    SELECT unnest(string_to_array(:'exposed_versions', ',')) AS version
  )
  SELECT
    CASE WHEN (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')) > 0 THEN 'true' ELSE 'false' END AS bad_tables_without_history,
    'false' AS bad_unexpected_versions,
    'false' AS bad_noncontiguous_versions,
    CASE WHEN NOT EXISTS (SELECT 1 FROM exposed) THEN 'true' ELSE 'false' END AS bad_nothing_new,
    '' AS applied_versions,
    coalesce((SELECT string_agg(version, ',' ORDER BY version) FROM exposed), '') AS to_apply_versions,
    (SELECT count(*)::integer FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')) AS application_table_count
  \gset preflight_
\endif

\echo APPLIED_VERSIONS=:preflight_applied_versions
\echo TO_BE_APPLIED_VERSIONS=:preflight_to_apply_versions
\echo APPLICATION_TABLE_COUNT=:preflight_application_table_count

\if :preflight_bad_tables_without_history
  \echo PREFLIGHT_FAIL tables_exist_without_migration_history
  DO $$ BEGIN RAISE EXCEPTION 'PREFLIGHT_FAIL tables_exist_without_migration_history'; END $$;
\endif
\if :preflight_bad_unexpected_versions
  \echo PREFLIGHT_FAIL applied_version_not_in_exposed_set
  DO $$ BEGIN RAISE EXCEPTION 'PREFLIGHT_FAIL applied_version_not_in_exposed_set'; END $$;
\endif
\if :preflight_bad_noncontiguous_versions
  \echo PREFLIGHT_FAIL applied_versions_are_not_a_contiguous_prefix
  DO $$ BEGIN RAISE EXCEPTION 'PREFLIGHT_FAIL applied_versions_are_not_a_contiguous_prefix'; END $$;
\endif
\if :preflight_bad_nothing_new
  \echo PREFLIGHT_FAIL nothing_new_would_be_applied
  DO $$ BEGIN RAISE EXCEPTION 'PREFLIGHT_FAIL nothing_new_would_be_applied'; END $$;
\endif

\echo PREFLIGHT_PASS history_and_exposure_guard
