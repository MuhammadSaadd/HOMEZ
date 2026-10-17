# HOMEZ

Next.js 14 + Supabase storefront with an admin panel.

## Layout
- `src/app` – storefront `(store)`, `admin`, and `api` routes
- `src/components`, `src/context`, `src/lib`, `src/data`, `src/types` – UI and shared code
- `supabase/security` – RLS and index SQL; `supabase/sql` – table migrations
- `public/` – static assets (add logo, favicon and product images here)

## Setup
1. Copy `.env.example` to `.env.local` and fill in the new Supabase project keys and admin credentials.
2. Run the SQL files in `supabase/` against the new project.
3. `npm install && npm run dev`
