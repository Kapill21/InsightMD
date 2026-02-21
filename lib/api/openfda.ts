const OPENFDA_BASE = 'https://api.fda.gov/drug/label.json';

export interface OpenFDAInteractionResult {
  drug: string;
  interactsWith: string[];
  labelExcerpt: string;
}

async function queryLabel(query: string): Promise<{ drug_interactions?: string[] } | null> {
  try {
    const url = `${OPENFDA_BASE}?search=${query}&limit=1`;
    const res = await fetch(url, { next: { revalidate: 3600 } });
    if (!res.ok) return null;
    const data = await res.json();
    return data.results?.[0] ?? null;
  } catch {
    return null;
  }
}

export async function queryDrugInteractionLabel(
  drugA: string,
  drugB: string,
): Promise<OpenFDAInteractionResult | null> {
  // Try brand name first, then generic name
  const searches = [
    `openfda.brand_name:"${drugA}"+AND+drug_interactions:"${drugB}"`,
    `openfda.generic_name:"${drugA}"+AND+drug_interactions:"${drugB}"`,
  ];

  for (const query of searches) {
    const label = await queryLabel(encodeURIComponent(query));
    if (label) {
      return {
        drug: drugA,
        interactsWith: [drugB],
        labelExcerpt: label.drug_interactions?.[0]?.slice(0, 600) ?? '',
      };
    }
  }

  return null;
}

export async function checkAllPairInteractions(
  drugs: string[],
): Promise<OpenFDAInteractionResult[]> {
  const pairs: Array<[string, string]> = [];
  for (let i = 0; i < drugs.length; i++) {
    for (let j = i + 1; j < drugs.length; j++) {
      pairs.push([drugs[i], drugs[j]]);
    }
  }

  const results = await Promise.all(pairs.map(([a, b]) => queryDrugInteractionLabel(a, b)));
  return results.filter((r): r is OpenFDAInteractionResult => r !== null);
}

export async function getDrugLabel(drugName: string) {
  const searches = [
    `openfda.brand_name:"${drugName}"`,
    `openfda.generic_name:"${drugName}"`,
  ];

  for (const search of searches) {
    const label = await queryLabel(encodeURIComponent(search));
    if (label) return label;
  }
  return null;
}
