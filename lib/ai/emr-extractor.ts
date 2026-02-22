import { generateObject, generateText, LanguageModel } from 'ai';
import { z } from 'zod';
import { diagnosticModel, fastModel } from './model';
import { EMREntry, EMRSourceType } from '@/types/emr';
import { getSoapRequestContext } from '@/lib/emr/detection';

const VitalSignsSchema = z.object({
  bloodPressure: z.string().optional().describe('e.g. "120/80 mmHg"'),
  heartRate: z.string().optional().describe('e.g. "72 bpm"'),
  temperature: z.string().optional().describe('e.g. "98.6 F"'),
  respiratoryRate: z.string().optional().describe('e.g. "16/min"'),
  oxygenSaturation: z.string().optional().describe('e.g. "98%"'),
  weight: z.string().optional(),
  height: z.string().optional(),
  bmi: z.string().optional(),
  painScale: z.string().optional().describe('e.g. "7/10"'),
  bloodGlucose: z.string().optional(),
});

const SymptomSchema = z.object({
  name: z.string(),
  duration: z.string().optional(),
  severity: z.string().optional(),
  onset: z.string().optional(),
  location: z.string().optional(),
  quality: z.string().optional(),
  modifyingFactors: z.string().optional(),
});

const DiagnosisSchema = z.object({
  name: z.string(),
  icd10Code: z.string().optional(),
  type: z.enum(['primary', 'differential', 'secondary']),
  confidence: z.enum(['confirmed', 'probable', 'possible']).optional(),
});

const LabResultSchema = z.object({
  test: z.string(),
  value: z.string(),
  unit: z.string().optional(),
  flag: z.enum(['high', 'low', 'critical', 'normal']).optional(),
});

const MedicationOrderSchema = z.object({
  name: z.string(),
  dose: z.string().optional(),
  frequency: z.string().optional(),
  duration: z.string().optional(),
  route: z.string().optional(),
});

const EMRSchema = z.object({
  patientInfo: z
    .object({
      name: z.string().optional(),
      age: z.string().optional(),
      gender: z.string().optional(),
      dob: z.string().optional(),
      mrn: z.string().optional(),
    })
    .optional(),
  subjective: z
    .object({
      chiefComplaint: z.string().optional(),
      historyOfPresentIllness: z.string().optional(),
      symptoms: z.array(SymptomSchema).default([]),
      pastMedicalHistory: z.array(z.string()).optional(),
      currentMedications: z.array(z.string()).optional(),
      allergies: z.array(z.string()).optional(),
      socialHistory: z.string().optional(),
      familyHistory: z.string().optional(),
      reviewOfSystems: z.string().optional(),
    })
    .optional(),
  objective: z
    .object({
      vitalSigns: VitalSignsSchema.optional(),
      physicalExam: z.string().optional(),
      labResults: z.array(LabResultSchema).optional(),
      imagingResults: z.array(z.string()).optional(),
    })
    .optional(),
  assessment: z
    .object({
      diagnoses: z.array(DiagnosisSchema).default([]),
      clinicalImpression: z.string().optional(),
    })
    .optional(),
  plan: z
    .object({
      treatments: z.array(z.string()).optional(),
      medications: z.array(MedicationOrderSchema).optional(),
      orders: z.array(z.string()).optional(),
      referrals: z.array(z.string()).optional(),
      followUp: z.string().optional(),
      patientInstructions: z.string().optional(),
    })
    .optional(),
  metadata: z.object({
    extractedAt: z.string(),
    sourceType: z.enum(['dictation', 'interview', 'document', 'mixed']),
    clinicianName: z.string().optional(),
    visitDate: z.string().optional(),
    visitType: z.string().optional(),
    confidence: z.enum(['high', 'medium', 'low']),
  }),
});

