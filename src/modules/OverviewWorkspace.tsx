import {AlertTriangle, ArrowRight, Link2, ShieldAlert, Unlink} from 'lucide-react';
import {useCallback, useEffect, useMemo, useState} from 'react';
import type {
  NetworkSimulationSnapshot,
  OwnershipAuditEntry,
  SimulationBootstrapResponse,
  WorkspaceViewId,
} from '../../shared/types.ts';
import {fetchNetworkSimulationState} from '../api/simulationClient.ts';
import {Button} from '../components/ui/Button.tsx';
import {MetricReadout} from '../components/ui/MetricReadout.tsx';
import {Panel} from '../components/ui/Panel.tsx';
import {SectionHeader} from '../components/ui/SectionHeader.tsx';
import {StatusIndicator} from '../components/ui/StatusIndicator.tsx';

interface OverviewWorkspaceProps {
  snapshot: SimulationBootstrapResponse;
  syncToken: number;
  onSelectView: (view: WorkspaceViewId) => void;
}

export function OverviewWorkspace({
  snapshot,
  syncToken,
  onSelectView,
}: OverviewWorkspaceProps) {
  const [liveNet, setLiveNet] = useState<NetworkSimulationSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadLiveOverview = useCallback(async () => {
    setErrorMessage(null);
    try {
      const data = await fetchNetworkSimulationState();
      setLiveNet(data);
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to fetch live simulation overview.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLiveOverview();
  }, [loadLiveOverview, syncToken]);

  const incidents = liveNet?.authoritativeIncidents ?? [];
  const coordinators = liveNet?.coordinators ?? [];

  const totalIncidents = liveNet ? incidents.length : snapshot.incidents.length;
  const activeIncidents = liveNet
    ? incidents.filter(
        (inc) =>
          inc.status === 'COMMITTED' ||
          inc.status === 'UNRESOLVED' ||
          inc.provisionalClaims.length > 0
      ).length
    : 0;
  const connectedCoordinators = liveNet
    ? coordinators.filter((c) => c.linkState === 'CONNECTED').length
    : snapshot.coordinators.filter((c) => c.linkState === 'CONNECTED').length;
  const totalCoordinators = liveNet ? coordinators.length : snapshot.coordinators.length;
  const currentLinkState = liveNet?.linkState ?? snapshot.linkState;
  const conflictIncidents = incidents.filter((inc) => inc.status === 'UNRESOLVED');

  const recentEvents: readonly OwnershipAuditEntry[] = useMemo(() => {
    const all = incidents.flatMap((inc) => inc.eventHistory);
    return [...all]
      .sort((a, b) => {
        if (b.logicalTime !== a.logicalTime) {
          return b.logicalTime - a.logicalTime;
        }
        return b.auditId.localeCompare(a.auditId);
      })
      .slice(0, 8);
  }, [incidents]);

  return (
    <div className="space-y-5">
      {/* Executive Operational Overview */}
      <Panel className="space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 pb-5 border-b border-slate-200/80">
          <div className="space-y-2 max-w-3xl">
            <p className="text-xs font-mono text-blue-700 font-medium">
              {snapshot.scenarioId} · Seed {liveNet?.seed ?? snapshot.deterministicSeed} · Step{' '}
              {liveNet?.currentStep ?? snapshot.currentStep}
            </p>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F1E36] text-balance">
              Reliable Incident Ownership Under Intermittent Connectivity.
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Monitor active flood-response incidents, simulate network partitions between
              independent coordinators, reconcile conflicting ownership claims, and compare
              first-arrival-wins against versioned conflict-aware ownership.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button variant="secondary" onClick={() => onSelectView('network-partition')}>
              {currentLinkState === 'CONNECTED' ? (
                <Link2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
              ) : (
                <Unlink className="w-4 h-4 text-amber-600" aria-hidden="true" />
              )}
              <span>Open Network Simulator</span>
            </Button>
            <Button variant="navy" onClick={() => onSelectView('coordinator-simulation')}>
              <span>Simulate Coordinators</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Button>
          </div>
        </div>

        {errorMessage ? (
          <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 flex items-center gap-2.5 text-sm text-rose-800">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        {/* Live Backend Telemetry Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 border border-slate-200/80 rounded-xl bg-slate-50/50">
          <div className="px-4 py-3">
            <MetricReadout
              label="Total Incidents"
              value={totalIncidents}
              unit="records"
              hint="Registered in backend store"
            />
          </div>
          <div className="px-4 py-3">
            <MetricReadout
              label="Active Incidents"
              value={activeIncidents}
              unit="active"
              hint="Committed, provisional, or conflict"
            />
          </div>
          <div className="px-4 py-3">
            <MetricReadout
              label="Connected Coordinators"
              value={`${connectedCoordinators}/${totalCoordinators}`}
              unit="nodes"
              hint="Coordinator A & Coordinator B"
            />
          </div>
          <div className="px-4 py-3 flex flex-col gap-1.5">
            <span className="text-xs font-medium text-slate-500">Network Status</span>
            <div className="pt-0.5">
              <StatusIndicator
                tone={currentLinkState === 'CONNECTED' ? 'nominal' : 'warning'}
                label={currentLinkState === 'CONNECTED' ? 'Connected' : 'Partitioned'}
              />
            </div>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {liveNet ? `${liveNet.counts.pending} pending msgs` : 'Syncing...'}
            </span>
          </div>
          <div className="px-4 py-3 col-span-2 sm:col-span-1">
            <MetricReadout
              label="Ownership Conflicts"
              value={conflictIncidents.length}
              unit="unresolved"
              hint="Awaiting authorised resolution"
            />
          </div>
        </div>
      </Panel>

      {/* Current Ownership Conflicts + Coordinators Summary */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-stretch">
        <Panel className="space-y-4 flex flex-col">
          <SectionHeader
            title="Current Ownership Conflicts"
            description="Incidents where incompatible claims from the same observed epoch require authorised human intervention."
            action={
              <StatusIndicator
                tone={conflictIncidents.length > 0 ? 'critical' : 'nominal'}
                label={
                  conflictIncidents.length > 0
                    ? `${conflictIncidents.length} Unresolved`
                    : 'No Active Conflicts'
                }
              />
            }
          />

          {isLoading ? (
            <p className="text-sm text-slate-500">Checking conflict state...</p>
          ) : conflictIncidents.length === 0 ? (
            <div className="py-4 space-y-2 text-sm text-slate-600">
              <p>
                No incidents are currently halted in <span className="font-mono font-medium text-slate-800">UNRESOLVED</span>{' '}
                state.
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">
                Disconnect the network, record competing responder claims on Coordinator A and
                Coordinator B, and restore the link to observe deterministic conflict detection.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 flex-1">
              {conflictIncidents.map((inc) => (
                <div
                  key={inc.incidentId}
                  className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
                      <span className="font-mono text-xs text-blue-700 font-medium">{inc.incidentId}</span>
                      <span className="text-sm font-medium text-slate-900">{inc.title}</span>
                    </div>
                    <p className="text-xs text-slate-600">
                      Epoch v{inc.ownershipEpoch} · Claims:{' '}
                      {inc.conflictClaims
                        .map((c) => `${c.coordinatorId} (${c.responderId})`)
                        .join(' vs ')}
                    </p>
                  </div>
                  <Button
                    variant="navy"
                    onClick={() => onSelectView('ownership-state-machine')}
                    className="text-xs min-h-[34px] px-3 py-1.5"
                  >
                    Resolve Conflict
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel className="space-y-4 flex flex-col">
          <SectionHeader
            title="Incident Ownership Snapshot"
            description="Live committed ownership and epoch state across all registered incidents."
            action={
              <Button
                variant="ghost"
                onClick={() => onSelectView('incident-management')}
                className="text-xs min-h-[34px] px-2.5 py-1"
              >
                <span>Manage Incidents</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Button>
            }
          />
          <div className="overflow-x-auto rounded-xl border border-slate-200/80">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-2 px-3">ID</th>
                  <th className="py-2 px-3">Incident</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3">Owner</th>
                  <th className="py-2 px-3 text-right">Epoch</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {incidents.map((inc) => (
                  <tr key={inc.incidentId} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono text-xs text-blue-700 font-semibold whitespace-nowrap">
                      {inc.incidentId}
                    </td>
                    <td className="py-2.5 px-3 text-[#0F1E36] font-medium">{inc.title}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <StatusIndicator
                        tone={
                          inc.status === 'COMMITTED'
                            ? 'nominal'
                            : inc.status === 'UNRESOLVED'
                              ? 'critical'
                              : 'neutral'
                        }
                        label={inc.status}
                      />
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {inc.committedOwnerId ?? 'None'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      v{inc.ownershipEpoch}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      {/* Recent Authoritative Events */}
      <Panel className="space-y-4">
        <SectionHeader
          title="Recent Ownership &amp; Audit Events"
          description="Chronological log of recent provisional claims, state-machine classifications, and conflict resolutions."
          action={
            <Button
              variant="ghost"
              onClick={() => onSelectView('event-history')}
              className="text-xs min-h-[34px] px-2.5 py-1"
            >
              <span>Full Audit Timeline</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Button>
          }
        />

        {recentEvents.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            No ownership events recorded yet. Submit a responder acceptance in Coordinator
            Simulation or run a Network Simulator replay to populate live audit history.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200/80">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-2.5 px-3">Audit ID</th>
                  <th className="py-2.5 px-3">Incident</th>
                  <th className="py-2.5 px-3">Actor</th>
                  <th className="py-2.5 px-3">Classification</th>
                  <th className="py-2.5 px-3">Epoch</th>
                  <th className="py-2.5 px-3">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {recentEvents.map((entry) => (
                  <tr key={entry.auditId} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono text-xs text-blue-700 font-semibold whitespace-nowrap">
                      {entry.auditId}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs text-[#0F1E36] whitespace-nowrap">
                      {entry.incidentId}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {entry.coordinatorId}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs text-[#0F1E36] whitespace-nowrap">
                      {entry.classification ?? 'PROVISIONAL'}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      v{entry.baseEpoch} → v{entry.resultingEpoch}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-600">{entry.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
