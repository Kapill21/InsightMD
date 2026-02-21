import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ClinicalSummary } from '@/types/chat';
import { AlertTriangle, FileText, CheckCircle, AlertCircle, TrendingUp } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ClinicalSummaryCardProps {
  summary: ClinicalSummary;
  className?: string;
}

export function ClinicalSummaryCard({ summary, className }: ClinicalSummaryCardProps) {
  return (
    <Card className={cn('border-l-4 border-l-purple-500 mt-3', className)}>
      <CardHeader className="pb-3 pt-3 px-4 border-b border-gray-200 dark:border-gray-700">
        <CardTitle className="text-sm flex items-center gap-2">
          <FileText size={16} className="text-purple-600 dark:text-purple-400 shrink-0" />
          <span>Clinical Summary</span>
          <Badge variant="outline" className="text-xs font-normal ml-auto">
            Professional
          </Badge>
        </CardTitle>
      </CardHeader>

      <CardContent className="px-4 py-4 space-y-4">
        {/* Chief Complaint */}
        <div>
          <p className="text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wide mb-1.5">
            Chief Complaint
          </p>
          <p className="text-sm text-gray-900 dark:text-gray-100 font-medium">
            {summary.chiefComplaint}
          </p>
        </div>

        {/* Assessment */}
        <div>
          <p className="text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wide mb-1.5">
            Assessment
          </p>
          <p className="text-sm text-gray-800 dark:text-gray-200 leading-relaxed">
            {summary.assessment}
          </p>
        </div>

        {/* Differential Diagnoses */}
        <div>
          <p className="text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wide mb-2">
            Differential Diagnoses
          </p>
          <div className="space-y-2">
            {summary.differentials.map((diff, idx) => {
              const bgColor =
                diff.likelihood === 'high'
                  ? 'bg-blue-50 dark:bg-blue-950 border-l-2 border-blue-500'
                  : diff.likelihood === 'moderate'
                    ? 'bg-cyan-50 dark:bg-cyan-950 border-l-2 border-cyan-500'
                    : 'bg-gray-50 dark:bg-gray-900 border-l-2 border-gray-400';

              const badgeVariant =
                diff.likelihood === 'high' ? 'default' : diff.likelihood === 'moderate' ? 'secondary' : 'outline';

              return (
                <div key={idx} className={cn('p-2.5 rounded text-sm', bgColor)}>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <p className="font-medium text-gray-900 dark:text-gray-100">{diff.diagnosis}</p>
                    <Badge variant={badgeVariant} className="text-xs capitalize">
                      {diff.likelihood}
                    </Badge>
                  </div>
                  <p className="text-xs text-gray-700 dark:text-gray-400">{diff.reasoning}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recommended Actions */}
        <div>
          <p className="text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wide mb-2 flex items-center gap-1.5">
            <TrendingUp size={13} className="text-green-600" />
            Recommended Actions
          </p>
          <ul className="space-y-1.5">
            {summary.recommendedActions.map((action, idx) => (
              <li key={idx} className="text-sm text-gray-800 dark:text-gray-200 flex gap-2">
                <span className="text-green-600 dark:text-green-400 font-bold shrink-0">•</span>
                <span>{action}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Red Flags / Warning Signs */}
        {summary.redFlags.length > 0 && (
          <div className="bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-800 rounded-lg p-3">
            <p className="text-xs font-semibold text-red-900 dark:text-red-200 uppercase tracking-wide mb-2 flex items-center gap-1.5">
              <AlertTriangle size={13} />
              Red Flags - Seek Immediate Care If:
            </p>
            <ul className="space-y-1">
              {summary.redFlags.map((flag, idx) => (
                <li key={idx} className="text-sm text-red-800 dark:text-red-300 flex gap-2">
                  <span className="text-red-600 dark:text-red-400 font-bold shrink-0">✕</span>
                  <span>{flag}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Key Takeaways */}
        <div>
          <p className="text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wide mb-2 flex items-center gap-1.5">
            <CheckCircle size={13} className="text-emerald-600" />
            Key Takeaways
          </p>
          <div className="bg-emerald-50 dark:bg-emerald-950 rounded-lg p-3 space-y-1.5">
            {summary.keyTakeaways.map((takeaway, idx) => (
              <p key={idx} className="text-sm text-emerald-900 dark:text-emerald-200 leading-relaxed">
                {idx + 1}. {takeaway}
              </p>
            ))}
          </div>
        </div>

        {/* Next Steps */}
        <div className="bg-blue-50 dark:bg-blue-950 border-l-4 border-l-blue-500 rounded-lg p-3">
          <p className="text-xs font-semibold text-blue-900 dark:text-blue-200 uppercase tracking-wide mb-1.5">
            Next Steps
          </p>
          <p className="text-sm text-blue-800 dark:text-blue-300 leading-relaxed">{summary.nextSteps}</p>
        </div>

        {/* Disclaimer */}
        <div className="flex items-start gap-2 text-xs text-gray-600 dark:text-gray-400 italic border-t pt-3 border-gray-200 dark:border-gray-700">
          <AlertCircle size={13} className="mt-0.5 shrink-0 flex-shrink-0" />
          <span>
            This summary is for informational purposes only and should not replace professional medical advice. Always
            consult with a qualified healthcare provider for diagnosis and treatment.
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
