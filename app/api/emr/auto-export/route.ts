import { NextResponse } from 'next/server';
import { z } from 'zod';
import { extractEMREntry, extractExportPayload } from '@/lib/ai/emr-extractor';
import { buildExportPayloadFromEntry, buildSoapTextFromEntry } from '@/lib/emr/export-payload';
import { sendToConfiguredEmr } from '@/lib/emr/send-export';
import { tryBuildFastSoapExportPayload } from '@/lib/emr/fast-soap-parser';
import {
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

  const { text } = parsed.data;

  try {
    const isGenerationRequest = isSoapGenerationRequest(text);
    const isStructuredSoapPayload = looksLikeSoapPayload(text);

    if (!isGenerationRequest && !isStructuredSoapPayload) {
      return NextResponse.json(
        { ok: false, skipped: true, error: 'No SOAP payload detected.' },
        { status: 200 },
      );
    }

    const fastResult = tryBuildFastSoapExportPayload(text);
    if (fastResult) {
      const result = await sendToConfiguredEmr(fastResult.payload);
      return NextResponse.json(
        { ...result.body, soapNoteText: fastResult.soapNoteText, extractionMode: 'fast-path' },
        { status: result.status },
      );
    }

    // Generation request (free-form notes): use generateText-based extractor which
    // works with providers that don't support generateObject / JSON schema mode.
    if (isGenerationRequest) {
      try {
        const extracted = await extractExportPayload(text);
        const soapNoteText = [
          `Subjective: ${extracted.soapNote.subjective}`,
          `Objective: ${extracted.soapNote.objective}`,
          `Assessment: ${extracted.soapNote.assessment}`,
          `Plan: ${extracted.soapNote.plan}`,
        ].join('\n\n');
        const result = await sendToConfiguredEmr({
          transcript: extracted.transcript,
          soapNote: extracted.soapNote,
          conditions: extracted.conditions,
          keyObservations: extracted.keyObservations,
          patient: extracted.patient,
          encounter: extracted.encounter,
        });
        return NextResponse.json({ ...result.body, soapNoteText }, { status: result.status });
      } catch (genErr) {
        console.error('[auto-export] generateText extraction failed:', genErr);
        // Fall through to structured SOAP path or hard fallback below.
      }
    }

    // Structured SOAP payload path: try generateObject-based extraction first.
    try {
      const entry = await extractEMREntry(text, 'mixed');
      const payload = buildExportPayloadFromEntry(entry);
      const soapNoteText = buildSoapTextFromEntry(entry);
      const result = await sendToConfiguredEmr(payload);
      return NextResponse.json({ ...result.body, soapNoteText }, { status: result.status });
    } catch {
      // Last resort: send the raw text as the SOAP note with whatever demographics
      // the regex parser can pull out.
      const context = getSoapRequestContext(text);
      const fallbackResult = await sendToConfiguredEmr({
        transcript: text,
        soapNote: text,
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
        { ...fallbackResult.body, soapNoteText: text },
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
