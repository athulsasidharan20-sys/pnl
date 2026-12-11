-- TradeTrack safe migration
-- INSPECT AND BACK UP BEFORE RUNNING. This script makes no table, column, or data deletions.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT,
  full_name TEXT,
  avatar_url TEXT,
  preferred_currency TEXT NOT NULL DEFAULT 'USD',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS username TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS full_name TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS preferred_currency TEXT NOT NULL DEFAULT 'USD';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS public.accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  account_name TEXT NOT NULL,
  firm_name TEXT,
  account_type TEXT NOT NULL DEFAULT 'Personal' CHECK (account_type IN ('Personal', 'Prop Firm', 'Demo')),
  starting_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (id, user_id)
);
ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS user_id UUID;
ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS firm_name TEXT;
ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS account_type TEXT;
ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS starting_balance NUMERIC(14,2);
ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS currency TEXT;
ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS public.trades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  account_id UUID NOT NULL,
  trade_date DATE NOT NULL,
  symbol TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('Buy', 'Sell')),
  pnl NUMERIC(14,2) NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.trades ADD COLUMN IF NOT EXISTS user_id UUID;
ALTER TABLE public.trades ADD COLUMN IF NOT EXISTS trade_date DATE;
ALTER TABLE public.trades ADD COLUMN IF NOT EXISTS symbol TEXT;
ALTER TABLE public.trades ADD COLUMN IF NOT EXISTS direction TEXT;
ALTER TABLE public.trades ADD COLUMN IF NOT EXISTS pnl NUMERIC(14,2);
ALTER TABLE public.trades ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE public.trades ADD COLUMN IF NOT EXISTS account_id UUID;
ALTER TABLE public.trades ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.trades ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='trades' AND column_name='result'
  ) THEN
    ALTER TABLE public.trades ADD COLUMN result TEXT GENERATED ALWAYS AS (
      CASE WHEN pnl > 0 THEN 'Win' WHEN pnl < 0 THEN 'Loss' ELSE 'Breakeven' END
    ) STORED;
  ELSE
    IF EXISTS (
      SELECT 1 FROM pg_attribute a
      JOIN pg_class c ON c.oid=a.attrelid
      JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relname='trades'
        AND a.attname='result' AND NOT a.attisdropped AND a.attgenerated=''
    ) THEN
      RAISE NOTICE 'trades.result is existing plain data, not generated; inspect it before changing.';
    END IF;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='trades' AND column_name='pnl'
  ) AND EXISTS (
    SELECT 1 FROM pg_attribute a
    JOIN pg_class c ON c.oid=a.attrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname='trades' AND a.attname='result'
      AND NOT a.attisdropped AND NOT pg_catalog.format_type(a.atttypid,a.atttypmod) = 'text'
  ) THEN
    RAISE NOTICE 'Existing trades.result is not plain TEXT; inspect it before generated-column migration.';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.trade_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  trade_id UUID NOT NULL,
  image_path TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.trade_images ADD COLUMN IF NOT EXISTS user_id UUID;
ALTER TABLE public.trade_images ADD COLUMN IF NOT EXISTS trade_id UUID;
ALTER TABLE public.trade_images ADD COLUMN IF NOT EXISTS image_path TEXT;
ALTER TABLE public.trade_images ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS public.strategies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Custom',
  description TEXT,
  market_conditions TEXT,
  entry_conditions TEXT,
  confirmation TEXT,
  exit_conditions TEXT,
  risk_management TEXT,
  invalidation_conditions TEXT,
  additional_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.strategies ADD COLUMN IF NOT EXISTS user_id UUID;
