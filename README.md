# TradeTrack

Personal Trading Journal & Performance Analytics Platform.

## 1. Project Overview
TradeTrack helps individual retail traders manually record completed trades, manage multiple trading accounts (Personal, Prop Firm, Demo), analyze performance metrics, document strategies, and maintain daily psychology & discipline journals.

## 2. Technology Stack
- **Frontend:** HTML5, Tailwind CSS (CDN), Vanilla JavaScript (ES6+ Modules)
- **Charts & Icons:** Chart.js v4, Lucide Icons
- **Backend & Database:** Supabase (PostgreSQL, Auth, Row Level Security, Private Storage)
- **Hosting:** Vercel or Netlify (static site, zero build step required)

## 3. Supabase Project Configuration
- **Project Reference:** `zgkjgcbeczhnlzfmrgft`
- **Project URL:** `https://zgkjgcbeczhnlzfmrgft.supabase.co`
- Configured in `js/config.js` using the publishable key only. Never commit service-role keys.

## 4. Database Migration
1. Open the Supabase Dashboard → **SQL Editor**.
2. Review [001_tradetrack_safe_migration.sql](sql/migrations/001_tradetrack_safe_migration.sql).
3. Run the migration script. It uses guarded `CREATE TABLE IF NOT EXISTS`, `ALTER`, `DO $$` blocks, and `ON CONFLICT DO NOTHING` to preserve existing data.

## 5. Verification SQL
Run [verify_schema.sql](sql/verify_schema.sql) in the Supabase SQL Editor to confirm all 9 tables, generated `result` column, RLS policies, triggers, functions, and private storage buckets are active.

## 6. Storage Setup
The migration creates two private buckets (`trade-screenshots` and `strategy-screenshots`) with a 5 MB limit and `image/jpeg`, `image/png`, `image/webp` MIME restrictions, protected by user-scoped RLS policies (`{user_id}/...`).

## 7. Single-User Access & Security
Authentication has been removed for single-user operation.
- **Local Development:** Run via VS Code Live Server (`index.html` redirects directly to `dashboard.html`).
- **Public Deployment Warning:** Publicly deploying this app without an external access-control layer (such as **Cloudflare Access** or IP allowlisting) is **not safe**, because the Supabase publishable key in `js/config.js` does not provide private access on its own.
- **Storage:** `trade-screenshots` and `strategy-screenshots` remain private (`public = false`).

## 8. Local Preview Using Live Server
1. Open the project folder in VS Code.
2. Right-click `index.html` → **Open with Live Server**.
3. Ensure `http://127.0.0.1:5500` (or your Live Server port) is added to Supabase Auth **Redirect URLs** during local testing.

## 9. GitHub Workflow
Source code is maintained at `https://github.com/athulsasidharan20-sys/pnl`.

## 10. Vercel / Netlify Deployment
- Deploy directly from GitHub as a static site.
- **Root Directory:** `.` (repository root)
- **Build Command:** None (leave empty)
- **Output Directory:** `.`

## 11. Production Redirect Configuration
In Supabase Dashboard → **Authentication → URL Configuration**:
- Set **Site URL** to your production HTTPS domain (e.g., `https://your-app.vercel.app`).
- Add `https://your-app.vercel.app/**` to **Redirect URLs**.

## 12. Troubleshooting
- **Redirect loops / Auth errors:** Verify Site URL and Redirect URLs in Supabase Auth settings.
- **Permission denied (42501):** Ensure `001_tradetrack_safe_migration.sql` was executed and RLS policies are present via `verify_schema.sql`.
- **Images not loading:** Confirm buckets are private and signed URLs are being generated for the authenticated owner.
