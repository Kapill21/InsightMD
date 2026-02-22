import { NextResponse } from 'next/server';
import { z } from 'zod';
import { extractEMREntry, extractExportPayload } from '@/lib/ai/emr-extractor';
import { buildExportPayloadFromEntry, buildSoapTextFromEntry } from '@/lib/emr/export-payload';
import { sendToConfiguredEmr } from '@/lib/emr/send-export';
import { tryBuildFastSoapExportPayload } from '@/lib/emr/fast-soap-parser';
import { diagnosticModel } from '@/lib/ai/model';
import {
  getSoapRequestContext,
  isSoapGenerationRequest,
  looksLikeSoapPayload,
} from '@/lib/emr/detection';

const autoExportSchema = z.object({
  text: z.string().min(1),
  forceGeneration: z.boolean().optional(),
  sourceType: z.enum(['dictation', 'interview', 'document', 'mixed']).optional(),
});

export async function POST(request: Request) {
  const parsed = autoExportSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.flatten() }, { status: 400 });
  }

  const { text, forceGeneration = false, sourceType = 'mixed' } = parsed.data;

  try {
    const isGenerationRequest = forceGeneration || isSoapGenerationRequest(text);
    const isStructuredSoapPayload = looksLikeSoapPayload(text);

    if (!isGenerationRequest && !isStructuredSoapPayload) {
      return NextResponse.json(
        { ok: false, skipped: true, error: 'No SOAP payload detected.' },
        { status: 200 },
      );
    }

    const fastResult = forceGeneration ? null : tryBuildFastSoapExportPayload(text);
    if (fastResult) {
      const result = await sendToConfiguredEmr(fastResult.payload);
      return NextResponse.json(
        { ...result.body, soapNoteText: fastResult.soapNoteText, extractionMode: 'fast-path' },
        { status: result.status },
      );
    }

    // Voice dictation uses generateText with the same reliable diagnosticModel — avoids
    // the JSON schema overhead of generateObject while staying on the stable 27B model.
    // Falls back to the full generateObject path only if this fails.
    if (sourceType === 'dictation') {
      try {
        const extracted = await extractExportPayload(text, diagnosticModel);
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
        return NextResponse.json(
          { ...result.body, soapNoteText, extractionMode: 'generate-text' },
          { status: result.status },
        );
      } catch (dictationErr) {
        console.error('[auto-export] fast dictation extraction failed, falling back:', dictationErr);
      }
    }

    // Primary extraction path: mirror normal SOAP->EMR conversion by using
    // generateObject extraction and shared export-payload builder.
    try {
      const entry = await extractEMREntry(text, sourceType);
      const payload = buildExportPayloadFromEntry(entry);
      const soapNoteText = buildSoapTextFromEntry(entry);
      const result = await sendToConfiguredEmr(payload);
      return NextResponse.json(
        { ...result.body, soapNoteText, extractionMode: 'generate-object' },
        { status: result.status },
      );
    } catch (objectErr) {
      console.error('[auto-export] generateObject extraction failed:', objectErr);
    }

    // Fallback extraction path for generation-style requests when JSON mode is unavailable.
    // Dictation already attempted this above, so skip to avoid a redundant call.
    if (isGenerationRequest && sourceType !== 'dictation') {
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
        return NextResponse.json(
          { ...result.body, soapNoteText, extractionMode: 'generate-text' },
          { status: result.status },
        );
      } catch (genErr) {
        console.error('[auto-export] generateText extraction failed:', genErr);
      }
    }

    try {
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

      return NextResponse.json({
        ...fallbackResult.body,
        soapNoteText: text,
        extractionMode: 'raw-fallback',
      }, { status: fallbackResult.status });
    } catch (fallbackError) {
      return NextResponse.json(
        {
          ok: false,
          error:
            fallbackError instanceof Error ? fallbackError.message : 'Auto export fallback failed.',
        },
        { status: 500 },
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
