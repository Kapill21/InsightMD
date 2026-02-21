import { TriageLevel } from '@/types/chat';
import { cn } from '@/lib/utils';
import { AlertTriangle, Ambulance, Home, Video } from 'lucide-react';

const TRIAGE_CONFIG: Record<
  TriageLevel,
  {
    label: string;
    icon: React.ElementType;
    containerClass: string;
    headerClass: string;
  }
> = {
  'self-care': {
    label: 'Self-Care',
    icon: Home,
    containerClass: 'border-green-300 bg-green-50 dark:bg-green-950/30 dark:border-green-800',
    headerClass: 'text-green-800 dark:text-green-300',
  },
  telehealth: {
    label: 'Telehealth Recommended',
    icon: Video,
    containerClass: 'border-blue-300 bg-blue-50 dark:bg-blue-950/30 dark:border-blue-800',
    headerClass: 'text-blue-800 dark:text-blue-300',
  },
  'urgent-care': {
    label: 'Urgent Care Today',
    icon: AlertTriangle,
    containerClass: 'border-orange-300 bg-orange-50 dark:bg-orange-950/30 dark:border-orange-800',
    headerClass: 'text-orange-800 dark:text-orange-300',
  },
  er: {
    label: 'Emergency Room / Call 911',
    icon: Ambulance,
    containerClass: 'border-red-400 bg-red-50 dark:bg-red-950/30 dark:border-red-700 animate-pulse',
    headerClass: 'text-red-800 dark:text-red-300',
  },
};

interface TriageBadgeProps {
  level: TriageLevel;
  reasoning?: string;
  timeframe?: string;
  primaryConcern?: string;
  className?: string;
}

export function TriageBadge({
  level,
  reasoning,
  timeframe,
  primaryConcern,
  className,
}: TriageBadgeProps) {
  const config = TRIAGE_CONFIG[level];
  const Icon = config.icon;

  return (
    <div
      className={cn(
        'rounded-xl border-2 p-4 mt-3',
        config.containerClass,
        className,
      )}
    >
      <div className={cn('flex items-center gap-2 font-semibold text-sm', config.headerClass)}>
        <Icon size={18} />
        <span>Recommended Care: {config.label}</span>
      </div>
      {timeframe && (
        <p className={cn('text-sm font-medium mt-1.5', config.headerClass)}>{timeframe}</p>
      )}
      {primaryConcern && (
        <p className="text-xs text-muted-foreground mt-1">
          <span className="font-medium">Primary concern:</span> {primaryConcern}
        </p>
      )}
      {reasoning && (
        <p className="text-xs text-muted-foreground mt-1 opacity-80">{reasoning}</p>
      )}
    </div>
  );
}