ALTER TABLE public.strategies ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'Custom';
ALTER TABLE public.strategies ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.strategies ADD COLUMN IF NOT EXISTS market_conditions TEXT;
ALTER TABLE public.strategies ADD COLUMN IF NOT EXISTS entry_conditions TEXT;
ALTER TABLE public.strategies ADD COLUMN IF NOT EXISTS confirmation TEXT;
ALTER TABLE public.strategies ADD COLUMN IF NOT EXISTS exit_conditions TEXT;
ALTER TABLE public.strategies ADD COLUMN IF NOT EXISTS risk_management TEXT;
ALTER TABLE public.strategies ADD COLUMN IF NOT EXISTS invalidation_conditions TEXT;
ALTER TABLE public.strategies ADD COLUMN IF NOT EXISTS additional_notes TEXT;
ALTER TABLE public.strategies ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.strategies ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS public.strategy_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  strategy_id UUID NOT NULL,
  image_path TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.strategy_images ADD COLUMN IF NOT EXISTS user_id UUID;
ALTER TABLE public.strategy_images ADD COLUMN IF NOT EXISTS strategy_id UUID;
ALTER TABLE public.strategy_images ADD COLUMN IF NOT EXISTS image_path TEXT;
ALTER TABLE public.strategy_images ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS public.daily_journals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  journal_date DATE NOT NULL,
  mood TEXT,
  daily_reflection TEXT,
  what_went_well TEXT,
  what_went_wrong TEXT,
  mistakes TEXT,
  improvements TEXT,
  followed_trading_plan BOOLEAN NOT NULL DEFAULT FALSE,
  discipline_checklist JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, journal_date)
);
ALTER TABLE public.daily_journals ADD COLUMN IF NOT EXISTS user_id UUID;
ALTER TABLE public.daily_journals ADD COLUMN IF NOT EXISTS journal_date DATE;
ALTER TABLE public.daily_journals ADD COLUMN IF NOT EXISTS daily_reflection TEXT;
ALTER TABLE public.daily_journals ADD COLUMN IF NOT EXISTS what_went_well TEXT;
ALTER TABLE public.daily_journals ADD COLUMN IF NOT EXISTS what_went_wrong TEXT;
ALTER TABLE public.daily_journals ADD COLUMN IF NOT EXISTS mistakes TEXT;
ALTER TABLE public.daily_journals ADD COLUMN IF NOT EXISTS improvements TEXT;
ALTER TABLE public.daily_journals ADD COLUMN IF NOT EXISTS followed_trading_plan BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.daily_journals ADD COLUMN IF NOT EXISTS discipline_checklist JSONB NOT NULL DEFAULT '{}'::JSONB;
ALTER TABLE public.daily_journals ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.daily_journals ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS public.daily_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  account_id UUID NOT NULL,
  summary_date DATE NOT NULL,
  total_trades INTEGER NOT NULL DEFAULT 0 CHECK (total_trades >= 0),
  wins INTEGER NOT NULL DEFAULT 0 CHECK (wins >= 0),
  losses INTEGER NOT NULL DEFAULT 0 CHECK (losses >= 0),
  breakeven INTEGER NOT NULL DEFAULT 0 CHECK (breakeven >= 0),
  net_pnl NUMERIC(14,2) NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (account_id, summary_date)
);
ALTER TABLE public.daily_summaries ADD COLUMN IF NOT EXISTS user_id UUID;
ALTER TABLE public.daily_summaries ADD COLUMN IF NOT EXISTS account_id UUID;
ALTER TABLE public.daily_summaries ADD COLUMN IF NOT EXISTS summary_date DATE;
ALTER TABLE public.daily_summaries ADD COLUMN IF NOT EXISTS total_trades INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.daily_summaries ADD COLUMN IF NOT EXISTS wins INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.daily_summaries ADD COLUMN IF NOT EXISTS losses INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.daily_summaries ADD COLUMN IF NOT EXISTS breakeven INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.daily_summaries ADD COLUMN IF NOT EXISTS net_pnl NUMERIC(14,2) NOT NULL DEFAULT 0;
ALTER TABLE public.daily_summaries ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE public.daily_summaries ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.daily_summaries ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS public.user_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  max_trades_per_day INTEGER,
  max_daily_loss NUMERIC(14,2),
  daily_profit_target NUMERIC(14,2),
  risk_per_trade NUMERIC(8,2),
  stop_after_winning_trade BOOLEAN NOT NULL DEFAULT FALSE,
  preferred_sessions JSONB NOT NULL DEFAULT '[]'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.user_settings ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid();
