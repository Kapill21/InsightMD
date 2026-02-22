'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

type ToastState = {
  type: 'success' | 'error';
  title: string;
  message: string;
} | null;

export default function EmrSettingsPage() {
  const [fhirBaseUrl, setFhirBaseUrl] = useState('');
  const [bearerToken, setBearerToken] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);

  const showToast = (nextToast: Exclude<ToastState, null>) => setToast(nextToast);

  const handleSave = async (event?: FormEvent) => {
    event?.preventDefault();
    if (isSaving) return;
    setIsSaving(true);

    try {
      const response = await fetch('/api/emr/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fhirBaseUrl,
          bearerToken,
        }),
      });

      const body = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(body.error ?? 'Failed to save EMR settings.');
      }

      showToast({
        type: 'success',
        title: 'Settings Saved',
        message: 'EMR settings were saved successfully.',
      });
    } catch (error) {
      showToast({
        type: 'error',
        title: 'Save Failed',
        message: error instanceof Error ? error.message : 'Failed to save EMR settings.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleTest = async () => {
    if (isTesting) return;
    setIsTesting(true);

    try {
      const response = await fetch('/api/emr/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fhirBaseUrl,
          bearerToken,
        }),
      });

      const body = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(body.error ?? 'Connection test failed.');
      }

      showToast({
        type: 'success',
        title: 'Connection Successful',
        message: 'FHIR server responded successfully.',
      });
    } catch (error) {
      showToast({
        type: 'error',
        title: 'Connection Failed',
        message: error instanceof Error ? error.message : 'Connection test failed.',
      });
    } finally {
      setIsTesting(false);
    }
  };

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  return (
    <main className="min-h-screen bg-background px-4 py-8">
      {toast && (
        <div className="fixed right-4 top-4 z-50 w-[min(26rem,calc(100vw-2rem))]">
          <Alert variant={toast.type === 'error' ? 'destructive' : 'default'} className="border shadow-md bg-card">
            <AlertTitle>{toast.title}</AlertTitle>
            <AlertDescription>{toast.message}</AlertDescription>
          </Alert>
        </div>
      )}

      <div className="mx-auto w-full max-w-2xl">
        <Card>
          <CardHeader>
            <CardTitle>EMR Settings</CardTitle>
            <CardDescription>
              Configure your FHIR server endpoint and optional bearer token for EMR integration.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="fhirBaseUrl" className="text-sm font-medium text-foreground">
                  FHIR Base URL
                </label>
                <input
                  id="fhirBaseUrl"
                  type="url"
                  required
                  value={fhirBaseUrl}
                  onChange={(event) => setFhirBaseUrl(event.target.value)}
                  placeholder="https://your-fhir-server.example.com/fhir"
                  className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none transition-colors focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="bearerToken" className="text-sm font-medium text-foreground">
                  Bearer Token (optional)
                </label>
                <input
                  id="bearerToken"
                  type="password"
                  value={bearerToken}
                  onChange={(event) => setBearerToken(event.target.value)}
                  placeholder="eyJhbGciOi..."
                  className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none transition-colors focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <Button type="submit" disabled={isSaving || isTesting}>
                  {isSaving ? 'Saving...' : 'Save'}
                </Button>
                <Button type="button" variant="outline" onClick={handleTest} disabled={isSaving || isTesting}>
                  {isTesting ? 'Testing...' : 'Test Connection'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
