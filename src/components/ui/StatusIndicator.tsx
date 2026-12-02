import {AlertTriangle, CheckCircle2, CircleSlash, Clock, ShieldAlert} from 'lucide-react';

export type StatusTone = 'nominal' | 'warning' | 'critical' | 'neutral' | 'info';

interface StatusIndicatorProps {
  tone: StatusTone;
  label: string;
  className?: string;
}

const TONE_CONFIG: Record<
  StatusTone,
  {textClass: string; iconBgClass: string; Icon: typeof CheckCircle2}
> = {
  nominal: {
    textClass: 'text-emerald-700',
    iconBgClass: 'bg-emerald-50 text-emerald-600',
    Icon: CheckCircle2,
  },
  warning: {
    textClass: 'text-amber-700',
    iconBgClass: 'bg-amber-50 text-amber-600',
    Icon: AlertTriangle,
  },
  critical: {
    textClass: 'text-rose-700',
    iconBgClass: 'bg-rose-50 text-rose-600',
    Icon: ShieldAlert,
  },
  info: {
    textClass: 'text-blue-700',
    iconBgClass: 'bg-blue-50 text-blue-600',
    Icon: Clock,
  },
  neutral: {
    textClass: 'text-slate-600',
    iconBgClass: 'bg-slate-100 text-slate-500',
    Icon: CircleSlash,
  },
};

export function StatusIndicator({tone, label, className = ''}: StatusIndicatorProps) {
  const {textClass, iconBgClass, Icon} = TONE_CONFIG[tone];

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${textClass} ${className}`.trim()}
    >
      <span
        className={`inline-flex items-center justify-center w-5 h-5 rounded-md shrink-0 ${iconBgClass}`}
        aria-hidden="true"
      >
        <Icon className="w-3.5 h-3.5" />
      </span>
      <span>{label}</span>
    </span>
  );
}
