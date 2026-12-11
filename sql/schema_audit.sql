-- ============================================================================
-- TradeTrack Schema & Security Audit (Read-Only)
-- Run in Supabase SQL Editor BEFORE executing 004_secure_single_user_auth.sql
-- ============================================================================

-- 1. Existing columns and nullability
SELECT
  table_name,
  column_name,
  data_type,
  is_nullable,
  column_default,
  is_generated
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN (
    'accounts', 'trades', 'trade_images',
    'strategies', 'strategy_images', 'daily_journals',
    'daily_summaries', 'user_settings', 'profiles'
  )
ORDER BY table_name, ordinal_position;

-- 2. Primary keys, Foreign keys, and Unique constraints
SELECT
  tc.table_name,
  tc.constraint_name,
  tc.constraint_type,
  kcu.column_name,
  ccu.table_name AS foreign_table_name,
  ccu.column_name AS foreign_column_name
FROM information_schema.table_constraints AS tc
JOIN information_schema.key_column_usage AS kcu
  ON tc.constraint_name = kcu.constraint_name
  AND tc.table_schema = kcu.table_schema
LEFT JOIN information_schema.constraint_column_usage AS ccu
  ON ccu.constraint_name = tc.constraint_name
  AND ccu.table_schema = tc.table_schema
WHERE tc.table_schema = 'public'
  AND tc.table_name IN (
    'accounts', 'trades', 'trade_images',
    'strategies', 'strategy_images', 'daily_journals',
    'daily_summaries', 'user_settings'
  )
ORDER BY tc.table_name, tc.constraint_type, tc.constraint_name;

-- 3. Existing RLS status and policies
SELECT
  t.tablename,
  t.rowsecurity AS rls_enabled,
  p.policyname,
  p.permissive,
  p.roles,
  p.cmd,
  p.qual,
  p.with_check
FROM pg_tables t
LEFT JOIN pg_policies p
  ON p.schemaname = t.schemaname AND p.tablename = t.tablename
WHERE t.schemaname = 'public'
  AND t.tablename IN (
    'accounts', 'trades', 'trade_images',
    'strategies', 'strategy_images', 'daily_journals',
    'daily_summaries', 'user_settings'
  )
ORDER BY t.tablename, p.policyname;

-- 4. Table grants (check for anon / authenticated / public)
SELECT
  table_name,
  grantee,
  privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name IN (
    'accounts', 'trades', 'trade_images',
    'strategies', 'strategy_images', 'daily_journals',
    'daily_summaries', 'user_settings'
  )
  AND grantee IN ('anon', 'authenticated', 'PUBLIC')
ORDER BY table_name, grantee, privilege_type;

-- 5. Storage buckets and policies
SELECT id, name, public, file_size_limit, allowed_mime_types
FROM storage.buckets
WHERE id IN ('trade-screenshots', 'strategy-screenshots');

SELECT policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'storage'
  AND tablename = 'objects'
ORDER BY policyname;

-- 6. Check authorized user existence
SELECT id, email, email_confirmed_at, created_at
FROM auth.users
WHERE LOWER(email) = 'athulsasidharan20@gmail.com';
