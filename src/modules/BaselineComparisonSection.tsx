import {AlertTriangle, GitCompare, ShieldCheck} from 'lucide-react';
import {useCallback, useEffect, useState} from 'react';
import type {
  ExperimentConfig,
  ExperimentSuiteResult,
  ModuleDescriptor,
} from '../../shared/types.ts';
import {fetchExperimentState, runComparisonExperiment} from '../api/simulationClient.ts';
import {ComparisonCharts} from '../components/experiments/ComparisonCharts.tsx';
import {ExperimentControlsBar} from '../components/experiments/ExperimentControlsBar.tsx';
import {ExperimentRunsTable} from '../components/experiments/ExperimentRunsTable.tsx';
import {MetricReadout} from '../components/ui/MetricReadout.tsx';
import {Panel} from '../components/ui/Panel.tsx';
import {SectionHeader} from '../components/ui/SectionHeader.tsx';
import {StatusIndicator} from '../components/ui/StatusIndicator.tsx';

interface BaselineComparisonSectionProps {
  module: ModuleDescriptor;
}

const DEFAULT_CONFIG: ExperimentConfig = {
  seed: 'EXP-2026-ALPHA',
  runCount: 5,
  scenarioProfile: 'mixed_partition_stress',
  messageDelaySteps: 2,
  dropProbability: 0.1,
  duplicateProbability: 0.35,
  autoResolveConflicts: true,
};

