/**
 * ICD-10 Code Mapping Database
 * Maps common clinical diagnoses to ICD-10 codes with recommended first-line treatments
 */

export interface ICDMapping {
  icdCode: string;
  icdName: string;
  descriptor: string;
  category: string;
  suggestedMedications: MedicationRecommendation[];
  notes: string;
}

export interface MedicationRecommendation {
  genericName: string;
  brandNames: string[];
  category: string;
  typicalDose: string;
  notes: string;
}

// Comprehensive ICD-10 database for common presenting complaints
export const ICD10_DATABASE: Record<string, ICDMapping> = {
  // Respiratory conditions
  'J00': {
    icdCode: 'J00',
    icdName: 'Acute nasopharyngitis (common cold)',
    descriptor: 'Common cold',
    category: 'Respiratory',
    suggestedMedications: [
      {
        genericName: 'Acetaminophen',
        brandNames: ['Tylenol'],
        category: 'Antipyretic/Analgesic',
        typicalDose: '500-1000 mg every 4-6 hours',
        notes: 'For fever and aches'
      },
      {
        genericName: 'Ibuprofen',
        brandNames: ['Advil', 'Motrin'],
        category: 'NSAID',
        typicalDose: '200-400 mg every 4-6 hours',
        notes: 'For fever and inflammation'
      },
      {
        genericName: 'Dextromethorphan',
        brandNames: ['Robitussin DM'],
        category: 'Cough suppressant',
        typicalDose: '10-20 mg every 4 hours',
        notes: 'For dry cough'
      }
    ],
    notes: 'Self-limiting viral infection; supportive care with fluids and rest'
  },
  'J01': {
    icdCode: 'J01',
    icdName: 'Acute sinusitis',
    descriptor: 'Acute sinusitis',
    category: 'Respiratory',
    suggestedMedications: [
      {
        genericName: 'Amoxicillin-clavulanate',
        brandNames: ['Augmentin'],
        category: 'Beta-lactam antibiotic',
        typicalDose: '500-875 mg twice daily for 10 days',
        notes: 'First-line for bacterial sinusitis'
      },
      {
        genericName: 'Oxymetazoline',
        brandNames: ['Afrin'],
        category: 'Nasal decongestant',
        typicalDose: '2 sprays each nostril twice daily for 3 days max',
        notes: 'Avoid prolonged use (>3 days) to prevent rebound congestion'
      },
      {
        genericName: 'Guaifenesin',
        brandNames: ['Mucinex'],
        category: 'Expectorant',
        typicalDose: '200-400 mg every 4 hours',
        notes: 'To thin secretions'
      }
    ],
    notes: 'Consider CT imaging if recurrent or severe'
  },
  'J20': {
    icdCode: 'J20',
    icdName: 'Acute bronchitis',
    descriptor: 'Acute bronchitis',
    category: 'Respiratory',
    suggestedMedications: [
      {
        genericName: 'Guaifenesin',
        brandNames: ['Mucinex'],
        category: 'Expectorant',
        typicalDose: '200-400 mg every 4 hours',
        notes: 'To promote mucus clearance'
      },
      {
        genericName: 'Dextromethorphan',
        brandNames: ['Robitussin DM'],
        category: 'Cough suppressant',
        typicalDose: '10-20 mg every 4-6 hours',
        notes: 'For dry cough (avoid if productive)'
      },
      {
        genericName: 'Albuterol',
        brandNames: ['ProAir', 'Ventolin'],
        category: 'Beta-2 agonist inhaler',
        typicalDose: '2 puffs every 4-6 hours as needed',
        notes: 'If bronchospasm present'
      }
    ],
    notes: 'Usually viral; antibiotics not recommended unless secondary infection'
  },

  // Gastrointestinal conditions
  'K29': {
    icdCode: 'K29',
    icdName: 'Gastritis and duodenitis',
    descriptor: 'Gastritis/stomach inflammation',
    category: 'Gastrointestinal',
    suggestedMedications: [
      {
        genericName: 'Omeprazole',
        brandNames: ['Prilosec'],
        category: 'Proton pump inhibitor',
        typicalDose: '20 mg once daily',
        notes: 'First-line acid suppression'
      },
      {
        genericName: 'Ranitidine',
        brandNames: ['Zantac'],
        category: 'H2-receptor antagonist',
        typicalDose: '150 mg twice daily',
        notes: 'Alternative to PPI'
      },
      {
        genericName: 'Bismuth subsalicylate',
        brandNames: ['Pepto-Bismol'],
        category: 'Antidiarrheal/antiemetic',
        typicalDose: '30 mL every 30 minutes (max 8 doses/day)',
        notes: 'For symptom relief'
      }
    ],
    notes: 'Avoid NSAIDs, alcohol, spicy foods; test for H. pylori if persists'
  },
  'K35': {
    icdCode: 'K35',
    icdName: 'Appendicitis',
    descriptor: 'Appendicitis',
    category: 'Gastrointestinal Emergency',
    suggestedMedications: [
      {
        genericName: 'Ceftriaxone',
        brandNames: ['Rocephin'],
        category: 'Third-generation cephalosporin',
        typicalDose: '1-2 g IV/IM every 12 hours',
        notes: 'Preoperative antibiotic; surgery required'
      },
      {
        genericName: 'Metronidazole',
        brandNames: ['Flagyl'],
        category: 'Antibiotic',
        typicalDose: '500 mg IV every 6-8 hours',
        notes: 'Gram-negative anaerobic coverage'
      }
    ],
    notes: 'SURGICAL EMERGENCY - requires immediate ER evaluation and appendectomy'
  },
  'K59.1': {
    icdCode: 'K59.1',
    icdName: 'Diarrhea',
    descriptor: 'Diarrhea',
    category: 'Gastrointestinal',
    suggestedMedications: [
      {
        genericName: 'Loperamide',
        brandNames: ['Imodium'],
        category: 'Antidiarrheal',
        typicalDose: '2 mg after each loose stool (max 16 mg/day OTC)',
        notes: 'Avoid in infectious colitis'
      },
      {
        genericName: 'Diphenoxylate',
        brandNames: ['Lomotil'],
        category: 'Antidiarrheal',
        typicalDose: '2.5-5 mg three to four times daily',
        notes: 'Rx required; contains atropine'
      },
      {
        genericName: 'Oral rehydration solution',
        brandNames: ['Pedialyte', 'Gatorade'],
        category: 'Rehydration',
        typicalDose: '500-1000 mL per hour',
        notes: 'Essential for electrolyte replacement'
      }
    ],
    notes: 'Most viral diarrhea resolves in 24-48 hours; focus on hydration'
  },

  // Genitourinary conditions
  'N39.0': {
    icdCode: 'N39.0',
    icdName: 'Urinary tract infection, site not specified',
    descriptor: 'Urinary tract infection (UTI)',
    category: 'Genitourinary',
    suggestedMedications: [
      {
        genericName: 'Trimethoprim-sulfamethoxazole',
        brandNames: ['Bactrim', 'Septra'],
        category: 'Antibiotic',
        typicalDose: '1 DS tablet twice daily for 3 days (women)',
        notes: 'First-line empiric therapy if susceptible'
      },
      {
        genericName: 'Nitrofurantoin',
        brandNames: ['Macrobid'],
        category: 'Antibiotic',
        typicalDose: '100 mg twice daily for 5-7 days',
        notes: 'Good for uncomplicated UTI'
      },
      {
        genericName: 'Phenazopyridine',
        brandNames: ['Pyridium'],
        category: 'Local anesthetic',
        typicalDose: '200 mg three times daily for 2 days',
        notes: 'For urinary symptoms; turns urine orange'
      }
    ],
    notes: 'Confirm with urinalysis and culture; adjust antibiotics based on urine culture results'
  },
  'N50.9': {
    icdCode: 'N50.9',
    icdName: 'Disorder of male genital organs, unspecified',
    descriptor: 'Prostatitis',
    category: 'Genitourinary',
    suggestedMedications: [
      {
        genericName: 'Fluoroquinolone (e.g., Ciprofloxacin)',
        brandNames: ['Cipro'],
        category: 'Antibiotic',
        typicalDose: '500 mg twice daily for 14-28 days',
        notes: 'Penetrates prostate well'
      },
      {
        genericName: 'Trimethoprim-sulfamethoxazole',
        brandNames: ['Bactrim'],
        category: 'Antibiotic',
        typicalDose: '1 DS tablet twice daily for 14 days',
        notes: 'Alternative if fluoroquinolone contraindicated'
      },
      {
        genericName: 'Ibuprofen',
        brandNames: ['Advil', 'Motrin'],
        category: 'NSAID',
        typicalDose: '400-600 mg every 6 hours',
        notes: 'For pain and inflammation'
      }
    ],
    notes: 'Acute bacterial prostatitis is serious; chronic prostatitis is often difficult to treat'
  },

  // Musculoskeletal conditions
  'M25.5': {
    icdCode: 'M25.5',
    icdName: 'Pain in joint',
    descriptor: 'Joint pain/arthralgia',
    category: 'Musculoskeletal',
    suggestedMedications: [
      {
        genericName: 'Ibuprofen',
        brandNames: ['Advil', 'Motrin'],
        category: 'NSAID',
        typicalDose: '400-600 mg every 6 hours with food',
        notes: 'First-line anti-inflammatory'
      },
      {
        genericName: 'Naproxen',
        brandNames: ['Aleve', 'Naprosyn'],
        category: 'NSAID',
        typicalDose: '220-550 mg twice daily',
        notes: 'Longer duration than ibuprofen'
      },
      {
        genericName: 'Topical diclofenac',
        brandNames: ['Voltaren Gel'],
        category: 'NSAID cream',
        typicalDose: 'Apply 4 grams 4 times daily',
        notes: 'For localized joint pain'
      }
    ],
    notes: 'Consider PT/OT; rule out serious pathology if new onset or worsening'
  },
  'M54.5': {
    icdCode: 'M54.5',
    icdName: 'Low back pain',
    descriptor: 'Low back pain',
    category: 'Musculoskeletal',
    suggestedMedications: [
      {
        genericName: 'Acetaminophen',
        brandNames: ['Tylenol'],
        category: 'Analgesic',
        typicalDose: '650-1000 mg every 6 hours',
        notes: 'Safe first-line option'
      },
      {
        genericName: 'Ibuprofen',
        brandNames: ['Advil', 'Motrin'],
        category: 'NSAID',
        typicalDose: '400-600 mg every 6 hours',
        notes: 'More effective than acetaminophen for inflammation'
      },
      {
        genericName: 'Cyclobenzaprine',
        brandNames: ['Flexeril'],
        category: 'Muscle relaxant',
        typicalDose: '5-10 mg at bedtime or three times daily',
        notes: 'Short-term use for muscle spasm'
      }
    ],
    notes: 'Most cases improve with activity and PT; imaging not needed for acute back pain'
  },
  'S93.4': {
    icdCode: 'S93.4',
    icdName: 'Sprain of ankle',
    descriptor: 'Ankle sprain',
    category: 'Musculoskeletal Injury',
    suggestedMedications: [
      {
        genericName: 'Ibuprofen',
        brandNames: ['Advil', 'Motrin'],
        category: 'NSAID',
        typicalDose: '400-600 mg three times daily with food',
        notes: 'Reduces inflammation and pain'
      },
      {
        genericName: 'Acetaminophen',
        brandNames: ['Tylenol'],
        category: 'Analgesic',
        typicalDose: '500-1000 mg every 4-6 hours',
        notes: 'Alternative if NSAID contraindicated'
      }
    ],
    notes: 'RICE protocol (Rest, Ice, Compression, Elevation); X-ray if severe; PT for rehabilitation'
  },

  // Neurological conditions
  'G43': {
    icdCode: 'G43',
    icdName: 'Migraine',
    descriptor: 'Migraine headache',
    category: 'Neurological',
    suggestedMedications: [
      {
        genericName: 'Sumatriptan',
        brandNames: ['Imitrex'],
        category: 'Triptan (5-HT1B/1D agonist)',
        typicalDose: '25-100 mg PO, repeat after 2 hours if needed',
        notes: 'First-line acute migraine treatment'
      },
      {
        genericName: 'Ibuprofen',
        brandNames: ['Advil', 'Motrin'],
        category: 'NSAID',
        typicalDose: '400-800 mg every 6 hours',
        notes: 'Better if given early in migraine'
      },
      {
        genericName: 'Topiramate',
        brandNames: ['Topamax'],
        category: 'Anticonvulsant/prophylactic',
        typicalDose: '50-200 mg daily (prophylaxis)',
        notes: 'For migraine prevention; not acute treatment'
      }
    ],
    notes: 'Keep headache diary; avoid triggers (stress, hormones, foods, sleep deprivation)'
  },
  'R51': {
    icdCode: 'R51',
    icdName: 'Headache',
    descriptor: 'Tension headache',
    category: 'Neurological',
    suggestedMedications: [
      {
        genericName: 'Acetaminophen',
        brandNames: ['Tylenol'],
        category: 'Analgesic',
        typicalDose: '500-1000 mg every 4-6 hours',
        notes: 'First-line for tension headache'
      },
      {
        genericName: 'Ibuprofen',
        brandNames: ['Advil', 'Motrin'],
        category: 'NSAID',
        typicalDose: '200-400 mg every 4-6 hours',
        notes: 'Good alternative to acetaminophen'
      }
    ],
    notes: 'Consider stress management, biofeedback, PT if recurrent'
  },

  // Infections
  'A00-B99': {
    icdCode: 'A00-B99',
    icdName: 'Influenza',
    descriptor: 'Flu (influenza)',
    category: 'Viral Infection',
    suggestedMedications: [
      {
        genericName: 'Oseltamivir',
        brandNames: ['Tamiflu'],
        category: 'Neuraminidase inhibitor (antiviral)',
        typicalDose: '75 mg twice daily for 5 days (start within 48 hours)',
        notes: 'Most effective if given early'
      },
      {
        genericName: 'Acetaminophen',
        brandNames: ['Tylenol'],
        category: 'Antipyretic/Analgesic',
        typicalDose: '500-1000 mg every 4-6 hours',
        notes: 'For fever and aches'
      },
      {
        genericName: 'Ibuprofen',
        brandNames: ['Advil', 'Motrin'],
        category: 'NSAID',
        typicalDose: '200-400 mg every 6-8 hours',
        notes: 'Antipyretic; use with caution (some data suggests worse outcomes)'
      }
    ],
    notes: 'Consider pneumococcal vaccination; high-risk patients should get flu vaccine annually'
  },
  'L80': {
    icdCode: 'L80',
    icdName: 'Vitiligo',
    descriptor: 'Skin rash/dermatitis',
    category: 'Dermatological',
    suggestedMedications: [
      {
        genericName: 'Hydrocortisone',
        brandNames: ['Cortaid'],
        category: 'Topical corticosteroid',
        typicalDose: '1% cream applied twice daily to affected area',
        notes: 'For general rash; avoid face without caution'
      },
      {
        genericName: 'Triamcinolone',
        brandNames: ['Kenalog'],
        category: 'Topical corticosteroid',
        typicalDose: '0.1% ointment once to twice daily',
        notes: 'Stronger than hydrocortisone; don\'t use on face long-term'
      },
      {
        genericName: 'Loratadine',
        brandNames: ['Claritin'],
        category: 'Antihistamine',
        typicalDose: '10 mg once daily',
        notes: 'If itching present'
      }
    ],
    notes: 'Identify underlying cause; patch test if suspected contact dermatitis'
  },

  // Other common conditions
  'F41': {
    icdCode: 'F41',
    icdName: 'Anxiety disorder',
    descriptor: 'Anxiety',
    category: 'Psychiatric',
    suggestedMedications: [
      {
        genericName: 'Sertraline',
        brandNames: ['Zoloft'],
        category: 'SSRI antidepressant',
        typicalDose: '50-200 mg once daily',
        notes: 'First-line pharmacotherapy for anxiety'
      },
      {
        genericName: 'Paroxetine',
        brandNames: ['Paxil'],
        category: 'SSRI antidepressant',
        typicalDose: '20-60 mg daily',
        notes: 'Also FDA-approved for panic disorder'
      },
      {
        genericName: 'Lorazepam',
        brandNames: ['Ativan'],
        category: 'Benzodiazepine',
        typicalDose: '0.5-2 mg two to three times daily as needed',
        notes: 'Short-term use only; high dependence risk'
      }
    ],
    notes: 'Combine with therapy (CBT) for best outcomes; avoid benzodiazepine as monotherapy'
  },
  'E11': {
    icdCode: 'E11',
    icdName: 'Type 2 Diabetes Mellitus',
    descriptor: 'Type 2 Diabetes',
    category: 'Metabolic/Endocrine',
    suggestedMedications: [
      {
        genericName: 'Metformin',
        brandNames: ['Glucophage'],
        category: 'Biguanide',
        typicalDose: '500-2000 mg daily in divided doses',
        notes: 'First-line agent; GI side effects common'
      },
      {
        genericName: 'Lisinopril',
        brandNames: ['Prinivil', 'Zestril'],
        category: 'ACE inhibitor',
        typicalDose: '10-40 mg once daily',
        notes: 'For blood pressure control and renal protection'
      },
      {
        genericName: 'Atorvastatin',
        brandNames: ['Lipitor'],
        category: 'Statin',
        typicalDose: '20-80 mg once daily',
        notes: 'For cardiovascular risk reduction'
      }
    ],
    notes: 'Lifestyle modification (diet, exercise, weight loss) is essential; monitor HbA1c'
  },
  'I10': {
    icdCode: 'I10',
    icdName: 'Essential Hypertension',
    descriptor: 'High blood pressure',
    category: 'Cardiovascular',
    suggestedMedications: [
      {
        genericName: 'Lisinopril',
        brandNames: ['Prinivil', 'Zestril'],
        category: 'ACE inhibitor',
        typicalDose: '10-40 mg once daily',
        notes: 'First-line; also kidney protective'
      },
      {
        genericName: 'Amlodipine',
        brandNames: ['Norvasc'],
        category: 'Calcium channel blocker',
        typicalDose: '5-10 mg once daily',
        notes: 'Good for patients with angina'
      },
      {
        genericName: 'Hydrochlorothiazide',
        brandNames: ['Microzide'],
        category: 'Thiazide diuretic',
        typicalDose: '12.5-25 mg once daily',
        notes: 'First-line; inexpensive'
      }
    ],
    notes: 'Goal <130/80 mmHg for most; monitor regularly; counsel on DASH diet and exercise'
  },
};

/**
 * Search for relevant ICD codes by keyword or diagnosis
 */
export function searchICDCodes(searchTerm: string): ICDMapping[] {
  const term = searchTerm.toLowerCase();
  const results: ICDMapping[] = [];

  for (const mapping of Object.values(ICD10_DATABASE)) {
    if (
      mapping.icdName.toLowerCase().includes(term) ||
      mapping.descriptor.toLowerCase().includes(term) ||
      mapping.category.toLowerCase().includes(term) ||
      mapping.icdCode.toLowerCase().includes(term)
    ) {
      results.push(mapping);
    }
  }

  return results;
}

/**
 * Get ICD mapping by code
 */
export function getICDByCode(code: string): ICDMapping | undefined {
  return ICD10_DATABASE[code];
}

/**
 * Get ICD mappings by category
 */
export function getICDByCategory(category: string): ICDMapping[] {
  return Object.values(ICD10_DATABASE).filter(
    (mapping) => mapping.category.toLowerCase() === category.toLowerCase()
  );
}

/**
 * Get all unique categories in the database
 */
export function getAllCategories(): string[] {
  const categories = new Set(Object.values(ICD10_DATABASE).map((m) => m.category));
  return Array.from(categories).sort();
}
