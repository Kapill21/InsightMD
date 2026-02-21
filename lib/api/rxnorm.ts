// Note: The RxNorm drug-drug interaction list endpoint was deprecated in Jan 2024.
// This module only provides the name→RxCUI lookup which remains active.
// Drug interaction checking is handled via OpenFDA drug labels instead.

const RXNORM_BASE = 'https://rxnav.nlm.nih.gov/REST';

export async function getDrugRxCUI(drugName: string): Promise<string | null> {
  try {
    const url = `${RXNORM_BASE}/rxcui.json?name=${encodeURIComponent(drugName)}&search=2`;
    const res = await fetch(url, { next: { revalidate: 3600 } });
    if (!res.ok) return null;
    const data = await res.json();
    const rxcuiList = data?.idGroup?.rxnormId;
    if (Array.isArray(rxcuiList) && rxcuiList.length > 0) {
      return rxcuiList[0];
    }
    return null;
  } catch {
    return null;
  }
}
