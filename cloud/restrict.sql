-- For a dedicated Supabase project using FastAPI + direct SQL only.
-- Apply manually as postgres after migrations. No policies or storage changes.

DO $$
DECLARE
  t text;
  r text;
BEGIN
  SET LOCAL lock_timeout = '5s';
  FOREACH t IN ARRAY ARRAY[
    'users','audit_logs','cameras','parking_lots',
    'parking_spots','snapshots','spot_predictions',
    'spot_reviews','alembic_version'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', t);
    FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
      IF has_any_column_privilege(r, 'public.' || t, 'SELECT,INSERT,UPDATE,REFERENCES')
         OR has_table_privilege(r, 'public.' || t, 'DELETE,TRUNCATE,TRIGGER') THEN
        RAISE EXCEPTION 'Con quyen tren % cho %', t, r;
      END IF;
    END LOOP;
  END LOOP;
END $$;
