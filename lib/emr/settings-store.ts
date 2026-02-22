import 'server-only';

import { decrypt, encrypt, EncryptedPayload } from '@/lib/security/encryption';

export interface EmrSettings {
  fhirBaseUrl: string;
  bearerToken: string | null;
}

interface StoredEmrSettings {
  fhirBaseUrl: string;
  encryptedBearerToken: EncryptedPayload | null;
  updatedAt: string;
}

let storedSettings: StoredEmrSettings | null = null;

export function saveEmrSettings(settings: EmrSettings): { updatedAt: string } {
  const updatedAt = new Date().toISOString();

  storedSettings = {
    fhirBaseUrl: settings.fhirBaseUrl,
    encryptedBearerToken: settings.bearerToken ? encrypt(settings.bearerToken) : null,
    updatedAt,
  };

  return { updatedAt };
}

export function getEmrSettings(): (EmrSettings & { updatedAt: string }) | null {
  if (!storedSettings) return null;

  return {
    fhirBaseUrl: storedSettings.fhirBaseUrl,
    bearerToken: storedSettings.encryptedBearerToken
      ? decrypt(storedSettings.encryptedBearerToken)
      : null,
    updatedAt: storedSettings.updatedAt,
  };
}