export async function extractEMREntry(
  text: string,
  sourceType: EMRSourceType = 'mixed',
  model: LanguageModel = diagnosticModel,
): Promise<EMREntry> {
  const systemPrompt = `You are a clinical documentation specialist. Extract structured EMR (Electronic Medical Record) data from the provided clinical text into SOAP note format.

Guidelines:
- Subjective: Patient-reported symptoms, chief complaint, history, medications, allergies
- Objective: Vital signs (exact values as stated), physical exam findings, lab/imaging results
- Assessment: Diagnoses with ICD-10 codes where identifiable; mark primary vs. differential vs. secondary
- Plan: Treatment plan, medication orders (name, dose, frequency, route, duration), referrals, follow-up

Notes:
- Text may include a "Patient Information" or "Patient Encounter Details" header followed by bullet points; capture demographic fields (name, age, sex, DOB, MRN) wherever they appear.
- If the very first line of the text is a standalone proper name (e.g. "James Whitfield") followed by demographic lines (DOB, MRN, Gender), treat that first line as the patient name.

Rules:
- Only extract what is explicitly stated - do not infer or fabricate data
- Preserve original values verbatim (e.g., "BP 130/85" -> bloodPressure: "130/85 mmHg")
- For diagnoses: type='primary' for main diagnosis, 'differential' for alternatives, 'secondary' for comorbidities
- Set confidence: 'high' if all SOAP sections present, 'medium' if partial, 'low' if minimal clinical info
- Set extractedAt to current ISO timestamp`;

  const userMessage = `${systemPrompt}\n\nExtract the structured EMR entry from this clinical text (source: ${sourceType}):\n\n${text}`;

  try {
    const { object } = await generateObject({
      model,
      schema: EMRSchema,
      prompt: userMessage,
      temperature: 0.1,
    });

    return {
      ...object,
      metadata: {
        ...object.metadata,
        extractedAt: new Date().toISOString(),
        sourceType,
      },
    } as EMREntry;
  } catch (error) {
    if (!includesRoleAlternationError(error)) {
      throw error;
    }

    console.warn(
      '[emr-extractor] generateObject rejected due role alternation. Falling back to heuristic extraction (no AI).',
    );

    const today = new Date().toISOString().slice(0, 10);
    const heuristic = buildHeuristicPayload(text, today);
    return buildEntryFromExportPayload(heuristic, sourceType);
  }
}

// ---------------------------------------------------------------------------
// Text-based export payload extraction
// Uses generateText (widely supported) and parses JSON from the response.
// Suitable for providers that don't support generateObject / JSON mode.
// ---------------------------------------------------------------------------

export type ExtractedExportPayload = {
  soapNote: { subjective: string; objective: string; assessment: string; plan: string };
  transcript: string;
  patient: { name?: string; externalId?: string; gender?: string; birthDate?: string };
  encounter: { reason?: string; startedAt?: string; endedAt?: string; classCode: string };
  conditions: Array<{ display: string; code?: string }>;
  keyObservations: Array<{ display: string; value: string | number; unit?: string }>;
};

const ROLE_ALTERNATION_ERROR_SNIPPET = 'Conversation roles must alternate user/assistant';

function includesRoleAlternationError(error: unknown): boolean {
  const stack: unknown[] = [error];
  const visited = new Set<unknown>();

  while (stack.length > 0) {
    const current = stack.pop();
    if (current == null) continue;

    if (typeof current === 'string') {
      if (current.includes(ROLE_ALTERNATION_ERROR_SNIPPET)) {
        return true;
      }
      continue;
    }

    if (typeof current !== 'object') {
      continue;
    }

    if (visited.has(current)) {
      continue;
    }
    visited.add(current);

    if (current instanceof Error) {
      if (current.message.includes(ROLE_ALTERNATION_ERROR_SNIPPET)) {
        return true;
      }

      const withCause = current as Error & { cause?: unknown };
      stack.push(withCause.cause);
    }

    const record = current as Record<string, unknown>;

    if (
      typeof record.message === 'string' &&
      record.message.includes(ROLE_ALTERNATION_ERROR_SNIPPET)
    ) {
      return true;
    }

    if (
      typeof record.responseBody === 'string' &&
      record.responseBody.includes(ROLE_ALTERNATION_ERROR_SNIPPET)
    ) {
      return true;
    }

    stack.push(record.cause);
    stack.push(record.lastError);
    stack.push(record.error);

    if (Array.isArray(record.errors)) {
      stack.push(...record.errors);
    }
  }

  return false;
}

