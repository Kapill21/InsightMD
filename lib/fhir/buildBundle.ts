import { randomUUID } from 'crypto';

type Nullable<T> = T | null | undefined;

export interface BuildBundlePatientInput {
  identifier?: string;
  familyName?: string;
  givenName?: string;
  birthDate?: string;
  gender?: 'male' | 'female' | 'other' | 'unknown';
}

export interface BuildBundleEncounterInput {
  status?: 'planned' | 'arrived' | 'triaged' | 'in-progress' | 'onleave' | 'finished' | 'cancelled';
  classCode?: string;
  classDisplay?: string;
  start?: string;
  end?: string;
  typeText?: string;
  reasonText?: string;
}

export interface ConditionInputObject {
  text: string;
  clinicalStatus?: string;
  verificationStatus?: string;
}

export type ConditionInput = string | ConditionInputObject;

export interface ObservationInputObject {
  text: string;
  valueString?: string;
  valueQuantity?: {
    value: number;
    unit?: string;
    system?: string;
    code?: string;
  };
  categoryText?: string;
  effectiveDateTime?: string;
}

export type ObservationInput = string | ObservationInputObject;

export interface BuildBundleInput {
  patient: Nullable<BuildBundlePatientInput>;
  encounter: Nullable<BuildBundleEncounterInput>;
  soapNoteText: string;
  transcriptText: string;
  conditions: ConditionInput[];
  observations: ObservationInput[];
}

type FhirReference = {
  reference: string;
  display?: string;
};

type FhirBundleEntry = {
  fullUrl: string;
  resource: Record<string, unknown>;
};

export interface FhirBundleR4 {
  resourceType: 'Bundle';
  id: string;
  type: 'collection';
  timestamp: string;
  entry: FhirBundleEntry[];
}

const toUrnUuid = (id: string) => `urn:uuid:${id}`;

const toReference = (id: string, display?: string): FhirReference => ({
  reference: toUrnUuid(id),
  ...(display ? { display } : {}),
});

function normalizeCondition(input: ConditionInput): ConditionInputObject {
  if (typeof input === 'string') {
    return {
      text: input,
      clinicalStatus: 'active',
      verificationStatus: 'provisional',
    };
  }

  return {
    text: input.text,
    clinicalStatus: input.clinicalStatus ?? 'active',
    verificationStatus: input.verificationStatus ?? 'provisional',
  };
}

function normalizeObservation(input: ObservationInput): ObservationInputObject {
  if (typeof input === 'string') {
    return {
      text: input,
      valueString: input,
    };
  }

  return {
    text: input.text,
    valueString: input.valueString,
    valueQuantity: input.valueQuantity,
    categoryText: input.categoryText ?? 'Exam',
    effectiveDateTime: input.effectiveDateTime,
  };
}

function createPatientResource(patientId: string, patient: Nullable<BuildBundlePatientInput>) {
  const given = patient?.givenName?.trim();
  const family = patient?.familyName?.trim();
  const hasName = Boolean(given || family);

  return {
    resourceType: 'Patient',
    id: patientId,
    ...(patient?.identifier
      ? {
          identifier: [
            {
              system: 'urn:ietf:rfc:3986',
              value: patient.identifier,
            },
          ],
        }
      : {}),
    ...(hasName
      ? {
          name: [
            {
              use: 'official',
              ...(family ? { family } : {}),
              ...(given ? { given: [given] } : {}),
            },
          ],
        }
      : {}),
    ...(patient?.birthDate ? { birthDate: patient.birthDate } : {}),
    gender: patient?.gender ?? 'unknown',
  };
}

function createEncounterResource(
  encounterId: string,
  patientId: string,
  encounter: Nullable<BuildBundleEncounterInput>,
) {
  const now = new Date().toISOString();
  const start = encounter?.start ?? now;
  const end = encounter?.end ?? now;

  return {
    resourceType: 'Encounter',
    id: encounterId,
    status: encounter?.status ?? 'finished',
    class: {
      system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode',
      code: encounter?.classCode ?? 'AMB',
      display: encounter?.classDisplay ?? 'ambulatory',
    },
    subject: toReference(patientId),
    period: { start, end },
    ...(encounter?.typeText
      ? {
          type: [
            {
              text: encounter.typeText,
            },
          ],
        }
      : {}),
    ...(encounter?.reasonText
      ? {
          reasonCode: [
            {
              text: encounter.reasonText,
            },
          ],
        }
      : {}),
  };
}

