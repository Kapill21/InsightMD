import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ICDMappingResult } from '@/types/chat';
import { AlertCircle, Pill, CheckCircle, Code } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ICDCodeCardProps {
  result: ICDMappingResult;
  className?: string;
}

export function ICDCodeCard({ result, className }: ICDCodeCardProps) {
  return (
    <Card
      className={cn(
        'border-l-4 mt-3',
        result.found ? 'border-l-blue-500' : 'border-l-gray-500',
        className,
      )}
    >
      <CardHeader className="pb-2 pt-3 px-4">
        <CardTitle className="text-sm flex items-center gap-2 flex-wrap">
          <Code size={15} className="shrink-0" />
          <span>ICD-10 Code Mapping</span>
          <Badge variant="outline" className="text-xs font-normal">
            Clinical Documentation
          </Badge>
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Diagnosis: <span className="font-medium">{result.diagnosis}</span>
        </p>
      </CardHeader>
      <CardContent className="px-4 pb-3">
        {!result.found ? (
          <div className="flex items-start gap-2 text-gray-700 dark:text-gray-400 text-sm">
            <AlertCircle size={15} className="mt-0.5 shrink-0" />
            <span>{result.message || 'No matching ICD codes found.'}</span>
          </div>
        ) : (
          <div className="space-y-4">
            {result.matchedCodes.map((code, i) => (
              <div
                key={code.icdCode}
                className={cn('border-b pb-4 last:border-0 last:pb-0', i > 0 && 'pt-2')}
              >
                {/* ICD Code Header */}
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <Code size={14} className="text-blue-500 shrink-0" />
                      <span className="text-sm font-bold text-blue-700 dark:text-blue-400">
                        {code.icdCode}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-gray-900 dark:text-gray-100">
                      {code.icdName}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">{code.descriptor}</p>
                  </div>
                  <Badge variant="secondary" className="text-xs shrink-0">
                    {code.category}
                  </Badge>
                </div>

                {/* Suggested Medications */}
                {code.suggestedMedications && code.suggestedMedications.length > 0 && (
                  <div className="mt-3 space-y-2">
                    <p className="text-xs font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                      <Pill size={13} className="text-green-600" />
                      Suggested First-Line Medications:
                    </p>
                    <div className="bg-slate-50 dark:bg-slate-900 rounded p-2.5 space-y-1.5">
                      {code.suggestedMedications.map((med, medIdx) => (
                        <div key={medIdx} className="text-xs">
                          <div className="flex items-start gap-2">
                            <span className="font-semibold text-green-700 dark:text-green-400 min-w-fit">
                              {med.genericName}
                            </span>
                          </div>
                          {med.brandNames && med.brandNames.length > 0 && (
                            <p className="text-gray-600 dark:text-gray-400 ml-0.5">
                              Brand: {med.brandNames.join(', ')}
                            </p>
                          )}
                          <p className="text-gray-600 dark:text-gray-400 ml-0.5">
                            Category: {med.category}
                          </p>
                          <p className="text-gray-700 dark:text-gray-300 ml-0.5 font-medium">
                            Dose: {med.typicalDose}
                          </p>
                          {med.notes && (
                            <p className="text-gray-500 dark:text-gray-500 ml-0.5 italic">
                              {med.notes}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Clinical Notes */}
                {code.notes && (
                  <div className="mt-3 text-xs border-t pt-2 border-gray-200 dark:border-gray-700">
                    <p className="text-muted-foreground">{code.notes}</p>
                  </div>
                )}
              </div>
            ))}

            {result.found && (
              <div className="flex items-start gap-2 text-blue-700 dark:text-blue-400 text-xs italic mt-2 pt-2 border-t border-gray-200 dark:border-gray-700">
                <CheckCircle size={13} className="mt-0.5 shrink-0 flex-shrink-0" />
                <span>
                  This is evidence-based clinical information intended to support professional
                  medical decision-making. Always verify with a licensed healthcare provider.
                </span>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
