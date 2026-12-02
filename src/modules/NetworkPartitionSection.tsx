import {
  AlertTriangle,
  Link2,
  Play,
  RotateCcw,
  Send,
  ShieldCheck,
  StepForward,
  Unlink,
} from 'lucide-react';
import {useCallback, useEffect, useState} from 'react';
import type {
  AuthorisationRole,
  ConflictResolutionAction,
  CoordinatorId,
  Incident,
  ModuleDescriptor,
  NetworkMessage,
  NetworkSimulationSnapshot,
  OwnershipEventType,
} from '../../shared/types.ts';
import {
  advanceNetworkStep,
  deliverAllPendingMessages,
  deliverSingleMessage,
  disconnectNetwork,
  fetchNetworkSimulationState,
  replayNetworkScenario,
  resetNetworkSimulation,
  resolveNetworkConflict,
  restoreNetwork,
  submitCoordinatorAction,
  updateNetworkConfig,
} from '../api/simulationClient.ts';
import {CoordinatorCardsDeck} from '../components/simulation/CoordinatorCardsDeck.tsx';
import {NetworkTopologyDiagram} from '../components/simulation/NetworkTopologyDiagram.tsx';
import {Button} from '../components/ui/Button.tsx';
import {MetricReadout} from '../components/ui/MetricReadout.tsx';
import {Panel} from '../components/ui/Panel.tsx';
import {SectionHeader} from '../components/ui/SectionHeader.tsx';
import {StatusIndicator} from '../components/ui/StatusIndicator.tsx';
import type {StatusTone} from '../components/ui/StatusIndicator.tsx';

interface NetworkPartitionSectionProps {
  module: ModuleDescriptor;
  syncToken: number;
  onStateChanged: () => void;
}

type MessageFilterTab = 'ALL' | 'PENDING' | 'DELIVERED' | 'DROPPED' | 'DUPLICATED';

function getMessageStatusTone(status: NetworkMessage['status']): StatusTone {
  switch (status) {
    case 'PENDING':
      return 'warning';
    case 'DELIVERED':
      return 'nominal';
    case 'DROPPED':
      return 'critical';
    case 'DUPLICATED':
      return 'info';
  }
}

function getIncidentStatusTone(status: Incident['status']): StatusTone {
  switch (status) {
    case 'COMMITTED':
      return 'nominal';
    case 'UNRESOLVED':
      return 'critical';
    case 'UNASSIGNED':
      return 'neutral';
  }
}

