# TradeTrack

Static HTML, vanilla JavaScript, Chart.js, Lucide, and Supabase trading journal.

## Local preview

```sh
python -m http.server 4173
```

Open `http://localhost:4173/login.html`. No npm installation or build is required.

## Supabase configuration

`js/config.js` contains:

- Project URL: `https://zgkjgcbeczhnlzfmrgft.supabase.co`
- Publishable key for browser use

Never add or commit a service-role key, database password, or secret key.

## Apply the database migration

1. Back up the existing Supabase project.
2. Inspect existing tables, columns, constraints, policies, triggers, and Storage buckets.
3. Open Supabase SQL Editor.
4. Run `sql/migrations/001_tradetrack_safe_migration.sql` manually.
5. Do not run `sql/schema.sql` unless it has been replaced by a reviewed migration workflow.

The migration does not drop tables or delete records. It adds missing objects, skips conflicting structural changes, and reports duplicate or orphaned data with PostgreSQL notices.

## Verify the database

Run `sql/verify_schema.sql` in the Supabase SQL Editor. It is read-only and reports tables, columns, types, constraints, RLS, policies, triggers, buckets, and Storage policies.

## Storage

The migration creates private buckets:

- `trade-screenshots`
- `strategy-screenshots`

Both allow JPG, JPEG, PNG, and WEBP files up to 5 MB. Object paths must begin with the authenticated user ID.

## Authentication redirects

In Supabase Authentication URL configuration:

- Site URL: the final HTTPS deployment URL
- Redirect URLs: add the final domain, plus `http://localhost:4173/**` only for local development

Enable email/password authentication. Configure a sender and confirmation behavior according to the chosen deployment environment.

## GitHub and deployment

Deploy the repository root directly to Vercel or Netlify.

- Build command: none
- Output directory: repository root
- Frontend framework preset: Other / Static

Use relative paths and HTTPS asset URLs. Static hosting must serve `*.html` files directly.

## Security checks

Before production:

1. Confirm RLS is enabled on all user-owned tables.
2. Audit permissive policies, since PostgreSQL combines permissive policies with OR.
3. Create two test users and verify ownership isolation.
4. Verify private screenshots with signed URLs.
5. Confirm anonymous access is denied.