function formatObservationValue(value: string | number, unit?: string): string {
  const normalizedValue = typeof value === 'number' ? String(value) : value.trim();
  if (!unit) return normalizedValue;
  if (normalizedValue.toLowerCase().includes(unit.toLowerCase())) {
    return normalizedValue;
  }
  return `${normalizedValue} ${unit}`;
}

function extractVitalSignsFromPayload(
  payload: ExtractedExportPayload,
): NonNullable<NonNullable<EMREntry['objective']>['vitalSigns']> | undefined {
  const vitalSigns: NonNullable<NonNullable<EMREntry['objective']>['vitalSigns']> = {};

  for (const observation of payload.keyObservations) {
    const label = observation.display.trim().toLowerCase();
    const value = formatObservationValue(observation.value, observation.unit);

    if (label === 'blood pressure' || label === 'bp') {
      vitalSigns.bloodPressure = value;
      continue;
    }

    if (label === 'heart rate' || label === 'hr' || label === 'pulse') {
      vitalSigns.heartRate = value;
      continue;
    }

    if (label === 'temperature' || label === 'temp') {
      vitalSigns.temperature = value;
      continue;
    }

    if (label === 'respiratory rate' || label === 'rr') {
      vitalSigns.respiratoryRate = value;
      continue;
    }

    if (label === 'oxygen saturation' || label === 'spo2' || label === 'o2 sat') {
      vitalSigns.oxygenSaturation = value;
      continue;
    }

    if (label === 'weight') {
      vitalSigns.weight = value;
      continue;
    }

    if (label === 'height') {
      vitalSigns.height = value;
      continue;
    }

    if (label === 'bmi') {
      vitalSigns.bmi = value;
      continue;
    }

    if (label === 'pain scale' || label === 'pain') {
      vitalSigns.painScale = value;
      continue;
    }

    if (label === 'blood glucose' || label === 'glucose') {
      vitalSigns.bloodGlucose = value;
    }
  }

  return Object.keys(vitalSigns).length > 0 ? vitalSigns : undefined;
}

function buildEntryFromExportPayload(
  payload: ExtractedExportPayload,
  sourceType: EMRSourceType,
): EMREntry {
  const soapSections = [
    payload.soapNote.subjective,
    payload.soapNote.objective,
    payload.soapNote.assessment,
    payload.soapNote.plan,
  ].filter((section) => section.trim().length > 0).length;

  const hasStructuredSignals = payload.conditions.length > 0 || payload.keyObservations.length > 0;

  const confidence: EMREntry['metadata']['confidence'] =
    soapSections === 4 && hasStructuredSignals
      ? 'high'
      : soapSections >= 2 || hasStructuredSignals
        ? 'medium'
        : 'low';

  const diagnoses: NonNullable<NonNullable<EMREntry['assessment']>['diagnoses']> =
    payload.conditions.map((condition, index) => ({
      name: condition.display,
      icd10Code: condition.code,
      type: index === 0 ? 'primary' : 'differential',
      confidence: soapSections >= 3 ? 'probable' : 'possible',
    }));

  const vitalSigns = extractVitalSignsFromPayload(payload);

  return {
    patientInfo: {
      name: payload.patient.name,
      gender: payload.patient.gender,
      dob: payload.patient.birthDate,
      mrn: payload.patient.externalId,
    },
    subjective: {
      chiefComplaint: payload.encounter.reason,
      historyOfPresentIllness: payload.soapNote.subjective,
      symptoms: [],
    },
    objective: {
      vitalSigns,
      physicalExam: payload.soapNote.objective,
    },
    assessment: {
      diagnoses,
      clinicalImpression: payload.soapNote.assessment,
    },
    plan: {
      followUp: payload.soapNote.plan,
    },
    metadata: {
      extractedAt: new Date().toISOString(),
      sourceType,
      confidence,
    },
  };
}

