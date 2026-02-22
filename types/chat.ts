export type TriageLevel = 'self-care' | 'telehealth' | 'urgent-care' | 'er';

export interface TriageAssessment {
  level: TriageLevel;
  reasoning: string;
  timeframe: string;
  primaryConcern: string;
}

export interface DrugInteraction {
  drug1: string;
  drug2: string;
  severity: 'high' | 'moderate' | 'low' | 'unknown';
  description: string;
  source: 'OpenFDA' | 'RxNorm' | 'Both';
}

export interface DrugInteractionResult {
  drugs: string[];
  interactions: DrugInteraction[];
  checkedAt: string;
  noInteractionsFound: boolean;
}

export interface DrugInfo {
  drugName: string;
  found: boolean;
  genericName?: string;
  brandName?: string;
  manufacturer?: string;
  purpose?: string;
  warnings?: string;
  message?: string;
}

export interface TaggedCondition {
  name: string;
  icd10?: string;
  severity: 'mild' | 'moderate' | 'severe' | 'critical';
  confidence: 'high' | 'medium' | 'low';
  redFlags?: string[];
}

export interface MedicationRecommendation {
  name: string;
  category: 'first-line' | 'alternative' | 'adjunct';
  indication: string;
  typicalDose?: string;
  notes?: string;
}

export interface ClinicalScore {
  name: string;
  value: string;
  interpretation: string;
}

export interface ClinicalTags {
  conditions: TaggedCondition[];
  medications: MedicationRecommendation[];
  redFlags: string[];
  clinicalScore?: ClinicalScore;
}
