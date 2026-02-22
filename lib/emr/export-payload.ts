import { EMREntry } from '@/types/emr';

type ExportCondition = {
  display: string;
  code?: string;
};

type ExportObservation = {
  display: string;
  value: string | number;
  unit?: string;
};

function collectObservations(entry: EMREntry): ExportObservation[] {
  const observations: ExportObservation[] = [];
  const vitals = entry.objective?.vitalSigns;

  if (vitals?.bloodPressure) {
    observations.push({ display: 'Blood Pressure', value: vitals.bloodPressure, unit: 'mmHg' });
  }
  if (vitals?.heartRate) {
    observations.push({ display: 'Heart Rate', value: vitals.heartRate, unit: 'bpm' });
  }
  if (vitals?.temperature) {
    observations.push({ display: 'Temperature', value: vitals.temperature });
  }
  if (vitals?.respiratoryRate) {
    observations.push({ display: 'Respiratory Rate', value: vitals.respiratoryRate, unit: '/min' });
  }
  if (vitals?.oxygenSaturation) {
    observations.push({ display: 'Oxygen Saturation', value: vitals.oxygenSaturation, unit: '%' });
  }

  for (const lab of entry.objective?.labResults ?? []) {
    observations.push({
      display: lab.test,
      value: lab.value,
      unit: lab.unit,
    });
  }

  return observations;
}

function joinLines(label: string, value?: string | string[]): string | null {
  if (!value) return null;
  if (Array.isArray(value)) {
    if (value.length === 0) return null;
    return `${label}: ${value.join(', ')}`;
  }
  if (!value.trim()) return null;
  return `${label}: ${value}`;
}

export function buildSoapTextFromEntry(entry: EMREntry): string {
  const subjectiveLines = [
    joinLines('Chief complaint', entry.subjective?.chiefComplaint),
    joinLines('History of present illness', entry.subjective?.historyOfPresentIllness),
    joinLines(
      'Symptoms',
      (entry.subjective?.symptoms ?? []).map((symptom) => symptom.name).filter(Boolean),
    ),
    joinLines('Past medical history', entry.subjective?.pastMedicalHistory),
    joinLines('Current medications', entry.subjective?.currentMedications),
    joinLines('Allergies', entry.subjective?.allergies),
    joinLines('Review of systems', entry.subjective?.reviewOfSystems),
  ].filter((line): line is string => Boolean(line));

  const objectiveLines = [
    joinLines(
      'Vitals',
      collectObservations(entry)
        .slice(0, 5)
        .map((obs) => `${obs.display} ${obs.value}${obs.unit ? ` ${obs.unit}` : ''}`),
    ),
    joinLines('Physical exam', entry.objective?.physicalExam),
    joinLines('Imaging', entry.objective?.imagingResults),
  ].filter((line): line is string => Boolean(line));

  const assessmentLines = [
    joinLines(
      'Diagnoses',
      (entry.assessment?.diagnoses ?? [])
        .map((diagnosis) => diagnosis.name)
        .filter((diagnosis) => diagnosis.length > 0),
    ),
    joinLines('Clinical impression', entry.assessment?.clinicalImpression),
  ].filter((line): line is string => Boolean(line));

  const planLines = [
    joinLines('Treatments', entry.plan?.treatments),
    joinLines(
      'Medications',
      (entry.plan?.medications ?? [])
        .map((med) => [med.name, med.dose, med.frequency].filter(Boolean).join(' '))
        .filter(Boolean),
    ),
    joinLines('Orders', entry.plan?.orders),
    joinLines('Referrals', entry.plan?.referrals),
    joinLines('Follow up', entry.plan?.followUp),
    joinLines('Patient instructions', entry.plan?.patientInstructions),
  ].filter((line): line is string => Boolean(line));

  return [
    'Subjective',
    subjectiveLines.join('\n') || 'No subjective details provided.',
    '',
    'Objective',
    objectiveLines.join('\n') || 'No objective details provided.',
    '',
    'Assessment',
    assessmentLines.join('\n') || 'No assessment details provided.',
    '',
    'Plan',
    planLines.join('\n') || 'No plan details provided.',
  ].join('\n');
}

export function buildTranscriptFromEntry(entry: EMREntry): string {
  const lines = [
    entry.subjective?.historyOfPresentIllness,
    entry.objective?.physicalExam,
    entry.assessment?.clinicalImpression,
    entry.plan?.patientInstructions,
  ].filter((line): line is string => Boolean(line && line.trim()));

  return lines.length > 0 ? lines.join('\n\n') : buildSoapTextFromEntry(entry);
}

export function buildExportPayloadFromEntry(entry: EMREntry) {
  const conditions: ExportCondition[] = (entry.assessment?.diagnoses ?? []).map((diagnosis) => ({
    display: diagnosis.name,
    code: diagnosis.icd10Code,
  }));

  const keyObservations = collectObservations(entry);

  return {
    transcript: buildTranscriptFromEntry(entry),
    soapNote: buildSoapTextFromEntry(entry),
    conditions,
    keyObservations,
    patient: {
      name: entry.patientInfo?.name,
      birthDate: entry.patientInfo?.dob,
      gender: entry.patientInfo?.gender,
      externalId: entry.patientInfo?.mrn,
    },
    encounter: {
      reason: entry.subjective?.chiefComplaint,
      startedAt: entry.metadata.visitDate,
      endedAt: entry.metadata.visitDate,
    },
  };
}

export function hasMeaningfulSoap(entry: EMREntry): boolean {
  return Boolean(
    entry.subjective?.chiefComplaint ||
      entry.subjective?.historyOfPresentIllness ||
      entry.objective?.physicalExam ||
      (entry.assessment?.diagnoses?.length ?? 0) > 0 ||
      (entry.plan?.medications?.length ?? 0) > 0 ||
      (entry.plan?.treatments?.length ?? 0) > 0,
  );
}
