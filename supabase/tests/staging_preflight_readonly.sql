SELECT
  current_setting('server_version') AS server_version,
  EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'postgis') AS postgis_available,
  (SELECT n.nspname FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace WHERE e.extname = 'postgis') AS postgis_schema,
  (SELECT format_type(a.atttypid, a.atttypmod)
   FROM pg_attribute a
   WHERE a.attrelid = 'storage.objects'::regclass
     AND a.attname = 'owner_id'
     AND NOT a.attisdropped) AS storage_objects_owner_id_type,
  (SELECT count(*)::integer
   FROM pg_class c
   JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')) AS application_table_count,
  to_regclass('supabase_migrations.schema_migrations') IS NOT NULL AS migration_history_exists;