function asObject(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  return value as Record<string, unknown>;
}

function asString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function normalizeDate(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const match = value.match(/\d{4}-\d{2}-\d{2}/);
  return match?.[0];
}

function normalizeGender(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const normalized = value.toLowerCase();
  if (normalized === 'male' || normalized === 'female' || normalized === 'other') {
    return normalized;
  }
  if (normalized === 'unknown') {
    return 'unknown';
  }
  return undefined;
}

function normalizeJsonCandidate(input: string): string {
  return input
    .trim()
    .replace(/^\uFEFF/, '')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/^\s*json\s*/i, '')
    .replace(/,\s*([}\]])/g, '$1');
}

function closeOpenJsonDelimiters(input: string): string {
  const stack: Array<'{' | '['> = [];
  let inString = false;
  let escaping = false;

  for (const char of input) {
    if (inString) {
      if (escaping) {
        escaping = false;
        continue;
      }
      if (char === '\\') {
        escaping = true;
        continue;
      }
      if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
      continue;
    }

    if (char === '{' || char === '[') {
      stack.push(char);
      continue;
    }

    if (char === '}') {
      if (stack.at(-1) === '{') stack.pop();
      continue;
    }

    if (char === ']') {
      if (stack.at(-1) === '[') stack.pop();
    }
  }

  const suffix = stack
    .reverse()
    .map((char) => (char === '{' ? '}' : ']'))
    .join('');

  return `${input}${suffix}`;
}

function extractBalancedJsonObject(raw: string): string | undefined {
  const start = raw.indexOf('{');
  if (start === -1) return undefined;

  let depth = 0;
  let inString = false;
  let escaping = false;

  for (let index = start; index < raw.length; index += 1) {
    const char = raw[index];

    if (inString) {
      if (escaping) {
        escaping = false;
        continue;
      }
      if (char === '\\') {
        escaping = true;
        continue;
      }
      if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
      continue;
    }

    if (char === '{') {
      depth += 1;
      continue;
    }

    if (char === '}') {
      depth -= 1;
      if (depth === 0) {
        return raw.slice(start, index + 1).trim();
      }
    }
  }

  // Truncated response: return from first "{" and let delimiter repair attempt closure.
  return raw.slice(start).trim();
}

function tryParseJsonObject(candidate: string): Record<string, unknown> | null {
  const normalized = normalizeJsonCandidate(candidate);
  const attempts = [normalized, closeOpenJsonDelimiters(normalized)];

  for (const attempt of attempts) {
    try {
      const parsed = JSON.parse(attempt);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Continue to next parse strategy.
    }
  }

  return null;
}

function parseGeneratedPayload(raw: string): Record<string, unknown> | null {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1]?.trim();
  const balanced = extractBalancedJsonObject(raw);
  const candidates = [fenced, balanced, raw.trim()].filter((value): value is string => Boolean(value));
  const seen = new Set<string>();

  for (const candidate of candidates) {
    if (seen.has(candidate)) continue;
    seen.add(candidate);
    const parsed = tryParseJsonObject(candidate);
    if (parsed) return parsed;
  }

  return null;
}

function pickSentence(sentences: string[], pattern: RegExp): string | undefined {
  return sentences.find((sentence) => pattern.test(sentence));
}

