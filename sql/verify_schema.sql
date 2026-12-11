-- ============================================================================
-- TradeTrack Schema Verification Script
-- Run in Supabase SQL Editor to verify tables, columns, RLS, triggers, buckets.
-- ============================================================================

-- 1. Check required tables & RLS enabled
SELECT
  t.tablename AS table_name,
  t.rowsecurity AS rls_enabled
FROM pg_tables t
WHERE t.schemaname = 'public'
  AND t.tablename IN (
    'profiles', 'accounts', 'trades', 'trade_images',
    'strategies', 'strategy_images', 'daily_journals',
    'daily_summaries', 'user_settings'
  )
ORDER BY t.tablename;

-- 2. Check generated 'result' column on trades
SELECT
  column_name,
  data_type,
  is_generated,
  generation_expression
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'trades'
  AND column_name = 'result';

-- 3. Check RLS policies count per table
SELECT
  tablename,
  COUNT(*) AS policy_count,
  array_agg(cmd || ':' || policyname ORDER BY cmd) AS policies
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN (
    'profiles', 'accounts', 'trades', 'trade_images',
    'strategies', 'strategy_images', 'daily_journals',
    'daily_summaries', 'user_settings'
  )
GROUP BY tablename
ORDER BY tablename;

-- 4. Check triggers
SELECT
  event_object_table AS table_name,
  trigger_name,
  event_manipulation
FROM information_schema.triggers
WHERE trigger_schema = 'public'
   OR (event_object_schema = 'auth' AND event_object_table = 'users')
ORDER BY event_object_table, trigger_name;

-- 5. Check functions search_path
SELECT
  proname AS function_name,
  proconfig AS config
FROM pg_proc
WHERE pronamespace = 'public'::regnamespace
  AND proname IN ('set_updated_at', 'handle_new_user');

-- 6. Check private storage buckets
SELECT
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
FROM storage.buckets
WHERE id IN ('trade-screenshots', 'strategy-screenshots');

-- 7. Check storage policies
SELECT
  policyname,
  cmd
FROM pg_policies
WHERE schemaname = 'storage'
  AND tablename = 'objects'
  AND (policyname LIKE 'trade-screenshots%' OR policyname LIKE 'strategy-screenshots%')
ORDER BY policyname;
