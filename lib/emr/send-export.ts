import { buildBundle } from '@/lib/fhir/buildBundle';
import { getEMRAppSettings } from '@/lib/emr/settings-store';

const REQUEST_TIMEOUT_MS = 15000;
const MAX_RESPONSE_PREVIEW_LENGTH = 5000;

type ExportPayload = {
  transcript: string;
  soapNote: string | { subjective?: string; objective?: string; assessment?: string; plan?: string };
  conditions?: Array<string | { display: string; code?: string; clinicalStatus?: string }>;
  keyObservations?: Array<string | { display: string; value: string | number; unit?: string; code?: string }>;
  patient?: { externalId?: string; name?: string; gender?: string; birthDate?: string };
  encounter?: { reason?: string; startedAt?: string; endedAt?: string; classCode?: string };
};

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function normalizeSoapText(input: ExportPayload['soapNote']): string {
  if (typeof input === 'string') return input;

  return [
    `Subjective: ${input.subjective ?? 'N/A'}`,
    `Objective: ${input.objective ?? 'N/A'}`,
    `Assessment: ${input.assessment ?? 'N/A'}`,
    `Plan: ${input.plan ?? 'N/A'}`,
  ].join('\n');
}

function normalizeConditions(
  conditions: ExportPayload['conditions'],
): Array<{ display: string; code?: string; clinicalStatus?: string }> {
  return (conditions ?? []).map((condition) =>
    typeof condition === 'string' ? { display: condition } : condition,
  );
}

function normalizeObservations(
  observations: ExportPayload['keyObservations'],
): Array<{ display: string; value: string | number; unit?: string; code?: string }> {
  return (observations ?? []).map((observation) =>
    typeof observation === 'string'
      ? { display: observation, value: observation }
      : observation,
  );
}

function trimResponseBody(input: unknown): unknown {
  if (typeof input === 'string') {
    return input.length > MAX_RESPONSE_PREVIEW_LENGTH
      ? `${input.slice(0, MAX_RESPONSE_PREVIEW_LENGTH)}... [truncated]`
      : input;
  }

  const serialized = JSON.stringify(input);
  if (serialized.length <= MAX_RESPONSE_PREVIEW_LENGTH) return input;
  return `${serialized.slice(0, MAX_RESPONSE_PREVIEW_LENGTH)}... [truncated]`;
}

export async function sendToConfiguredEmr(payload: ExportPayload) {
  const settings = await getEMRAppSettings();

  if (!settings.fhirBaseUrl) {
    return {
      ok: false as const,
      status: 400,
      body: { error: 'FHIR base URL is not configured.' },
    };
  }

  const bundle = buildBundle({
    patient: payload.patient
      ? {
          id: payload.patient.externalId,
          name: payload.patient.name,
          gender: payload.patient.gender,
          birthDate: payload.patient.birthDate,
        }
      : undefined,
    encounter: payload.encounter
      ? {
          reason: payload.encounter.reason,
          start: payload.encounter.startedAt,
          end: payload.encounter.endedAt,
          classCode: payload.encounter.classCode,
        }
      : undefined,
    soapNoteText: normalizeSoapText(payload.soapNote),
    transcriptText: payload.transcript,
    conditions: normalizeConditions(payload.conditions),
    observations: normalizeObservations(payload.keyObservations),
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(normalizeBaseUrl(settings.fhirBaseUrl), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/fhir+json',
        Accept: 'application/fhir+json, application/json',
        ...(settings.bearerToken ? { Authorization: `Bearer ${settings.bearerToken}` } : {}),
      },
      body: JSON.stringify(bundle),
      signal: controller.signal,
      cache: 'no-store',
    });

    const responseText = await response.text();
    let responseBody: unknown = responseText;
    try {
      responseBody = JSON.parse(responseText);
    } catch {
      // Keep as plain text
    }

    if (!response.ok) {
      return {
        ok: false as const,
        status: 502,
        body: {
          error: 'FHIR export failed.',
          fhirStatus: response.status,
          responseBody: trimResponseBody(responseBody),
        },
      };
    }

    return {
      ok: true as const,
      status: 200,
      body: {
        ok: true,
        fhirStatus: response.status,
        responseBody: trimResponseBody(responseBody),
      },
    };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return {
        ok: false as const,
        status: 504,
        body: { error: `Timed out after ${REQUEST_TIMEOUT_MS / 1000} seconds.` },
      };
    }

    return {
      ok: false as const,
      status: 500,
      body: { error: error instanceof Error ? error.message : 'FHIR export failed.' },
    };
  } finally {
    clearTimeout(timeout);
  }
}