function extractConditionsFromText(text: string): Array<{ display: string; code?: string }> {
  const conditions: Array<{ display: string; code?: string }> = [];

  const assessmentMatch = text.match(/\bassessment\s*(?:is|:)\s*([^.;\n]+)/i)?.[1];
  if (assessmentMatch) {
    conditions.push({ display: assessmentMatch.trim() });
  }

  const diagnosisMatch = text.match(/\bdiagnos(?:is|es)\s*(?:is|are|:)\s*([^.;\n]+)/i)?.[1];
  if (diagnosisMatch) {
    diagnosisMatch
      .split(/,\s*| and /i)
      .map((value) => value.trim())
      .filter(Boolean)
      .forEach((display) => conditions.push({ display }));
  }

  const unique = new Set<string>();
  return conditions.filter((condition) => {
    const key = condition.display.toLowerCase();
    if (unique.has(key)) return false;
    unique.add(key);
    return true;
  });
}

function extractObservationsFromText(
  text: string,
): Array<{ display: string; value: string | number; unit?: string }> {
  const observations: Array<{ display: string; value: string | number; unit?: string }> = [];

  const bloodPressure = text.match(/(?:\bbp\b|blood pressure)\s*[:=]?\s*(\d{2,3}\s*\/\s*\d{2,3})/i)?.[1];
  if (bloodPressure) {
    observations.push({
      display: 'Blood Pressure',
      value: bloodPressure.replace(/\s+/g, ''),
      unit: 'mmHg',
    });
  }

  const heartRate = text.match(/(?:\bhr\b|heart rate|pulse)\s*[:=]?\s*(\d{2,3})\b/i)?.[1];
  if (heartRate) {
    observations.push({ display: 'Heart Rate', value: Number(heartRate), unit: 'bpm' });
  }

  const respiratoryRate = text.match(/(?:\brr\b|respiratory rate)\s*[:=]?\s*(\d{1,2})\b/i)?.[1];
  if (respiratoryRate) {
    observations.push({
      display: 'Respiratory Rate',
      value: Number(respiratoryRate),
      unit: '/min',
    });
  }

  const temperature = text.match(/(?:\btemp\b|temperature)\s*[:=]?\s*(\d{2}(?:\.\d+)?)\s*°?\s*([CF])?/i);
  if (temperature?.[1]) {
    observations.push({
      display: 'Temperature',
      value: temperature[1],
      unit: temperature[2] ? `°${temperature[2].toUpperCase()}` : undefined,
    });
  }

  const oxygen = text.match(/(?:\bo2\s*sat\b|oxygen saturation|spo2)\s*[:=]?\s*(\d{2,3})\s*%?/i)?.[1];
  if (oxygen) {
    observations.push({ display: 'Oxygen Saturation', value: Number(oxygen), unit: '%' });
  }

  const weight = text.match(/\bweight\s*[:=]?\s*(\d{2,3}(?:\.\d+)?)\s*kg\b/i)?.[1];
  if (weight) {
    observations.push({ display: 'Weight', value: Number(weight), unit: 'kg' });
  }

  return observations;
}

