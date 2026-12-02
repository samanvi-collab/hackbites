import {AlertTriangle, ArrowLeft} from 'lucide-react';
import {useCallback, useEffect, useMemo, useState} from 'react';
import type {
  CoreModuleId,
  ModuleDescriptor,
  SimulationBootstrapResponse,
  TopNavGroup,
  WorkspaceViewId,
} from '../shared/types.ts';
import {fetchSimulationBootstrap, resetSimulationScenario} from './api/simulationClient.ts';
import {EducationalNotice} from './components/layout/EducationalNotice.tsx';
import {ModuleNavStrip} from './components/layout/ModuleNavStrip.tsx';
import {TopNavBar} from './components/layout/TopNavBar.tsx';
import {Button} from './components/ui/Button.tsx';
import {Panel} from './components/ui/Panel.tsx';
import {BaselineComparisonSection} from './modules/BaselineComparisonSection.tsx';
import {CoordinatorSimulationSection} from './modules/CoordinatorSimulationSection.tsx';
import {EvaluationMetricsSection} from './modules/EvaluationMetricsSection.tsx';
import {EventHistorySection} from './modules/EventHistorySection.tsx';
import {IncidentManagementSection} from './modules/IncidentManagementSection.tsx';
import {NetworkPartitionSection} from './modules/NetworkPartitionSection.tsx';
import {OverviewWorkspace} from './modules/OverviewWorkspace.tsx';
import {OwnershipStateMachineSection} from './modules/OwnershipStateMachineSection.tsx';

function getActiveGroup(
  activeView: WorkspaceViewId,
  modules: readonly ModuleDescriptor[]
): TopNavGroup {
  if (activeView === 'overview') {
    return 'overview';
  }
  const matched = modules.find((m) => m.id === activeView);
  return matched ? matched.group : 'overview';
}

export default function App() {
  const [snapshot, setSnapshot] = useState<SimulationBootstrapResponse | null>(null);
  const [activeView, setActiveView] = useState<WorkspaceViewId>('overview');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isResetting, setIsResetting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [syncToken, setSyncToken] = useState<number>(0);

  const loadBootstrap = useCallback(async (silent = false) => {
    if (!silent) {
      setIsLoading(true);
    }
    setErrorMessage(null);
    try {
      const data = await fetchSimulationBootstrap();
      setSnapshot(data);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Unable to reach simulation backend.';
      setErrorMessage(message);
    } finally {
      if (!silent) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  const handleResetScenario = useCallback(async () => {
    setIsResetting(true);
    setErrorMessage(null);
    try {
      const resetSnapshot = await resetSimulationScenario();
      setSnapshot(resetSnapshot);
      setSyncToken((prev) => prev + 1);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Unable to reset deterministic scenario.';
      setErrorMessage(message);
    } finally {
      setIsResetting(false);
    }
  }, []);

  const handleSimulationMutated = useCallback(() => {
    void loadBootstrap(true);
  }, [loadBootstrap]);

  const modulesById = useMemo(() => {
    const map = new Map<CoreModuleId, ModuleDescriptor>();
    if (snapshot) {
      for (const mod of snapshot.modules) {
        map.set(mod.id, mod);
      }
    }
    return map;
  }, [snapshot]);

  const activeGroup = getActiveGroup(activeView, snapshot?.modules ?? []);

  const renderActiveWorkspace = () => {
    if (!snapshot) {
      return null;
    }

    if (activeView === 'overview') {
      return (
        <OverviewWorkspace
          snapshot={snapshot}
          syncToken={syncToken}
          onSelectView={setActiveView}
        />
      );
    }

    const activeModule = modulesById.get(activeView);
    if (!activeModule) {
      return (
        <OverviewWorkspace
          snapshot={snapshot}
          syncToken={syncToken}
          onSelectView={setActiveView}
        />
      );
    }

    let moduleContent = null;
    switch (activeModule.id) {
      case 'incident-management':
        moduleContent = (
          <IncidentManagementSection
            module={activeModule}
            syncToken={syncToken}
            onStateChanged={handleSimulationMutated}
          />
        );
        break;
      case 'coordinator-simulation':
        moduleContent = (
          <CoordinatorSimulationSection
            module={activeModule}
            syncToken={syncToken}
            onOpenNetworkSimulator={() => setActiveView('network-partition')}
            onStateChanged={handleSimulationMutated}
          />
        );
        break;
      case 'network-partition':
        moduleContent = (
          <NetworkPartitionSection
            module={activeModule}
            syncToken={syncToken}
            onStateChanged={handleSimulationMutated}
          />
        );
        break;
      case 'ownership-state-machine':
        moduleContent = (
          <OwnershipStateMachineSection
            module={activeModule}
            syncToken={syncToken}
            onStateChanged={handleSimulationMutated}
          />
        );
        break;
      case 'baseline-comparison':
        moduleContent = <BaselineComparisonSection module={activeModule} />;
        break;
      case 'evaluation-metrics':
        moduleContent = <EvaluationMetricsSection module={activeModule} />;
        break;
      case 'event-history':
        moduleContent = (
          <EventHistorySection module={activeModule} syncToken={syncToken} />
        );
        break;
    }

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <Button
            variant="ghost"
            onClick={() => setActiveView('overview')}
            className="px-2.5 text-xs min-h-[32px]"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Overview</span>
          </Button>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            Module {activeModule.index} of {snapshot.modules.length}
          </span>
        </div>
        {moduleContent}
      </div>
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F7FB] text-slate-900">
      <TopNavBar
        activeView={activeView}
        activeGroup={activeGroup}
        modules={snapshot?.modules ?? []}
        isResetting={isResetting}
        onSelectView={setActiveView}
        onResetScenario={() => {
          void handleResetScenario();
        }}
      />

      <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-5">
        <EducationalNotice />

        {isLoading ? (
          <Panel className="space-y-4">
            <div className="h-6 w-72 bg-slate-200 rounded" />
            <div className="h-4 w-full max-w-2xl bg-slate-100 rounded" />
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4">
              <div className="h-16 bg-slate-100 rounded-lg" />
              <div className="h-16 bg-slate-100 rounded-lg" />
              <div className="h-16 bg-slate-100 rounded-lg" />
              <div className="h-16 bg-slate-100 rounded-lg" />
            </div>
          </Panel>
        ) : errorMessage ? (
          <Panel className="space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-[#0F1E36]">
                  Simulation Backend Unavailable
                </h2>
                <p className="text-sm text-slate-600">{errorMessage}</p>
              </div>
            </div>
            <div>
              <Button
                variant="primary"
                onClick={() => {
                  void loadBootstrap();
                }}
              >
                Retry Connection
              </Button>
            </div>
          </Panel>
        ) : snapshot ? (
          <div className="space-y-5">
            <ModuleNavStrip
              activeView={activeView}
              modules={snapshot.modules}
              onSelectView={setActiveView}
            />
            <div className="min-w-0 w-full">{renderActiveWorkspace()}</div>
          </div>
        ) : null}
      </main>

      <footer className="border-t border-slate-200/90 bg-white mt-4">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-500">
          <span>WHO OWNS THIS INCIDENT? — Educational Simulation</span>
          <span>Deterministic Backend Simulation Architecture</span>
        </div>
      </footer>
    </div>
  );
}