ALTER TABLE public.user_settings ADD COLUMN IF NOT EXISTS user_id UUID;
ALTER TABLE public.user_settings ADD COLUMN IF NOT EXISTS max_trades_per_day INTEGER;
ALTER TABLE public.user_settings ADD COLUMN IF NOT EXISTS max_daily_loss NUMERIC(14,2);
ALTER TABLE public.user_settings ADD COLUMN IF NOT EXISTS daily_profit_target NUMERIC(14,2);
ALTER TABLE public.user_settings ADD COLUMN IF NOT EXISTS risk_per_trade NUMERIC(8,2);
ALTER TABLE public.user_settings ADD COLUMN IF NOT EXISTS stop_after_winning_trade BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.user_settings ADD COLUMN IF NOT EXISTS preferred_sessions JSONB NOT NULL DEFAULT '[]'::JSONB;
ALTER TABLE public.user_settings ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.user_settings ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='user_settings_user_id_key' AND conrelid='public.user_settings'::regclass) THEN
    IF NOT EXISTS (SELECT 1 FROM public.user_settings WHERE user_id IS NOT NULL GROUP BY user_id HAVING count(*) > 1) THEN
      ALTER TABLE public.user_settings ADD CONSTRAINT user_settings_user_id_key UNIQUE (user_id);
    ELSE
      RAISE NOTICE 'Duplicate user_settings user_id rows exist; unique constraint was not added.';
    END IF;
  END IF;
END $$;

-- Composite unique constraints required by composite foreign keys.
-- Each change is conditional and duplicate data is not modified or deleted.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='accounts_id_user_id_key' AND conrelid='public.accounts'::regclass) THEN
    IF NOT EXISTS (SELECT 1 FROM public.accounts GROUP BY id,user_id HAVING count(*) > 1) THEN
      ALTER TABLE public.accounts ADD CONSTRAINT accounts_id_user_id_key UNIQUE (id,user_id);
    ELSE
      RAISE NOTICE 'accounts(id,user_id) duplicate rows exist; composite unique constraint was not added.';
    END IF;
  END IF;
END $$;

-- Daily journal and summary uniqueness are conditional because existing duplicate rows may exist.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='daily_journals_user_id_journal_date_key' AND conrelid='public.daily_journals'::regclass) THEN
    IF NOT EXISTS (SELECT 1 FROM public.daily_journals GROUP BY user_id,journal_date HAVING count(*) > 1) THEN
      ALTER TABLE public.daily_journals ADD CONSTRAINT daily_journals_user_id_journal_date_key UNIQUE (user_id,journal_date);
    ELSE
      RAISE NOTICE 'Duplicate daily_journals exist; uniqueness constraint was not added.';
    END IF;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='daily_summaries_account_id_summary_date_key' AND conrelid='public.daily_summaries'::regclass) THEN
    IF NOT EXISTS (SELECT 1 FROM public.daily_summaries GROUP BY account_id,summary_date HAVING count(*) > 1) THEN
      ALTER TABLE public.daily_summaries ADD CONSTRAINT daily_summaries_account_id_summary_date_key UNIQUE (account_id,summary_date);
    ELSE
      RAISE NOTICE 'Duplicate daily_summaries exist; uniqueness constraint was not added.';
    END IF;
  END IF;
END $$;

