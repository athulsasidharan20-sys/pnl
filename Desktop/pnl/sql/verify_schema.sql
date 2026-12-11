-- TradeTrack read-only schema verification
-- Run in Supabase SQL Editor. This script does not mutate data or schema.

SELECT 'profiles table' AS check_name,
       EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename='profiles') AS passed
UNION ALL SELECT 'accounts table', EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename='accounts')
UNION ALL SELECT 'trades table', EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename='trades')
UNION ALL SELECT 'trade_images table', EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename='trade_images')
UNION ALL SELECT 'strategies table', EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename='strategies')
UNION ALL SELECT 'strategy_images table', EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename='strategy_images')
UNION ALL SELECT 'daily_journals table', EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename='daily_journals')
UNION ALL SELECT 'daily_summaries table', EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename='daily_summaries')
UNION ALL SELECT 'user_settings table', EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename='user_settings');

SELECT table_name, column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema='public'
  AND table_name IN ('profiles','accounts','trades','trade_images','strategies','strategy_images','daily_journals','daily_summaries','user_settings')
ORDER BY table_name, ordinal_position;

SELECT c.relname AS table_name, c.relrowsecurity AS rls_enabled
FROM pg_class c
JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public'
  AND c.relname IN ('profiles','accounts','trades','trade_images','strategies','strategy_images','daily_journals','daily_summaries','user_settings')
ORDER BY c.relname;

SELECT schemaname,tablename,policyname,cmd,roles,qual,with_check
FROM pg_policies
WHERE schemaname='public'
  AND tablename IN ('profiles','accounts','trades','trade_images','strategies','strategy_images','daily_journals','daily_summaries','user_settings')
ORDER BY tablename,policyname;

SELECT conrelid::regclass AS table_name, conname, contype
FROM pg_constraint
WHERE connamespace='public'::regnamespace
  AND conrelid::regclass::text IN (
    'public.accounts','public.trades','public.trade_images','public.strategies',
    'public.strategy_images','public.daily_journals','public.daily_summaries','public.user_settings'
  )
ORDER BY table_name::text, conname;

SELECT indexname, tablename
FROM pg_indexes
WHERE schemaname='public'
  AND indexname IN (
    'idx_accounts_user_id','idx_trades_user_date','idx_trades_account_date','idx_trades_symbol',
    'idx_trade_images_trade','idx_strategies_user_category','idx_strategy_images_strategy',
    'idx_daily_journals_user_date','idx_daily_summaries_account_date'
  )
ORDER BY indexname;

SELECT t.tgname AS trigger_name,
       c.relname AS table_name,
       p.proname AS function_name
FROM pg_trigger t
JOIN pg_class c ON c.oid=t.tgrelid
JOIN pg_proc p ON p.oid=t.tgfoid
JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE NOT t.tgisinternal
  AND (n.nspname='public' AND c.relname IN ('profiles','accounts','trades','strategies','daily_journals','daily_summaries','user_settings')
       OR n.nspname='auth' AND c.relname='users')
ORDER BY table_name,trigger_name;

SELECT id,name,public,file_size_limit,allowed_mime_types
FROM storage.buckets
WHERE id IN ('trade-screenshots','strategy-screenshots')
ORDER BY id;

SELECT schemaname,tablename,policyname,cmd,roles,qual,with_check
FROM pg_policies
WHERE schemaname='storage' AND tablename='objects'
  AND policyname LIKE '%screenshots%'
ORDER BY policyname;

SELECT a.attname AS column_name,
       a.attgenerated AS generated_kind,
       pg_get_expr(d.adbin,d.adrelid) AS generated_expression
FROM pg_attribute a
JOIN pg_class c ON c.oid=a.attrelid
JOIN pg_namespace n ON n.oid=c.relnamespace
LEFT JOIN pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum
WHERE n.nspname='public' AND c.relname='trades'
  AND a.attname='result'
  AND NOT a.attisdropped;

SELECT 'required user_settings columns' AS check_name,
       (SELECT count(*) FROM information_schema.columns
        WHERE table_schema='public' AND table_name='user_settings'
          AND column_name IN ('id','user_id','max_trades_per_day','max_daily_loss','daily_profit_target','risk_per_trade','stop_after_winning_trade','preferred_sessions','created_at','updated_at')) = 10 AS passed;

SELECT 'required profiles columns' AS check_name,
       (SELECT count(*) FROM information_schema.columns
        WHERE table_schema='public' AND table_name='profiles'
          AND column_name IN ('id','username','full_name','avatar_url','preferred_currency','timezone','created_at','updated_at')) = 8 AS passed;

SELECT 'required trade result generated' AS check_name,
       EXISTS (
         SELECT 1 FROM pg_attribute a
         JOIN pg_class c ON c.oid=a.attrelid
         JOIN pg_namespace n ON n.oid=c.relnamespace
         WHERE n.nspname='public' AND c.relname='trades'
           AND a.attname='result' AND a.attgenerated='s'
       ) AS passed;
