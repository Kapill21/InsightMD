# Local EMR Test Harness

This folder gives you a quick local setup to validate InsightMD EMR integration end-to-end.

## What It Includes

- `server.js`: Lightweight Node.js test server — no Docker needed. Displays exported SOAP data clearly.
- `docker-compose.yml`: Full HAPI FHIR server (Docker) if you need real FHIR persistence.
- `sample-export-payload.json`: Ready sample payload for `/api/emr/export`
- `quick-test.ps1`: One-command smoke test of settings -> connection test -> export

## Quick Start (Node.js — no Docker)

This is the easiest way to verify that export data looks correct.

From the repo root:

```powershell
node test-emr/server.js
```

Then open **http://localhost:8080** in your browser. Every time the app exports a bundle the
page auto-refreshes and shows the patient, encounter, conditions, observations, and full SOAP note
in a readable layout. The same data is also printed to the terminal.

Configure the app's FHIR Base URL to `http://localhost:8080/fhir` (no auth token needed).

## Prerequisites (for Docker / quick-test.ps1)

1. InsightMD app running on `http://localhost:3000`
2. Docker Desktop running
3. `.env.local` configured with:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `EMR_TOKEN_ENCRYPTION_KEY`

## Start Full HAPI FHIR Server (Docker)

From repo root:

```powershell
docker compose -f .\test-emr\docker-compose.yml up -d
```

Wait until server is healthy, then open:

- `http://localhost:8080/fhir/metadata`

## Run End-to-End API Smoke Test

From repo root:

```powershell
.\test-emr\quick-test.ps1
```

Optional custom URLs:

```powershell
.\test-emr\quick-test.ps1 -AppUrl "http://localhost:3000" -FhirUrl "http://localhost:8080/fhir"
```

## Manual Quick Checks

Save settings:

```powershell
Invoke-RestMethod -Method POST -Uri "http://localhost:3000/api/emr/settings" -ContentType "application/json" -Body '{"fhirBaseUrl":"http://localhost:8080/fhir","autoExport":false}'
```

Connection test:

```powershell
Invoke-RestMethod -Method GET -Uri "http://localhost:3000/api/emr/test"
```

Export sample:

```powershell
Invoke-RestMethod -Method POST -Uri "http://localhost:3000/api/emr/export" -ContentType "application/json" -Body (Get-Content -Raw .\test-emr\sample-export-payload.json)
```

## Stop Local FHIR Server

```powershell
docker compose -f .\test-emr\docker-compose.yml down
```
