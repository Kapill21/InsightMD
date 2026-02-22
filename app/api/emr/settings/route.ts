import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getEMRAppSettings, saveEMRAppSettings } from '@/lib/emr/settings-store';

const settingsSchema = z.object({
  fhirBaseUrl: z.string().url(),
  bearerToken: z.string().optional(),
  autoExport: z.boolean().optional(),
});

export async function GET() {
  try {
    const settings = await getEMRAppSettings();
    return NextResponse.json({
      fhirBaseUrl: settings.fhirBaseUrl,
      autoExport: settings.autoExport,
      hasToken: settings.hasToken,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load EMR settings.' },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const parsed = settingsSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const payload = parsed.data;
    const saved = await saveEMRAppSettings({
      fhirBaseUrl: payload.fhirBaseUrl,
      bearerToken: payload.bearerToken,
      autoExport: payload.autoExport ?? false,
    });

    return NextResponse.json({
      ok: true,
      fhirBaseUrl: saved.fhirBaseUrl,
      autoExport: saved.autoExport,
      hasToken: saved.hasToken,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to save EMR settings.' },
      { status: 500 },
    );
  }
}
