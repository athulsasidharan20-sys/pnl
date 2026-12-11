-- ============================================================================
-- TradeTrack Restore Single-User Auth & RLS (003_restore_single_user_auth.sql)
-- Authorized account: athulsasidharan20@gmail.com
-- Preserves all existing records and associates them with the authorized user.
-- IMPORTANT: Create athulsasidharan20@gmail.com in Supabase Dashboard ->
-- Authentication -> Users BEFORE running this migration.
-- ============================================================================

DO $$
DECLARE
  v_user_id UUID;
  tbl TEXT;
  bkt TEXT;
BEGIN
  SELECT id INTO v_user_id
  FROM auth.users
  WHERE LOWER(email) = 'athulsasidharan20@gmail.com'
  LIMIT 1;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authorized user athulsasidharan20@gmail.com not found in auth.users. Create the user in Supabase Dashboard first.';
  END IF;

  -- 1. Ensure user_id column exists and backfill existing records
  FOREACH tbl IN ARRAY ARRAY[
    'accounts', 'trades', 'trade_images',
    'strategies', 'strategy_images', 'daily_journals',
    'daily_summaries', 'user_settings'
  ]
  LOOP
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = tbl) THEN
      IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = tbl AND column_name = 'user_id') THEN
        EXECUTE format('ALTER TABLE public.%I ADD COLUMN user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;', tbl);
      END IF;

      EXECUTE format('UPDATE public.%I SET user_id = $1 WHERE user_id IS NULL;', tbl) USING v_user_id;
      EXECUTE format('ALTER TABLE public.%I ALTER COLUMN user_id SET NOT NULL;', tbl);
      EXECUTE format('CREATE INDEX IF NOT EXISTS idx_%I_user_id ON public.%I(user_id);', tbl, tbl);

      -- 2. Drop any obsolete anon policies
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', tbl || '_anon_select', tbl);
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', tbl || '_anon_insert', tbl);
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', tbl || '_anon_update', tbl);
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', tbl || '_anon_delete', tbl);

      -- 3. Enable RLS & create authenticated single-user policies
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

  -- 4. Secure Storage policies (remove anon, enforce authenticated owner + email)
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
