CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE,
  full_name TEXT,
  avatar_url TEXT,
  preferred_currency TEXT NOT NULL DEFAULT 'USD',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE TABLE IF NOT EXISTS public.trades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  account_id UUID NOT NULL,
  trade_date DATE NOT NULL,
  symbol TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('Buy', 'Sell')),
  pnl NUMERIC(14,2) NOT NULL,
  result TEXT GENERATED ALWAYS AS (CASE WHEN pnl > 0 THEN 'Win' WHEN pnl < 0 THEN 'Loss' ELSE 'Breakeven' END) STORED,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trades_account_owner_fk FOREIGN KEY (account_id, user_id) REFERENCES public.accounts(id, user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.trade_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  trade_id UUID NOT NULL,
  image_path TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trade_images_trade_owner_fk FOREIGN KEY (trade_id, user_id) REFERENCES public.trades(id, user_id) ON DELETE CASCADE
);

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

CREATE TABLE IF NOT EXISTS public.strategy_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  strategy_id UUID NOT NULL,
  image_path TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT strategy_images_strategy_owner_fk FOREIGN KEY (strategy_id, user_id) REFERENCES public.strategies(id, user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.daily_journals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  journal_date DATE NOT NULL,
  mood TEXT CHECK (mood IN ('Focused', 'Confident', 'Fearful', 'Impatient', 'Frustrated')),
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
  CONSTRAINT daily_summaries_account_owner_fk FOREIGN KEY (account_id, user_id) REFERENCES public.accounts(id, user_id) ON DELETE CASCADE,
  UNIQUE (account_id, summary_date)
);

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

CREATE INDEX IF NOT EXISTS idx_accounts_user_id ON public.accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_trades_user_date ON public.trades(user_id, trade_date DESC);
CREATE INDEX IF NOT EXISTS idx_trades_account_date ON public.trades(account_id, trade_date DESC);
CREATE INDEX IF NOT EXISTS idx_trades_symbol ON public.trades(user_id, symbol);
CREATE INDEX IF NOT EXISTS idx_trade_images_trade ON public.trade_images(trade_id);
CREATE INDEX IF NOT EXISTS idx_strategies_user_category ON public.strategies(user_id, category);
CREATE INDEX IF NOT EXISTS idx_strategy_images_strategy ON public.strategy_images(strategy_id);
CREATE INDEX IF NOT EXISTS idx_daily_journals_user_date ON public.daily_journals(user_id, journal_date DESC);
CREATE INDEX IF NOT EXISTS idx_daily_summaries_account_date ON public.daily_summaries(account_id, summary_date DESC);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trade_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.strategies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.strategy_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_journals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles; CREATE POLICY "profiles_select_own" ON public.profiles FOR SELECT TO authenticated USING (id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles; CREATE POLICY "profiles_insert_own" ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles; CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE TO authenticated USING (id = (SELECT auth.uid())) WITH CHECK (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "accounts_select_own" ON public.accounts; CREATE POLICY "accounts_select_own" ON public.accounts FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "accounts_insert_own" ON public.accounts; CREATE POLICY "accounts_insert_own" ON public.accounts FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "accounts_update_own" ON public.accounts; CREATE POLICY "accounts_update_own" ON public.accounts FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "accounts_delete_own" ON public.accounts; CREATE POLICY "accounts_delete_own" ON public.accounts FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "trades_select_own" ON public.trades; CREATE POLICY "trades_select_own" ON public.trades FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "trades_insert_own" ON public.trades; CREATE POLICY "trades_insert_own" ON public.trades FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.accounts a WHERE a.id = account_id AND a.user_id = (SELECT auth.uid())));
DROP POLICY IF EXISTS "trades_update_own" ON public.trades; CREATE POLICY "trades_update_own" ON public.trades FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.accounts a WHERE a.id = account_id AND a.user_id = (SELECT auth.uid())));
DROP POLICY IF EXISTS "trades_delete_own" ON public.trades; CREATE POLICY "trades_delete_own" ON public.trades FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "trade_images_select_own" ON public.trade_images; CREATE POLICY "trade_images_select_own" ON public.trade_images FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "trade_images_insert_own" ON public.trade_images; CREATE POLICY "trade_images_insert_own" ON public.trade_images FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.trades t WHERE t.id = trade_id AND t.user_id = (SELECT auth.uid())));
DROP POLICY IF EXISTS "trade_images_delete_own" ON public.trade_images; CREATE POLICY "trade_images_delete_own" ON public.trade_images FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "strategies_select_own" ON public.strategies; CREATE POLICY "strategies_select_own" ON public.strategies FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "strategies_insert_own" ON public.strategies; CREATE POLICY "strategies_insert_own" ON public.strategies FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "strategies_update_own" ON public.strategies; CREATE POLICY "strategies_update_own" ON public.strategies FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "strategies_delete_own" ON public.strategies; CREATE POLICY "strategies_delete_own" ON public.strategies FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "strategy_images_select_own" ON public.strategy_images; CREATE POLICY "strategy_images_select_own" ON public.strategy_images FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "strategy_images_insert_own" ON public.strategy_images; CREATE POLICY "strategy_images_insert_own" ON public.strategy_images FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.strategies s WHERE s.id = strategy_id AND s.user_id = (SELECT auth.uid())));
DROP POLICY IF EXISTS "strategy_images_delete_own" ON public.strategy_images; CREATE POLICY "strategy_images_delete_own" ON public.strategy_images FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "daily_journals_select_own" ON public.daily_journals; CREATE POLICY "daily_journals_select_own" ON public.daily_journals FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "daily_journals_insert_own" ON public.daily_journals; CREATE POLICY "daily_journals_insert_own" ON public.daily_journals FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "daily_journals_update_own" ON public.daily_journals; CREATE POLICY "daily_journals_update_own" ON public.daily_journals FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "daily_journals_delete_own" ON public.daily_journals; CREATE POLICY "daily_journals_delete_own" ON public.daily_journals FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "daily_summaries_select_own" ON public.daily_summaries; CREATE POLICY "daily_summaries_select_own" ON public.daily_summaries FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "daily_summaries_insert_own" ON public.daily_summaries; CREATE POLICY "daily_summaries_insert_own" ON public.daily_summaries FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.accounts a WHERE a.id = account_id AND a.user_id = (SELECT auth.uid())));
DROP POLICY IF EXISTS "daily_summaries_update_own" ON public.daily_summaries; CREATE POLICY "daily_summaries_update_own" ON public.daily_summaries FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.accounts a WHERE a.id = account_id AND a.user_id = (SELECT auth.uid())));
DROP POLICY IF EXISTS "daily_summaries_delete_own" ON public.daily_summaries; CREATE POLICY "daily_summaries_delete_own" ON public.daily_summaries FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "settings_select_own" ON public.user_settings; CREATE POLICY "settings_select_own" ON public.user_settings FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "settings_insert_own" ON public.user_settings; CREATE POLICY "settings_insert_own" ON public.user_settings FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "settings_update_own" ON public.user_settings; CREATE POLICY "settings_update_own" ON public.user_settings FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

