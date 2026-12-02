import type {ReactNode} from 'react';

interface PanelProps {
  children: ReactNode;
  className?: string;
  padding?: 'none' | 'compact' | 'normal';
}

export function Panel({children, className = '', padding = 'normal'}: PanelProps) {
  const paddingClass =
    padding === 'none' ? '' : padding === 'compact' ? 'p-4 sm:p-5' : 'p-5 sm:p-6';

  return (
    <section
      className={`bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.04),0_6px_16px_rgba(15,23,42,0.02)] ${paddingClass} ${className}`.trim()}
    >
      {children}
    </section>
  );
}
