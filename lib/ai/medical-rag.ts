export interface MedicalReference {
  id: string;
  title: string;
  source: string;
  year: string;
  tags: string[];
  content: string;
}

const MEDICAL_REFERENCES: MedicalReference[] = [
  {
    id: 'R1',
    title: 'Chest Pain and ACS Triage Principles',
    source: 'AHA/ACC Chest Pain Guideline',
    year: '2021',
    tags: ['chest pain', 'acs', 'heart attack', 'dyspnea', 'emergency'],
    content:
      'Acute chest pain with ischemic features, dyspnea, syncope, diaphoresis, or hemodynamic instability requires emergency evaluation. New neurologic deficits, severe respiratory distress, or unstable vitals are emergency red flags.',
  },
  {
    id: 'R2',
    title: 'Sepsis and Serious Infection Red Flags',
    source: 'Surviving Sepsis Campaign',
    year: '2021',
    tags: ['sepsis', 'fever', 'infection', 'tachycardia', 'hypotension', 'confusion'],
    content:
      'Suspected infection with altered mental status, hypotension, tachypnea, hypoxemia, oliguria, or persistent high fever needs urgent in-person assessment. Delayed care increases risk of organ dysfunction.',
  },
  {
    id: 'R3',
    title: 'Stroke Recognition and Emergency Response',
    source: 'AHA/ASA Stroke Guidance',
    year: '2023',
    tags: ['stroke', 'fast', 'weakness', 'speech', 'face droop', 'neurologic'],
    content:
      'Sudden focal neurologic deficits (facial droop, arm weakness, speech disturbance, vision loss, severe imbalance) should be treated as stroke until proven otherwise and requires immediate emergency transport.',
  },
  {
    id: 'R4',
    title: 'Headache Red Flags',
    source: 'American Headache Society / Emergency Neurology Practice',
    year: '2022',
    tags: ['headache', 'thunderclap', 'meningitis', 'neurologic deficit', 'pregnancy'],
    content:
      'Thunderclap headache, headache with fever/neck stiffness, new neurologic deficit, altered consciousness, or new severe headache in pregnancy/postpartum are emergency warning signs.',
  },
  {
    id: 'R5',
    title: 'Abdominal Pain Risk Stratification',
    source: 'ACEP / Emergency Medicine Reviews',
    year: '2023',
    tags: ['abdominal pain', 'gi bleed', 'peritonitis', 'appendicitis', 'ectopic'],
    content:
      'Abdominal pain with guarding/rebound, persistent vomiting, GI bleeding, syncope, pregnancy-related pain/bleeding, or signs of shock should receive urgent or emergency evaluation.',
  },
  {
    id: 'R6',
    title: 'Anaphylaxis Recognition and Initial Action',
    source: 'AAAAI/ACAAI Practice Parameter',
    year: '2023',
    tags: ['anaphylaxis', 'allergy', 'wheeze', 'hives', 'hypotension', 'epinephrine'],
    content:
      'Rapid onset airway/breathing compromise, hypotension, or multi-system allergic symptoms after exposure is anaphylaxis concern and needs immediate emergency action and epinephrine when available.',
  },
  {
    id: 'R7',
    title: 'Diabetes Acute Complications',
    source: 'ADA Standards of Care',
    year: '2025',
    tags: ['diabetes', 'dka', 'hhs', 'hyperglycemia', 'ketones', 'dehydration'],
    content:
      'Severe hyperglycemia with vomiting, abdominal pain, dehydration, confusion, or rapid breathing suggests possible DKA/HHS and requires urgent emergency evaluation.',
  },
  {
    id: 'R8',
    title: 'Hypertensive Crisis Warning Signs',
    source: 'AHA Hypertension Guidance',
    year: '2024',
    tags: ['hypertension', 'blood pressure', 'crisis', 'chest pain', 'neurologic symptoms'],
    content:
      'Markedly elevated blood pressure with end-organ symptoms (chest pain, neurologic deficits, severe dyspnea, acute kidney symptoms) requires emergency assessment.',
  },
  {
    id: 'R9',
    title: 'Common Viral URI and Self-Care Boundaries',
    source: 'CDC Outpatient Respiratory Guidance',
    year: '2024',
    tags: ['uri', 'cold', 'sore throat', 'cough', 'self care', 'telehealth'],
    content:
      'Most uncomplicated viral upper respiratory infections can be managed with hydration, rest, and symptom control. Escalate if persistent high fever, breathing difficulty, dehydration, chest pain, or progressive symptoms occur.',
  },
  {
    id: 'R10',
    title: 'General Medication Safety and Interactions',
    source: 'FDA Drug Safety Communication Principles',
    year: '2024',
    tags: ['drug interaction', 'polypharmacy', 'adverse effect', 'medication safety'],
    content:
      'Medication interaction risk increases with polypharmacy, renal/hepatic disease, and narrow therapeutic index drugs. Use interaction tools and advise pharmacist/clinician confirmation for high-risk combinations.',
  },
];

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 2);
}

function scoreReference(reference: MedicalReference, queryTokens: string[]): number {
  if (queryTokens.length === 0) return 0;

  const haystack = `${reference.title} ${reference.tags.join(' ')} ${reference.content}`.toLowerCase();

  let score = 0;
  for (const token of queryTokens) {
    if (reference.tags.some((tag) => tag.toLowerCase().includes(token))) score += 4;
    if (reference.title.toLowerCase().includes(token)) score += 3;
    if (haystack.includes(token)) score += 1;
  }

  return score;
}

export function getMedicalContext(userQuery: string, maxRefs = 4): {
  references: MedicalReference[];
  promptBlock: string;
} {
  const queryTokens = tokenize(userQuery);

  const ranked = MEDICAL_REFERENCES.map((reference) => ({
    reference,
    score: scoreReference(reference, queryTokens),
  }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxRefs)
    .map((item) => item.reference);

  const fallback = ranked.length > 0 ? ranked : [MEDICAL_REFERENCES[9], MEDICAL_REFERENCES[8]];

  const referencesBlock = fallback
    .map(
      (reference) =>
        `[${reference.id}] ${reference.title} (${reference.source}, ${reference.year})\n${reference.content}`,
    )
    .join('\n\n');

  const promptBlock = `## Grounding Context (Medical References)\nUse the references below as the primary evidence basis for triage and safety statements.\n\n${referencesBlock}\n\n## Grounding Rules\n- Use these references internally to improve safety and precision.\n- Do NOT output internal reference IDs (for example [R1], [R10]) in user-facing text.\n- Do NOT reveal tool names, tool-call arguments, pseudo-code, or code blocks.\n- If evidence is weak or not covered, explicitly say what is uncertain and recommend clinical follow-up.\n- Do not invent guideline facts not present in these references or tool outputs.`;

  return {
    references: fallback,
    promptBlock,
  };
}
