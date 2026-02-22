import { randomUUID } from 'node:crypto';

type PatientInput = {
  id?: string;
  name?: string;
  gender?: 'male' | 'female' | 'other' | 'unknown' | string;
  birthDate?: string;
};

type EncounterInput = {
  status?: string;
  classCode?: string;
  reason?: string;
  start?: string;
  end?: string;
};

type ConditionInput = {
  code?: string;
  display: string;
  clinicalStatus?: string;
};

type ObservationInput = {
  code?: string;
  display: string;
  value: string | number;
  unit?: string;
};

export type BuildBundleInput = {
  patient?: PatientInput;
  encounter?: EncounterInput;
  soapNoteText: string;
  transcriptText: string;
  conditions: ConditionInput[];
  observations: ObservationInput[];
};

type FhirEntry = {
  fullUrl: string;
  resource: Record<string, unknown>;
  request: {
    method: 'POST';
    url: string;
  };
};

function toFhirGender(input?: string): 'male' | 'female' | 'other' | 'unknown' {
  if (!input) return 'unknown';
  const normalized = input.toLowerCase();
  if (normalized === 'male' || normalized === 'female' || normalized === 'other') {
    return normalized;
  }
  return 'unknown';
}

function makeEntry(resource: Record<string, unknown>, resourceType: string): FhirEntry {
  const id = String(resource.id ?? randomUUID());
  return {
    fullUrl: `urn:uuid:${id}`,
    resource: {
      ...resource,
      id,
    },
    request: {
      method: 'POST',
      url: resourceType,
    },
  };
}

export function buildBundle(input: BuildBundleInput): Record<string, unknown> {
  const patientId = randomUUID();
  const encounterId = randomUUID();

  const patientResource = {
    resourceType: 'Patient',
    id: patientId,
    ...(input.patient?.id
      ? {
          identifier: [
            {
              system: 'urn:insightmd:patient-id',
              value: input.patient.id,
            },
          ],
        }
      : {}),
    ...(input.patient?.name
      ? {
          name: [
            {
              text: input.patient.name,
            },
          ],
        }
      : {}),
    gender: toFhirGender(input.patient?.gender),
    ...(input.patient?.birthDate ? { birthDate: input.patient.birthDate } : {}),
  };

  const encounterResource = {
    resourceType: 'Encounter',
    id: encounterId,
    status: input.encounter?.status ?? 'finished',
    class: {
      system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode',
      code: input.encounter?.classCode ?? 'AMB',
      display: 'ambulatory',
    },
    subject: {
      reference: `urn:uuid:${patientId}`,
    },
    ...(input.encounter?.reason
      ? {
          reasonCode: [
            {
              text: input.encounter.reason,
            },
          ],
        }
      : {}),
    ...(input.encounter?.start || input.encounter?.end
      ? {
          period: {
            ...(input.encounter.start ? { start: input.encounter.start } : {}),
            ...(input.encounter.end ? { end: input.encounter.end } : {}),
          },
        }
      : {}),
  };

  const documentReferenceId = randomUUID();
  const noteAttachmentText = `SOAP NOTE\n\n${input.soapNoteText}\n\nTRANSCRIPT\n\n${input.transcriptText}`;
  const documentReferenceResource = {
    resourceType: 'DocumentReference',
    id: documentReferenceId,
    status: 'current',
    type: {
      text: 'Clinical note',
    },
    subject: {
      reference: `urn:uuid:${patientId}`,
    },
    context: {
      encounter: [
        {
          reference: `urn:uuid:${encounterId}`,
        },
      ],
    },
    date: new Date().toISOString(),
    content: [
      {
        attachment: {
          contentType: 'text/plain',
          title: 'InsightMD SOAP + transcript',
          data: Buffer.from(noteAttachmentText, 'utf8').toString('base64'),
        },
      },
    ],
  };

  const entries: FhirEntry[] = [
    makeEntry(patientResource, 'Patient'),
    makeEntry(encounterResource, 'Encounter'),
  ];

  for (const condition of input.conditions) {
    const resource = {
      resourceType: 'Condition',
      id: randomUUID(),
      clinicalStatus: {
        coding: [
          {
            system: 'http://terminology.hl7.org/CodeSystem/condition-clinical',
            code: condition.clinicalStatus ?? 'active',
          },
        ],
      },
      ...(condition.code
        ? {
            code: {
              coding: [
                {
                  system: 'http://hl7.org/fhir/sid/icd-10-cm',
                  code: condition.code,
                  display: condition.display,
                },
              ],
              text: condition.display,
            },
          }
        : { code: { text: condition.display } }),
      subject: {
        reference: `urn:uuid:${patientId}`,
      },
      encounter: {
        reference: `urn:uuid:${encounterId}`,
      },
    };

    entries.push(makeEntry(resource, 'Condition'));
  }

  for (const observation of input.observations) {
    const resource = {
      resourceType: 'Observation',
      id: randomUUID(),
      status: 'final',
      code: observation.code
        ? {
            coding: [
              {
                system: 'http://loinc.org',
                code: observation.code,
                display: observation.display,
              },
            ],
            text: observation.display,
          }
        : {
            text: observation.display,
          },
      subject: {
        reference: `urn:uuid:${patientId}`,
      },
      encounter: {
        reference: `urn:uuid:${encounterId}`,
      },
      ...(typeof observation.value === 'number'
        ? {
            valueQuantity: {
              value: observation.value,
              ...(observation.unit ? { unit: observation.unit } : {}),
            },
          }
        : {
            valueString: String(observation.value),
          }),
    };

    entries.push(makeEntry(resource, 'Observation'));
  }

  entries.push(makeEntry(documentReferenceResource, 'DocumentReference'));

  return {
    resourceType: 'Bundle',
    type: 'transaction',
    timestamp: new Date().toISOString(),
    entry: entries,
  };
}