function buildHeuristicPayload(text: string, today: string): ExtractedExportPayload {
  const compact = text.replace(/\s+/g, ' ').trim();
  const sentences = compact.split(/(?<=[.!?])\s+/).filter(Boolean);

  // Use the same labeled-field extraction as normal chat triage for robust
  // coverage of fields like "name:", "chief complaint:", "bp:", etc.
  const context = getSoapRequestContext(text);

  const firstLine = text.split(/\r?\n/)[0]?.trim() ?? '';
  const patientName =
    context.name ??
    (/^[A-Z][a-z]+(?: [A-Z][a-z]+){1,3}$/.test(firstLine) ? firstLine : undefined) ??
    text.match(/\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})\s+is\s+(?:an?\s+)?\d{1,3}-year-old\b/)?.[1];
  const patientGender =
    context.gender ??
    normalizeGender(text.match(/\b(male|female|other|unknown)\b/i)?.[1] ?? undefined);
  const birthDate =
    context.dob ??
    normalizeDate(
      text.match(/\b(?:dob|date of birth|birth date)\s*[:=]?\s*(\d{4}-\d{2}-\d{2})\b/i)?.[1],
    );
  const externalId = asString(text.match(/\bmrn\s*[:=]?\s*([A-Za-z0-9._-]+)/i)?.[1]);

  const subjective =
    [sentences[0], sentences[1]].filter(Boolean).join(' ').trim() || compact.slice(0, 280);
  const objective =
    pickSentence(
      sentences,
      /\b(vitals?|exam|auscultation|x-?ray|imaging|lab|oxygen|bp|heart rate|temperature)\b/i,
    ) ?? '';
  const assessment =
    pickSentence(sentences, /\b(assessment|impression|diagnos(?:is|es)|likely|consistent with)\b/i) ??
    '';
  const plan =
    pickSentence(sentences, /\b(plan|started|prescribed|advised|follow[- ]?up|treat(?:ed|ment))\b/i) ??
    '';

  const reason =
    context.chiefComplaint ??
    text.match(/\bpresented with\s+([^.;\n]+)/i)?.[1]?.trim() ??
    sentences[0]?.slice(0, 120) ??
    undefined;

  const conditions = extractConditionsFromText(text);
  const keyObservations = extractObservationsFromText(text);

  return {
    patient: {
      name: patientName ? patientName.trim() : undefined,
      externalId,
      gender: patientGender,
      birthDate,
    },
    encounter: {
      reason,
      startedAt: today,
      endedAt: today,
      classCode: 'AMB',
    },
    conditions,
    keyObservations,
    soapNote: {
      subjective,
      objective,
      assessment,
      plan,
    },
    transcript: compact.slice(0, 500),
  };
}

async function repairGeneratedPayload(raw: string): Promise<Record<string, unknown> | null> {
  try {
    const { text: repairedRaw } = await generateText({
      model: fastModel,
      temperature: 0,
      maxOutputTokens: 1200,
      prompt: `Repair the malformed output below into a single valid JSON object.

Return only JSON. Do not use markdown fences.
If unknown, set nullable values to null.

Expected shape:
{
  "patient": { "name": "...", "externalId": "...", "gender": "male|female|other|unknown", "birthDate": "YYYY-MM-DD" },
  "encounter": { "reason": "...", "startedAt": "YYYY-MM-DD", "endedAt": "YYYY-MM-DD", "classCode": "AMB" },
  "conditions": [{ "display": "condition name", "code": "ICD-10 code if known" }],
  "keyObservations": [{ "display": "label", "value": "value", "unit": "unit" }],
  "soapNote": { "subjective": "...", "objective": "...", "assessment": "...", "plan": "..." },
  "transcript": "brief summary"
}

Malformed output:
${raw}`,
    });

    return parseGeneratedPayload(repairedRaw);
  } catch {
    return null;
  }
}

