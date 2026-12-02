import {AlertTriangle} from 'lucide-react';
import {useCallback, useEffect, useMemo, useState} from 'react';
import type {
  AuditRecordKind,
  ModuleDescriptor,
  NetworkSimulationSnapshot,
  OwnershipAuditEntry,
} from '../../shared/types.ts';
import {fetchNetworkSimulationState} from '../api/simulationClient.ts';
import {Panel} from '../components/ui/Panel.tsx';
import {SectionHeader} from '../components/ui/SectionHeader.tsx';
import {StatusIndicator} from '../components/ui/StatusIndicator.tsx';

interface EventHistorySectionProps {
  module: ModuleDescriptor;
  syncToken: number;
}

type KindFilter = 'ALL' | AuditRecordKind;

export function EventHistorySection({module, syncToken}: EventHistorySectionProps) {
  const [snapshot, setSnapshot] = useState<NetworkSimulationSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [incidentFilter, setIncidentFilter] = useState<string>('ALL');
  const [kindFilter, setKindFilter] = useState<KindFilter>('ALL');

  const loadState = useCallback(async () => {
    setErrorMessage(null);
    try {
      const data = await fetchNetworkSimulationState();
      setSnapshot(data);
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to load audit timeline.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState, syncToken]);

  const allEntries: readonly OwnershipAuditEntry[] = useMemo(() => {
    if (!snapshot) {
      return [];
    }
    return snapshot.authoritativeIncidents
      .flatMap((inc) => inc.eventHistory)
      .filter((entry) => {
        if (incidentFilter !== 'ALL' && entry.incidentId !== incidentFilter) {
          return false;
        }
        if (kindFilter !== 'ALL' && entry.kind !== kindFilter) {
          return false;
        }
        return true;
      });
  }, [snapshot, incidentFilter, kindFilter]);

  return (
    <Panel className="space-y-4">
      <SectionHeader
        index={module.index}
        title={module.title}
        description={module.summary}
        action={
          snapshot ? (
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {allEntries.length} audit {allEntries.length === 1 ? 'record' : 'records'}
            </span>
          ) : undefined
        }
      />

      {errorMessage ? (
        <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 flex items-center gap-2.5 text-sm text-rose-800">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {snapshot ? (
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80">
          <div className="flex items-center gap-2">
            <label htmlFor="audit-inc-filter" className="text-xs font-medium text-slate-600">
              Incident
            </label>
            <select
              id="audit-inc-filter"
              value={incidentFilter}
              onChange={(e) => setIncidentFilter(e.target.value)}
              className="h-10 bg-white border border-slate-300 rounded-lg px-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            >
              <option value="ALL">All Incidents</option>
              {snapshot.authoritativeIncidents.map((inc) => (
                <option key={inc.incidentId} value={inc.incidentId}>
                  {inc.incidentId}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl">
            {(
              [
                ['ALL', 'All Kinds'],
                ['PROVISIONAL_CLAIM_RECORDED', 'Provisional'],
                ['EVENT_PROCESSED', 'Processed'],
                ['CONFLICT_RESOLVED', 'Resolved'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setKindFilter(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  kindFilter === key
                    ? 'bg-[#0F1E36] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#0F1E36] hover:bg-white/60'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading append-only audit ledger...</p>
      ) : allEntries.length === 0 ? (
        <p className="text-sm text-slate-500 py-6 text-center">
          No audit ledger records match the selected filters yet.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200/80">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-2.5 px-3">Audit ID</th>
                <th className="py-2.5 px-3">Incident</th>
                <th className="py-2.5 px-3">Origin / Responder</th>
                <th className="py-2.5 px-3">Status / Classification</th>
                <th className="py-2.5 px-3">Epoch</th>
                <th className="py-2.5 px-3">Audit Explanation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {allEntries.map((entry) => (
                <tr key={entry.auditId} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3 font-mono text-xs text-blue-700 font-semibold whitespace-nowrap align-top">
                    <div>{entry.auditId}</div>
                    <div className="text-slate-500 font-normal tabular-nums">t={entry.logicalTime}</div>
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
                      tone={
                        entry.classification === 'VALID'
                          ? 'nominal'
                          : entry.classification === 'CONFLICT' ||
                              entry.classification === 'UNRESOLVED'
                            ? 'critical'
                            : entry.classification === 'STALE' ||
                                entry.kind === 'PROVISIONAL_CLAIM_RECORDED'
                              ? 'warning'
                              : 'info'
                      }
                      label={entry.classification ?? 'PROVISIONAL'}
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
  );
}
