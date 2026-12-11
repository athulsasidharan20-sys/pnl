# TradeTrack Workspace Instructions

- Use static HTML, Tailwind CSS CDN, vanilla JavaScript, Chart.js, Supabase, and Lucide.
- Supabase PostgreSQL is the only application database.
- Supabase Auth and Storage are mandatory; never use mock authentication or localStorage as primary storage.
- Keep Supabase credentials in environment variables and never expose a service-role key.
- Build version-controlled SQL migrations with RLS policies for every user-owned table.
- Keep calculations in reusable modules and database operations separate from UI components.
- Preserve responsive, accessible, and modular implementation patterns.
- Do not implement excluded trade fields or merge summary-only records with individual trades.
- Update this document when project conventions change.
