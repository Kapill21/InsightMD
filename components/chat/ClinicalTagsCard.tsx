'use client';

import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Pill, Tag } from 'lucide-react';
import { useState } from 'react';
import { ClinicalTags, TaggedCondition, MedicationRecommendation } from '@/types/chat';

const SEVERITY_STYLES: Record<TaggedCondition['severity'], { bg: string; text: string; border: string; dot: string }> = {
  mild:     { bg: 'bg-green-500/10',  text: 'text-green-700',  border: 'border-green-500/25', dot: 'bg-green-500' },
  moderate: { bg: 'bg-amber-500/10',  text: 'text-amber-700',  border: 'border-amber-500/25', dot: 'bg-amber-500' },
  severe:   { bg: 'bg-orange-500/10', text: 'text-orange-700', border: 'border-orange-500/25', dot: 'bg-orange-500' },
  critical: { bg: 'bg-red-500/10',    text: 'text-red-700',    border: 'border-red-500/25',   dot: 'bg-red-500' },
};

const CONFIDENCE_LABEL: Record<TaggedCondition['confidence'], string> = {
  high: '✓ High',
  medium: '~ Medium',
  low: '? Low',
};

const MED_CATEGORY_STYLES: Record<MedicationRecommendation['category'], { label: string; color: string }> = {
  'first-line':  { label: '1st line', color: 'text-primary bg-primary/10 border-primary/20' },
  'alternative': { label: 'Alt',      color: 'text-amber-600 bg-amber-500/10 border-amber-500/20' },
  'adjunct':     { label: 'Adjunct',  color: 'text-muted-foreground bg-muted border-border' },
};

function ConditionTag({ condition }: { condition: TaggedCondition }) {
  const [open, setOpen] = useState(false);
  const s = SEVERITY_STYLES[condition.severity];
  const hasRedFlags = condition.redFlags && condition.redFlags.length > 0;

  return (
    <div className={`rounded-lg border ${s.border} ${s.bg} overflow-hidden`}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-2 px-3 py-2 text-left"
      >
        <span className={`w-2 h-2 rounded-full ${s.dot} shrink-0`} />
        <span className={`text-xs font-semibold flex-1 ${s.text}`}>{condition.name}</span>
        {condition.icd10 && (
          <span className="text-[10px] font-mono text-muted-foreground bg-background/60 border border-border rounded px-1.5 py-0.5">
            {condition.icd10}
          </span>
        )}
        <span className={`text-[10px] ${s.text} opacity-70`}>{CONFIDENCE_LABEL[condition.confidence]}</span>
        {hasRedFlags && (open ? <ChevronDown className="w-3 h-3 shrink-0 text-muted-foreground" /> : <ChevronRight className="w-3 h-3 shrink-0 text-muted-foreground" />)}
      </button>
      {open && hasRedFlags && (
        <div className="px-3 pb-2.5 space-y-1">
          {condition.redFlags!.map((flag, i) => (
            <div key={i} className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
              <AlertTriangle className={`w-3 h-3 mt-0.5 shrink-0 ${s.text}`} />
              {flag}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function MedRow({ med }: { med: MedicationRecommendation }) {
  const cat = MED_CATEGORY_STYLES[med.category];
  return (
    <div className="flex items-start gap-2.5 py-2 border-b border-border/40 last:border-0">
      <Pill className="w-3.5 h-3.5 text-primary mt-0.5 shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-semibold text-foreground">{med.name}</span>
          <span className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${cat.color}`}>
            {cat.label}
          </span>
          {med.typicalDose && (
            <span className="text-[10px] text-muted-foreground font-mono">{med.typicalDose}</span>
          )}
        </div>
        <p className="text-[11px] text-muted-foreground mt-0.5">{med.indication}</p>
        {med.notes && (
          <p className="text-[11px] text-amber-600 mt-0.5">⚠ {med.notes}</p>
        )}
      </div>
    </div>
  );
}

export function ClinicalTagsCard({ tags }: { tags: ClinicalTags }) {
  const [medsOpen, setMedsOpen] = useState(true);
  const hasConditions = tags.conditions.length > 0;
  const hasMeds = tags.medications.length > 0;
  const hasRedFlags = tags.redFlags.length > 0;

  if (!hasConditions && !hasMeds && !hasRedFlags && !tags.clinicalScore) return null;

  return (
    <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
      <div className="h-0.5 w-full bg-gradient-to-r from-primary/70 via-primary/40 to-transparent" />

      {/* Global red flags */}
      {hasRedFlags && (
        <div className="px-4 pt-3 pb-2 border-b border-border/60">
          <div className="flex items-center gap-1.5 mb-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-red-500" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-red-600">Red Flags</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {tags.redFlags.map((flag, i) => (
              <span key={i} className="text-[11px] px-2 py-0.5 rounded-full bg-red-500/10 text-red-600 border border-red-500/20">
                {flag}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Clinical score */}
      {tags.clinicalScore && (
        <div className="px-4 py-2.5 border-b border-border/60 flex items-center gap-3">
          <div className="rounded-md bg-primary/10 border border-primary/20 px-2.5 py-1 text-center shrink-0">
            <p className="text-[10px] text-primary font-semibold uppercase tracking-wide">{tags.clinicalScore.name}</p>
            <p className="text-sm font-bold text-primary">{tags.clinicalScore.value}</p>
          </div>
          <p className="text-xs text-muted-foreground leading-snug">{tags.clinicalScore.interpretation}</p>
        </div>
      )}

      {/* Conditions */}
      {hasConditions && (
        <div className="px-4 pt-3 pb-3">
          <div className="flex items-center gap-1.5 mb-2">
            <Tag className="w-3.5 h-3.5 text-muted-foreground" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Identified Conditions
            </span>
          </div>
          <div className="space-y-1.5">
            {tags.conditions.map((c, i) => <ConditionTag key={i} condition={c} />)}
          </div>
        </div>
      )}

      {/* Medications */}
      {hasMeds && (
        <div className="border-t border-border/60">
          <button
            onClick={() => setMedsOpen((o) => !o)}
            className="w-full flex items-center gap-1.5 px-4 py-2.5 hover:bg-muted/30 transition-colors"
          >
            <Pill className="w-3.5 h-3.5 text-muted-foreground" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex-1 text-left">
              Medication Recommendations
            </span>
            <span className="text-[10px] text-muted-foreground mr-1">{tags.medications.length}</span>
            {medsOpen ? (
              <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />
            )}
          </button>
          {medsOpen && (
            <div className="px-4 pb-3">
              {tags.medications.map((m, i) => <MedRow key={i} med={m} />)}
              <p className="text-[10px] text-muted-foreground/60 mt-2 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                Recommendations are evidence-based guidelines. Always verify with a licensed prescriber.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
