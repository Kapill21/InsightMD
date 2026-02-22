'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';

type SettingsResponse = {
  fhirBaseUrl: string;
  autoExport: boolean;
  hasToken: boolean;
};

export function EMRSettingsForm() {
  const [fhirBaseUrl, setFhirBaseUrl] = useState('');
  const [bearerToken, setBearerToken] = useState('');
  const [autoExport, setAutoExport] = useState(false);
  const [hasToken, setHasToken] = useState(false);
  const [clearToken, setClearToken] = useState(false);
  const [status, setStatus] = useState<{ kind: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const loadSettings = async () => {
      try {
        const response = await fetch('/api/emr/settings', { cache: 'no-store' });
        if (!response.ok) {
          const payload = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(payload.error ?? 'Unable to load EMR settings.');
        }

        const data = (await response.json()) as SettingsResponse;
        if (cancelled) return;

        setFhirBaseUrl(data.fhirBaseUrl ?? '');
        setAutoExport(Boolean(data.autoExport));
        setHasToken(Boolean(data.hasToken));
      } catch (error) {
        if (cancelled) return;
        setStatus({
          kind: 'error',
          message: error instanceof Error ? error.message : 'Unable to load EMR settings.',
        });
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    loadSettings();
    return () => {
      cancelled = true;
    };
  }, []);

  const canSave = useMemo(() => {
    return fhirBaseUrl.trim().length > 0 && !isSaving && !isLoading;
  }, [fhirBaseUrl, isSaving, isLoading]);

  const handleSave = async () => {
    if (!canSave) return;
    setStatus(null);
    setIsSaving(true);

    try {
      let bearerTokenPayload: string | undefined;

      if (clearToken) {
        bearerTokenPayload = '';
      } else if (bearerToken.trim().length > 0) {
        bearerTokenPayload = bearerToken.trim();
      }

      const response = await fetch('/api/emr/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fhirBaseUrl: fhirBaseUrl.trim(),
          bearerToken: bearerTokenPayload,
          autoExport,
        }),
      });

      const data = (await response.json()) as
        | SettingsResponse
        | {
            error?: string;
          };

      if (!response.ok) {
        throw new Error((data as { error?: string }).error ?? 'Failed to save EMR settings.');
      }

      const result = data as SettingsResponse;
      setHasToken(result.hasToken);
      setBearerToken('');
      setClearToken(false);
      setStatus({ kind: 'success', message: 'EMR settings saved.' });
    } catch (error) {
      setStatus({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Failed to save EMR settings.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestConnection = async () => {
    if (isTesting || fhirBaseUrl.trim().length === 0) return;
    setStatus(null);
    setIsTesting(true);

    try {
      const response = await fetch('/api/emr/test', { method: 'GET', cache: 'no-store' });
      const data = (await response.json()) as {
        ok: boolean;
        status?: number;
        error?: string;
        fhirVersion?: string;
        softwareName?: string;
      };

      if (!response.ok || !data.ok) {
        throw new Error(data.error ?? 'Connection test failed.');
      }

      const details = [data.softwareName, data.fhirVersion ? `FHIR ${data.fhirVersion}` : null]
        .filter(Boolean)
        .join(' - ');

      setStatus({
        kind: 'success',
        message: details ? `Connection successful (${details}).` : 'Connection successful.',
      });
    } catch (error) {
      setStatus({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Connection test failed.',
      });
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-5">
      {status && (
        <div
          className={`rounded-md border px-3 py-2 text-sm ${
            status.kind === 'success'
              ? 'border-green-300 bg-green-50 text-green-700'
              : 'border-destructive/30 bg-destructive/10 text-destructive'
          }`}
        >
          {status.message}
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="fhir-base-url" className="text-sm font-medium text-foreground">
          FHIR Base URL
        </label>
        <input
          id="fhir-base-url"
          type="url"
          required
          value={fhirBaseUrl}
          onChange={(event) => setFhirBaseUrl(event.target.value)}
          placeholder="https://emr.healthsystem.org/fhir/r4"
          disabled={isLoading || isSaving}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="bearer-token" className="text-sm font-medium text-foreground">
          Bearer Token (optional)
        </label>
        <input
          id="bearer-token"
          type="password"
          value={bearerToken}
          onChange={(event) => setBearerToken(event.target.value)}
          placeholder={hasToken ? 'Leave blank to keep current token' : 'Optional bearer token'}
          disabled={isLoading || isSaving}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
        />
        {hasToken && (
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={clearToken}
              onChange={(event) => setClearToken(event.target.checked)}
              className="h-3.5 w-3.5 rounded border-input"
            />
            Clear saved token on next save
          </label>
        )}
      </div>

      <label className="flex items-center gap-2 text-sm text-foreground">
        <input
          type="checkbox"
          checked={autoExport}
          onChange={(event) => setAutoExport(event.target.checked)}
          disabled={isLoading || isSaving}
          className="h-4 w-4 rounded border-input"
        />
        Auto-export completed SOAP notes
      </label>

      <div className="flex flex-wrap gap-2">
        <Button onClick={handleSave} disabled={!canSave}>
          {isSaving ? 'Saving...' : 'Save'}
        </Button>
        <Button variant="outline" onClick={handleTestConnection} disabled={isTesting || isLoading}>
          {isTesting ? 'Testing...' : 'Test Connection'}
        </Button>
      </div>
    </div>
  );
}
