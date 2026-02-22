const SOAP_SECTION_HEADER_PATTERNS = [
  /\b(?:\*{0,2})subjective(?:\*{0,2})\s*[:\-]/i,
  /\b(?:\*{0,2})objective(?:\*{0,2})\s*[:\-]/i,
  /\b(?:\*{0,2})assessment(?:\*{0,2})\s*[:\-]/i,
  /\b(?:\*{0,2})plan(?:\*{0,2})\s*[:\-]/i,
];

const SOAP_GENERATION_VERBS = ['create', 'generate', 'draft', 'write', 'produce'];
const SOAP_EXPORT_VERBS = ['upload', 'export', 'send', 'push', 'sync'];
const SOAP_DISPLAY_VERBS = ['show', 'display', 'provide', 'print', 'paste'];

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

  // Handle compact SOAP requests that include a clear SOAP mention plus
  // at least minimal structured patient fields.
  return normalized.includes('soap') && clinicalFieldHits >= 2;
}

export function isSoapGenerationRequest(text: string): boolean {
  const normalized = text.toLowerCase();
  const mentionsSoap = normalized.includes('soap') || normalized.includes('soap note');
  const asksToGenerate = SOAP_GENERATION_VERBS.some((verb) => normalized.includes(verb));
  const asksToExport = SOAP_EXPORT_VERBS.some((verb) => normalized.includes(verb));
  const mentionsExample = normalized.includes('example') || normalized.includes('sample') || normalized.includes('test');
  const hasPatientContext = /patient\s*:|name\s*:|dob\s*:|mrn\s*:|visit date\s*:/i.test(text);

  return (
    mentionsSoap &&
    asksToGenerate &&
    asksToExport &&
    (mentionsExample || hasPatientContext)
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

function extractField(source: string, fieldName: string): string | undefined {
  const knownLabels = ['name', 'dob', 'mrn', 'visit date', 'encounter type', 'patient', 'instructions'];
  const lowerFieldName = fieldName.toLowerCase();
  const escapedName = fieldName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const otherLabelsPattern = knownLabels
    .filter((label) => label !== lowerFieldName)
    .map((label) => label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');
  const pattern = new RegExp(
    `${escapedName}\\s*:\\s*([^\\n\\r]+?)(?=\\s+(?:${otherLabelsPattern})\\s*:|$)`,
    'i',
  );
  const match = source.match(pattern);
  if (!match?.[1]) return undefined;
  const cleaned = match[1].trim().replace(/^[-*]\s*/, '');
  return cleaned.length > 0 ? cleaned : undefined;
}

function normalizeDate(value?: string): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : undefined;
}

export type SoapRequestContext = {
  name?: string;
  dob?: string;
  mrn?: string;
  visitDate?: string;
  encounterType?: string;
};

export function getSoapRequestContext(text: string): SoapRequestContext {
  return {
    name: extractField(text, 'name'),
    dob: normalizeDate(extractField(text, 'dob')),
    mrn: extractField(text, 'mrn'),
    visitDate: normalizeDate(extractField(text, 'visit date')),
    encounterType: extractField(text, 'encounter type'),
  };
}

export function toExampleSoapSeed(text: string): string {
  const context = getSoapRequestContext(text);
  const name = context.name ?? 'Test Patient';
  const dob = context.dob ?? '1985-04-12';
  const mrn = context.mrn ?? 'DEMO-10021';
  const visitDate = context.visitDate ?? new Date().toISOString().slice(0, 10);
  const encounterType = context.encounterType ?? 'Follow-up';

  return [
    'EXAMPLE/TEST NOTE',
    `Patient: ${name}`,
    `DOB: ${dob}`,
    `MRN: ${mrn}`,
    `Visit Date: ${visitDate}`,
    `Encounter Type: ${encounterType}`,
    '',
    'Subjective: Patient presents for routine follow-up. Reports mild intermittent headache over the last 2 days without vision changes, weakness, chest pain, or shortness of breath. States adherence to home blood pressure medication.',
    'Objective: BP 138/86 mmHg, HR 76 bpm, RR 16/min, Temp 98.4 F, SpO2 98% RA. General: no acute distress. Neuro exam non-focal. Cardiopulmonary exam unremarkable.',
    'Assessment: 1) Essential hypertension, stable but above target. 2) Mild tension-type headache.',
    'Plan: Continue current antihypertensive regimen, reinforce low-sodium diet and hydration, recommend acetaminophen as needed for headache, monitor blood pressure log at home, and follow up in 2-4 weeks.',
  ].join('\n');
}
