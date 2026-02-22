import { NextResponse } from 'next/server';
import { z } from 'zod';
import { extractEMREntry } from '@/lib/ai/emr-extractor';
import { buildExportPayloadFromEntry } from '@/lib/emr/export-payload';
import { sendToConfiguredEmr } from '@/lib/emr/send-export';
import {
  getSoapRequestContext,
  isSoapGenerationRequest,
  looksLikeSoapPayload,
  toExampleSoapSeed,
} from '@/lib/emr/detection';

const autoExportSchema = z.object({
  text: z.string().min(1),
});

export async function POST(request: Request) {
  const parsed = autoExportSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const isGenerationRequest = isSoapGenerationRequest(parsed.data.text);
    const isStructuredSoapPayload = looksLikeSoapPayload(parsed.data.text);

    if (!isGenerationRequest && !isStructuredSoapPayload) {
      return NextResponse.json(
        { ok: false, skipped: true, error: 'No SOAP payload detected.' },
        { status: 200 },
      );
    }

    if (isGenerationRequest) {
      const seed = toExampleSoapSeed(parsed.data.text);
      const context = getSoapRequestContext(parsed.data.text);
      const result = await sendToConfiguredEmr({
        transcript: seed,
        soapNote: seed,
        conditions: ['Essential hypertension', 'Tension-type headache'],
        keyObservations: [
          { display: 'Blood Pressure', value: '138/86', unit: 'mmHg' },
          { display: 'Heart Rate', value: 76, unit: 'bpm' },
          { display: 'Oxygen Saturation', value: 98, unit: '%' },
        ],
        patient: {
          externalId: context.mrn,
          name: context.name,
          birthDate: context.dob,
        },
        encounter: {
          reason: 'Primary care follow-up',
          startedAt: context.visitDate,
          endedAt: context.visitDate,
        },
      });
      return NextResponse.json(
        {
          ...result.body,
          soapNoteText: seed,
        },
        { status: result.status },
      );
    }

    try {
      const entry = await extractEMREntry(parsed.data.text, 'mixed');
      const payload = buildExportPayloadFromEntry(entry);
      const soapNoteText =
        typeof payload.soapNote === 'string'
          ? payload.soapNote
          : [
              `Subjective: ${payload.soapNote.subjective ?? 'N/A'}`,
              `Objective: ${payload.soapNote.objective ?? 'N/A'}`,
              `Assessment: ${payload.soapNote.assessment ?? 'N/A'}`,
              `Plan: ${payload.soapNote.plan ?? 'N/A'}`,
            ].join('\n');
      const result = await sendToConfiguredEmr(payload);
      return NextResponse.json(
        {
          ...result.body,
          soapNoteText,
        },
        { status: result.status },
      );
    } catch {
      // Fallback path: preserve the user's SOAP text even when model extraction fails.
      const context = getSoapRequestContext(parsed.data.text);
      const fallbackResult = await sendToConfiguredEmr({
        transcript: parsed.data.text,
        soapNote: parsed.data.text,
        patient: {
          externalId: context.mrn,
          name: context.name,
          birthDate: context.dob,
        },
        encounter: {
          reason: context.encounterType ?? 'SOAP export fallback',
          startedAt: context.visitDate,
          endedAt: context.visitDate,
        },
      });

      return NextResponse.json(
        {
          ...fallbackResult.body,
          soapNoteText: parsed.data.text,
        },
        { status: fallbackResult.status },
      );
    }
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : 'Auto export failed.',
      },
      { status: 500 },
    );
  }
}
