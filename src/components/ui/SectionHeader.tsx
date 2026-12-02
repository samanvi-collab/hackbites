import type {ReactNode} from 'react';

interface SectionHeaderProps {
  index?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}

export function SectionHeader({index, title, description, action}: SectionHeaderProps) {
  return (
    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between pb-3.5 border-b border-slate-200/80">
      <div className="space-y-1 max-w-3xl">
        <h2 className="text-base sm:text-lg font-semibold tracking-tight text-[#0F1E36]">
          {index ? <span className="font-mono text-blue-600 mr-2">{index}.</span> : null}
          {title}
        </h2>
        {description ? (
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{description}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
