type ExportCondition = {
  display: string;
};

type ExportObservation = {
  display: string;
  value: string | number;
  unit?: string;
};

type FastExportPayload = {
  transcript: string;
  soapNote: {
    subjective: string;
    objective: string;
    assessment: string;
    plan: string;
  };
  conditions: ExportCondition[];
  keyObservations: ExportObservation[];
  patient: {
    externalId?: string;
    name?: string;
    gender?: string;
    birthDate?: string;
  };
  encounter: {
    reason?: string;
    startedAt: string;
    endedAt: string;
    classCode: string;
  };
};

type FastSoapParseResult = {
  payload: FastExportPayload;
  soapNoteText: string;
};

function cleanParagraph(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function splitParagraphs(text: string): string[] {
  return text
    .replace(/\r/g, '\n')
    .split(/\n\s*\n+/)
    .map((part) => cleanParagraph(part))
    .filter(Boolean);
}

function extractName(text: string): string | undefined {
  // First line is a bare full name (e.g. "James Whitfield\nDOB: ...")
  const firstLine = text.split(/\r?\n/)[0]?.trim() ?? '';
  if (/^[A-Z][a-z]+(?: [A-Z][a-z]+){1,3}$/.test(firstLine)) return firstLine;

  // Labeled formats: "Name: John Smith", "Patient: John Smith", "Patient Name: John Smith"
  const labeled = text.match(/\b(?:patient\s+name|patient|name)\s*[:=]\s*([A-Za-z][A-Za-z\s'\-\.]{2,60}?)(?:\s*[,\n]|\s+(?:age|dob|mrn|gender|\d{1,3}\s*[MFmf]\b))/i)?.[1]?.trim()
    ?? text.match(/\b(?:patient\s+name|patient|name)\s*[:=]\s*([A-Za-z][A-Za-z\s'\-\.]{2,60})\s*$/im)?.[1]?.trim();
  if (labeled) return cleanParagraph(labeled);

  // Inline format: "John Smith 45M" or "John Smith 45 M" at line start
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  for (const line of lines) {
    const match = line.match(/^([A-Za-z][A-Za-z\s'\-]{2,60}?)\s+\d{1,3}\s*[MFmf]\b/);
    if (match?.[1]) return cleanParagraph(match[1]);
  }

  return undefined;
}

function extractDate(text: string, label: RegExp): string | undefined {
  const match = text.match(label);
  const value = match?.[1]?.trim();
  if (!value) return undefined;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}

function extractGender(text: string): string | undefined {
  const labeled = text.match(/\bgender\s*[:=]?\s*(male|female|other|unknown)\b/i)?.[1];
  if (labeled) return labeled.toLowerCase();

  const fallback = text.match(/\b(male|female|other|unknown)\b/i)?.[1];
  return fallback ? fallback.toLowerCase() : undefined;
}

function extractObservation(text: string): ExportObservation[] {
  const observations: ExportObservation[] = [];

  const bloodPressure = text.match(/(?:\bbp\b|blood pressure)\s*[:=]?\s*(\d{2,3}\s*\/\s*\d{2,3})/i)?.[1];
  if (bloodPressure) {
    observations.push({ display: 'Blood Pressure', value: bloodPressure.replace(/\s+/g, ''), unit: 'mmHg' });
  }

  const heartRate = text.match(/(?:\bhr\b|heart rate|pulse)\s*[:=]?\s*(\d{2,3})\b/i)?.[1];
  if (heartRate) observations.push({ display: 'Heart Rate', value: Number(heartRate), unit: 'bpm' });

  const respiratoryRate = text.match(/(?:\brr\b|respiratory rate)\s*[:=]?\s*(\d{1,2})\b/i)?.[1];
  if (respiratoryRate) {
    observations.push({ display: 'Respiratory Rate', value: Number(respiratoryRate), unit: '/min' });
  }

  const temperature = text.match(/(?:\btemp\b|temperature)\s*[:=]?\s*(\d{2}(?:\.\d)?)\b/i)?.[1];
  if (temperature) observations.push({ display: 'Temperature', value: temperature, unit: '°C' });

  const oxygen = text.match(/(?:\bo2\s*sat\b|oxygen saturation|spo2)\s*[:=]?\s*(\d{2,3})\s*%?/i)?.[1];
  if (oxygen) observations.push({ display: 'Oxygen Saturation', value: Number(oxygen), unit: '%' });

  const weight = text.match(/\bweight\s*[:=]?\s*(\d{2,3}(?:\.\d+)?)\s*kg\b/i)?.[1];
  if (weight) observations.push({ display: 'Weight', value: Number(weight), unit: 'kg' });

  const pain = text.match(/\b(?:rates?\s+it\s+)?(\d{1,2})\s*\/\s*10\b/i)?.[1];
  if (pain) observations.push({ display: 'Pain Score', value: `${pain}/10` });

  return observations;
}

function looksLikeInstructionParagraph(text: string): boolean {
  return /\b(create|generate|make|draft|write)\b[\s\S]{0,40}\bsoap\b/i.test(text);
}

function findSectionIndexes(paragraphs: string[]) {
  let objectiveIndex = -1;
  let assessmentIndex = -1;
  let planIndex = -1;

  for (let index = 0; index < paragraphs.length; index += 1) {
    const paragraph = paragraphs[index].toLowerCase();
    if (
      objectiveIndex === -1 &&
      (/\bon exam\b/.test(paragraph) ||
        /\bvitals?\b/.test(paragraph) ||
        /\bnegative lachman\b/.test(paragraph) ||
        /\bbp\s*\d{2,3}\s*\//.test(paragraph))
    ) {
      objectiveIndex = index;
      continue;
    }

    if (
      objectiveIndex !== -1 &&
      assessmentIndex === -1 &&
      index > objectiveIndex &&
      (/\blikely\b/.test(paragraph) ||
        /\bconsistent with\b/.test(paragraph) ||
        /\bnot at goal\b/.test(paragraph) ||
        /\bimpression\b/.test(paragraph))
    ) {
      assessmentIndex = index;
      continue;
    }

    if (
      assessmentIndex !== -1 &&
      planIndex === -1 &&
      index > assessmentIndex &&
      (/\bincreasing\b/.test(paragraph) ||
        /\bstopping\b/.test(paragraph) ||
        /\bordered\b/.test(paragraph) ||
        /\breferred\b/.test(paragraph) ||
        /\badvised\b/.test(paragraph) ||
        /\bfollow\s*up\b/.test(paragraph) ||
        /\bprescribed?\b/.test(paragraph) ||
        /\bgave\b/.test(paragraph))
    ) {
      planIndex = index;
    }
  }

  return { objectiveIndex, assessmentIndex, planIndex };
}

function extractConditions(assessmentText: string): ExportCondition[] {
  return assessmentText
    .split(/[.;]/)
    .map((item) => cleanParagraph(item))
    .filter((item) => item.length > 8)
    .slice(0, 6)
    .map((display) => ({ display }));
}

function firstSentence(text: string): string | undefined {
  const sentence = cleanParagraph(text).split(/(?<=[.!?])\s+/)[0];
  if (!sentence || sentence.length < 5) return undefined;
  return sentence;
}

function confidenceIsHighForFastPath(soap: {
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
}): boolean {
  return (
    soap.subjective.length >= 40 &&
    soap.objective.length >= 20 &&
    soap.assessment.length >= 20 &&
    soap.plan.length >= 20
  );
}

/**
 * Parses SOAP notes that have explicit labeled section headers
 * (Subjective:, Objective:, Assessment:, Plan:) and patient info fields
 * (Patient:, DOB:, MRN:, Gender:). Zero AI — pure regex, instant.
 */
export function tryParseLabeledSoapNote(text: string): FastSoapParseResult | null {
  // Require at least Subjective + Objective or Assessment headers
  const hasSubjective = /^Subjective\s*:/im.test(text);
  const hasObjective = /^Objective\s*:/im.test(text);
  const hasAssessment = /^Assessment\s*:/im.test(text);

  if (!hasSubjective || (!hasObjective && !hasAssessment)) return null;

  // Extract content between consecutive labeled sections
  const extractSection = (startLabel: RegExp, ...stopLabels: RegExp[]): string => {
    const startMatch = text.match(startLabel);
    if (!startMatch?.index === undefined) return '';
    const startIdx = (startMatch!.index ?? 0) + startMatch![0].length;
    let endIdx = text.length;
    for (const stop of stopLabels) {
      const stopMatch = text.slice(startIdx).match(stop);
      if (stopMatch?.index !== undefined) {
        endIdx = Math.min(endIdx, startIdx + stopMatch.index);
      }
    }
    return text.slice(startIdx, endIdx).trim();
  };

  const subjective = cleanParagraph(
    extractSection(/^Subjective\s*:/im, /^Objective\s*:/im, /^Assessment\s*:/im, /^Plan\s*:/im),
  );
  const objective = cleanParagraph(
    extractSection(/^Objective\s*:/im, /^Assessment\s*:/im, /^Plan\s*:/im),
  );
  const assessment = cleanParagraph(
    extractSection(/^Assessment\s*:/im, /^Plan\s*:/im),
  );
  const plan = cleanParagraph(
    extractSection(/^Plan\s*:/im),
  );

  // Require at least 3 meaningful sections
  const populated = [subjective, objective, assessment, plan].filter((s) => s.length > 10);
  if (populated.length < 3) return null;

  const today = new Date().toISOString().slice(0, 10);
  const soapNote = { subjective, objective, assessment, plan };
  const observations = extractObservation(text);
  const conditions = extractConditions(assessment);

  // Visit date from "Visit Date: YYYY-MM-DD" or today
  const visitDate =
    normalizeVisitDate(text.match(/\bvisit\s+date\s*[:=]?\s*(\d{4}-\d{2}-\d{2})\b/i)?.[1]) ?? today;

  const soapNoteText = [
    `Subjective: ${subjective}`,
    `Objective: ${objective}`,
    `Assessment: ${assessment}`,
    `Plan: ${plan}`,
  ].join('\n\n');

  return {
    payload: {
      transcript: cleanParagraph(text.replace(/\s+/g, ' ')).slice(0, 1500),
      soapNote,
      conditions,
      keyObservations: observations,
      patient: {
        externalId: text.match(/\bmrn\s*[:=]?\s*([A-Za-z0-9\-_.]+)/i)?.[1]?.trim(),
        name: extractName(text),
        gender: extractGender(text),
        birthDate: extractDate(text, /\bdob\s*[:=]?\s*(\d{4}-\d{2}-\d{2})\b/i),
      },
      encounter: {
        reason: firstSentence(subjective),
        startedAt: visitDate,
        endedAt: visitDate,
        classCode: 'AMB',
      },
    },
    soapNoteText,
  };
}

function normalizeVisitDate(value: string | undefined): string | undefined {
  if (!value) return undefined;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}

export function tryBuildFastSoapExportPayload(text: string): FastSoapParseResult | null {
  const paragraphs = splitParagraphs(text).filter((paragraph) => !looksLikeInstructionParagraph(paragraph));
  if (paragraphs.length < 3) return null;

  const { objectiveIndex, assessmentIndex, planIndex } = findSectionIndexes(paragraphs);

  const subjectiveText = cleanParagraph(
    objectiveIndex > 0 ? paragraphs.slice(0, objectiveIndex).join(' ') : paragraphs[0],
  );
  const objectiveText = cleanParagraph(
    objectiveIndex >= 0
      ? paragraphs[objectiveIndex]
      : paragraphs.find((paragraph) => /\bon exam\b|\bvitals?\b|\bbp\s*\d{2,3}\s*\//i.test(paragraph)) ?? '',
  );
  const assessmentText = cleanParagraph(
    assessmentIndex >= 0
      ? paragraphs[assessmentIndex]
      : paragraphs.find((paragraph, index) => index > Math.max(objectiveIndex, 0) && /\blikely\b|\bconsistent with\b|\bimpression\b|\bdiagnos/i.test(paragraph)) ?? '',
  );
  const planText = cleanParagraph(
    planIndex >= 0
      ? paragraphs[planIndex]
      : paragraphs[paragraphs.length - 1],
  );

  const soapNote = {
    subjective: subjectiveText,
    objective: objectiveText,
    assessment: assessmentText,
    plan: planText,
  };

  if (!confidenceIsHighForFastPath(soapNote)) return null;

  const today = new Date().toISOString().slice(0, 10);
  const birthDate = extractDate(text, /\bdob\s*[:=]?\s*(\d{4}-\d{2}-\d{2})\b/i);
  const externalId = text.match(/\bmrn\s*[:=]?\s*([A-Za-z0-9\-_.]+)/i)?.[1]?.trim();
  const observations = extractObservation(text);
  const conditions = extractConditions(soapNote.assessment);

  const soapNoteText = [
    `Subjective: ${soapNote.subjective}`,
    `Objective: ${soapNote.objective}`,
    `Assessment: ${soapNote.assessment}`,
    `Plan: ${soapNote.plan}`,
  ].join('\n\n');

  return {
    payload: {
      transcript: cleanParagraph(paragraphs.join(' ')).slice(0, 1500),
      soapNote,
      conditions,
      keyObservations: observations,
      patient: {
        externalId,
        name: extractName(text),
        gender: extractGender(text),
        birthDate,
      },
      encounter: {
        reason: firstSentence(soapNote.subjective),
        startedAt: today,
        endedAt: today,
        classCode: 'AMB',
      },
    },
    soapNoteText,
  };
}