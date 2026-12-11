-- ============================================================================
-- TradeTrack Single-User Safe Migration (001_tradetrack_safe_migration.sql)
-- Preserves existing records and compatible objects.
-- Review before executing against live Supabase PostgreSQL.
-- ============================================================================

-- 1. Safe updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- 2. Remove obsolete auth trigger/function if present (non-destructive to data)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user();

-- 3. Guarded Tables Creation (Single-User Schema)
CREATE TABLE IF NOT EXISTS public.accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_name TEXT NOT NULL,
  firm_name TEXT,
  account_type TEXT NOT NULL CHECK (account_type IN ('Personal', 'Prop Firm', 'Demo')),
  starting_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.trades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  trade_date DATE NOT NULL,
  symbol TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('Buy', 'Sell')),
  pnl NUMERIC(14,2) NOT NULL,
  result TEXT GENERATED ALWAYS AS (
    CASE
      WHEN pnl > 0 THEN 'Win'
      WHEN pnl < 0 THEN 'Loss'
      ELSE 'Breakeven'
    END
  ) STORED,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.trade_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trade_id UUID NOT NULL REFERENCES public.trades(id) ON DELETE CASCADE,
  image_path TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.strategies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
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

CREATE TABLE IF NOT EXISTS public.strategy_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  strategy_id UUID NOT NULL REFERENCES public.strategies(id) ON DELETE CASCADE,
  image_path TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.daily_journals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_date DATE NOT NULL UNIQUE,
  mood TEXT CHECK (mood IN ('Focused', 'Confident', 'Fearful', 'Impatient', 'Frustrated')),
  daily_reflection TEXT,
  what_went_well TEXT,
  what_went_wrong TEXT,
  mistakes TEXT,
  improvements TEXT,
  followed_trading_plan BOOLEAN DEFAULT FALSE,
  discipline_checklist JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.daily_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  summary_date DATE NOT NULL,
  total_trades INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  breakeven INTEGER NOT NULL DEFAULT 0,
  net_pnl NUMERIC(14,2) NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (account_id, summary_date)
);

CREATE TABLE IF NOT EXISTS public.user_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  max_trades_per_day INTEGER,
  max_daily_loss NUMERIC(14,2),
  daily_profit_target NUMERIC(14,2),
  risk_per_trade NUMERIC(8,2),
  stop_after_winning_trade BOOLEAN NOT NULL DEFAULT FALSE,
  preferred_sessions JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Indexes for performance
CREATE INDEX IF NOT EXISTS idx_trades_account_id ON public.trades(account_id);
CREATE INDEX IF NOT EXISTS idx_trades_trade_date ON public.trades(trade_date DESC);
CREATE INDEX IF NOT EXISTS idx_trade_images_trade_id ON public.trade_images(trade_id);
CREATE INDEX IF NOT EXISTS idx_strategy_images_strategy_id ON public.strategy_images(strategy_id);
CREATE INDEX IF NOT EXISTS idx_daily_journals_date ON public.daily_journals(journal_date DESC);
CREATE INDEX IF NOT EXISTS idx_daily_summaries_account_date ON public.daily_summaries(account_id, summary_date DESC);

-- 5. Updated_at triggers
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['accounts', 'trades', 'strategies', 'daily_journals', 'daily_summaries', 'user_settings']
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_trigger WHERE tgname = 'trg_' || t || '_updated_at'
    ) THEN
      EXECUTE format(
        'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
        t, t
      );
    END IF;
  END LOOP;
END $$;

-- 6. Private Storage Buckets (kept private; do NOT make public)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('trade-screenshots', 'trade-screenshots', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('strategy-screenshots', 'strategy-screenshots', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- NOTE ON SECURITY:
-- Unrestricted anonymous RLS policies are intentionally NOT created here.
-- Because authentication was removed, any public deployment MUST be protected
-- by an external access-control layer (e.g., Cloudflare Access) or kept local-only.