export async function extractExportPayload(text: string): Promise<ExtractedExportPayload> {
  const today = new Date().toISOString().slice(0, 10);
  const heuristic = buildHeuristicPayload(text, today);

  let parsed: Record<string, unknown> | null = null;
  try {
    const { text: raw } = await generateText({
      model: fastModel,
      temperature: 0.1,
      maxOutputTokens: 1200,
      prompt: `You are a clinical documentation specialist. Extract structured data from the clinical notes below and return ONLY one valid JSON object (no markdown, no prose).

Required JSON format:
{
  "patient": { "name": "...", "externalId": "...", "gender": "male|female|other|unknown", "birthDate": "YYYY-MM-DD" },
  "encounter": { "reason": "...", "startedAt": "YYYY-MM-DD", "endedAt": "YYYY-MM-DD", "classCode": "AMB" },
  "conditions": [{ "display": "condition name", "code": "ICD-10 code if known" }],
  "keyObservations": [{ "display": "label", "value": "value", "unit": "unit" }],
  "soapNote": {
    "subjective": "chief complaint, HPI, history, medications, allergies",
    "objective": "vitals, exam findings, labs",
    "assessment": "diagnoses and clinical impression",
    "plan": "treatments, medications, follow-up"
  },
  "transcript": "brief summary of the encounter"
}

Rules:
- Only extract explicitly stated data; do not invent values
- Use null for missing optional fields, omit required sections only if truly absent
- birthDate must be YYYY-MM-DD or omitted
- Conditions: include ICD-10 code when inferable from standard diagnoses
- keyObservations: include vitals (BP, HR, temp, O2 sat, weight) and any lab values
- Keep JSON concise: each long text field <= 320 characters

Clinical notes:
${text}`,
    });

    parsed = parseGeneratedPayload(raw) ?? (await repairGeneratedPayload(raw));
  } catch (err) {
    console.warn('[emr-extractor] generateText failed, using heuristic extraction:', err instanceof Error ? err.message : err);
    return heuristic;
  }

  if (!parsed) {
    return heuristic;
  }

  const patient = asObject(parsed.patient);
  const encounter = asObject(parsed.encounter);
  const soapNote = asObject(parsed.soapNote);

  const conditions: Array<{ display: string; code?: string }> = [];
  if (Array.isArray(parsed.conditions)) {
    for (const item of parsed.conditions) {
      const condition = asObject(item);
      const display = asString(condition?.display);
      if (!display) continue;

      const normalized = { display } as { display: string; code?: string };
      const code = asString(condition?.code);
      if (code) normalized.code = code;
      conditions.push(normalized);
    }
  }

  const keyObservations: Array<{ display: string; value: string | number; unit?: string }> = [];
  if (Array.isArray(parsed.keyObservations)) {
    for (const item of parsed.keyObservations) {
      const observation = asObject(item);
      const display = asString(observation?.display);
      const rawValue = observation?.value;
      if (!display || (typeof rawValue !== 'string' && typeof rawValue !== 'number')) {
        continue;
      }

      const value = typeof rawValue === 'string' ? rawValue.trim() : rawValue;
      if (value === '') continue;

      const normalized = {
        display,
        value,
      } as { display: string; value: string | number; unit?: string };
      const unit = asString(observation?.unit);
      if (unit) normalized.unit = unit;
      keyObservations.push(normalized);
    }
  }

  return {
    patient: {
      name: asString(patient?.name) ?? heuristic.patient.name,
      externalId: asString(patient?.externalId) ?? heuristic.patient.externalId,
      gender: normalizeGender(asString(patient?.gender)) ?? heuristic.patient.gender,
      birthDate: normalizeDate(asString(patient?.birthDate)) ?? heuristic.patient.birthDate,
    },
    encounter: {
      reason: asString(encounter?.reason) ?? heuristic.encounter.reason,
      startedAt: normalizeDate(asString(encounter?.startedAt)) ?? heuristic.encounter.startedAt,
      endedAt: normalizeDate(asString(encounter?.endedAt)) ?? heuristic.encounter.endedAt,
      classCode: asString(encounter?.classCode) ?? heuristic.encounter.classCode,
    },
    conditions: conditions.length > 0 ? conditions : heuristic.conditions,
    keyObservations: keyObservations.length > 0 ? keyObservations : heuristic.keyObservations,
    soapNote: {
      subjective: asString(soapNote?.subjective) ?? heuristic.soapNote.subjective,
      objective: asString(soapNote?.objective) ?? heuristic.soapNote.objective,
      assessment: asString(soapNote?.assessment) ?? heuristic.soapNote.assessment,
      plan: asString(soapNote?.plan) ?? heuristic.soapNote.plan,
    },
    transcript: asString(parsed.transcript) ?? heuristic.transcript,
  };
}

