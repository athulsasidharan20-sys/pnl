-- ============================================================================
-- TradeTrack Incremental Migration (005_number_of_trades_and_discipline_fix.sql)
-- 1. Adds trade_count (default 1) to public.trades, preserving existing rows.
-- 2. Adds discipline_rules JSONB and ensures UNIQUE(user_id) on public.user_settings.
-- ============================================================================

-- 1. Add trade_count to trades
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'trades') THEN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'trades' AND column_name = 'trade_count') THEN
      ALTER TABLE public.trades ADD COLUMN trade_count INTEGER NOT NULL DEFAULT 1 CHECK (trade_count >= 1);
    END IF;
  END IF;
END $$;

-- 2. Add discipline_rules to user_settings & ensure UNIQUE(user_id)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'user_settings') THEN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'user_settings' AND column_name = 'discipline_rules') THEN
      ALTER TABLE public.user_settings ADD COLUMN discipline_rules JSONB NOT NULL DEFAULT '[]'::jsonb;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conrelid = 'public.user_settings'::regclass AND contype IN ('u', 'p')
        AND conkey = ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid = 'public.user_settings'::regclass AND attname = 'user_id')]::smallint[]
    ) THEN
      ALTER TABLE public.user_settings ADD CONSTRAINT user_settings_user_id_key UNIQUE (user_id);
    END IF;
  END IF;
END $$;