-- Composite parent unique constraints are added only when duplicate rows do not exist.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='trades_id_user_id_key' AND conrelid='public.trades'::regclass) THEN
    IF NOT EXISTS (SELECT 1 FROM public.trades GROUP BY id,user_id HAVING count(*) > 1) THEN
      ALTER TABLE public.trades ADD CONSTRAINT trades_id_user_id_key UNIQUE (id,user_id);
    ELSE
      RAISE NOTICE 'Duplicate trades(id,user_id) exist; composite unique constraint was not added.';
    END IF;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='strategies_id_user_id_key' AND conrelid='public.strategies'::regclass) THEN
    IF NOT EXISTS (SELECT 1 FROM public.strategies GROUP BY id,user_id HAVING count(*) > 1) THEN
      ALTER TABLE public.strategies ADD CONSTRAINT strategies_id_user_id_key UNIQUE (id,user_id);
    ELSE
      RAISE NOTICE 'Duplicate strategies(id,user_id) exist; composite unique constraint was not added.';
    END IF;
  END IF;
END $$;

-- Composite foreign keys are only added after required unique constraints exist.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname='accounts_id_user_id_key' AND conrelid='public.accounts'::regclass)
     AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='trades_account_owner_fk' AND conrelid='public.trades'::regclass)
     AND NOT EXISTS (SELECT 1 FROM public.trades t LEFT JOIN public.accounts a ON a.id=t.account_id AND a.user_id=t.user_id WHERE t.account_id IS NOT NULL AND t.user_id IS NOT NULL AND a.id IS NULL) THEN
    ALTER TABLE public.trades ADD CONSTRAINT trades_account_owner_fk FOREIGN KEY (account_id,user_id) REFERENCES public.accounts(id,user_id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='trade_images_trade_owner_fk' AND conrelid='public.trade_images'::regclass)
     AND EXISTS (SELECT 1 FROM pg_constraint WHERE conname='trades_pkey' AND conrelid='public.trades'::regclass)
     AND EXISTS (SELECT 1 FROM pg_constraint WHERE conname='trades_id_user_id_key' AND conrelid='public.trades'::regclass)
     AND NOT EXISTS (SELECT 1 FROM public.trade_images i LEFT JOIN public.trades t ON t.id=i.trade_id AND t.user_id=i.user_id WHERE i.trade_id IS NOT NULL AND i.user_id IS NOT NULL AND t.id IS NULL) THEN
    ALTER TABLE public.trade_images ADD CONSTRAINT trade_images_trade_owner_fk FOREIGN KEY (trade_id,user_id) REFERENCES public.trades(id,user_id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='strategy_images_strategy_owner_fk' AND conrelid='public.strategy_images'::regclass)
     AND EXISTS (SELECT 1 FROM pg_constraint WHERE conname='strategies_pkey' AND conrelid='public.strategies'::regclass)
     AND EXISTS (SELECT 1 FROM pg_constraint WHERE conname='strategies_id_user_id_key' AND conrelid='public.strategies'::regclass)
     AND NOT EXISTS (SELECT 1 FROM public.strategy_images i LEFT JOIN public.strategies s ON s.id=i.strategy_id AND s.user_id=i.user_id WHERE i.strategy_id IS NOT NULL AND i.user_id IS NOT NULL AND s.id IS NULL) THEN
    ALTER TABLE public.strategy_images ADD CONSTRAINT strategy_images_strategy_owner_fk FOREIGN KEY (strategy_id,user_id) REFERENCES public.strategies(id,user_id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='daily_summaries_account_owner_fk' AND conrelid='public.daily_summaries'::regclass)
     AND EXISTS (SELECT 1 FROM pg_constraint WHERE conname='accounts_id_user_id_key' AND conrelid='public.accounts'::regclass)
     AND NOT EXISTS (SELECT 1 FROM public.daily_summaries d LEFT JOIN public.accounts a ON a.id=d.account_id AND a.user_id=d.user_id WHERE d.account_id IS NOT NULL AND d.user_id IS NOT NULL AND a.id IS NULL) THEN
    ALTER TABLE public.daily_summaries ADD CONSTRAINT daily_summaries_account_owner_fk FOREIGN KEY (account_id,user_id) REFERENCES public.accounts(id,user_id) ON DELETE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_accounts_user_id ON public.accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_trades_user_date ON public.trades(user_id,trade_date DESC);
