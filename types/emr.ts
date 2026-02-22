export type EMRSourceType = 'dictation' | 'interview' | 'document' | 'mixed';
export type EMRConfidence = 'high' | 'medium' | 'low';
export type DiagnosisType = 'primary' | 'differential' | 'secondary';
export type DiagnosisConfidence = 'confirmed' | 'probable' | 'possible';
export type LabFlag = 'high' | 'low' | 'critical' | 'normal';

export interface VitalSigns {
  bloodPressure?: string;
  heartRate?: string;
  temperature?: string;
  respiratoryRate?: string;
  oxygenSaturation?: string;
  weight?: string;
  height?: string;
  bmi?: string;
  painScale?: string;
  bloodGlucose?: string;
}

export interface Symptom {
  name: string;
  duration?: string;
  severity?: string;
  onset?: string;
  location?: string;
  quality?: string;
  modifyingFactors?: string;
}

export interface Diagnosis {
  name: string;
  icd10Code?: string;
  type: DiagnosisType;
  confidence?: DiagnosisConfidence;
}

export interface LabResult {
  test: string;
  value: string;
  unit?: string;
  flag?: LabFlag;
}

export interface MedicationOrder {
  name: string;
  dose?: string;
  frequency?: string;
  duration?: string;
  route?: string;
}

export interface EMREntry {
  patientInfo?: {
    name?: string;
    age?: string;
    gender?: string;
    dob?: string;
    mrn?: string;
  };
  subjective?: {
    chiefComplaint?: string;
    historyOfPresentIllness?: string;
    symptoms: Symptom[];
    pastMedicalHistory?: string[];
    currentMedications?: string[];
    allergies?: string[];
    socialHistory?: string;
    familyHistory?: string;
    reviewOfSystems?: string;
  };
  objective?: {
    vitalSigns?: VitalSigns;
    physicalExam?: string;
    labResults?: LabResult[];
    imagingResults?: string[];
  };
  assessment?: {
    diagnoses: Diagnosis[];
    clinicalImpression?: string;
  };
  plan?: {
    treatments?: string[];
    medications?: MedicationOrder[];
    orders?: string[];
    referrals?: string[];
    followUp?: string;
    patientInstructions?: string;
  };
  metadata: {
    extractedAt: string;
    sourceType: EMRSourceType;
    clinicianName?: string;
    visitDate?: string;
    visitType?: string;
    confidence: EMRConfidence;
  };
}