DROP TRIGGER IF EXISTS profiles_updated_at ON public.profiles; CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS accounts_updated_at ON public.accounts; CREATE TRIGGER accounts_updated_at BEFORE UPDATE ON public.accounts FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trades_updated_at ON public.trades; CREATE TRIGGER trades_updated_at BEFORE UPDATE ON public.trades FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS strategies_updated_at ON public.strategies; CREATE TRIGGER strategies_updated_at BEFORE UPDATE ON public.strategies FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS daily_journals_updated_at ON public.daily_journals; CREATE TRIGGER daily_journals_updated_at BEFORE UPDATE ON public.daily_journals FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS daily_summaries_updated_at ON public.daily_summaries; CREATE TRIGGER daily_summaries_updated_at BEFORE UPDATE ON public.daily_summaries FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
 ('trade-screenshots', 'trade-screenshots', false, 5242880, ARRAY['image/jpeg','image/png','image/webp']),
 ('strategy-screenshots', 'strategy-screenshots', false, 5242880, ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 5242880, allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp'];

DROP POLICY IF EXISTS "trade screenshots own select" ON storage.objects; CREATE POLICY "trade screenshots own select" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'trade-screenshots' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
DROP POLICY IF EXISTS "trade screenshots own insert" ON storage.objects; CREATE POLICY "trade screenshots own insert" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'trade-screenshots' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
DROP POLICY IF EXISTS "trade screenshots own delete" ON storage.objects; CREATE POLICY "trade screenshots own delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'trade-screenshots' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS "strategy screenshots own select" ON storage.objects; CREATE POLICY "strategy screenshots own select" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'strategy-screenshots' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
DROP POLICY IF EXISTS "strategy screenshots own insert" ON storage.objects; CREATE POLICY "strategy screenshots own insert" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'strategy-screenshots' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
DROP POLICY IF EXISTS "strategy screenshots own delete" ON storage.objects; CREATE POLICY "strategy screenshots own delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'strategy-screenshots' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
