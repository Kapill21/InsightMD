import Link from 'next/link';
import { EMRSettingsForm } from './settings-form';

export default async function EMRSettingsPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <div className="mb-6 flex items-start justify-between gap-3">
        <div>
        <h1 className="text-2xl font-semibold text-foreground">EMR Integration</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Configure your sandbox FHIR endpoint and optional bearer token for this app instance.
        </p>
        </div>
        <Link
          href="/"
          className="inline-flex items-center rounded-md border border-border bg-background px-3 py-2 text-sm font-medium text-foreground hover:bg-accent/40 transition-colors"
        >
          Back
        </Link>
      </div>
      <EMRSettingsForm />
    </main>
  );
}
