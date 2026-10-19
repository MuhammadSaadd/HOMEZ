-- Username login: the admin login form takes USERNAME + PASSWORD; the server maps username -> Supabase Auth user.
-- Passwords live only in Supabase Auth (bcrypt). Usernames are never exposed by any public endpoint
-- (staff_profiles is readable only by the owning staff user and service_role).
alter table public.staff_profiles add column if not exists username text;
alter table public.staff_profiles drop constraint if exists staff_username_format;
alter table public.staff_profiles add constraint staff_username_format
  check (username is null or username ~ '^[a-z0-9][a-z0-9._-]{2,31}$');
create unique index if not exists staff_profiles_username_key on public.staff_profiles (username);

-- Exactly two operational staff roles: at most ONE active owner and ONE active moderator (employee).
create unique index if not exists staff_one_active_per_role on public.staff_profiles (role) where is_active;
