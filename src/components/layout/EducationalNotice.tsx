import {Info} from 'lucide-react';

export function EducationalNotice() {
  return (
    <div
      role="note"
      aria-label="Educational simulation notice"
      className="bg-slate-100/90 border border-slate-200/90 rounded-xl px-4 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-600"
    >
      <div className="flex items-start sm:items-center gap-2">
        <Info className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
        <span>
          Educational software simulation for studying incident ownership under intermittent
          connectivity. Not a live emergency dispatch system.
        </span>
      </div>
      <span className="font-mono text-[11px] text-slate-500 whitespace-nowrap shrink-0">
        Educational Simulation
      </span>
    </div>
  );
}
