-- ============================================================================
-- TradeTrack Single-User Schema Verification Script
-- Run in Supabase SQL Editor to verify tables, columns, triggers, buckets.
-- ============================================================================

-- 1. Check required tables
SELECT
  t.tablename AS table_name,
  t.rowsecurity AS rls_enabled
FROM pg_tables t
WHERE t.schemaname = 'public'
  AND t.tablename IN (
    'accounts', 'trades', 'trade_images',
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

-- 3. Check triggers
SELECT
  event_object_table AS table_name,
  trigger_name,
  event_manipulation
FROM information_schema.triggers
WHERE trigger_schema = 'public'
ORDER BY event_object_table, trigger_name;

-- 4. Check private storage buckets
SELECT
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
FROM storage.buckets
WHERE id IN ('trade-screenshots', 'strategy-screenshots');
