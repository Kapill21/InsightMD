import { decrypt, encrypt } from '@/lib/security/encryption';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

const SETTINGS_ID = 1;

export type EMRAppSettings = {
  fhirBaseUrl: string;
  autoExport: boolean;
  hasToken: boolean;
  bearerToken?: string;
};

type StoredSettingsRow = {
  id: number;
  fhir_base_url: string;
  bearer_token_encrypted: string | null;
  auto_export: boolean;
};

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function readEnvDefaults(): EMRAppSettings {
  const envFhirBaseUrl = process.env.EMR_FHIR_BASE_URL?.trim() ?? '';
  const envToken = process.env.EMR_BEARER_TOKEN?.trim();
  const envAutoExport = process.env.EMR_AUTO_EXPORT?.toLowerCase() === 'true';

  return {
    fhirBaseUrl: envFhirBaseUrl,
    autoExport: envAutoExport,
    hasToken: Boolean(envToken),
    bearerToken: envToken || undefined,
  };
}

function rowToSettings(row: StoredSettingsRow | null): EMRAppSettings {
  if (!row) {
    return readEnvDefaults();
  }

  let decrypted: string | undefined;
  if (row.bearer_token_encrypted) {
    decrypted = decrypt(row.bearer_token_encrypted);
  }

  return {
    fhirBaseUrl: row.fhir_base_url,
    autoExport: row.auto_export,
    hasToken: Boolean(decrypted),
    bearerToken: decrypted,
  };
}

export async function getEMRAppSettings(): Promise<EMRAppSettings> {
  try {
    const supabase = createSupabaseAdminClient();
    const { data, error } = await (supabase as any)
      .from('emr_app_settings')
      .select('id, fhir_base_url, bearer_token_encrypted, auto_export')
      .eq('id', SETTINGS_ID)
      .maybeSingle();

    if (error) {
      return readEnvDefaults();
    }

    return rowToSettings((data as StoredSettingsRow | null) ?? null);
  } catch {
    return readEnvDefaults();
  }
}

export async function saveEMRAppSettings(input: {
  fhirBaseUrl: string;
  bearerToken?: string;
  autoExport: boolean;
}) {
  const supabase = createSupabaseAdminClient();

  const { data: existing, error: existingError } = await (supabase as any)
    .from('emr_app_settings')
    .select('id, bearer_token_encrypted')
    .eq('id', SETTINGS_ID)
    .maybeSingle();

  if (existingError) {
    if ((existingError as { code?: string }).code === '42P01') {
      throw new Error(
        'Missing table public.emr_app_settings. Apply supabase/migrations/002_emr_app_settings.sql first.',
      );
    }
    throw new Error(existingError.message);
  }

  let bearerTokenEncrypted: string | null =
    (existing as { bearer_token_encrypted?: string | null } | null)?.bearer_token_encrypted ?? null;

  if (input.bearerToken !== undefined) {
    const trimmed = input.bearerToken.trim();
    bearerTokenEncrypted = trimmed.length > 0 ? encrypt(trimmed) : null;
  }

  const { data: saved, error: saveError } = await (supabase as any)
    .from('emr_app_settings')
    .upsert(
      {
        id: SETTINGS_ID,
        fhir_base_url: normalizeBaseUrl(input.fhirBaseUrl),
        bearer_token_encrypted: bearerTokenEncrypted,
        auto_export: input.autoExport,
      },
      { onConflict: 'id' },
    )
    .select('id, fhir_base_url, bearer_token_encrypted, auto_export')
    .single();

  if (saveError) {
    throw new Error(saveError.message);
  }

  return rowToSettings(saved as StoredSettingsRow);
}
