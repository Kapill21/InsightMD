create table if not exists public.emr_app_settings (
  id integer primary key default 1 check (id = 1),
  fhir_base_url text not null,
  bearer_token_encrypted text,
  auto_export boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.set_updated_at_timestamp()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_emr_app_settings_updated_at on public.emr_app_settings;
create trigger set_emr_app_settings_updated_at
before update on public.emr_app_settings
for each row
execute function public.set_updated_at_timestamp();
