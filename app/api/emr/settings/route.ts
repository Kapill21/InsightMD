import { z } from 'zod';
import { saveEmrSettings } from '@/lib/emr/settings-store';

const settingsSchema = z.object({
  fhirBaseUrl: z.string().url('FHIR Base URL must be a valid URL.'),
  bearerToken: z.string().optional().default(''),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = settingsSchema.parse(body);
    const fhirBaseUrl = parsed.fhirBaseUrl.replace(/\/+$/, '');
    const bearerToken = parsed.bearerToken.trim();

    const result = saveEmrSettings({
      fhirBaseUrl,
      bearerToken: bearerToken.length > 0 ? bearerToken : null,
    });

    return Response.json({
      ok: true,
      message: 'EMR settings saved.',
      updatedAt: result.updatedAt,
    });
  } catch (error) {
    const message =
      error instanceof z.ZodError
        ? error.issues[0]?.message ?? 'Invalid EMR settings payload.'
        : error instanceof Error
          ? error.message
          : 'Unexpected server error while saving EMR settings.';

    return Response.json({ error: message }, { status: 400 });
  }
}
