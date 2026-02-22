import { generateObject, generateText } from 'ai';
import { z } from 'zod';
import { diagnosticModel, fastModel } from './model';
import { EMREntry, EMRSourceType } from '@/types/emr';

const VitalSignsSchema = z.object({
  bloodPressure: z.string().optional().describe('e.g. "120/80 mmHg"'),
  heartRate: z.string().optional().describe('e.g. "72 bpm"'),
  temperature: z.string().optional().describe('e.g. "98.6°F"'),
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
): Promise<EMREntry> {
  const { object } = await generateObject({
    model: diagnosticModel,
    schema: EMRSchema,
    system: `You are a clinical documentation specialist. Extract structured EMR (Electronic Medical Record) data from the provided clinical text into SOAP note format.

Guidelines:
- Subjective: Patient-reported symptoms, chief complaint, history, medications, allergies
- Objective: Vital signs (exact values as stated), physical exam findings, lab/imaging results
- Assessment: Diagnoses with ICD-10 codes where identifiable; mark primary vs. differential vs. secondary
- Plan: Treatment plan, medication orders (name, dose, frequency, route, duration), referrals, follow-up

Notes:
- Text may include a "Patient Information" or "Patient Encounter Details" header followed by bullet points; capture demographic fields (name, age, sex, DOB, MRN) wherever they appear.

Rules:
- Only extract what is explicitly stated — do not infer or fabricate data
- Preserve original values verbatim (e.g., "BP 130/85" → bloodPressure: "130/85 mmHg")
- For diagnoses: type='primary' for main diagnosis, 'differential' for alternatives, 'secondary' for comorbidities
- Set confidence: 'high' if all SOAP sections present, 'medium' if partial, 'low' if minimal clinical info
- Set extractedAt to current ISO timestamp`,
    prompt: `Extract the structured EMR entry from this clinical text (source: ${sourceType}):\n\n${text}`,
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

export async function extractExportPayload(text: string): Promise<ExtractedExportPayload> {
  const today = new Date().toISOString().slice(0, 10);

  const { text: raw } = await generateText({
    model: fastModel,
    temperature: 0.1,
    maxOutputTokens: 800,
    prompt: `You are a clinical documentation specialist. Extract structured data from the clinical notes below and return ONLY a valid JSON object — no markdown, no extra text.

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
- Only extract explicitly stated data — do not invent values
- Use null for missing optional fields, omit required sections only if truly absent
- birthDate must be YYYY-MM-DD or omitted
- Conditions: include ICD-10 code when inferable from standard diagnoses
- keyObservations: include vitals (BP, HR, temp, O2 sat, weight) and any lab values

Clinical notes:
${text}`,
  });

  // Extract the JSON block from the model response (handles markdown fences)
  const jsonMatch = raw.match(/```(?:json)?\s*([\s\S]*?)```/) ?? raw.match(/(\{[\s\S]*\})/);
  const jsonStr = jsonMatch?.[1] ?? raw.trim();
  const parsed = JSON.parse(jsonStr) as Record<string, unknown>;

  const patient = (parsed.patient ?? {}) as Record<string, string>;
  const encounter = (parsed.encounter ?? {}) as Record<string, string>;
  const conditions = (parsed.conditions ?? []) as Array<{ display: string; code?: string }>;
  const keyObservations = (parsed.keyObservations ?? []) as Array<{ display: string; value: string | number; unit?: string }>;
  const soapNote = (parsed.soapNote ?? {}) as Record<string, string>;
  const transcript = typeof parsed.transcript === 'string' ? parsed.transcript : text.slice(0, 500);

  return {
    patient: {
      name: patient.name || undefined,
      externalId: patient.externalId || undefined,
      gender: patient.gender || undefined,
      birthDate: patient.birthDate || undefined,
    },
    encounter: {
      reason: encounter.reason || undefined,
      startedAt: encounter.startedAt || today,
      endedAt: encounter.endedAt || today,
      classCode: encounter.classCode || 'AMB',
    },
    conditions: conditions.filter((c) => c?.display),
    keyObservations: keyObservations.filter((o) => o?.display && o?.value != null),
    soapNote: {
      subjective: soapNote.subjective ?? '',
      objective: soapNote.objective ?? '',
      assessment: soapNote.assessment ?? '',
      plan: soapNote.plan ?? '',
    },
    transcript,
  };
}
