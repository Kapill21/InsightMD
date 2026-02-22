# InsightMD EMR Integration (FHIR R4 Sandbox)

This project supports sandbox-only EMR export using FHIR R4.

## Disclaimer

This integration is for hackathon/demo use with sandbox FHIR servers only.  
It is not configured for Epic, Cerner, or any production EMR connectivity.

## Run a Local HAPI FHIR Sandbox

```bash
docker run -p 8080:8080 hapiproject/hapi:latest
```

FHIR base URL example:

```text
http://localhost:8080/fhir
```

## Configure Environment

Set these in `.env.local`:

```text
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
EMR_TOKEN_ENCRYPTION_KEY=...
```

`EMR_TOKEN_ENCRYPTION_KEY` must decode to 32 bytes (AES-256-GCM).
`SUPABASE_SERVICE_ROLE_KEY` is used server-side only for app-level EMR settings storage.

## Apply Supabase Migration

Use this migration (`supabase/migrations/002_emr_app_settings.sql`):

```sql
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
```

## Settings Flow

1. Open `/settings/emr` (no user login required).
2. Save:
- `FHIR Base URL` (required)
- `Bearer Token` (optional)
- `Auto-export` toggle (optional)
3. Click `Test Connection` to call:
- `GET {FHIR_BASE_URL}/metadata`

## Export Flow

Manual export and auto-export call `POST /api/emr/export`.

The export route builds and sends a FHIR R4 transaction Bundle with:

- `Patient`
- `Encounter`
- `Condition` (0..n)
- `Observation` (0..n)
- `DocumentReference`

`DocumentReference` includes a base64 attachment containing both SOAP note text and transcript text.

## Quick Metadata Test

After saving settings:

```bash
curl -i http://localhost:3000/api/emr/test
```

You should receive status details and detected `fhirVersion` when connection succeeds.
