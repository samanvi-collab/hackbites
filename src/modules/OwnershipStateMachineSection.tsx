import {AlertTriangle, RefreshCw, ShieldCheck} from 'lucide-react';
import {useCallback, useEffect, useMemo, useState} from 'react';
import type {
  AuthorisationRole,
  ConflictResolutionAction,
  ModuleDescriptor,
  NetworkSimulationSnapshot,
  OwnershipAuditEntry,
  OwnershipEventClassification,
} from '../../shared/types.ts';
import {
  deliverAllPendingMessages,
  fetchNetworkSimulationState,
  reconcileIncidentPendingClaims,
  resolveNetworkConflict,
} from '../api/simulationClient.ts';
import {Button} from '../components/ui/Button.tsx';
import {MetricReadout} from '../components/ui/MetricReadout.tsx';
import {Panel} from '../components/ui/Panel.tsx';
import {SectionHeader} from '../components/ui/SectionHeader.tsx';
import {StatusIndicator} from '../components/ui/StatusIndicator.tsx';
import type {StatusTone} from '../components/ui/StatusIndicator.tsx';

interface OwnershipStateMachineSectionProps {
  module: ModuleDescriptor;
  syncToken: number;
  onStateChanged: () => void;
}

type ClassificationFilter = 'ALL' | OwnershipEventClassification;

function getClassificationTone(
  classification: OwnershipEventClassification | null
): StatusTone {
  switch (classification) {
    case 'VALID':
      return 'nominal';
    case 'STALE':
      return 'warning';
    case 'DUPLICATE':
      return 'info';
    case 'CONFLICT':
    case 'UNRESOLVED':
      return 'critical';
    default:
      return 'neutral';
  }
}

