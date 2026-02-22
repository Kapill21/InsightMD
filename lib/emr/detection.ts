const SOAP_SECTION_HEADER_PATTERNS = [
  /\b(?:\*{0,2})subjective(?:\*{0,2})\s*[:\-]/i,
  /\b(?:\*{0,2})objective(?:\*{0,2})\s*[:\-]/i,
  /\b(?:\*{0,2})assessment(?:\*{0,2})\s*[:\-]/i,
  /\b(?:\*{0,2})plan(?:\*{0,2})\s*[:\-]/i,
];

const SOAP_GENERATION_VERBS = [
  'create',
  'generate',
  'draft',
  'write',
  'produce',
  'structure',
  'organize',
  'format',
  'compile',
  'prepare',
  'compose',
];
const SOAP_EXPORT_VERBS = ['upload', 'export', 'send', 'push', 'sync'];
const SOAP_DISPLAY_VERBS = ['show', 'display', 'provide', 'print', 'paste'];

const FIELD_ALIASES = {
  name: ['name', 'patient name'],
  dob: ['dob', 'date of birth', 'birth date'],
  mrn: ['mrn', 'medical record number', 'patient id', 'external id'],
  visitDate: ['visit date', 'date of visit', 'encounter date'],
  encounterType: ['encounter type', 'visit type'],
  gender: ['gender', 'sex'],
  chiefComplaint: ['chief complaint', 'cc', 'reason for visit'],
  hpi: ['hpi', 'history of present illness'],
  pastMedicalHistory: ['past medical history', 'pmh', 'medical history'],
  currentMedications: ['current medications', 'medications', 'meds'],
  allergies: ['allergies', 'allergy'],
  socialHistory: ['social history'],
  physicalExam: ['physical exam', 'exam'],
  labs: ['labs', 'lab results'],
  assessment: ['assessment'],
  plan: ['plan'],
  bp: ['bp', 'blood pressure'],
  hr: ['hr', 'heart rate', 'pulse'],
  rr: ['rr', 'respiratory rate'],
  o2: ['o2 sat', 'o2 saturation', 'oxygen saturation', 'spo2'],
  temp: ['temperature', 'temp'],
  glucose: ['blood glucose', 'glucose'],
  weight: ['weight'],
  height: ['height'],
  bmi: ['bmi'],
} as const;

const ALL_KNOWN_LABELS = Array.from(
  new Set((Object.values(FIELD_ALIASES).flat() as string[]).concat(['patient', 'instructions'])),
);

type Observation = {
  display: string;
  value: string | number;
  unit?: string;
};

export type SoapRequestContext = {
  name?: string;
  dob?: string;
  mrn?: string;
  visitDate?: string;
  encounterType?: string;
  gender?: string;
  chiefComplaint?: string;
};

export type GeneratedSoapPackage = {
  soapNoteText: string;
  patient: {
    externalId?: string;
    name?: string;
    birthDate?: string;
    gender?: string;
  };
  encounter: {
    reason?: string;
    startedAt?: string;
    endedAt?: string;
    classCode?: string;
  };
  conditions: string[];
  keyObservations: Observation[];
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeDate(value?: string): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : undefined;
}

function normalizeGender(value?: string): string | undefined {
  if (!value) return undefined;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'male' || normalized === 'female' || normalized === 'other') {
    return normalized;
  }
  return undefined;
}

