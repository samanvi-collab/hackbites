import {AlertTriangle, ArrowRight, Link2, Unlink} from 'lucide-react';
import {useCallback, useEffect, useState} from 'react';
import type {
  CoordinatorId,
  ModuleDescriptor,
  NetworkSimulationSnapshot,
  OwnershipEventType,
} from '../../shared/types.ts';
import {
  deliverAllPendingMessages,
  disconnectNetwork,
  fetchNetworkSimulationState,
  restoreNetwork,
  submitCoordinatorAction,
} from '../api/simulationClient.ts';
import {CoordinatorCardsDeck} from '../components/simulation/CoordinatorCardsDeck.tsx';
import {Button} from '../components/ui/Button.tsx';
import {Panel} from '../components/ui/Panel.tsx';
import {SectionHeader} from '../components/ui/SectionHeader.tsx';
import {StatusIndicator} from '../components/ui/StatusIndicator.tsx';

interface CoordinatorSimulationSectionProps {
  module: ModuleDescriptor;
  syncToken: number;
  onOpenNetworkSimulator: () => void;
  onStateChanged: () => void;
}

export function CoordinatorSimulationSection({
  module,
  syncToken,
  onOpenNetworkSimulator,
  onStateChanged,
}: CoordinatorSimulationSectionProps) {
  const [snapshot, setSnapshot] = useState<NetworkSimulationSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadState = useCallback(async () => {
    setErrorMessage(null);
    try {
      const data = await fetchNetworkSimulationState();
      setSnapshot(data);
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to load coordinator simulation state.'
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
      onStateChanged();
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Coordinator simulation action failed.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleCoordinatorClaim = (params: {
    readonly coordinatorId: CoordinatorId;
    readonly incidentId: string;
    readonly responderId: string;
    readonly eventType: OwnershipEventType;
  }) => {
    void runMutation(() => submitCoordinatorAction(params));
  };

  return (
    <div className="space-y-5">
      <Panel className="space-y-4">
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
                    ? 'Coordinators Connected'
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

        {snapshot ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs font-mono text-slate-600 flex flex-wrap items-center gap-3 tabular-nums">
              <span>Step {snapshot.currentStep}</span>
              <span aria-hidden="true">·</span>
              <span>Pending Queue: {snapshot.counts.pending}</span>
              <span aria-hidden="true">·</span>
              <span>Seed: {snapshot.seed}</span>
            </div>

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
                disabled={
                  isBusy || snapshot.linkState === 'PARTITIONED' || snapshot.counts.pending === 0
                }
                onClick={() => void runMutation(deliverAllPendingMessages)}
              >
                <span>Deliver Pending ({snapshot.counts.pending})</span>
              </Button>

              <Button variant="ghost" onClick={onOpenNetworkSimulator}>
                <span>Open Network Simulator</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        ) : null}
      </Panel>

      {isLoading ? (
        <Panel>
          <p className="text-sm text-slate-500">Loading independent coordinator nodes...</p>
        </Panel>
      ) : snapshot ? (
        <CoordinatorCardsDeck
          coordinators={snapshot.coordinators}
          responders={snapshot.responders}
          isBusy={isBusy}
          onSubmitAction={handleCoordinatorClaim}
        />
      ) : null}
    </div>
  );
}
