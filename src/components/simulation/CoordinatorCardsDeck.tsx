import {useState} from 'react';
import type {
  CoordinatorId,
  CoordinatorState,
  OwnershipEventType,
  ResponderOption,
} from '../../../shared/types.ts';
import {Button} from '../ui/Button.tsx';
import {Panel} from '../ui/Panel.tsx';
import {SectionHeader} from '../ui/SectionHeader.tsx';
import {StatusIndicator} from '../ui/StatusIndicator.tsx';

interface CoordinatorCardsDeckProps {
  coordinators: readonly CoordinatorState[];
  responders: readonly ResponderOption[];
  isBusy: boolean;
  onSubmitAction: (params: {
    readonly coordinatorId: CoordinatorId;
    readonly incidentId: string;
    readonly responderId: string;
    readonly eventType: OwnershipEventType;
  }) => void;
}

interface SingleCoordinatorCardProps {
  coordinator: CoordinatorState;
  responders: readonly ResponderOption[];
  defaultResponderId: string;
  isBusy: boolean;
  onSubmitAction: CoordinatorCardsDeckProps['onSubmitAction'];
}

function SingleCoordinatorCard({
  coordinator,
  responders,
  defaultResponderId,
  isBusy,
  onSubmitAction,
}: SingleCoordinatorCardProps) {
  const [selectedIncidentId, setSelectedIncidentId] = useState<string>(
    coordinator.localIncidents[0]?.incidentId ?? 'INC-101'
  );
  const [selectedEventType, setSelectedEventType] = useState<OwnershipEventType>('ACCEPT');
  const [selectedResponderId, setSelectedResponderId] = useState<string>(defaultResponderId);

  const isPartitioned = coordinator.linkState === 'PARTITIONED';

  return (
    <Panel className="space-y-4 flex flex-col min-w-0">
      <SectionHeader
        title={coordinator.label}
        description={`${coordinator.sector} · Clock ${coordinator.logicalClock} · Seq ${coordinator.localSequence} · Outbox ${coordinator.pendingOutboxCount}`}
        action={
          <StatusIndicator
            tone={isPartitioned ? 'warning' : 'nominal'}
            label={isPartitioned ? 'Partitioned (Isolated)' : 'Connected'}
          />
        }
      />

      {/* Local Incident View */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-[#0F1E36]">Local Incident View</h3>
          <span className="text-xs font-mono text-slate-500">
            {isPartitioned ? 'Isolated local snapshot' : 'Synced with authoritative store'}
          </span>
        </div>
        <div className="overflow-x-auto rounded-xl border border-slate-200/80">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-2 px-3">Incident</th>
                <th className="py-2 px-2.5">Epoch</th>
                <th className="py-2 px-2.5">Owner</th>
                <th className="py-2 px-3">Local Claim</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {coordinator.localIncidents.map((inc) => (
                <tr key={inc.incidentId} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3 font-mono text-xs text-blue-700 font-medium whitespace-nowrap">
                    {inc.incidentId}
                  </td>
                  <td className="py-2.5 px-2.5 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                    v{inc.observedEpoch}
                  </td>
                  <td className="py-2.5 px-2.5 text-xs">
                    {inc.observedStatus === 'UNRESOLVED' ? (
                      <StatusIndicator tone="critical" label="UNRESOLVED" />
                    ) : inc.observedCommittedOwnerId ? (
                      <span className="font-mono text-emerald-700 font-medium whitespace-nowrap">
                        {inc.observedCommittedOwnerId}
                      </span>
                    ) : (
                      <span className="text-slate-500">Unassigned</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-xs">
                    {inc.provisionalClaim ? (
                      <span className="text-amber-700 font-mono font-medium">
                        {inc.provisionalClaim.eventType} {inc.provisionalClaim.responderId}{' '}
                        <span className="text-slate-500 font-sans font-normal">(Provisional)</span>
                      </span>
                    ) : (
                      <span className="text-slate-400">None</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Coordinator Action Controls */}
      <div className="pt-4 border-t border-slate-200/80 space-y-3">
        <h3 className="text-xs font-semibold text-[#0F1E36]">
          {isPartitioned
            ? 'Record Provisional Local Decision (Not Globally Authoritative)'
            : 'Submit Ownership Event Across Network'}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label
              htmlFor={`${coordinator.id}-incident`}
              className="block text-xs font-medium text-slate-600"
            >
              Incident
            </label>
            <select
              id={`${coordinator.id}-incident`}
              value={selectedIncidentId}
              onChange={(e) => setSelectedIncidentId(e.target.value)}
              className="w-full h-10 bg-white border border-slate-300 rounded-lg px-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            >
              {coordinator.localIncidents.map((inc) => (
                <option key={inc.incidentId} value={inc.incidentId}>
                  {inc.incidentId} — {inc.title}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor={`${coordinator.id}-event-type`}
              className="block text-xs font-medium text-slate-600"
            >
              Event Type
            </label>
            <select
              id={`${coordinator.id}-event-type`}
              value={selectedEventType}
              onChange={(e) => setSelectedEventType(e.target.value as OwnershipEventType)}
              className="w-full h-10 bg-white border border-slate-300 rounded-lg px-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            >
              <option value="ACCEPT">ACCEPT</option>
              <option value="HANDOFF">HANDOFF</option>
              <option value="RELEASE">RELEASE</option>
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor={`${coordinator.id}-responder`}
              className="block text-xs font-medium text-slate-600"
            >
              Responder
            </label>
            <select
              id={`${coordinator.id}-responder`}
              value={selectedResponderId}
              onChange={(e) => setSelectedResponderId(e.target.value)}
              className="w-full h-10 bg-white border border-slate-300 rounded-lg px-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            >
              {responders.map((resp) => (
                <option key={resp.responderId} value={resp.responderId}>
                  {resp.label} ({resp.responderId})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="text-xs text-slate-500">
            {isPartitioned
              ? 'Queued locally until link restores.'
              : 'Dispatched via simulated network link.'}
          </span>
          <Button
            variant="navy"
            disabled={isBusy}
            onClick={() =>
              onSubmitAction({
                coordinatorId: coordinator.id,
                incidentId: selectedIncidentId,
                responderId: selectedResponderId,
                eventType: selectedEventType,
              })
            }
          >
            {isPartitioned ? 'Record Provisional Claim' : 'Send Event'}
          </Button>
        </div>
      </div>

      {/* Coordinator Local Event History */}
      <div className="pt-4 border-t border-slate-200/80 space-y-2 flex-1">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-[#0F1E36]">Local Event History</h3>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {coordinator.localEventHistory.length} events
          </span>
        </div>

        {coordinator.localEventHistory.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">
            No local events recorded by {coordinator.id} yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto pr-1">
            {coordinator.localEventHistory.map((record) => (
              <div key={record.localRecordId} className="py-2 text-xs space-y-0.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-blue-700 font-medium">
                    #{record.event.localSequence} · {record.event.eventType}{' '}
                    {record.event.incidentId} → {record.event.responderId}
                  </span>
                  <span className="font-mono text-slate-500 tabular-nums">
                    Step {record.recordedAtStep} · base v{record.event.baseEpoch}
                  </span>
                </div>
                <p className="text-slate-600">{record.note}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </Panel>
  );
}

export function CoordinatorCardsDeck({
  coordinators,
  responders,
  isBusy,
  onSubmitAction,
}: CoordinatorCardsDeckProps) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-stretch">
      {coordinators.map((coord, idx) => (
        <SingleCoordinatorCard
          key={coord.id}
          coordinator={coord}
          responders={responders}
          defaultResponderId={responders[idx % responders.length]?.responderId ?? 'resp-alpha'}
          isBusy={isBusy}
          onSubmitAction={onSubmitAction}
        />
      ))}
    </div>
  );
}
