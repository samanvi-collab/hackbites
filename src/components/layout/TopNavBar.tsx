import {Menu, RotateCcw, X} from 'lucide-react';
import {useState} from 'react';
import type {ModuleDescriptor, TopNavGroup, WorkspaceViewId} from '../../../shared/types.ts';
import {Button} from '../ui/Button.tsx';

interface TopNavBarProps {
  activeView: WorkspaceViewId;
  activeGroup: TopNavGroup;
  modules: readonly ModuleDescriptor[];
  isResetting: boolean;
  onSelectView: (view: WorkspaceViewId) => void;
  onResetScenario: () => void;
}

const TOP_NAV_ITEMS: ReadonlyArray<{
  label: string;
  group: TopNavGroup;
  targetView: WorkspaceViewId;
}> = [
  {label: 'Overview', group: 'overview', targetView: 'overview'},
  {label: 'Operations', group: 'operations', targetView: 'incident-management'},
  {label: 'Partition & State', group: 'reconciliation', targetView: 'network-partition'},
  {label: 'Evaluation', group: 'evaluation', targetView: 'baseline-comparison'},
];

export function TopNavBar({
  activeView,
  activeGroup,
  modules,
  isResetting,
  onSelectView,
  onResetScenario,
}: TopNavBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleMobileSelect = (view: WorkspaceViewId) => {
    onSelectView(view);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-6">
        {/* Zone 1: Single-element Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleMobileSelect('overview')}
          className="text-left text-sm sm:text-base font-bold tracking-tight text-[#0F1E36] hover:text-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 rounded-sm"
        >
          WHO OWNS THIS INCIDENT?
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 text-sm"
        >
          {TOP_NAV_ITEMS.map((item) => {
            const isActive = activeGroup === item.group;
            return (
              <button
                key={item.group}
                type="button"
                onClick={() => onSelectView(item.targetView)}
                className={`h-14 inline-flex items-center border-b-2 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                  isActive
                    ? 'border-[#0F1E36] text-[#0F1E36] font-semibold'
                    : 'border-transparent text-slate-600 font-medium hover:text-[#0F1E36] hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action (+ mobile menu trigger on small screens) */}
        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="navy"
            onClick={onResetScenario}
            disabled={isResetting}
            className="text-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isResetting ? 'Resetting...' : 'Reset Scenario'}</span>
          </Button>

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 bg-white text-[#0F1E36] hover:bg-slate-100 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen ? (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1 max-h-[75vh] overflow-y-auto shadow-md">
          <button
            type="button"
            onClick={() => handleMobileSelect('overview')}
            className={`w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
              activeView === 'overview'
                ? 'bg-[#0F1E36] text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            Simulation Overview
          </button>
          <div className="pt-2 pb-1 px-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Core Modules
          </div>
          {modules.map((mod) => {
            const isActive = activeView === mod.id;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => handleMobileSelect(mod.id)}
                className={`w-full text-left px-3 py-2.5 rounded-xl text-sm transition-colors flex items-center gap-2.5 cursor-pointer ${
                  isActive
                    ? 'bg-[#0F1E36] text-white font-medium'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-[#0F1E36]'
                }`}
              >
                <span
                  className={`font-mono text-xs shrink-0 ${
                    isActive ? 'text-blue-300' : 'text-slate-400'
                  }`}
                >
                  {mod.index}
                </span>
                <span className="truncate">{mod.title}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </header>
  );
}
