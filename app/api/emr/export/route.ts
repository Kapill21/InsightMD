import { z } from 'zod';

const exportPayloadSchema = z.object({
  patientName: z.string().nullable().optional(),
  patientAge: z.union([z.number().int().nonnegative(), z.string()]).nullable().optional(),
  transcript: z.string().min(1),
  soapNote: z.object({
    subjective: z.string().optional().default(''),
    objective: z.string().optional().default(''),
    assessment: z.string().optional().default(''),
    plan: z.string().optional().default(''),
  }),
  conditions: z.array(z.string()).default([]),
  keyObservations: z.array(z.string()).default([]),
  generatedAt: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const json = await req.json();
    const payload = exportPayloadSchema.parse(json);

    const exportId = `emr-${Date.now()}`;

    // Demo-ready stub: persist by forwarding to a real EMR/FHIR backend in future iterations.
    console.log('[api/emr/export] accepted payload', {
      exportId,
      patientName: payload.patientName ?? null,
      hasTranscript: payload.transcript.length > 0,
      conditions: payload.conditions.length,
      observations: payload.keyObservations.length,
      generatedAt: payload.generatedAt ?? new Date().toISOString(),
    });

    return Response.json({
      ok: true,
      exportId,
      message: 'Visit summary accepted for EMR export.',
      receivedAt: new Date().toISOString(),
    });
  } catch (error) {
    const message =
      error instanceof z.ZodError
        ? 'Invalid export payload. Please provide transcript, SOAP note, conditions, and key observations.'
        : error instanceof Error
          ? error.message
          : 'Unexpected server error while exporting to EMR.';

    return Response.json({ error: message }, { status: 400 });
  }
}
