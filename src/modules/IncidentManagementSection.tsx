import {AlertTriangle, Plus} from 'lucide-react';
import {useCallback, useEffect, useState} from 'react';
import type {
  Incident,
  IncidentPriority,
  ModuleDescriptor,
} from '../../shared/types.ts';
import {createIncident, fetchIncidents} from '../api/simulationClient.ts';
import {Button} from '../components/ui/Button.tsx';
import {Panel} from '../components/ui/Panel.tsx';
import {SectionHeader} from '../components/ui/SectionHeader.tsx';
import {StatusIndicator} from '../components/ui/StatusIndicator.tsx';
import type {StatusTone} from '../components/ui/StatusIndicator.tsx';

interface IncidentManagementSectionProps {
  module: ModuleDescriptor;
  syncToken: number;
  onStateChanged: () => void;
}

function getStatusTone(status: Incident['status']): StatusTone {
  switch (status) {
    case 'COMMITTED':
      return 'nominal';
    case 'UNRESOLVED':
      return 'critical';
    case 'UNASSIGNED':
      return 'neutral';
  }
}

function getPriorityTone(priority: IncidentPriority): StatusTone {
  switch (priority) {
    case 'CRITICAL':
      return 'critical';
    case 'HIGH':
      return 'warning';
    case 'MODERATE':
      return 'info';
  }
}

