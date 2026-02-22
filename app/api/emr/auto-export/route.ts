import { NextResponse } from 'next/server';
import { z } from 'zod';
import { extractEMREntry } from '@/lib/ai/emr-extractor';
import { buildExportPayloadFromEntry } from '@/lib/emr/export-payload';
import { sendToConfiguredEmr } from '@/lib/emr/send-export';
import {
  buildGeneratedSoapPackage,
  getSoapRequestContext,
  isSoapGenerationRequest,
  looksLikeSoapPayload,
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

    // Deterministic generation path: parse provided parameters and map them to
    // SOAP + FHIR payload fields without relying on model behavior.
    if (isGenerationRequest) {
      const generated = buildGeneratedSoapPackage(parsed.data.text);
      const generatedResult = await sendToConfiguredEmr({
        transcript: generated.soapNoteText,
        soapNote: generated.soapNoteText,
        conditions: generated.conditions,
        keyObservations: generated.keyObservations,
        patient: generated.patient,
        encounter: generated.encounter,
      });

      return NextResponse.json(
        {
          ...generatedResult.body,
          soapNoteText: generated.soapNoteText,
        },
        { status: generatedResult.status },
      );
    }

    // Structured SOAP payload path: try full extraction first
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
      // Fallback: preserve the user's SOAP text and basic demographics.
      const context = getSoapRequestContext(parsed.data.text);
      const fallbackResult = await sendToConfiguredEmr({
        transcript: parsed.data.text,
        soapNote: parsed.data.text,
        patient: {
          externalId: context.mrn ?? `AUTO-${Date.now()}`,
          name: context.name,
          birthDate: context.dob,
          gender: context.gender,
        },
        encounter: {
          reason: context.chiefComplaint ?? context.encounterType ?? 'SOAP note',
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
