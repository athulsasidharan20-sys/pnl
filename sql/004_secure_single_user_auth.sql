-- ============================================================================
-- TradeTrack Consolidated Single-User Auth Migration (004_secure_single_user_auth.sql)
-- Authorized account: athulsasidharan20@gmail.com
--
-- SAFETY GUARANTEES:
-- - Does NOT drop or truncate any tables or delete existing user data.
-- - Adds user_id safely, backfills existing rows, validates before NOT NULL.
-- - Removes obsolete anon policies and revokes anon table privileges.
-- - Enforces RLS with auth.uid() = user_id AND authorized email check.
-- - Secures private Storage buckets (trade-screenshots, strategy-screenshots).
-- ============================================================================

DO $$
DECLARE
  v_user_id UUID;
  v_null_count BIGINT;
  tbl TEXT;
  bkt TEXT;
BEGIN
  -- 1. Verify authorized user exists
  SELECT id INTO v_user_id
  FROM auth.users
  WHERE LOWER(email) = 'athulsasidharan20@gmail.com'
  LIMIT 1;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authorized user athulsasidharan20@gmail.com not found in auth.users. Create the user in Supabase Dashboard -> Authentication -> Users first.';
  END IF;

  -- 2. Process all user-owned tables
  FOREACH tbl IN ARRAY ARRAY[
    'accounts', 'trades', 'trade_images',
    'strategies', 'strategy_images', 'daily_journals',
    'daily_summaries', 'user_settings'
  ]
  LOOP
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = tbl) THEN
      -- Add user_id if missing
      IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = tbl AND column_name = 'user_id') THEN
        EXECUTE format('ALTER TABLE public.%I ADD COLUMN user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;', tbl);
      END IF;

      -- Backfill existing records
      EXECUTE format('UPDATE public.%I SET user_id = $1 WHERE user_id IS NULL;', tbl) USING v_user_id;

      -- Validate zero NULLs before setting NOT NULL
      EXECUTE format('SELECT COUNT(*) FROM public.%I WHERE user_id IS NULL;', tbl) INTO v_null_count;
      IF v_null_count > 0 THEN
        RAISE EXCEPTION 'Table % still has % rows with NULL user_id.', tbl, v_null_count;
      END IF;

      EXECUTE format('ALTER TABLE public.%I ALTER COLUMN user_id SET NOT NULL;', tbl);
      EXECUTE format('CREATE INDEX IF NOT EXISTS idx_%I_user_id ON public.%I(user_id);', tbl, tbl);

      -- Revoke anon privileges and drop obsolete anon policies
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon;', tbl);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO authenticated;', tbl);

      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', tbl || '_anon_select', tbl);
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', tbl || '_anon_insert', tbl);
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', tbl || '_anon_update', tbl);
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', tbl || '_anon_delete', tbl);

      -- Enable RLS and create strict single-user authenticated policies
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);

      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', tbl || '_select_own', tbl);
      EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (auth.uid() = user_id AND LOWER(auth.jwt() ->> ''email'') = ''athulsasidharan20@gmail.com'');', tbl || '_select_own', tbl);

      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', tbl || '_insert_own', tbl);
      EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id AND LOWER(auth.jwt() ->> ''email'') = ''athulsasidharan20@gmail.com'');', tbl || '_insert_own', tbl);

      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', tbl || '_update_own', tbl);
      EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (auth.uid() = user_id AND LOWER(auth.jwt() ->> ''email'') = ''athulsasidharan20@gmail.com'') WITH CHECK (auth.uid() = user_id AND LOWER(auth.jwt() ->> ''email'') = ''athulsasidharan20@gmail.com'');', tbl || '_update_own', tbl);

      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', tbl || '_delete_own', tbl);
      EXECUTE format('CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING (auth.uid() = user_id AND LOWER(auth.jwt() ->> ''email'') = ''athulsasidharan20@gmail.com'');', tbl || '_delete_own', tbl);
    END IF;
  END LOOP;

  -- 3. Ensure daily_journals unique constraint supports (user_id, journal_date)
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'daily_journals') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conrelid = 'public.daily_journals'::regclass AND conname = 'daily_journals_user_id_journal_date_key'
    ) THEN
      ALTER TABLE public.daily_journals DROP CONSTRAINT IF EXISTS daily_journals_journal_date_key;
      ALTER TABLE public.daily_journals ADD CONSTRAINT daily_journals_user_id_journal_date_key UNIQUE (user_id, journal_date);
    END IF;
  END IF;

  -- 4. Secure private Storage buckets and policies
  UPDATE storage.buckets SET public = false WHERE id IN ('trade-screenshots', 'strategy-screenshots');

  FOREACH bkt IN ARRAY ARRAY['trade-screenshots', 'strategy-screenshots']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects;', bkt || '_anon_select');
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects;', bkt || '_anon_insert');
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects;', bkt || '_anon_update');
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects;', bkt || '_anon_delete');

    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects;', bkt || '_select_own');
    EXECUTE format('CREATE POLICY %I ON storage.objects FOR SELECT TO authenticated USING (bucket_id = %L AND (storage.foldername(name))[1] = auth.uid()::text AND LOWER(auth.jwt() ->> ''email'') = ''athulsasidharan20@gmail.com'');', bkt || '_select_own', bkt);

    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects;', bkt || '_insert_own');
    EXECUTE format('CREATE POLICY %I ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = %L AND (storage.foldername(name))[1] = auth.uid()::text AND LOWER(auth.jwt() ->> ''email'') = ''athulsasidharan20@gmail.com'');', bkt || '_insert_own', bkt);

    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects;', bkt || '_update_own');
    EXECUTE format('CREATE POLICY %I ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = %L AND (storage.foldername(name))[1] = auth.uid()::text AND LOWER(auth.jwt() ->> ''email'') = ''athulsasidharan20@gmail.com'') WITH CHECK (bucket_id = %L AND (storage.foldername(name))[1] = auth.uid()::text AND LOWER(auth.jwt() ->> ''email'') = ''athulsasidharan20@gmail.com'');', bkt || '_update_own', bkt, bkt);

    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects;', bkt || '_delete_own');
    EXECUTE format('CREATE POLICY %I ON storage.objects FOR DELETE TO authenticated USING (bucket_id = %L AND (storage.foldername(name))[1] = auth.uid()::text AND LOWER(auth.jwt() ->> ''email'') = ''athulsasidharan20@gmail.com'');', bkt || '_delete_own', bkt);
  END LOOP;
END $$;
