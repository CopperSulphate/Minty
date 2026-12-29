-- Minty personal finance state (one encrypted-at-rest JSONB document per authenticated user)
-- Local-first client keeps minty_os_v3 in device storage and syncs here when signed in.

create table if not exists public.user_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  schema_version integer not null default 3,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- Keep updated_at current on every update (SECURITY INVOKER with empty search_path)
create or replace function public.handle_user_state_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_user_state_updated_at on public.user_state;
create trigger trg_user_state_updated_at
  before update on public.user_state
  for each row
  execute function public.handle_user_state_updated_at();

-- Enable Row Level Security (mandatory for exposed public schema)
alter table public.user_state enable row level security;

-- Explicit least-privilege grants (separate from RLS)
revoke all on table public.user_state from anon;
grant select, insert, update, delete on table public.user_state to authenticated;

-- Strict per-user ownership policies using TO authenticated + (select auth.uid())
drop policy if exists "Users can view their own state" on public.user_state;
create policy "Users can view their own state"
  on public.user_state
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own state" on public.user_state;
create policy "Users can insert their own state"
  on public.user_state
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own state" on public.user_state;
create policy "Users can update their own state"
  on public.user_state
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own state" on public.user_state;
create policy "Users can delete their own state"
  on public.user_state
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);
