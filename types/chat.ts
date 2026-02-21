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
