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

export interface SuggestedMedicationInfo {
  genericName: string;
  brandNames: string[];
  category: string;
  typicalDose: string;
  notes: string;
}

export interface ICDCodeMapping {
  icdCode: string;
  icdName: string;
  descriptor: string;
  category: string;
  suggestedMedications: SuggestedMedicationInfo[];
  notes: string;
}

export interface ICDMappingResult {
  diagnosis: string;
  matchedCodes: ICDCodeMapping[];
  found: boolean;
  message?: string;
}

export interface ClinicalSummary {
  chiefComplaint: string;
  assessment: string;
  differentials: Array<{
    diagnosis: string;
    likelihood: 'high' | 'moderate' | 'low';
    reasoning: string;
  }>;
  recommendedActions: string[];
  redFlags: string[];
  keyTakeaways: string[];
  nextSteps: string;
}

export interface SummaryResult {
  summary: ClinicalSummary | null;
  generated: boolean;
  message?: string;
}
