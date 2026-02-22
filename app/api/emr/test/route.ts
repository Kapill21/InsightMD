import { NextResponse } from 'next/server';
import { getEMRAppSettings } from '@/lib/emr/settings-store';

const REQUEST_TIMEOUT_MS = 10000;

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export async function GET() {
  let settings;
  try {
    settings = await getEMRAppSettings();
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Failed to load EMR settings.' },
      { status: 500 },
    );
  }

  if (!settings.fhirBaseUrl) {
    return NextResponse.json(
      { ok: false, error: 'FHIR base URL is not configured.' },
      { status: 400 },
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const metadataUrl = `${normalizeBaseUrl(settings.fhirBaseUrl)}/metadata`;
    const response = await fetch(metadataUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/fhir+json, application/json',
        ...(settings.bearerToken ? { Authorization: `Bearer ${settings.bearerToken}` } : {}),
      },
      signal: controller.signal,
      cache: 'no-store',
    });

    let body: Record<string, unknown> | null = null;
    try {
      body = (await response.json()) as Record<string, unknown>;
    } catch {
      body = null;
    }

    if (!response.ok) {
      return NextResponse.json({
        ok: false,
        status: response.status,
        error:
          (body?.issue as Array<{ diagnostics?: string }> | undefined)?.[0]?.diagnostics ??
          `FHIR metadata request failed with status ${response.status}.`,
      });
    }

    return NextResponse.json({
      ok: true,
      status: response.status,
      fhirVersion: typeof body?.fhirVersion === 'string' ? body.fhirVersion : undefined,
      softwareName:
        typeof (body?.software as { name?: unknown } | undefined)?.name === 'string'
          ? (body?.software as { name: string }).name
          : undefined,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return NextResponse.json({
        ok: false,
        error: `Timed out after ${REQUEST_TIMEOUT_MS / 1000} seconds.`,
      });
    }

    return NextResponse.json({
      ok: false,
      error: error instanceof Error ? error.message : 'Connection test failed.',
    });
  } finally {
    clearTimeout(timeout);
  }
}