export function BaselineComparisonSection({module}: BaselineComparisonSectionProps) {
  const [suite, setSuite] = useState<ExperimentSuiteResult | null>(null);
  const [config, setConfig] = useState<ExperimentConfig>(DEFAULT_CONFIG);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadLatest = useCallback(async () => {
    setErrorMessage(null);
    try {
      const latest = await fetchExperimentState();
      setSuite(latest);
      setConfig(latest.config);
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to load baseline comparison data.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLatest();
  }, [loadLatest]);

  const handleRun = async () => {
    setIsRunning(true);
    setErrorMessage(null);
    try {
      const updated = await runComparisonExperiment(config);
      setSuite(updated);
      setConfig(updated.config);
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to execute comparison experiment.'
      );
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. Experiment Runner Controls */}
      <Panel className="space-y-4">
        <SectionHeader
          index={module.index}
          title={module.title}
          description={module.summary}
          action={
            suite ? (
              <span className="font-mono text-xs text-slate-500">
                {suite.experimentId}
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

        <ExperimentControlsBar
          config={config}
          isRunning={isRunning}
          onChange={setConfig}
          onRun={() => void handleRun()}
        />
      </Panel>

      {isLoading || !suite ? (
        <Panel>
          <p className="text-sm text-slate-500">Loading baseline comparison results...</p>
        </Panel>
      ) : (
        <>
          {/* 2. Side-by-Side Comparison Cards */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-stretch">
            {/* Approach A Card */}
            <Panel className="space-y-4 flex flex-col">
              <SectionHeader
                title="Approach A: First-Arrival-Wins Baseline"
                description={suite.baselineDisclaimer}
                action={<StatusIndicator tone="warning" label="Simplified Baseline" />}
              />

              <div className="space-y-2 text-xs sm:text-sm text-slate-600 flex-1">
                <p className="text-xs font-semibold text-[#0F1E36]">Observed Mechanism &amp; Limitations</p>
                <ul className="space-y-1.5 list-disc pl-4 marker:text-amber-600 leading-relaxed">
                  <li>First received acceptance is committed as owner without epoch checks.</li>
                  <li>Later competing acceptances are silently ignored or rejected.</li>
                  <li>No eventId deduplication or provisional vs. committed separation.</li>
                  <li>
                    Cannot guarantee safety under delayed, duplicated, or partitioned claims.
                  </li>
                </ul>
              </div>

              <div className="grid grid-cols-3 divide-x divide-slate-200/80 border border-slate-200/80 rounded-xl bg-slate-50/50">
                <div className="px-3 sm:px-4 py-3">
                  <MetricReadout
                    label="Split-Brain Violations"
                    value={suite.aggregate.approachA.simultaneousCommittedOwnershipViolations}
                    unit="total"
                  />
                </div>
                <div className="px-3 sm:px-4 py-3">
                  <MetricReadout
                    label="Silently Ignored"
                    value={suite.aggregate.approachA.raw.silentlyIgnoredClaimsCount}
                    unit="claims"
                  />
                </div>
                <div className="px-3 sm:px-4 py-3">
                  <MetricReadout
                    label="Convergence"
                    value={
                      suite.aggregate.approachA.convergenceTimeSteps !== null
                        ? suite.aggregate.approachA.convergenceTimeSteps
                        : 'N/A'
                    }
                    unit={suite.aggregate.approachA.convergenceTimeSteps !== null ? 'steps' : ''}
                  />
                </div>
              </div>
            </Panel>

            {/* Approach B Card */}
            <Panel className="space-y-4 flex flex-col">
              <SectionHeader
                title="Approach B: Versioned Conflict-Aware Ownership"
                description="Tracks ownership epochs, enforces eventId idempotency, rejects stale updates, and halts incompatible claims for authorised human resolution."
                action={<StatusIndicator tone="info" label="Tracked State Machine" />}
              />

              <div className="space-y-2 text-xs sm:text-sm text-slate-600 flex-1">
                <p className="text-xs font-semibold text-[#0F1E36]">Observed Mechanism &amp; Trade-Offs</p>
                <ul className="space-y-1.5 list-disc pl-4 marker:text-blue-600 leading-relaxed">
                  <li>Disconnected coordinators record provisional claims only (0 split-brain).</li>
                  <li>Unique eventId deduplication prevents duplicate state transitions.</li>
                  <li>Older baseEpoch messages are rejected as STALE without overwriting.</li>
                  <li>
                    Trade-off: incompatible claims pause as UNRESOLVED, adding human resolution
                    latency rather than converging immediately on arrival order.
                  </li>
                </ul>
              </div>

              <div className="grid grid-cols-3 divide-x divide-slate-200/80 border border-slate-200/80 rounded-xl bg-slate-50/50">
                <div className="px-3 sm:px-4 py-3">
                  <MetricReadout
                    label="Split-Brain Violations"
                    value={suite.aggregate.approachB.simultaneousCommittedOwnershipViolations}
                    unit="total"
                  />
                </div>
                <div className="px-3 sm:px-4 py-3">
                  <MetricReadout
                    label="Unresolved Conflicts"
                    value={suite.aggregate.approachB.unresolvedConflicts}
                    unit="halted"
                  />
                </div>
                <div className="px-3 sm:px-4 py-3">
                  <MetricReadout
                    label="Convergence"
                    value={
                      suite.aggregate.approachB.convergenceTimeSteps !== null
                        ? suite.aggregate.approachB.convergenceTimeSteps
                        : 'Halted'
                    }
                    unit={suite.aggregate.approachB.convergenceTimeSteps !== null ? 'steps' : ''}
                  />
                </div>
              </div>
            </Panel>
          </div>

          {/* 3. Charts */}
          <Panel className="space-y-4">
            <SectionHeader
              title="Measured Outcomes Comparison"
              description={`Actual aggregate measurements across ${suite.runs.length} deterministic ${suite.runs.length === 1 ? 'run' : 'runs'} (Seed: ${suite.config.seed}).`}
              action={
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <GitCompare className="w-4 h-4 text-blue-600" aria-hidden="true" />
                  <span>Identical network conditions</span>
                </div>
              }
            />
            <ComparisonCharts
              approachA={suite.aggregate.approachA}
              approachB={suite.aggregate.approachB}
            />
          </Panel>

          {/* 4. Multi-Run Results Table */}
          <Panel className="space-y-4">
            <SectionHeader
              title="Per-Run Comparison Results Table"
              description="Each row executes both Approach A and Approach B against the exact same generated packet arrival, drop, duplication, and reordering schedule."
              action={
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                  <span>Repeatable seeded runs</span>
                </div>
              }
            />
            <ExperimentRunsTable runs={suite.runs} />
          </Panel>
        </>
      )}
    </div>
  );
}
