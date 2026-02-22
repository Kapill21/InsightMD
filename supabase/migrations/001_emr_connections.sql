create extension if not exists pgcrypto;

create table if not exists public.emr_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  fhir_base_url text not null,
  bearer_token_encrypted text,
  auto_export boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists emr_connections_user_id_key
  on public.emr_connections(user_id);

alter table public.emr_connections enable row level security;

create policy "Users can view own emr connection"
  on public.emr_connections
  for select
  using (auth.uid() = user_id);

create policy "Users can insert own emr connection"
  on public.emr_connections
  for insert
  with check (auth.uid() = user_id);

create policy "Users can update own emr connection"
  on public.emr_connections
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create or replace function public.set_updated_at_timestamp()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_emr_connections_updated_at on public.emr_connections;
create trigger set_emr_connections_updated_at
before update on public.emr_connections
for each row
execute function public.set_updated_at_timestamp();