export function OwnershipStateMachineSection({
  module,
  syncToken,
  onStateChanged,
}: OwnershipStateMachineSectionProps) {
  const [snapshot, setSnapshot] = useState<NetworkSimulationSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [filter, setFilter] = useState<ClassificationFilter>('ALL');

  const [authorisedBy, setAuthorisedBy] = useState<string>('Cmdr. Elena Vance');
  const [authorisationRole, setAuthorisationRole] =
    useState<AuthorisationRole>('INCIDENT_COMMANDER');
  const [resolutionAction, setResolutionAction] =
    useState<ConflictResolutionAction>('ASSIGN_OWNER');
  const [selectedResponderId, setSelectedResponderId] = useState<string>('resp-alpha');
  const [rationale, setRationale] = useState<string>(
    'Verified dispatch assignment following partition reconciliation.'
  );

  const loadState = useCallback(async () => {
    setErrorMessage(null);
    try {
      const data = await fetchNetworkSimulationState();
      setSnapshot(data);
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to load reconciliation state.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState, syncToken]);

  const classifiedEntries: readonly OwnershipAuditEntry[] = useMemo(() => {
    if (!snapshot) {
      return [];
    }
    return snapshot.authoritativeIncidents
      .flatMap((inc) => inc.eventHistory)
      .filter((entry) => entry.classification !== null);
  }, [snapshot]);

  const counts = useMemo(() => {
    const tally: Record<OwnershipEventClassification, number> = {
      VALID: 0,
      STALE: 0,
      DUPLICATE: 0,
      CONFLICT: 0,
      UNRESOLVED: 0,
    };
    for (const entry of classifiedEntries) {
      if (entry.classification) {
        tally[entry.classification] += 1;
      }
    }
    return tally;
  }, [classifiedEntries]);

  const filteredEntries = useMemo(() => {
    if (filter === 'ALL') {
      return classifiedEntries;
    }
    return classifiedEntries.filter((e) => e.classification === filter);
  }, [classifiedEntries, filter]);

  const handleDeliverAll = async () => {
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const updated = await deliverAllPendingMessages();
      setSnapshot(updated);
      onStateChanged();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to reconcile queued messages.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleReconcileIncidentBuffer = async (incidentId: string) => {
    setIsBusy(true);
    setErrorMessage(null);
    try {
      await reconcileIncidentPendingClaims(incidentId);
      await loadState();
      onStateChanged();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to reconcile buffered claims.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleResolveConflict = async (incidentId: string) => {
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const updated = await resolveNetworkConflict(incidentId, {
        authorisedBy,
        authorisationRole,
        resolutionAction,
        selectedResponderId:
          resolutionAction === 'ASSIGN_OWNER' ? selectedResponderId : null,
        rationale,
      });
      setSnapshot(updated);
      onStateChanged();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to resolve ownership conflict.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const unresolvedIncidents = snapshot
    ? snapshot.authoritativeIncidents.filter((inc) => inc.status === 'UNRESOLVED')
    : [];

  return (
    <div className="space-y-5">
      {/* 1. Classification Totals & Actions */}
      <Panel className="space-y-4">
        <SectionHeader
          index={module.index}
          title={module.title}
          description={module.summary}
          action={
            snapshot ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  disabled={
                    isBusy ||
                    snapshot.linkState === 'PARTITIONED' ||
                    snapshot.counts.pending === 0
                  }
                  onClick={() => void handleDeliverAll()}
                >
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  <span>Reconcile Pending ({snapshot.counts.pending})</span>
                </Button>
              </div>
            ) : undefined
          }
        />

        {errorMessage ? (
          <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 flex items-center gap-2.5 text-sm text-rose-800">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 border border-slate-200/80 rounded-xl bg-slate-50/50">
          <div className="px-4 py-3">
            <MetricReadout label="Valid Committed" value={counts.VALID} unit="events" />
          </div>
          <div className="px-4 py-3">
            <MetricReadout label="Stale Rejected" value={counts.STALE} unit="events" />
          </div>
          <div className="px-4 py-3">
            <MetricReadout label="Duplicate Ignored" value={counts.DUPLICATE} unit="events" />
          </div>
          <div className="px-4 py-3">
            <MetricReadout label="Conflicts Detected" value={counts.CONFLICT} unit="events" />
          </div>
          <div className="px-4 py-3 col-span-2 sm:col-span-1">
            <MetricReadout label="Unresolved Blocked" value={counts.UNRESOLVED} unit="events" />
          </div>
        </div>
      </Panel>

      {isLoading || !snapshot ? (
        <Panel>
          <p className="text-sm text-slate-500">Loading ownership reconciliation state...</p>
        </Panel>
      ) : (
        <>
          {/* 2. Provisional Claims vs Committed Ownership Matrix */}
          <Panel className="space-y-4">
            <SectionHeader
              title="Provisional Claims vs. Committed Global Ownership"
              description="Disconnected coordinators can only stage non-authoritative provisional claims. Committed ownership changes only through validated epoch transitions or authorised conflict resolution."
            />

            <div className="overflow-x-auto rounded-xl border border-slate-200/80">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="py-2.5 px-3">Incident</th>
                    <th className="py-2.5 px-3">Authoritative Status</th>
                    <th className="py-2.5 px-3">Committed Owner &amp; Epoch</th>
                    <th className="py-2.5 px-3">Provisional / Competing Claims</th>
                    <th className="py-2.5 px-3 text-right">Reconciliation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {snapshot.authoritativeIncidents.map((inc) => (
                    <tr key={inc.incidentId} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 align-top">
                        <div className="font-mono text-xs text-blue-700 font-semibold">{inc.incidentId}</div>
                        <div className="font-medium text-[#0F1E36]">{inc.title}</div>
                      </td>
                      <td className="py-2.5 px-3 align-top whitespace-nowrap">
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
                      <td className="py-2.5 px-3 font-mono text-xs align-top whitespace-nowrap">
                        <div className="text-[#0F1E36] font-medium">
                          {inc.committedOwnerId ?? 'None (Unassigned)'}
                        </div>
                        <div className="text-slate-500 tabular-nums">
                          Epoch v{inc.ownershipEpoch}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-xs align-top space-y-1">
                        {inc.provisionalClaims.length === 0 && inc.conflictClaims.length === 0 ? (
                          <span className="text-slate-400">No buffered or competing claims</span>
                        ) : null}
                        {inc.provisionalClaims.map((claim) => (
                          <div key={claim.claimId} className="font-mono text-amber-700 font-medium">
                            [Provisional] {claim.event.coordinatorId}: {claim.event.eventType}{' '}
                            {claim.event.responderId} (v{claim.event.baseEpoch})
                          </div>
                        ))}
                        {inc.conflictClaims.map((claim) => (
                          <div key={claim.eventId} className="font-mono text-rose-700 font-medium">
                            [Competing] {claim.coordinatorId}: {claim.eventType}{' '}
                            {claim.responderId} (v{claim.baseEpoch})
                          </div>
                        ))}
                      </td>
                      <td className="py-2.5 px-3 text-right align-top whitespace-nowrap">
                        {inc.provisionalClaims.length > 0 &&
                        snapshot.linkState === 'CONNECTED' &&
                        snapshot.counts.pending === 0 ? (
                          <Button
                            variant="secondary"
                            disabled={isBusy}
                            onClick={() => void handleReconcileIncidentBuffer(inc.incidentId)}
                            className="min-h-[32px] px-3 py-1 text-xs"
                          >
                            Reconcile Buffer
                          </Button>
                        ) : (
                          <span className="text-xs text-slate-500">
                            {inc.status === 'UNRESOLVED' ? 'Needs Commander' : 'Synced'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          {/* 3. Authorised Conflict Resolution Panel */}
          {unresolvedIncidents.length > 0 ? (
            <Panel className="space-y-5">
              <SectionHeader
                title="Authorised Conflict Resolution Controls"
                description="Resolve halted UNRESOLVED conflicts through an authorised INCIDENT_COMMANDER or OPERATIONS_LEAD decision. Resolution increments ownershipEpoch and logs an immutable audit entry."
                action={<StatusIndicator tone="critical" label="Authorised Intervention Required" />}
              />

              <div className="divide-y divide-slate-200 space-y-5">
                {unresolvedIncidents.map((conflictInc) => (
                  <div key={conflictInc.incidentId} className="pt-4 first:pt-0 space-y-4">
                    <div className="space-y-1">
                      <div className="text-sm font-semibold text-rose-700">
                        {conflictInc.incidentId} — {conflictInc.title} (Epoch v
                        {conflictInc.ownershipEpoch})
                      </div>
                      <div className="text-xs text-slate-600">
                        Competing claims:{' '}
                        {conflictInc.conflictClaims
                          .map(
                            (c) =>
                              `${c.coordinatorId} claimed ${c.eventType} ${c.responderId} at v${c.baseEpoch}`
                          )
                          .join(' · ')}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="space-y-1">
                        <label
                          htmlFor={`rec-auth-by-${conflictInc.incidentId}`}
                          className="block text-xs font-medium text-slate-700"
                        >
                          Authorised By
                        </label>
                        <input
                          id={`rec-auth-by-${conflictInc.incidentId}`}
                          type="text"
                          value={authorisedBy}
                          onChange={(e) => setAuthorisedBy(e.target.value)}
                          className="w-full h-10 bg-white border border-slate-300 rounded-lg px-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`rec-role-${conflictInc.incidentId}`}
                          className="block text-xs font-medium text-slate-700"
                        >
                          Role
                        </label>
                        <select
                          id={`rec-role-${conflictInc.incidentId}`}
                          value={authorisationRole}
                          onChange={(e) =>
                            setAuthorisationRole(e.target.value as AuthorisationRole)
                          }
                          className="w-full h-10 bg-white border border-slate-300 rounded-lg px-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                        >
                          <option value="INCIDENT_COMMANDER">INCIDENT_COMMANDER</option>
                          <option value="OPERATIONS_LEAD">OPERATIONS_LEAD</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`rec-action-${conflictInc.incidentId}`}
                          className="block text-xs font-medium text-slate-700"
                        >
                          Resolution Action
                        </label>
                        <select
                          id={`rec-action-${conflictInc.incidentId}`}
                          value={resolutionAction}
                          onChange={(e) =>
                            setResolutionAction(e.target.value as ConflictResolutionAction)
                          }
                          className="w-full h-10 bg-white border border-slate-300 rounded-lg px-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                        >
                          <option value="ASSIGN_OWNER">Assign Committed Owner</option>
                          <option value="RELEASE_TO_UNASSIGNED">Release to Unassigned</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`rec-resp-${conflictInc.incidentId}`}
                          className="block text-xs font-medium text-slate-700"
                        >
                          Selected Responder
                        </label>
                        <select
                          id={`rec-resp-${conflictInc.incidentId}`}
                          value={selectedResponderId}
                          disabled={resolutionAction === 'RELEASE_TO_UNASSIGNED'}
                          onChange={(e) => setSelectedResponderId(e.target.value)}
                          className="w-full h-10 bg-white border border-slate-300 rounded-lg px-2.5 text-xs text-slate-900 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                        >
                          {snapshot.responders.map((resp) => (
                            <option key={resp.responderId} value={resp.responderId}>
                              {resp.label} ({resp.responderId})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
                      <div className="flex-1 space-y-1">
                        <label
                          htmlFor={`rec-rationale-${conflictInc.incidentId}`}
                          className="block text-xs font-medium text-slate-700"
                        >
                          Audit Rationale
                        </label>
                        <input
                          id={`rec-rationale-${conflictInc.incidentId}`}
                          type="text"
                          value={rationale}
                          onChange={(e) => setRationale(e.target.value)}
                          className="w-full h-10 bg-white border border-slate-300 rounded-lg px-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                        />
                      </div>
                      <Button
                        variant="navy"
                        disabled={isBusy}
                        onClick={() => void handleResolveConflict(conflictInc.incidentId)}
                      >
                        <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                        <span>Resolve Conflict</span>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Panel>
          ) : null}

          {/* 4. Classified Ownership Events Ledger */}
          <Panel className="space-y-4">
            <SectionHeader
              title="Classified Ownership Events"
              description="Every event evaluated by the deterministic ownership state machine, classified as VALID, STALE, DUPLICATE, CONFLICT, or UNRESOLVED."
              action={
                <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl">
                  {(
                    [
                      ['ALL', 'All'],
                      ['VALID', 'Valid'],
                      ['STALE', 'Stale'],
                      ['DUPLICATE', 'Duplicate'],
                      ['CONFLICT', 'Conflict'],
                      ['UNRESOLVED', 'Unresolved'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFilter(key)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        filter === key
                          ? 'bg-[#0F1E36] text-white shadow-xs'
                          : 'text-slate-600 hover:text-[#0F1E36] hover:bg-white/60'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              }
            />

            {filteredEntries.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                No classified ownership events match this filter yet.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200/80">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/90 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      <th className="py-2.5 px-3">Audit ID</th>
                      <th className="py-2.5 px-3">Incident</th>
                      <th className="py-2.5 px-3">Coordinator / Responder</th>
                      <th className="py-2.5 px-3">Classification</th>
                      <th className="py-2.5 px-3">Epoch</th>
                      <th className="py-2.5 px-3">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredEntries.map((entry) => (
                      <tr key={entry.auditId} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-mono text-xs text-blue-700 font-semibold whitespace-nowrap align-top">
                          <div>{entry.auditId}</div>
                          {entry.eventId ? (
                            <div className="text-slate-500 font-normal">{entry.eventId}</div>
                          ) : null}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs text-[#0F1E36] whitespace-nowrap align-top">
                          {entry.incidentId}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs text-slate-700 whitespace-nowrap align-top">
                          <div>{entry.coordinatorId}</div>
                          <div className="text-slate-500">
                            {entry.eventType ?? 'RESOLUTION'} → {entry.responderId ?? 'None'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap align-top">
                          <StatusIndicator
                            tone={getClassificationTone(entry.classification)}
                            label={entry.classification ?? 'UNKNOWN'}
                          />
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap align-top">
                          v{entry.baseEpoch} → v{entry.resultingEpoch}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-600 leading-relaxed align-top">
                          {entry.reason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}