CREATE INDEX IF NOT EXISTS idx_trades_account_date ON public.trades(account_id,trade_date DESC);
CREATE INDEX IF NOT EXISTS idx_trades_symbol ON public.trades(user_id,symbol);
CREATE INDEX IF NOT EXISTS idx_trade_images_trade ON public.trade_images(trade_id);
CREATE INDEX IF NOT EXISTS idx_strategies_user_category ON public.strategies(user_id,category);
CREATE INDEX IF NOT EXISTS idx_strategy_images_strategy ON public.strategy_images(strategy_id);
CREATE INDEX IF NOT EXISTS idx_daily_journals_user_date ON public.daily_journals(user_id,journal_date DESC);
CREATE INDEX IF NOT EXISTS idx_daily_summaries_account_date ON public.daily_summaries(account_id,summary_date DESC);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trade_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.strategies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.strategy_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_journals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION pg_temp.create_policy_if_missing(p_table text,p_name text,p_command text,p_using text DEFAULT NULL,p_check text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=p_table AND policyname=p_name) THEN
    IF p_command='INSERT' THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (%s)',p_name,p_table,p_check);
    ELSE
      EXECUTE format('CREATE POLICY %I ON public.%I FOR %s TO authenticated USING (%s)%s',p_name,p_table,p_command,p_using,CASE WHEN p_check IS NULL THEN '' ELSE format(' WITH CHECK (%s)',p_check) END);
    END IF;
  END IF;
END $$;

SELECT pg_temp.create_policy_if_missing('profiles','profiles_select_own','SELECT','id = (SELECT auth.uid())');
SELECT pg_temp.create_policy_if_missing('profiles','profiles_insert_own','INSERT','true','id = (SELECT auth.uid())');
SELECT pg_temp.create_policy_if_missing('profiles','profiles_update_own','UPDATE','id = (SELECT auth.uid())','id = (SELECT auth.uid())');
SELECT pg_temp.create_policy_if_missing('profiles','profiles_delete_own','DELETE','id = (SELECT auth.uid())');

SELECT pg_temp.create_policy_if_missing('accounts','accounts_select_own','SELECT','user_id = (SELECT auth.uid())');
SELECT pg_temp.create_policy_if_missing('accounts','accounts_insert_own','INSERT','true','user_id = (SELECT auth.uid())');
SELECT pg_temp.create_policy_if_missing('accounts','accounts_update_own','UPDATE','user_id = (SELECT auth.uid())','user_id = (SELECT auth.uid())');
SELECT pg_temp.create_policy_if_missing('accounts','accounts_delete_own','DELETE','user_id = (SELECT auth.uid())');

SELECT pg_temp.create_policy_if_missing('trades','trades_select_own','SELECT','user_id = (SELECT auth.uid())');
SELECT pg_temp.create_policy_if_missing('trades','trades_insert_own','INSERT','true','user_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.accounts a WHERE a.id=account_id AND a.user_id=(SELECT auth.uid()))');
SELECT pg_temp.create_policy_if_missing('trades','trades_update_own','UPDATE','user_id = (SELECT auth.uid())','user_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.accounts a WHERE a.id=account_id AND a.user_id=(SELECT auth.uid()))');
SELECT pg_temp.create_policy_if_missing('trades','trades_delete_own','DELETE','user_id = (SELECT auth.uid())');

SELECT pg_temp.create_policy_if_missing('trade_images','trade_images_select_own','SELECT','user_id = (SELECT auth.uid())');
SELECT pg_temp.create_policy_if_missing('trade_images','trade_images_insert_own','INSERT','true','user_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.trades t WHERE t.id=trade_id AND t.user_id=(SELECT auth.uid()))');
SELECT pg_temp.create_policy_if_missing('trade_images','trade_images_update_own','UPDATE','user_id = (SELECT auth.uid())','user_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.trades t WHERE t.id=trade_id AND t.user_id=(SELECT auth.uid()))');
SELECT pg_temp.create_policy_if_missing('trade_images','trade_images_delete_own','DELETE','user_id = (SELECT auth.uid())');

