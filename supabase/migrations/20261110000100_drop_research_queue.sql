-- Static-snapshot decision (2026-11-10): the automatic research engine and its cron were removed from the app.
-- Drop only the queue objects that served that engine. Research status (price_research_items) and retailer evidence
-- (price_research_observations) are kept: Admin > Static Price Comparisons reads them. Data backed up before drop.
drop function if exists public.price_research_lease(text, int, int);
drop table if exists public.price_research_jobs;
drop table if exists public.price_research_candidates;
