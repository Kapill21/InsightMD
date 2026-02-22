import { z } from 'zod';
import { getEmrSettings } from '@/lib/emr/settings-store';

const testSchema = z.object({
  fhirBaseUrl: z.string().url('FHIR Base URL must be a valid URL.').optional(),
  bearerToken: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const parsed = testSchema.parse(body);
    const saved = getEmrSettings();

    const fhirBaseUrl = (parsed.fhirBaseUrl ?? saved?.fhirBaseUrl ?? '').replace(/\/+$/, '');
    const bearerToken = (parsed.bearerToken ?? saved?.bearerToken ?? '').trim();

    if (!fhirBaseUrl) {
      return Response.json(
        { error: 'FHIR Base URL is required. Save settings first or provide a URL in test payload.' },
        { status: 400 },
      );
    }

    const response = await fetch(`${fhirBaseUrl}/metadata`, {
      method: 'GET',
      headers: {
        Accept: 'application/fhir+json, application/json',
        ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
      },
      cache: 'no-store',
    });

    const text = await response.text();
    if (!response.ok) {
      return Response.json(
        {
          error: `FHIR server test failed (${response.status} ${response.statusText}).`,
          details: text.slice(0, 400),
        },
        { status: 400 },
      );
    }

    let parsedBody: { software?: { name?: string; version?: string }; fhirVersion?: string } | null =
      null;
    try {
      parsedBody = JSON.parse(text) as { software?: { name?: string; version?: string }; fhirVersion?: string };
    } catch {
      parsedBody = null;
    }

    return Response.json({
      ok: true,
      message: 'FHIR server connection successful.',
      server: {
        fhirVersion: parsedBody?.fhirVersion ?? 'unknown',
        softwareName: parsedBody?.software?.name ?? 'unknown',
        softwareVersion: parsedBody?.software?.version ?? 'unknown',
      },
    });
  } catch (error) {
    const message =
      error instanceof z.ZodError
        ? error.issues[0]?.message ?? 'Invalid EMR test payload.'
        : error instanceof Error
          ? error.message
          : 'Unexpected server error while testing EMR connection.';

    return Response.json({ error: message }, { status: 400 });
  }
}
