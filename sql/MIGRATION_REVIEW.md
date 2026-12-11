# TradeTrack Migration Review (`004_secure_single_user_auth.sql`)

## Overview
Consolidates migrations `001`, `002`, and `003` into a single, idempotent, non-destructive migration for the restored single-user authentication architecture (`athulsasidharan20@gmail.com`).

## Changes Included
1. **Audit First (`sql/schema_audit.sql`):** Read-only inspection of columns, nullability, PK/FK/unique constraints, RLS policies, table grants, and storage buckets.
2. **Safe `user_id` Backfill:** Adds `user_id` (if missing) to `accounts`, `trades`, `trade_images`, `strategies`, `strategy_images`, `daily_journals`, `daily_summaries`, and `user_settings`, backfills `NULL` rows with `athulsasidharan20@gmail.com`'s UUID, and enforces `NOT NULL` only after verifying zero `NULL` rows remain.
3. **Privilege & Policy Hardening:** Revokes `anon` table grants, drops all `*_anon_*` policies, enables RLS, and creates `SELECT`/`INSERT`/`UPDATE`/`DELETE` policies for `authenticated` requiring both `auth.uid() = user_id` and `LOWER(auth.jwt() ->> 'email') = 'athulsasidharan20@gmail.com'`.
4. **Storage Security:** Keeps `trade-screenshots` and `strategy-screenshots` private (`public = false`) and restricts `storage.objects` policies to `authenticated` with `{user_id}/...` path prefix and email check.

## Manual Actions Required
1. In **Supabase Dashboard → Authentication → Providers → Email**, disable **Allow new users to sign up**.
2. In **Supabase Dashboard → Authentication → Users**, create `athulsasidharan20@gmail.com` with your password.
3. Run `sql/schema_audit.sql` in **Supabase SQL Editor** and review the output.
4. Run `sql/004_secure_single_user_auth.sql` in **Supabase SQL Editor**.

## Risks & Unresolved Schema Assumptions
- **Legacy Screenshot Paths:** If any screenshots were uploaded while `002` was active without the `{user_id}/` prefix, they will not match `(storage.foldername(name))[1] = auth.uid()::text` until moved or prefixed.
- **Unexecuted Live Check:** Neither `schema_audit.sql` nor `004_secure_single_user_auth.sql` has been executed against the live database from this environment.
