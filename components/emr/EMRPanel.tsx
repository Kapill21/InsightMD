'use client';

import {
  Activity,
  AlertTriangle,
  Beaker,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  FileText,
  Loader2,
  Pill,
  Stethoscope,
  Upload,
  User,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { buildExportPayloadFromEntry } from '@/lib/emr/export-payload';
import {
  Diagnosis,
  DiagnosisType,
  EMREntry,
  LabFlag,
  LabResult,
  MedicationOrder,
  Symptom,
  VitalSigns,
} from '@/types/emr';

interface EMRPanelProps {
  entry: EMREntry;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function diagnosisTypeColor(type: DiagnosisType) {
  if (type === 'primary') return 'bg-primary/10 text-primary border-primary/20';
  if (type === 'differential') return 'bg-amber-500/10 text-amber-600 border-amber-500/20';
  return 'bg-muted text-muted-foreground border-border';
}

function labFlagColor(flag?: LabFlag) {
  if (flag === 'critical') return 'text-red-500 font-semibold';
  if (flag === 'high') return 'text-orange-500 font-medium';
  if (flag === 'low') return 'text-blue-500 font-medium';
  return 'text-foreground';
}

function confidenceVariant(c?: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (c === 'confirmed') return 'default';
  if (c === 'probable') return 'secondary';
  return 'outline';
}

// ── Sub-components ────────────────────────────────────────────────────────────

function Section({
  icon: Icon,
  title,
  accent,
  children,
  defaultOpen = true,
}: {
  icon: React.ElementType;
  title: string;
  accent: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-2 px-4 py-3 text-left hover:bg-muted/40 transition-colors"
      >
        <div className={`w-1.5 h-4 rounded-full ${accent} shrink-0`} />
        <Icon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
        <span className="text-xs font-semibold uppercase tracking-wider text-foreground flex-1">
          {title}
        </span>
        {open ? (
          <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />
        )}
      </button>
      {open && <div className="px-4 pb-4 pt-1 space-y-3">{children}</div>}
    </div>
  );
}

function Row({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div className="flex gap-2 text-xs">
      <span className="text-muted-foreground w-32 shrink-0">{label}</span>
      <span className="text-foreground">{value}</span>
    </div>
  );
}

function VitalsGrid({ vitals }: { vitals: VitalSigns }) {
  const items = [
    { label: 'Blood Pressure', value: vitals.bloodPressure, icon: '🩺' },
    { label: 'Heart Rate', value: vitals.heartRate, icon: '❤️' },
    { label: 'Temperature', value: vitals.temperature, icon: '🌡️' },
    { label: 'O₂ Saturation', value: vitals.oxygenSaturation, icon: '💧' },
    { label: 'Resp. Rate', value: vitals.respiratoryRate, icon: '🫁' },
    { label: 'Pain Scale', value: vitals.painScale, icon: '⚡' },
    { label: 'Weight', value: vitals.weight, icon: '⚖️' },
    { label: 'Height', value: vitals.height, icon: '📏' },
    { label: 'BMI', value: vitals.bmi, icon: '📊' },
    { label: 'Blood Glucose', value: vitals.bloodGlucose, icon: '🩸' },
  ].filter((item) => !!item.value);

  if (items.length === 0) return null;

  return (
    <div className="grid grid-cols-2 gap-2">
      {items.map(({ label, value, icon }) => (
        <div key={label} className="rounded-md bg-muted/40 border border-border px-3 py-2">
          <p className="text-[10px] text-muted-foreground flex items-center gap-1">
            <span>{icon}</span>
            {label}
          </p>
          <p className="text-xs font-semibold text-foreground mt-0.5">{value}</p>
        </div>
      ))}
    </div>
  );
}

function SymptomList({ symptoms }: { symptoms: Symptom[] }) {
  if (!symptoms.length) return null;
  return (
    <div className="space-y-2">
      {symptoms.map((s, i) => (
        <div key={i} className="rounded-md bg-muted/30 border border-border px-3 py-2 space-y-1">
          <p className="text-xs font-medium text-foreground">{s.name}</p>
          <div className="flex flex-wrap gap-x-3 gap-y-0.5">
            {s.duration && (
              <span className="text-[11px] text-muted-foreground">Duration: {s.duration}</span>
            )}
            {s.onset && (
              <span className="text-[11px] text-muted-foreground">Onset: {s.onset}</span>
            )}
            {s.severity && (
              <span className="text-[11px] text-muted-foreground">Severity: {s.severity}</span>
            )}
            {s.location && (
              <span className="text-[11px] text-muted-foreground">Location: {s.location}</span>
            )}
            {s.quality && (
              <span className="text-[11px] text-muted-foreground">Quality: {s.quality}</span>
            )}
            {s.modifyingFactors && (
              <span className="text-[11px] text-muted-foreground">
                Modifying: {s.modifyingFactors}
              </span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function DiagnosisList({ diagnoses }: { diagnoses: Diagnosis[] }) {
  if (!diagnoses.length) return null;
  return (
    <div className="space-y-2">
      {diagnoses.map((d, i) => (
        <div key={i} className="rounded-md border border-border px-3 py-2 space-y-1">
          <div className="flex items-start gap-2 flex-wrap">
            <span className="text-xs font-medium text-foreground flex-1">{d.name}</span>
            <span
              className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${diagnosisTypeColor(d.type)}`}
            >
              {d.type}
            </span>
            {d.confidence && (
              <Badge variant={confidenceVariant(d.confidence)} className="text-[10px] h-5 px-1.5">
                {d.confidence}
              </Badge>
            )}
          </div>
          {d.icd10Code && (
            <p className="text-[10px] text-muted-foreground font-mono">ICD-10: {d.icd10Code}</p>
          )}
        </div>
      ))}
    </div>
  );
}

function LabTable({ results }: { results: LabResult[] }) {
  if (!results.length) return null;
  return (
    <div className="rounded-md border border-border overflow-hidden">
      <table className="w-full text-xs">
        <thead className="bg-muted/50">
          <tr>
            <th className="text-left px-3 py-1.5 font-medium text-muted-foreground">Test</th>
            <th className="text-left px-3 py-1.5 font-medium text-muted-foreground">Value</th>
            <th className="text-left px-3 py-1.5 font-medium text-muted-foreground">Flag</th>
          </tr>
        </thead>
        <tbody>
          {results.map((r, i) => (
            <tr key={i} className="border-t border-border/50">
              <td className="px-3 py-1.5 text-foreground">{r.test}</td>
              <td className={`px-3 py-1.5 ${labFlagColor(r.flag)}`}>
                {r.value}
                {r.unit ? ` ${r.unit}` : ''}
              </td>
              <td className={`px-3 py-1.5 ${labFlagColor(r.flag)}`}>
                {r.flag && r.flag !== 'normal' ? (
                  <span className="flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" />
                    {r.flag.toUpperCase()}
                  </span>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MedicationList({ medications }: { medications: MedicationOrder[] }) {
  if (!medications.length) return null;
  return (
    <div className="space-y-1.5">
      {medications.map((m, i) => (
        <div key={i} className="flex items-start gap-2 text-xs">
          <Pill className="w-3.5 h-3.5 text-primary mt-0.5 shrink-0" />
          <div>
            <span className="font-medium text-foreground">{m.name}</span>
            {(m.dose || m.route) && (
              <span className="text-muted-foreground">
                {' '}
                {[m.dose, m.route].filter(Boolean).join(' ')}
              </span>
            )}
            {m.frequency && (
              <span className="text-muted-foreground"> — {m.frequency}</span>
            )}
            {m.duration && (
              <span className="text-muted-foreground"> × {m.duration}</span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function StringList({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <ul className="space-y-1">
      {items.map((item, i) => (
        <li key={i} className="flex items-start gap-2 text-xs text-foreground">
          <span className="text-muted-foreground mt-0.5">•</span>
          {item}
        </li>
      ))}
    </ul>
  );
}

// ── Main Panel ────────────────────────────────────────────────────────────────

export function EMRPanel({ entry }: EMRPanelProps) {
  const { patientInfo, subjective, objective, assessment, plan, metadata } = entry;
  const [isExporting, setIsExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  const handleExport = async () => {
    if (isExporting) return;
    setIsExporting(true);
    setExportStatus(null);

    try {
      const response = await fetch('/api/emr/export', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(buildExportPayloadFromEntry(entry)),
      });

      const data = (await response.json()) as {
        ok: boolean;
        error?: string;
        fhirStatus?: number;
      };

      if (!response.ok || !data.ok) {
        throw new Error(data.error ?? 'EMR export failed.');
      }

      setExportStatus({
        kind: 'success',
        message: `Exported to EMR (status ${data.fhirStatus ?? 200}).`,
      });
    } catch (error) {
      setExportStatus({
        kind: 'error',
        message: error instanceof Error ? error.message : 'EMR export failed.',
      });
    } finally {
      setIsExporting(false);
    }
  };

  const confidenceDot =
    metadata.confidence === 'high'
      ? 'bg-green-500'
      : metadata.confidence === 'medium'
        ? 'bg-amber-500'
        : 'bg-red-500';

  return (
    <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
      {/* Header */}
      <div className="h-1 w-full bg-gradient-to-r from-primary/60 via-primary/40 to-primary/20" />
      <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-primary" />
          <span className="text-sm font-semibold text-foreground">Structured EMR Entry</span>
          {metadata.visitType && (
            <span className="text-xs text-muted-foreground border border-border rounded px-1.5 py-0.5 bg-muted">
              {metadata.visitType}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            disabled={isExporting}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1 text-[11px] font-medium text-foreground hover:bg-muted/60 transition-colors disabled:opacity-50"
            title="Export this SOAP note to configured EMR"
          >
            {isExporting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
            {isExporting ? 'Exporting...' : 'Export to EMR'}
          </button>
          <span className="text-xs text-muted-foreground capitalize">{metadata.sourceType}</span>
          <span
            title={`Extraction confidence: ${metadata.confidence}`}
            className={`w-2 h-2 rounded-full ${confidenceDot}`}
          />
        </div>
      </div>

      {exportStatus && (
        <div
          className={`mx-4 mt-3 rounded-md border px-3 py-2 text-xs ${
            exportStatus.kind === 'success'
              ? 'border-green-300 bg-green-50 text-green-700'
              : 'border-destructive/30 bg-destructive/10 text-destructive'
          }`}
        >
          {exportStatus.message}
        </div>
      )}

      <div className="p-4 space-y-3">
        {/* Patient Info */}
        {patientInfo &&
          Object.values(patientInfo).some(Boolean) && (
            <div className="rounded-lg border border-border bg-muted/20 px-4 py-3">
              <div className="flex items-center gap-2 mb-2">
                <User className="w-3.5 h-3.5 text-muted-foreground" />
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Patient
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                <Row label="Name" value={patientInfo.name} />
                <Row label="Age" value={patientInfo.age} />
                <Row label="Gender" value={patientInfo.gender} />
                <Row label="DOB" value={patientInfo.dob} />
                <Row label="MRN" value={patientInfo.mrn} />
                {metadata.visitDate && <Row label="Visit Date" value={metadata.visitDate} />}
                {metadata.clinicianName && (
                  <Row label="Clinician" value={metadata.clinicianName} />
                )}
              </div>
            </div>
          )}

        {/* S — Subjective */}
        {subjective && (
          <Section
            icon={Activity}
            title="Subjective"
            accent="bg-blue-500"
            defaultOpen
          >
            {subjective.chiefComplaint && (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                  Chief Complaint
                </p>
                <p className="text-xs text-foreground">{subjective.chiefComplaint}</p>
              </div>
            )}
            {subjective.historyOfPresentIllness && (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                  History of Present Illness
                </p>
                <p className="text-xs text-foreground leading-relaxed">
                  {subjective.historyOfPresentIllness}
                </p>
              </div>
            )}
            {subjective.symptoms.length > 0 && (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                  Symptoms
                </p>
                <SymptomList symptoms={subjective.symptoms} />
              </div>
            )}
            {subjective.pastMedicalHistory && subjective.pastMedicalHistory.length > 0 && (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                  Past Medical History
                </p>
                <StringList items={subjective.pastMedicalHistory} />
              </div>
            )}
            {subjective.currentMedications && subjective.currentMedications.length > 0 && (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                  Current Medications
                </p>
                <StringList items={subjective.currentMedications} />
              </div>
            )}
            {subjective.allergies && subjective.allergies.length > 0 && (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                  Allergies
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {subjective.allergies.map((a, i) => (
                    <span
                      key={i}
                      className="text-[11px] px-2 py-0.5 rounded-full bg-red-500/10 text-red-600 border border-red-500/20"
                    >
                      {a}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {subjective.socialHistory && (
              <Row label="Social History" value={subjective.socialHistory} />
            )}
            {subjective.familyHistory && (
              <Row label="Family History" value={subjective.familyHistory} />
            )}
            {subjective.reviewOfSystems && (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                  Review of Systems
                </p>
                <p className="text-xs text-foreground">{subjective.reviewOfSystems}</p>
              </div>
            )}
          </Section>
        )}

        {/* O — Objective */}
        {objective && (
          <Section
            icon={Stethoscope}
            title="Objective"
            accent="bg-green-500"
            defaultOpen
          >
            {objective.vitalSigns && <VitalsGrid vitals={objective.vitalSigns} />}
            {objective.physicalExam && (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                  Physical Exam
                </p>
                <p className="text-xs text-foreground leading-relaxed">{objective.physicalExam}</p>
              </div>
            )}
            {objective.labResults && objective.labResults.length > 0 && (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                  Lab Results
                </p>
                <LabTable results={objective.labResults} />
              </div>
            )}
            {objective.imagingResults && objective.imagingResults.length > 0 && (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                  Imaging
                </p>
                <StringList items={objective.imagingResults} />
              </div>
            )}
          </Section>
        )}

        {/* A — Assessment */}
        {assessment && (
          <Section
            icon={ClipboardList}
            title="Assessment"
            accent="bg-purple-500"
            defaultOpen
          >
            {assessment.diagnoses.length > 0 && (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                  Diagnoses
                </p>
                <DiagnosisList diagnoses={assessment.diagnoses} />
              </div>
            )}
            {assessment.clinicalImpression && (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                  Clinical Impression
                </p>
                <p className="text-xs text-foreground leading-relaxed">
                  {assessment.clinicalImpression}
                </p>
              </div>
            )}
          </Section>
        )}

        {/* P — Plan */}
        {plan && (
          <Section
            icon={Beaker}
            title="Plan"
            accent="bg-orange-500"
            defaultOpen
          >
            {plan.medications && plan.medications.length > 0 && (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                  Medications
                </p>
                <MedicationList medications={plan.medications} />
              </div>
            )}
            {plan.treatments && plan.treatments.length > 0 && (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                  Treatments
                </p>
                <StringList items={plan.treatments} />
              </div>
            )}
            {plan.orders && plan.orders.length > 0 && (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                  Orders
                </p>
                <StringList items={plan.orders} />
              </div>
            )}
            {plan.referrals && plan.referrals.length > 0 && (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                  Referrals
                </p>
                <StringList items={plan.referrals} />
              </div>
            )}
            {plan.followUp && <Row label="Follow-up" value={plan.followUp} />}
            {plan.patientInstructions && (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                  Patient Instructions
                </p>
                <p className="text-xs text-foreground leading-relaxed">{plan.patientInstructions}</p>
              </div>
            )}
          </Section>
        )}
      </div>
    </div>
  );
}