SELECT pg_temp.create_policy_if_missing('strategies','strategies_select_own','SELECT','user_id = (SELECT auth.uid())');
SELECT pg_temp.create_policy_if_missing('strategies','strategies_insert_own','INSERT','true','user_id = (SELECT auth.uid())');
SELECT pg_temp.create_policy_if_missing('strategies','strategies_update_own','UPDATE','user_id = (SELECT auth.uid())','user_id = (SELECT auth.uid())');
SELECT pg_temp.create_policy_if_missing('strategies','strategies_delete_own','DELETE','user_id = (SELECT auth.uid())');

SELECT pg_temp.create_policy_if_missing('strategy_images','strategy_images_select_own','SELECT','user_id = (SELECT auth.uid())');
SELECT pg_temp.create_policy_if_missing('strategy_images','strategy_images_insert_own','INSERT','true','user_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.strategies s WHERE s.id=strategy_id AND s.user_id=(SELECT auth.uid()))');
SELECT pg_temp.create_policy_if_missing('strategy_images','strategy_images_update_own','UPDATE','user_id = (SELECT auth.uid())','user_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.strategies s WHERE s.id=strategy_id AND s.user_id=(SELECT auth.uid()))');
SELECT pg_temp.create_policy_if_missing('strategy_images','strategy_images_delete_own','DELETE','user_id = (SELECT auth.uid())');

SELECT pg_temp.create_policy_if_missing('daily_journals','daily_journals_select_own','SELECT','user_id = (SELECT auth.uid())');
SELECT pg_temp.create_policy_if_missing('daily_journals','daily_journals_insert_own','INSERT','true','user_id = (SELECT auth.uid())');
SELECT pg_temp.create_policy_if_missing('daily_journals','daily_journals_update_own','UPDATE','user_id = (SELECT auth.uid())','user_id = (SELECT auth.uid())');
SELECT pg_temp.create_policy_if_missing('daily_journals','daily_journals_delete_own','DELETE','user_id = (SELECT auth.uid())');

SELECT pg_temp.create_policy_if_missing('daily_summaries','daily_summaries_select_own','SELECT','user_id = (SELECT auth.uid())');
SELECT pg_temp.create_policy_if_missing('daily_summaries','daily_summaries_insert_own','INSERT','true','user_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.accounts a WHERE a.id=account_id AND a.user_id=(SELECT auth.uid()))');
SELECT pg_temp.create_policy_if_missing('daily_summaries','daily_summaries_update_own','UPDATE','user_id = (SELECT auth.uid())','user_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.accounts a WHERE a.id=account_id AND a.user_id=(SELECT auth.uid()))');
SELECT pg_temp.create_policy_if_missing('daily_summaries','daily_summaries_delete_own','DELETE','user_id = (SELECT auth.uid())');

SELECT pg_temp.create_policy_if_missing('user_settings','settings_select_own','SELECT','user_id = (SELECT auth.uid())');
SELECT pg_temp.create_policy_if_missing('user_settings','settings_insert_own','INSERT','true','user_id = (SELECT auth.uid())');
SELECT pg_temp.create_policy_if_missing('user_settings','settings_update_own','UPDATE','user_id = (SELECT auth.uid())','user_id = (SELECT auth.uid())');
SELECT pg_temp.create_policy_if_missing('user_settings','settings_delete_own','DELETE','user_id = (SELECT auth.uid())');