export function NetworkPartitionSection({
  module,
  syncToken,
  onStateChanged,
}: NetworkPartitionSectionProps) {
  const [snapshot, setSnapshot] = useState<NetworkSimulationSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [seedInput, setSeedInput] = useState<string>('SEED-4092-DELTA');
  const [messageFilter, setMessageFilter] = useState<MessageFilterTab>('ALL');

  // Authorised conflict resolution form state
  const [authorisedBy, setAuthorisedBy] = useState<string>('Cmdr. Elena Vance');
  const [authorisationRole, setAuthorisationRole] =
    useState<AuthorisationRole>('INCIDENT_COMMANDER');
  const [resolutionAction, setResolutionAction] =
    useState<ConflictResolutionAction>('ASSIGN_OWNER');
  const [selectedResponderId, setSelectedResponderId] = useState<string>('resp-alpha');
  const [rationale, setRationale] = useState<string>(
    'Confirmed primary dispatch authority after partition reconciliation.'
  );

  const loadState = useCallback(async () => {
    setErrorMessage(null);
    try {
      const data = await fetchNetworkSimulationState();
      setSnapshot(data);
      setSeedInput(data.seed);
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to load network simulation state.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState, syncToken]);

  const runMutation = async (operation: () => Promise<NetworkSimulationSnapshot>) => {
    setIsBusy(true);
    setErrorMessage(null);
    try {
      const updated = await operation();
      setSnapshot(updated);
      setSeedInput(updated.seed);
      onStateChanged();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Network simulation action failed.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfigChange = (patch: {
    messageDelaySteps?: number;
    dropProbability?: number;
    duplicateProbability?: number;
    seed?: string;
  }) => {
    void runMutation(() => updateNetworkConfig(patch));
  };

  const handleCoordinatorClaim = (params: {
    readonly coordinatorId: CoordinatorId;
    readonly incidentId: string;
    readonly responderId: string;
    readonly eventType: OwnershipEventType;
  }) => {
    void runMutation(() => submitCoordinatorAction(params));
  };

  const filteredMessages = snapshot
    ? snapshot.messages.filter((msg) => {
        if (messageFilter === 'ALL') {
          return true;
        }
        return msg.status === messageFilter;
      })
    : [];

  const unresolvedIncidents = snapshot
    ? snapshot.authoritativeIncidents.filter((inc) => inc.status === 'UNRESOLVED')
    : [];

  return (
    <div className="space-y-5">
      {/* 1. Network Partition & Link Parameter Controls */}
      <Panel className="space-y-5">
        <SectionHeader
          index={module.index}
          title={module.title}
          description={module.summary}
          action={
            snapshot ? (
              <StatusIndicator
                tone={snapshot.linkState === 'CONNECTED' ? 'nominal' : 'warning'}
                label={
                  snapshot.linkState === 'CONNECTED'
                    ? 'Link Connected'
                    : 'Network Partitioned'
                }
              />
            ) : undefined
          }
        />

        {errorMessage ? (
          <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 flex items-center gap-2.5 text-sm text-rose-800">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        {isLoading || !snapshot ? (
          <p className="text-sm text-slate-500">Loading deterministic network simulator...</p>
        ) : (
          <>
            <NetworkTopologyDiagram
              linkState={snapshot.linkState}
              config={snapshot.config}
              coordinators={snapshot.coordinators}
              pendingCount={snapshot.counts.pending}
              currentStep={snapshot.currentStep}
            />

            {/* Primary Network Action Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                {snapshot.linkState === 'CONNECTED' ? (
                  <Button
                    variant="secondary"
                    disabled={isBusy}
                    onClick={() => void runMutation(disconnectNetwork)}
                  >
                    <Unlink className="w-4 h-4 text-amber-600" aria-hidden="true" />
                    <span>Disconnect Network</span>
                  </Button>
                ) : (
                  <Button
                    variant="navy"
                    disabled={isBusy}
                    onClick={() => void runMutation(restoreNetwork)}
                  >
                    <Link2 className="w-4 h-4" aria-hidden="true" />
                    <span>Restore Network</span>
                  </Button>
                )}

                <Button
                  variant="secondary"
                  disabled={isBusy}
                  onClick={() => void runMutation(() => advanceNetworkStep(1))}
                >
                  <StepForward className="w-4 h-4 text-slate-600" aria-hidden="true" />
                  <span>Advance Step (+1)</span>
                </Button>

                <Button
                  variant="secondary"
                  disabled={
                    isBusy ||
                    snapshot.linkState === 'PARTITIONED' ||
                    snapshot.counts.pending === 0
                  }
                  onClick={() => void runMutation(deliverAllPendingMessages)}
                >
                  <Send className="w-4 h-4 text-blue-600" aria-hidden="true" />
                  <span>Deliver Pending ({snapshot.counts.pending})</span>
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  variant="secondary"
                  disabled={isBusy}
                  onClick={() => void runMutation(replayNetworkScenario)}
                >
                  <Play className="w-4 h-4 text-blue-600" aria-hidden="true" />
                  <span>Replay Scenario</span>
                </Button>

                <Button
                  variant="ghost"
                  disabled={isBusy}
                  onClick={() => void runMutation(() => resetNetworkSimulation(seedInput))}
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>Reset</span>
                </Button>
              </div>
            </div>

            {/* Link Impairment & Deterministic Seed Configuration */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 bg-slate-50/70 border border-slate-200/80 rounded-xl p-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="sim-delay" className="font-medium text-slate-700">
                    Message Delay
                  </label>
                  <span className="font-mono text-blue-700 font-semibold tabular-nums">
                    {snapshot.config.messageDelaySteps}{' '}
                    {snapshot.config.messageDelaySteps === 1 ? 'step' : 'steps'}
                  </span>
                </div>
                <input
                  id="sim-delay"
                  type="range"
                  min={0}
                  max={5}
                  step={1}
                  value={snapshot.config.messageDelaySteps}
                  disabled={isBusy}
                  onChange={(e) =>
                    handleConfigChange({messageDelaySteps: Number(e.target.value)})
                  }
                  className="w-full accent-blue-600 cursor-pointer"
                />
                <p className="text-[11px] text-slate-500">
                  0 delivers immediately; &gt;0 queues with jitter.
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="sim-drop" className="font-medium text-slate-700">
                    Message Drop Probability
                  </label>
                  <span className="font-mono text-blue-700 font-semibold tabular-nums">
                    {Math.round(snapshot.config.dropProbability * 100)}%
                  </span>
                </div>
                <input
                  id="sim-drop"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(snapshot.config.dropProbability * 100)}
                  disabled={isBusy}
                  onChange={(e) =>
                    handleConfigChange({dropProbability: Number(e.target.value) / 100})
                  }
                  className="w-full accent-blue-600 cursor-pointer"
                />
                <p className="text-[11px] text-slate-500">
                  Deterministic packet loss at delivery.
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="sim-dup" className="font-medium text-slate-700">
                    Duplicate Delivery Probability
                  </label>
                  <span className="font-mono text-blue-700 font-semibold tabular-nums">
                    {Math.round(snapshot.config.duplicateProbability * 100)}%
                  </span>
                </div>
                <input
                  id="sim-dup"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(snapshot.config.duplicateProbability * 100)}
                  disabled={isBusy}
                  onChange={(e) =>
                    handleConfigChange({duplicateProbability: Number(e.target.value) / 100})
                  }
                  className="w-full accent-blue-600 cursor-pointer"
                />
                <p className="text-[11px] text-slate-500">
                  Spawns a duplicate carrying same eventId.
                </p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="sim-seed" className="block text-xs font-medium text-slate-700">
                  Deterministic Seed
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="sim-seed"
                    type="text"
                    value={seedInput}
                    onChange={(e) => setSeedInput(e.target.value)}
                    className="flex-1 min-w-0 h-10 bg-white border border-slate-300 rounded-lg px-2.5 font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                  <Button
                    variant="secondary"
                    disabled={isBusy || seedInput.trim().length === 0}
                    onClick={() => handleConfigChange({seed: seedInput.trim()})}
                    className="h-10 px-3 text-xs"
                  >
                    Apply
                  </Button>
                </div>
                <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                  Step {snapshot.currentStep} · {snapshot.replayLogLength} recorded actions
                </p>
              </div>
            </div>

            {/* 5-Column Message Queue Telemetry Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 border border-slate-200/80 rounded-xl bg-slate-50/50">
              <div className="px-4 py-3">
                <MetricReadout label="Pending" value={snapshot.counts.pending} unit="msgs" />
              </div>
              <div className="px-4 py-3">
                <MetricReadout label="Delivered" value={snapshot.counts.delivered} unit="msgs" />
              </div>
              <div className="px-4 py-3">
                <MetricReadout label="Dropped" value={snapshot.counts.dropped} unit="msgs" />
              </div>
              <div className="px-4 py-3">
                <MetricReadout label="Duplicated" value={snapshot.counts.duplicated} unit="msgs" />
              </div>
              <div className="px-4 py-3 col-span-2 sm:col-span-1">
                <MetricReadout
                  label="Out-of-Order"
                  value={snapshot.counts.outOfOrder}
                  unit="msgs"
                />
              </div>
            </div>
          </>
        )}
      </Panel>

      {/* 2. Side-by-Side Independent Coordinators */}
      {snapshot ? (
        <CoordinatorCardsDeck
          coordinators={snapshot.coordinators}
          responders={snapshot.responders}
          isBusy={isBusy}
          onSubmitAction={handleCoordinatorClaim}
        />
      ) : null}

      {/* 3. Network Message Queue & Manual Delivery Inspector */}
      {snapshot ? (
        <Panel className="space-y-4">
          <SectionHeader
            title="Network Message Queue and Delivery Log"
            description="Inspect pending, delivered, dropped, duplicated, and out-of-order packets. Deliver individual pending messages manually to simulate arbitrary arrival ordering."
            action={
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl">
                {(
                  [
                    ['ALL', 'All'],
                    ['PENDING', 'Pending'],
                    ['DELIVERED', 'Delivered'],
                    ['DROPPED', 'Dropped'],
                    ['DUPLICATED', 'Duplicated'],
                  ] as const
                ).map(([tabKey, label]) => (
                  <button
                    key={tabKey}
                    type="button"
                    onClick={() => setMessageFilter(tabKey)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      messageFilter === tabKey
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

          {filteredMessages.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              No messages match the selected filter. Submit a coordinator claim or replay the
              scenario to generate network traffic.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200/80">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="py-2.5 px-3">Message &amp; Route</th>
                    <th className="py-2.5 px-3">Event Payload</th>
                    <th className="py-2.5 px-3">Due / Attempts</th>
                    <th className="py-2.5 px-3">Link Status</th>
                    <th className="py-2.5 px-3">State Machine Outcome</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {filteredMessages.map((msg) => (
                    <tr key={msg.messageId} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-mono text-xs align-top whitespace-nowrap">
                        <div className="text-blue-700 font-semibold">{msg.messageId}</div>
                        <div className="text-slate-500 font-normal">
                          {msg.sourceCoordinatorId} · {msg.event.eventId}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-xs align-top">
                        <div className="font-mono text-[#0F1E36] font-medium whitespace-nowrap">
                          {msg.event.eventType} {msg.event.incidentId} → {msg.event.responderId}
                        </div>
                        <div className="text-slate-500 font-mono tabular-nums whitespace-nowrap">
                          baseEpoch v{msg.event.baseEpoch} · seq #{msg.event.localSequence}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap align-top">
                        <div>Step {msg.deliverAtStep}</div>
                        <div className="text-slate-500">
                          {msg.deliveryAttempts}{' '}
                          {msg.deliveryAttempts === 1 ? 'attempt' : 'attempts'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 align-top whitespace-nowrap">
                        <div className="space-y-1">
                          <StatusIndicator
                            tone={getMessageStatusTone(msg.status)}
                            label={msg.status}
                          />
                          {msg.outOfOrderDetected ? (
                            <div className="text-[11px] font-mono text-amber-700 font-medium">
                              Out-of-Order
                            </div>
                          ) : null}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-xs align-top max-w-md">
                        <div className="font-mono text-[#0F1E36] font-medium">
                          {msg.outcome ?? 'QUEUED'}
                        </div>
                        {msg.outcomeReason ? (
                          <div className="text-slate-600 leading-relaxed mt-0.5">
                            {msg.outcomeReason}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-2.5 px-3 text-right align-top whitespace-nowrap">
                        {msg.status === 'PENDING' ? (
                          <Button
                            variant="secondary"
                            disabled={isBusy || snapshot.linkState === 'PARTITIONED'}
                            onClick={() =>
                              void runMutation(() => deliverSingleMessage(msg.messageId))
                            }
                            className="min-h-[32px] px-3 py-1 text-xs"
                          >
                            Deliver Now
                          </Button>
                        ) : (
                          <span className="text-xs text-slate-400">Completed</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      ) : null}

      {/* 4. Authoritative Incident Ownership State & Authorised Conflict Resolution */}
      {snapshot ? (
        <Panel className="space-y-5">
          <SectionHeader
            title="Authoritative Ownership State Machine (Source of Truth)"
            description="Global committed incident ownership maintained strictly by the backend state machine. Disconnected provisional claims never alter committed ownership until reconciled."
          />

          <div className="overflow-x-auto rounded-xl border border-slate-200/80">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-2.5 px-3">Incident</th>
                  <th className="py-2.5 px-3">Authoritative Status</th>
                  <th className="py-2.5 px-3">Committed Owner</th>
                  <th className="py-2.5 px-3">Ownership Epoch</th>
                  <th className="py-2.5 px-3 text-right">Audit Entries</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {snapshot.authoritativeIncidents.map((inc) => (
                  <tr key={inc.incidentId} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3">
                      <span className="font-mono text-xs text-blue-700 font-semibold mr-2">
                        {inc.incidentId}
                      </span>
                      <span className="text-[#0F1E36] font-medium">{inc.title}</span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <StatusIndicator
                        tone={getIncidentStatusTone(inc.status)}
                        label={inc.status}
                      />
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {inc.committedOwnerId ?? 'None'}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      v{inc.ownershipEpoch}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {inc.eventHistory.length}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {unresolvedIncidents.map((conflictInc) => (
            <div
              key={conflictInc.incidentId}
              className="pt-5 border-t border-slate-200/80 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="space-y-0.5">
                  <h3 className="text-sm font-semibold text-rose-700">
                    Unresolved Ownership Conflict on {conflictInc.incidentId} (v
                    {conflictInc.ownershipEpoch})
                  </h3>
                  <p className="text-xs text-slate-600">
                    Conflicting claims preserved without silent overwrite:{' '}
                    {conflictInc.conflictClaims
                      .map((c) => `${c.coordinatorId} (${c.eventType} ${c.responderId})`)
                      .join(' vs ')}
                  </p>
                </div>
                <StatusIndicator tone="critical" label="Human Intervention Required" />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor={`auth-by-${conflictInc.incidentId}`}
                    className="block text-xs font-medium text-slate-700"
                  >
                    Authorised Commander
                  </label>
                  <input
                    id={`auth-by-${conflictInc.incidentId}`}
                    type="text"
                    value={authorisedBy}
                    onChange={(e) => setAuthorisedBy(e.target.value)}
                    className="w-full h-10 bg-white border border-slate-300 rounded-lg px-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor={`auth-role-${conflictInc.incidentId}`}
                    className="block text-xs font-medium text-slate-700"
                  >
                    Authorisation Role
                  </label>
                  <select
                    id={`auth-role-${conflictInc.incidentId}`}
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
                    htmlFor={`res-action-${conflictInc.incidentId}`}
                    className="block text-xs font-medium text-slate-700"
                  >
                    Resolution Decision
                  </label>
                  <select
                    id={`res-action-${conflictInc.incidentId}`}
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
                    htmlFor={`res-owner-${conflictInc.incidentId}`}
                    className="block text-xs font-medium text-slate-700"
                  >
                    Selected Responder
                  </label>
                  <select
                    id={`res-owner-${conflictInc.incidentId}`}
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
                    htmlFor={`res-rationale-${conflictInc.incidentId}`}
                    className="block text-xs font-medium text-slate-700"
                  >
                    Audit Rationale
                  </label>
                  <input
                    id={`res-rationale-${conflictInc.incidentId}`}
                    type="text"
                    value={rationale}
                    onChange={(e) => setRationale(e.target.value)}
                    className="w-full h-10 bg-white border border-slate-300 rounded-lg px-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
                <Button
                  variant="navy"
                  disabled={isBusy}
                  onClick={() =>
                    void runMutation(() =>
                      resolveNetworkConflict(conflictInc.incidentId, {
                        authorisedBy,
                        authorisationRole,
                        resolutionAction,
                        selectedResponderId:
                          resolutionAction === 'ASSIGN_OWNER' ? selectedResponderId : null,
                        rationale,
                      })
                    )
                  }
                >
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Resolve Conflict</span>
                </Button>
              </div>
            </div>
          ))}
        </Panel>
      ) : null}
    </div>
  );
}