export function IncidentManagementSection({
  module,
  syncToken,
  onStateChanged,
}: IncidentManagementSectionProps) {
  const [incidents, setIncidents] = useState<readonly Incident[]>([]);
  const [selectedId, setSelectedId] = useState<string>('INC-101');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [showCreateForm, setShowCreateForm] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [newTitle, setNewTitle] = useState<string>('');
  const [newDescription, setNewDescription] = useState<string>('');
  const [newLocation, setNewLocation] = useState<string>('');
  const [newPriority, setNewPriority] = useState<IncidentPriority>('HIGH');

  const loadIncidents = useCallback(async () => {
    setErrorMessage(null);
    try {
      const list = await fetchIncidents();
      setIncidents(list);
      setSelectedId((prev) =>
        list.some((item) => item.incidentId === prev)
          ? prev
          : (list[0]?.incidentId ?? '')
      );
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to load incidents from backend.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadIncidents();
  }, [loadIncidents, syncToken]);

  const handleCreateIncident = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const created = await createIncident({
        title: newTitle,
        description: newDescription,
        priority: newPriority,
        location: newLocation,
      });
      setNewTitle('');
      setNewDescription('');
      setNewLocation('');
      setShowCreateForm(false);
      await loadIncidents();
      setSelectedId(created.incidentId);
      onStateChanged();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to create incident.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedIncident =
    incidents.find((item) => item.incidentId === selectedId) ?? incidents[0] ?? null;

  return (
    <div className="space-y-5">
      <Panel className="space-y-4">
        <SectionHeader
          index={module.index}
          title={module.title}
          description={module.summary}
          action={
            <Button
              variant="navy"
              onClick={() => setShowCreateForm((prev) => !prev)}
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{showCreateForm ? 'Close Form' : 'New Incident'}</span>
            </Button>
          }
        />

        {errorMessage ? (
          <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 flex items-center gap-2.5 text-sm text-rose-800">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        {showCreateForm ? (
          <form
            onSubmit={(e) => {
              void handleCreateIncident(e);
            }}
            className="bg-slate-50/70 border border-slate-200/90 rounded-2xl p-4 sm:p-5 space-y-4"
          >
            <h3 className="text-sm font-semibold text-[#0F1E36]">
              Register New Emergency Drill Incident
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label htmlFor="inc-title" className="block text-xs font-medium text-slate-700">
                  Title
                </label>
                <input
                  id="inc-title"
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. West Canal Lock Gate Jam"
                  className="w-full h-10 bg-white border border-slate-300 rounded-lg px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="inc-location" className="block text-xs font-medium text-slate-700">
                  Location / Sector
                </label>
                <input
                  id="inc-location"
                  type="text"
                  required
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  placeholder="e.g. Sector West-2"
                  className="w-full h-10 bg-white border border-slate-300 rounded-lg px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="inc-priority" className="block text-xs font-medium text-slate-700">
                  Priority
                </label>
                <select
                  id="inc-priority"
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value as IncidentPriority)}
                  className="w-full h-10 bg-white border border-slate-300 rounded-lg px-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                >
                  <option value="CRITICAL">CRITICAL</option>
                  <option value="HIGH">HIGH</option>
                  <option value="MODERATE">MODERATE</option>
                </select>
              </div>
            </div>
            <div className="space-y-1">
              <label htmlFor="inc-desc" className="block text-xs font-medium text-slate-700">
                Operational Description
              </label>
              <textarea
                id="inc-desc"
                rows={2}
                required
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Describe incident scope and required responder capability..."
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                onClick={() => setShowCreateForm(false)}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button type="submit" variant="navy" disabled={isSubmitting}>
                {isSubmitting ? 'Registering...' : 'Create Incident'}
              </Button>
            </div>
          </form>
        ) : null}

        {isLoading ? (
          <p className="text-sm text-slate-500">Loading incidents from backend...</p>
        ) : incidents.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            No incidents registered. Create an incident above to begin.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200/80">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-2.5 px-3">Incident ID</th>
                  <th className="py-2.5 px-3">Title &amp; Location</th>
                  <th className="py-2.5 px-3">Priority</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Committed Owner</th>
                  <th className="py-2.5 px-3">Epoch</th>
                  <th className="py-2.5 px-3 text-right">History</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {incidents.map((inc) => {
                  const isSelected = selectedIncident?.incidentId === inc.incidentId;
                  return (
                    <tr
                      key={inc.incidentId}
                      onClick={() => setSelectedId(inc.incidentId)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-blue-50/80' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="py-2.5 px-3 font-mono text-xs text-blue-700 font-semibold whitespace-nowrap">
                        {inc.incidentId}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-[#0F1E36]">{inc.title}</div>
                        <div className="text-xs text-slate-500">{inc.location}</div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <StatusIndicator
                          tone={getPriorityTone(inc.priority)}
                          label={inc.priority}
                        />
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <StatusIndicator
                          tone={getStatusTone(inc.status)}
                          label={inc.status}
                        />
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {inc.committedOwnerId ?? 'Unassigned'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        v{inc.ownershipEpoch}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {inc.eventHistory.length}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {/* Selected Incident Details & Append-Only Event History */}
      {selectedIncident ? (
        <Panel className="space-y-5">
          <SectionHeader
            title={`${selectedIncident.incidentId}: ${selectedIncident.title}`}
            description={selectedIncident.description}
            action={
              <StatusIndicator
                tone={getStatusTone(selectedIncident.status)}
                label={selectedIncident.status}
              />
            }
          />

          <div className="grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-slate-200/80 border border-slate-200/80 rounded-xl bg-slate-50/50 text-xs">
            <div className="px-4 py-3">
              <div className="text-slate-500">Location</div>
              <div className="mt-1 text-sm font-medium text-[#0F1E36]">
                {selectedIncident.location}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-slate-500">Priority</div>
              <div className="mt-1">
                <StatusIndicator
                  tone={getPriorityTone(selectedIncident.priority)}
                  label={selectedIncident.priority}
                />
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-slate-500">Committed Owner</div>
              <div className="mt-1 font-mono text-sm text-[#0F1E36]">
                {selectedIncident.committedOwnerId ?? 'None (Unassigned)'}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-slate-500">Ownership Epoch</div>
              <div className="mt-1 font-mono text-sm text-blue-700 font-semibold tabular-nums">
                v{selectedIncident.ownershipEpoch}
              </div>
            </div>
          </div>

          {selectedIncident.provisionalClaims.length > 0 ? (
            <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 space-y-2">
              <div className="text-xs font-semibold text-amber-800">
                Buffered Provisional Claims (Not Globally Committed)
              </div>
              <div className="divide-y divide-amber-200/60 text-xs">
                {selectedIncident.provisionalClaims.map((claim) => (
                  <div key={claim.claimId} className="py-1.5 flex flex-wrap gap-3 font-mono">
                    <span className="text-[#0F1E36] font-medium">{claim.event.coordinatorId}</span>
                    <span className="text-amber-800">
                      {claim.event.eventType} {claim.event.responderId}
                    </span>
                    <span className="text-slate-600">baseEpoch v{claim.event.baseEpoch}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0F1E36]">
                Append-Only Event History
              </h3>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {selectedIncident.eventHistory.length}{' '}
                {selectedIncident.eventHistory.length === 1 ? 'entry' : 'entries'}
              </span>
            </div>

            {selectedIncident.eventHistory.length === 0 ? (
              <p className="text-sm text-slate-500 py-3">
                No ownership events recorded for {selectedIncident.incidentId} yet.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200/80">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/90 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      <th className="py-2.5 px-3">Audit ID</th>
                      <th className="py-2.5 px-3">Kind / Type</th>
                      <th className="py-2.5 px-3">Actor / Responder</th>
                      <th className="py-2.5 px-3">Classification</th>
                      <th className="py-2.5 px-3">Epoch</th>
                      <th className="py-2.5 px-3">Outcome Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {selectedIncident.eventHistory.map((entry) => (
                      <tr key={entry.auditId} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-mono text-xs text-blue-700 font-semibold whitespace-nowrap align-top">
                          <div>{entry.auditId}</div>
                          {entry.eventId ? (
                            <div className="text-slate-500 font-normal">{entry.eventId}</div>
                          ) : null}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs text-[#0F1E36] whitespace-nowrap align-top">
                          <div>{entry.kind}</div>
                          {entry.eventType ? (
                            <div className="text-slate-500">{entry.eventType}</div>
                          ) : null}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs text-slate-700 whitespace-nowrap align-top">
                          <div>{entry.coordinatorId}</div>
                          <div className="text-slate-500">
                            {entry.responderId ?? 'None'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs text-[#0F1E36] whitespace-nowrap align-top">
                          {entry.classification ?? 'PROVISIONAL'}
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
          </div>
        </Panel>
      ) : null}
    </div>
  );
}
