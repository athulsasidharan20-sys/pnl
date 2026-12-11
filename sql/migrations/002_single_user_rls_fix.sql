-- ============================================================================
-- TradeTrack Single-User RLS Fix (002_single_user_rls_fix.sql)
-- Root cause: Frontend uses the Supabase `anon` role (no login/signup),
-- while RLS is enabled on tables without `anon` policies, causing:
--   "new row violates row-level security policy for table accounts"
--
-- SECURITY WARNING:
-- Granting `anon` role access allows any client with the publishable key to
-- read/write data. For public deployment, you MUST place an external access
-- control layer (e.g., Cloudflare Access) in front of the application.
-- Review before executing in Supabase SQL Editor.
-- ============================================================================

-- 1. Ensure RLS is enabled and grant anon policies on single-user tables
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'accounts', 'trades', 'trade_images',
    'strategies', 'strategy_images', 'daily_journals',
    'daily_summaries', 'user_settings'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);

    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl AND policyname = tbl || '_anon_select') THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO anon USING (true);', tbl || '_anon_select', tbl);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl AND policyname = tbl || '_anon_insert') THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO anon WITH CHECK (true);', tbl || '_anon_insert', tbl);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl AND policyname = tbl || '_anon_update') THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO anon USING (true) WITH CHECK (true);', tbl || '_anon_update', tbl);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl AND policyname = tbl || '_anon_delete') THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR DELETE TO anon USING (true);', tbl || '_anon_delete', tbl);
    END IF;
  END LOOP;
END $$;

-- 2. Storage RLS policies for private buckets (trade-screenshots, strategy-screenshots)
DO $$
DECLARE
  bkt TEXT;
BEGIN
  FOREACH bkt IN ARRAY ARRAY['trade-screenshots', 'strategy-screenshots']
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = bkt || '_anon_select') THEN
      EXECUTE format('CREATE POLICY %I ON storage.objects FOR SELECT TO anon USING (bucket_id = %L);', bkt || '_anon_select', bkt);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = bkt || '_anon_insert') THEN
      EXECUTE format('CREATE POLICY %I ON storage.objects FOR INSERT TO anon WITH CHECK (bucket_id = %L);', bkt || '_anon_insert', bkt);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = bkt || '_anon_update') THEN
      EXECUTE format('CREATE POLICY %I ON storage.objects FOR UPDATE TO anon USING (bucket_id = %L) WITH CHECK (bucket_id = %L);', bkt || '_anon_update', bkt, bkt);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = bkt || '_anon_delete') THEN
      EXECUTE format('CREATE POLICY %I ON storage.objects FOR DELETE TO anon USING (bucket_id = %L);', bkt || '_anon_delete', bkt);
    END IF;
  END LOOP;
END $$;