function splitList(value?: string): string[] {
  if (!value) return [];
  return value
    .split(/[;,]\s*|\s+\|\s+/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function extractFieldByLabel(source: string, label: string): string | undefined {
  const escapedLabel = escapeRegExp(label);
  const linePattern = new RegExp(
    `(?:^|\\n|\\r)\\s*[-*•]?\\s*${escapedLabel}\\s*:\\s*([^\\n\\r]+)`,
    'i',
  );
  const lineMatch = source.match(linePattern);
  if (lineMatch?.[1]) {
    const lineValue = lineMatch[1].trim().replace(/^[-*•]\s*/, '');
    return lineValue.length > 0 ? lineValue : undefined;
  }

  const otherLabels = ALL_KNOWN_LABELS
    .filter((candidate) => candidate.toLowerCase() !== label.toLowerCase())
    .map((candidate) => escapeRegExp(candidate))
    .join('|');

  const pattern = new RegExp(
    `(?:^|\\n|\\r|\\s)\\s*[-*•]?\\s*${escapedLabel}\\s*:\\s*([\\s\\S]*?)(?=(?:\\n|\\r|\\s)\\s*[-*•]?\\s*(?:${otherLabels})\\s*:|$)`,
    'i',
  );

  const match = source.match(pattern);
  if (!match?.[1]) return undefined;

  const cleaned = match[1]
    .replace(/\s+using the above[\s\S]*$/i, '')
    .replace(/\s+structure a complete[\s\S]*$/i, '')
    .replace(/\s+and export[\s\S]*$/i, '')
    .trim()
    .replace(/^[-*•]\s*/, '');
  return cleaned.length > 0 ? cleaned : undefined;
}

function getField(source: string, aliases: readonly string[]): string | undefined {
  for (const alias of aliases) {
    const value = extractFieldByLabel(source, alias);
    if (value) return value;
  }
  return undefined;
}

function maybeAddObservation(
  list: Observation[],
  display: string,
  value?: string,
  unit?: string,
) {
  if (!value || value.trim().length === 0) return;
  list.push({ display, value: value.trim(), unit });
}

function formatObservation(item: Observation): string {
  const valueText = String(item.value).trim();
  if (!item.unit) return `${item.display} ${valueText}`;
  if (valueText.toLowerCase().includes(item.unit.toLowerCase())) {
    return `${item.display} ${valueText}`;
  }
  return `${item.display} ${valueText} ${item.unit}`;
}

export function looksLikeSoapPayload(text: string): boolean {
  const normalized = text.toLowerCase();
  const soapSectionHits = SOAP_SECTION_HEADER_PATTERNS.filter((pattern) =>
    pattern.test(text),
  ).length;

  if (soapSectionHits >= 2) {
    return true;
  }

  const clinicalFieldHits = [
    /patient\s*:/i,
    /chief complaint\s*:/i,
    /history\s*:/i,
    /meds?\s*:/i,
    /allerg(y|ies)\s*:/i,
    /vitals?\s*:/i,
    /assessment\s*:/i,
    /plan\s*:/i,
  ].filter((pattern) => pattern.test(text)).length;

  if (clinicalFieldHits >= 3) {
    return true;
  }

  return normalized.includes('soap') && clinicalFieldHits >= 2;
}

export function isSoapGenerationRequest(text: string): boolean {
  const normalized = text.toLowerCase();
  const mentionsSoap = normalized.includes('soap') || normalized.includes('soap note');
  const asksToGenerate = SOAP_GENERATION_VERBS.some((verb) => normalized.includes(verb));
  const asksToExport = SOAP_EXPORT_VERBS.some((verb) => normalized.includes(verb));
  const mentionsExample =
    normalized.includes('example') ||
    normalized.includes('sample') ||
    normalized.includes('test');
  const hasPatientContext = hasPatientDataForGeneration(text);

  return mentionsSoap && asksToGenerate && (hasPatientContext || asksToExport || mentionsExample);
}

export function hasPatientDataForGeneration(text: string): boolean {
  return /patient\s*:|name\s*:|dob\s*:|mrn\s*:|visit date\s*:|chief complaint\s*:|bp\s*:|hr\s*:|rr\s*:/i.test(
    text,
  );
}

export function isSoapExportRequest(text: string): boolean {
  const normalized = text.toLowerCase();
  const mentionsSoap = normalized.includes('soap') || normalized.includes('soap note');
  const asksToExport = SOAP_EXPORT_VERBS.some((verb) => normalized.includes(verb));

  return mentionsSoap && asksToExport;
}

export function isSoapChatDisplayRequest(text: string): boolean {
  const normalized = text.toLowerCase();
  const mentionsSoap = normalized.includes('soap') || normalized.includes('soap note');
  const asksToDisplay = SOAP_DISPLAY_VERBS.some((verb) => normalized.includes(verb));
  const asksForChatOutput =
    normalized.includes('in chat') ||
    normalized.includes('in this chat') ||
    normalized.includes('here in chat') ||
    normalized.includes('full soap') ||
    normalized.includes('entire soap');
  const explicitlyExportingToEmr =
    /\bto\s+(?:the\s+)?(?:emr|ehr|server|system)\b/i.test(text) &&
    SOAP_EXPORT_VERBS.some((verb) => normalized.includes(verb));

  return mentionsSoap && (asksToDisplay || asksForChatOutput) && !explicitlyExportingToEmr;
}

export function getSoapRequestContext(text: string): SoapRequestContext {
  return {
    name: getField(text, FIELD_ALIASES.name),
    dob: normalizeDate(getField(text, FIELD_ALIASES.dob)),
    mrn: getField(text, FIELD_ALIASES.mrn),
    visitDate: normalizeDate(getField(text, FIELD_ALIASES.visitDate)),
    encounterType: getField(text, FIELD_ALIASES.encounterType),
    gender: normalizeGender(getField(text, FIELD_ALIASES.gender)),
    chiefComplaint: getField(text, FIELD_ALIASES.chiefComplaint),
  };
}

export function buildGeneratedSoapPackage(text: string): GeneratedSoapPackage {
  const context = getSoapRequestContext(text);

  const hpi = getField(text, FIELD_ALIASES.hpi);
  const pastMedicalHistory = splitList(getField(text, FIELD_ALIASES.pastMedicalHistory));
  const currentMedications = splitList(getField(text, FIELD_ALIASES.currentMedications));
  const allergies = splitList(getField(text, FIELD_ALIASES.allergies));
  const socialHistory = getField(text, FIELD_ALIASES.socialHistory);
  const physicalExam = getField(text, FIELD_ALIASES.physicalExam);
  const labs = getField(text, FIELD_ALIASES.labs);
  const assessment = getField(text, FIELD_ALIASES.assessment);
  const plan = getField(text, FIELD_ALIASES.plan);

  const bp = getField(text, FIELD_ALIASES.bp);
  const hr = getField(text, FIELD_ALIASES.hr);
  const rr = getField(text, FIELD_ALIASES.rr);
  const o2 = getField(text, FIELD_ALIASES.o2);
  const temp = getField(text, FIELD_ALIASES.temp);
  const glucose = getField(text, FIELD_ALIASES.glucose);
  const weight = getField(text, FIELD_ALIASES.weight);
  const height = getField(text, FIELD_ALIASES.height);
  const bmi = getField(text, FIELD_ALIASES.bmi);

  const chiefComplaint = context.chiefComplaint ?? 'Primary care follow-up';
  const visitDate = context.visitDate ?? new Date().toISOString().slice(0, 10);
  const encounterType = context.encounterType ?? 'Follow-up';
  const name = context.name ?? 'Test Patient';
  const dob = context.dob ?? '1985-04-12';
  const mrn = context.mrn ?? `AUTO-${Date.now()}`;

  const conditionsFromAssessment = splitList(assessment);
  const conditions = (
    conditionsFromAssessment.length > 0
      ? conditionsFromAssessment
      : pastMedicalHistory.length > 0
        ? pastMedicalHistory
        : ['Essential hypertension', 'Tension-type headache']
  ).slice(0, 8);

  const observations: Observation[] = [];
  maybeAddObservation(observations, 'Blood Pressure', bp, 'mmHg');
  maybeAddObservation(observations, 'Heart Rate', hr, 'bpm');
  maybeAddObservation(observations, 'Respiratory Rate', rr, '/min');
  maybeAddObservation(observations, 'Oxygen Saturation', o2, '%');
  maybeAddObservation(observations, 'Temperature', temp);
  maybeAddObservation(observations, 'Blood Glucose', glucose, 'mg/dL');
  maybeAddObservation(observations, 'Weight', weight);
  maybeAddObservation(observations, 'Height', height);
  maybeAddObservation(observations, 'BMI', bmi);
  maybeAddObservation(observations, 'Lab Summary', labs);

  const vitalsLine =
    observations
      .filter((item) =>
        [
          'Blood Pressure',
          'Heart Rate',
          'Respiratory Rate',
          'Oxygen Saturation',
          'Temperature',
          'Blood Glucose',
        ].includes(item.display),
      )
      .map((item) => formatObservation(item))
      .join(', ') || 'No objective vitals provided.';

  const assessmentLine =
    assessment ??
    conditions.map((condition, index) => `${index + 1}) ${condition}`).join(' ');

  const planLine =
    plan ??
    'Continue current management, monitor symptoms, and follow up as clinically indicated.';

  const objectiveParts = [vitalsLine];
  if (physicalExam) objectiveParts.push(`Physical exam: ${physicalExam}.`);
  if (labs) objectiveParts.push(`Labs: ${labs}.`);

  const soapNoteText = [
    'EXAMPLE/TEST NOTE',
    `Patient: ${name}`,
    `DOB: ${dob}`,
    `MRN: ${mrn}`,
    `Visit Date: ${visitDate}`,
    `Encounter Type: ${encounterType}`,
    '',
    `Subjective: Chief complaint: ${chiefComplaint}. ${hpi ?? 'Follow-up visit for chronic condition management.'} ${
      pastMedicalHistory.length > 0 ? `Past medical history: ${pastMedicalHistory.join(', ')}.` : ''
    } ${currentMedications.length > 0 ? `Current medications: ${currentMedications.join(', ')}.` : ''} ${
      allergies.length > 0 ? `Allergies: ${allergies.join(', ')}.` : ''
    } ${socialHistory ? `Social history: ${socialHistory}.` : ''}`.trim(),
    `Objective: ${objectiveParts.join(' ')}`.trim(),
    `Assessment: ${assessmentLine}`,
    `Plan: ${planLine}`,
  ].join('\n');

  return {
    soapNoteText,
    conditions,
    keyObservations: observations,
    patient: {
      externalId: mrn,
      name: context.name,
      birthDate: context.dob,
      gender: context.gender,
    },
    encounter: {
      reason: chiefComplaint,
      startedAt: visitDate,
      endedAt: visitDate,
      classCode: 'AMB',
    },
  };
}

export function toExampleSoapSeed(text: string): string {
  return buildGeneratedSoapPackage(text).soapNoteText;
}
