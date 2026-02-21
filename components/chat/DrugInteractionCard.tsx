import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { DrugInteractionResult } from '@/types/chat';
import { AlertCircle, CheckCircle, Pill } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DrugInteractionCardProps {
  result: DrugInteractionResult;
  className?: string;
}

export function DrugInteractionCard({ result, className }: DrugInteractionCardProps) {
  return (
    <Card
      className={cn(
        'border-l-4 mt-3',
        result.noInteractionsFound ? 'border-l-green-500' : 'border-l-orange-500',
        className,
      )}
    >
      <CardHeader className="pb-2 pt-3 px-4">
        <CardTitle className="text-sm flex items-center gap-2 flex-wrap">
          <Pill size={15} className="shrink-0" />
          <span>Drug Interaction Check</span>
          <Badge variant="outline" className="text-xs font-normal">
            FDA Data
          </Badge>
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Checked:{' '}
          {result.drugs.map((d, i) => (
            <span key={d}>
              <span className="font-medium">{d}</span>
              {i < result.drugs.length - 1 && ' + '}
            </span>
          ))}
        </p>
      </CardHeader>
      <CardContent className="px-4 pb-3">
        {result.noInteractionsFound ? (
          <div className="flex items-start gap-2 text-green-700 dark:text-green-400 text-sm">
            <CheckCircle size={15} className="mt-0.5 shrink-0" />
            <span>
              No known interactions found in FDA label data. This does not guarantee safety — always
              verify with your pharmacist.
            </span>
          </div>
        ) : (
          <div className="space-y-3">
            {result.interactions.map((interaction, i) => (
              <div key={i} className="text-sm border-b pb-2 last:border-0 last:pb-0">
                <div className="flex items-center gap-1.5 font-medium text-orange-800 dark:text-orange-400 mb-1">
                  <AlertCircle size={13} className="shrink-0" />
                  <span>
                    {interaction.drug1} + {interaction.drug2}
                  </span>
                </div>
                {interaction.description && (
                  <p className="text-xs text-muted-foreground line-clamp-4">
                    {interaction.description}
                  </p>
                )}
              </div>
            ))}
            <p className="text-xs text-muted-foreground italic">
              Source: FDA drug label data. Consult your pharmacist or doctor before making
              medication changes.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