function createConditionResource(
  conditionId: string,
  patientId: string,
  encounterId: string,
  condition: ConditionInputObject,
) {
  return {
    resourceType: 'Condition',
    id: conditionId,
    clinicalStatus: {
      coding: [
        {
          system: 'http://terminology.hl7.org/CodeSystem/condition-clinical',
          code: condition.clinicalStatus ?? 'active',
        },
      ],
    },
    verificationStatus: {
      coding: [
        {
          system: 'http://terminology.hl7.org/CodeSystem/condition-ver-status',
          code: condition.verificationStatus ?? 'provisional',
        },
      ],
    },
    code: { text: condition.text },
    subject: toReference(patientId),
    encounter: toReference(encounterId),
    recordedDate: new Date().toISOString(),
  };
}

function createObservationResource(
  observationId: string,
  patientId: string,
  encounterId: string,
  observation: ObservationInputObject,
) {
  return {
    resourceType: 'Observation',
    id: observationId,
    status: 'final',
    category: [
      {
        text: observation.categoryText ?? 'Exam',
      },
    ],
    code: { text: observation.text },
    subject: toReference(patientId),
    encounter: toReference(encounterId),
    effectiveDateTime: observation.effectiveDateTime ?? new Date().toISOString(),
    ...(observation.valueQuantity
      ? { valueQuantity: observation.valueQuantity }
      : { valueString: observation.valueString ?? observation.text }),
  };
}

function createDocumentReferenceResource(
  documentId: string,
  patientId: string,
  encounterId: string,
  soapNoteText: string,
  transcriptText: string,
) {
  const combinedNote = [
    'SOAP NOTE',
    soapNoteText.trim() || 'No SOAP note provided.',
    '',
    'TRANSCRIPT',
    transcriptText.trim() || 'No transcript provided.',
  ].join('\n');

  const encodedData = Buffer.from(combinedNote, 'utf-8').toString('base64');

  return {
    resourceType: 'DocumentReference',
    id: documentId,
    status: 'current',
    docStatus: 'final',
    type: {
      text: 'Clinical note',
    },
    subject: toReference(patientId),
    date: new Date().toISOString(),
    context: {
      encounter: [toReference(encounterId)],
    },
    description: 'SOAP note and chat transcript export',
    content: [
      {
        attachment: {
          contentType: 'text/plain',
          title: 'visit-summary.txt',
          creation: new Date().toISOString(),
          data: encodedData,
        },
      },
    ],
  };
}

export function buildBundle(input: BuildBundleInput): FhirBundleR4 {
  const bundleId = randomUUID();
  const patientId = randomUUID();
  const encounterId = randomUUID();
  const documentId = randomUUID();

  const entries: FhirBundleEntry[] = [];

  const patientResource = createPatientResource(patientId, input.patient);
  entries.push({
    fullUrl: toUrnUuid(patientId),
    resource: patientResource,
  });

  const encounterResource = createEncounterResource(encounterId, patientId, input.encounter);
  entries.push({
    fullUrl: toUrnUuid(encounterId),
    resource: encounterResource,
  });

  for (const conditionInput of input.conditions) {
    const condition = normalizeCondition(conditionInput);
    const conditionId = randomUUID();
    entries.push({
      fullUrl: toUrnUuid(conditionId),
      resource: createConditionResource(conditionId, patientId, encounterId, condition),
    });
  }

  for (const observationInput of input.observations) {
    const observation = normalizeObservation(observationInput);
    const observationId = randomUUID();
    entries.push({
      fullUrl: toUrnUuid(observationId),
      resource: createObservationResource(observationId, patientId, encounterId, observation),
    });
  }

  entries.push({
    fullUrl: toUrnUuid(documentId),
    resource: createDocumentReferenceResource(
      documentId,
      patientId,
      encounterId,
      input.soapNoteText,
      input.transcriptText,
    ),
  });

  return {
    resourceType: 'Bundle',
    id: bundleId,
    type: 'collection',
    timestamp: new Date().toISOString(),
    entry: entries,
  };
}
