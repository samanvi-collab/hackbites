import type {ModuleDescriptor, WorkspaceViewId} from '../../../shared/types.ts';

interface ModuleNavStripProps {
  activeView: WorkspaceViewId;
  modules: readonly ModuleDescriptor[];
  onSelectView: (view: WorkspaceViewId) => void;
}

export function ModuleNavStrip({
  activeView,
  modules,
  onSelectView,
}: ModuleNavStripProps) {
  return (
    <nav
      aria-label="Simulation workspace modules"
      className="bg-white border border-slate-200/90 rounded-2xl p-1.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
    >
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:flex lg:items-center gap-1">
        <button
          type="button"
          onClick={() => onSelectView('overview')}
          className={`px-3 py-2 rounded-xl text-xs font-medium transition-colors duration-150 whitespace-nowrap flex items-center justify-center lg:justify-start gap-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
            activeView === 'overview'
              ? 'bg-[#0F1E36] text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-[#0F1E36]'
          }`}
        >
          <span>Overview</span>
        </button>

        {modules.map((mod) => {
          const isActive = activeView === mod.id;
          return (
            <button
              key={mod.id}
              type="button"
              onClick={() => onSelectView(mod.id)}
              title={mod.title}
              className={`px-3 py-2 rounded-xl text-xs font-medium transition-colors duration-150 whitespace-nowrap flex items-center justify-center lg:justify-start gap-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 lg:flex-1 lg:min-w-0 ${
                isActive
                  ? 'bg-[#0F1E36] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-[#0F1E36]'
              }`}
            >
              <span
                className={`font-mono text-[11px] tabular-nums shrink-0 ${
                  isActive ? 'text-blue-300' : 'text-slate-400'
                }`}
              >
                {mod.index}
              </span>
              <span className="truncate">{mod.shortTitle}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
