import { TriageLevel } from '@/types/chat';
import { cn } from '@/lib/utils';
import { AlertTriangle, Ambulance, Clock, Home, Video } from 'lucide-react';

const TRIAGE_CONFIG: Record<
  TriageLevel,
  {
    label: string;
    sublabel: string;
    icon: React.ElementType;
    containerClass: string;
    headerClass: string;
    badgeClass: string;
    accentBar: string;
  }
> = {
  'self-care': {
    label: 'Self-Care',
    sublabel: 'Monitor at home',
    icon: Home,
    containerClass: 'border-emerald-200 bg-emerald-50/80 dark:bg-emerald-950/20 dark:border-emerald-800',
    headerClass: 'text-emerald-800 dark:text-emerald-300',
    badgeClass: 'bg-emerald-100 text-emerald-700 border-emerald-200',
    accentBar: 'bg-emerald-500',
  },
  telehealth: {
    label: 'Telehealth',
    sublabel: 'Virtual visit recommended',
    icon: Video,
    containerClass: 'border-sky-200 bg-sky-50/80 dark:bg-sky-950/20 dark:border-sky-800',
    headerClass: 'text-sky-800 dark:text-sky-300',
    badgeClass: 'bg-sky-100 text-sky-700 border-sky-200',
    accentBar: 'bg-sky-500',
  },
  'urgent-care': {
    label: 'Urgent Care',
    sublabel: 'Seek care today',
    icon: AlertTriangle,
    containerClass: 'border-amber-300 bg-amber-50/80 dark:bg-amber-950/20 dark:border-amber-700',
    headerClass: 'text-amber-800 dark:text-amber-300',
    badgeClass: 'bg-amber-100 text-amber-700 border-amber-200',
    accentBar: 'bg-amber-500',
  },
  er: {
    label: 'Emergency',
    sublabel: 'Go to ER / Call 911',
    icon: Ambulance,
    containerClass: 'border-red-300 bg-red-50/80 dark:bg-red-950/20 dark:border-red-700',
    headerClass: 'text-red-800 dark:text-red-300',
    badgeClass: 'bg-red-100 text-red-700 border-red-200',
    accentBar: 'bg-red-500',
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
        'rounded-xl border bg-card shadow-sm overflow-hidden mt-3',
        config.containerClass,
        className,
      )}
    >
      {/* Colored accent bar at top */}
      <div className={cn('h-1 w-full', config.accentBar)} />

      <div className="px-4 pt-3 pb-4 space-y-2">
        {/* Header row */}
        <div className="flex items-center justify-between gap-2">
          <div className={cn('flex items-center gap-2 font-semibold text-sm', config.headerClass)}>
            <Icon size={16} />
            <span>{config.label}</span>
          </div>
          <span className={cn('text-[10px] font-medium px-2 py-0.5 rounded-full border', config.badgeClass)}>
            {config.sublabel}
          </span>
        </div>

        {/* Timeframe */}
        {timeframe && (
          <div className="flex items-center gap-1.5">
            <Clock size={12} className={config.headerClass} />
            <p className={cn('text-xs font-semibold', config.headerClass)}>{timeframe}</p>
          </div>
        )}

        {/* Primary concern */}
        {primaryConcern && (
          <p className="text-xs text-muted-foreground">
            <span className="font-semibold text-foreground">Primary concern: </span>
            {primaryConcern}
          </p>
        )}

        {/* Reasoning */}
        {reasoning && (
          <p className="text-xs text-muted-foreground/80 leading-relaxed border-t border-border/50 pt-2 mt-1">
            {reasoning}
          </p>
        )}
      </div>
    </div>
  );
}