DROP TRIGGER IF EXISTS profiles_updated_at ON public.profiles;
CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS accounts_updated_at ON public.accounts;
CREATE TRIGGER accounts_updated_at BEFORE UPDATE ON public.accounts FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trades_updated_at ON public.trades;
CREATE TRIGGER trades_updated_at BEFORE UPDATE ON public.trades FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS strategies_updated_at ON public.strategies;
CREATE TRIGGER strategies_updated_at BEFORE UPDATE ON public.strategies FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS daily_journals_updated_at ON public.daily_journals;
CREATE TRIGGER daily_journals_updated_at BEFORE UPDATE ON public.daily_journals FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS daily_summaries_updated_at ON public.daily_summaries;
CREATE TRIGGER daily_summaries_updated_at BEFORE UPDATE ON public.daily_summaries FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS user_settings_updated_at ON public.user_settings;
CREATE TRIGGER user_settings_updated_at BEFORE UPDATE ON public.user_settings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  INSERT INTO public.profiles(id,username,full_name,avatar_url)
  VALUES (NEW.id, split_part(coalesce(NEW.email,''),'@',1), NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'avatar_url')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_settings(user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES
 ('trade-screenshots','trade-screenshots',false,5242880,ARRAY['image/jpeg','image/png','image/webp']),
 ('strategy-screenshots','strategy-screenshots',false,5242880,ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO UPDATE
SET name=EXCLUDED.name, public=false, file_size_limit=5242880,
    allowed_mime_types=ARRAY['image/jpeg','image/png','image/webp'];

-- Storage policies are namespaced by bucket and require the first path segment to equal auth.uid().
DO $$
DECLARE p text;
BEGIN
  FOREACH p IN ARRAY ARRAY['trade screenshots own select','trade screenshots own insert','trade screenshots own update','trade screenshots own delete'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname=p) THEN
      EXECUTE CASE p
        WHEN 'trade screenshots own select' THEN 'CREATE POLICY "trade screenshots own select" ON storage.objects FOR SELECT TO authenticated USING (bucket_id=''trade-screenshots'' AND (storage.foldername(name))[1]=(SELECT auth.uid())::text)'
        WHEN 'trade screenshots own insert' THEN 'CREATE POLICY "trade screenshots own insert" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id=''trade-screenshots'' AND (storage.foldername(name))[1]=(SELECT auth.uid())::text)'
        WHEN 'trade screenshots own update' THEN 'CREATE POLICY "trade screenshots own update" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id=''trade-screenshots'' AND (storage.foldername(name))[1]=(SELECT auth.uid())::text) WITH CHECK (bucket_id=''trade-screenshots'' AND (storage.foldername(name))[1]=(SELECT auth.uid())::text)'
        ELSE 'CREATE POLICY "trade screenshots own delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id=''trade-screenshots'' AND (storage.foldername(name))[1]=(SELECT auth.uid())::text)'
      END;
    END IF;
  END LOOP;
  FOREACH p IN ARRAY ARRAY['strategy screenshots own select','strategy screenshots own insert','strategy screenshots own update','strategy screenshots own delete'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname=p) THEN
      EXECUTE CASE p
        WHEN 'strategy screenshots own select' THEN 'CREATE POLICY "strategy screenshots own select" ON storage.objects FOR SELECT TO authenticated USING (bucket_id=''strategy-screenshots'' AND (storage.foldername(name))[1]=(SELECT auth.uid())::text)'
        WHEN 'strategy screenshots own insert' THEN 'CREATE POLICY "strategy screenshots own insert" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id=''strategy-screenshots'' AND (storage.foldername(name))[1]=(SELECT auth.uid())::text)'
        WHEN 'strategy screenshots own update' THEN 'CREATE POLICY "strategy screenshots own update" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id=''strategy-screenshots'' AND (storage.foldername(name))[1]=(SELECT auth.uid())::text) WITH CHECK (bucket_id=''strategy-screenshots'' AND (storage.foldername(name))[1]=(SELECT auth.uid())::text)'
        ELSE 'CREATE POLICY "strategy screenshots own delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id=''strategy-screenshots'' AND (storage.foldername(name))[1]=(SELECT auth.uid())::text)'
      END;
    END IF;
  END LOOP;
END $$;
