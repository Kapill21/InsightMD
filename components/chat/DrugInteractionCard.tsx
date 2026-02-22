import { Badge } from '@/components/ui/badge';
import { DrugInteractionResult } from '@/types/chat';
import { AlertCircle, CheckCircle2, FlaskConical } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DrugInteractionCardProps {
  result: DrugInteractionResult;
  className?: string;
}

export function DrugInteractionCard({ result, className }: DrugInteractionCardProps) {
  const safe = result.noInteractionsFound;
  return (
    <div
      className={cn(
        'rounded-xl border bg-card shadow-sm overflow-hidden mt-3',
        safe ? 'border-emerald-200' : 'border-amber-300',
        className,
      )}
    >
      {/* Accent bar */}
      <div className={cn('h-1 w-full', safe ? 'bg-emerald-500' : 'bg-amber-500')} />

      {/* Header */}
      <div className="px-4 pt-3 pb-2 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <FlaskConical size={15} className={safe ? 'text-emerald-600' : 'text-amber-600'} />
          <span className="text-sm font-semibold">Drug Interaction Analysis</span>
        </div>
        <Badge
          variant="outline"
          className="text-[10px] border-border text-muted-foreground bg-muted px-1.5 py-0 shrink-0"
        >
          FDA Data
        </Badge>
      </div>

      {/* Drugs checked */}
      <div className="px-4 pb-2">
        <p className="text-xs text-muted-foreground">
          Checked:{' '}
          {result.drugs.map((d, i) => (
            <span key={d}>
              <span className="font-semibold text-foreground">{d}</span>
              {i < result.drugs.length - 1 && <span className="mx-1 text-muted-foreground">+</span>}
            </span>
          ))}
        </p>
      </div>

      {/* Body */}
      <div className="px-4 pb-4">
        {safe ? (
          <div className="flex items-start gap-2.5 rounded-lg bg-emerald-50 border border-emerald-200 p-3">
            <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-600" />
            <p className="text-xs text-emerald-800 leading-relaxed">
              No known interactions found in FDA label data. Always verify with a pharmacist before
              clinical use.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {result.interactions.map((interaction, i) => (
              <div
                key={i}
                className="rounded-lg bg-amber-50 border border-amber-200 p-3"
              >
                <div className="flex items-center gap-1.5 font-semibold text-xs text-amber-800 mb-1.5">
                  <AlertCircle size={12} className="shrink-0" />
                  {interaction.drug1} ↔ {interaction.drug2}
                </div>
                {interaction.description && (
                  <p className="text-xs text-amber-900/80 leading-relaxed line-clamp-4">
                    {interaction.description}
                  </p>
                )}
              </div>
            ))}
            <p className="text-[10px] text-muted-foreground italic pt-1">
              Source: FDA drug label data. Consult clinical pharmacology resources for full details.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
