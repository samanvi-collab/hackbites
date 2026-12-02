import {AlertTriangle, Calculator} from 'lucide-react';
import {useCallback, useEffect, useState} from 'react';
import type {
  ApproachMetricsSnapshot,
  ExperimentConfig,
  ExperimentSuiteResult,
  MetricDefinition,
  ModuleDescriptor,
} from '../../shared/types.ts';
import {fetchExperimentState, runComparisonExperiment} from '../api/simulationClient.ts';
import {ComparisonCharts} from '../components/experiments/ComparisonCharts.tsx';
import {ExperimentControlsBar} from '../components/experiments/ExperimentControlsBar.tsx';
import {ExperimentRunsTable} from '../components/experiments/ExperimentRunsTable.tsx';
import {Panel} from '../components/ui/Panel.tsx';
import {SectionHeader} from '../components/ui/SectionHeader.tsx';

interface EvaluationMetricsSectionProps {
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

function formatMetricValue(
  key: MetricDefinition['key'],
  snapshot: ApproachMetricsSnapshot
): string {
  const val = snapshot[key];
  if (val === null) {
    return 'Unresolved (N/A)';
  }
  if (
    key === 'conflictingOwnershipRate' ||
    key === 'staleAcceptanceErrorRate' ||
    key === 'duplicateTransitionRate' ||
    key === 'validAcceptanceRejectionRate'
  ) {
    return `${val}%`;
  }
  if (key === 'convergenceTimeSteps') {
    return `${val} steps`;
  }
  return String(val);
}

export function EvaluationMetricsSection({module}: EvaluationMetricsSectionProps) {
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
        error instanceof Error ? error.message : 'Unable to load evaluation metrics.'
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
        error instanceof Error ? error.message : 'Unable to run evaluation experiment.'
      );
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. Experiment Configuration Strip */}
      <Panel className="space-y-4">
        <SectionHeader
          index={module.index}
          title={module.title}
          description={module.summary}
          action={
            suite ? (
              <span className="font-mono text-xs text-slate-500">
                {suite.runs.length} {suite.runs.length === 1 ? 'run' : 'runs'} ·{' '}
                {suite.config.seed}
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
          <p className="text-sm text-slate-500">Computing measured evaluation metrics...</p>
        </Panel>
      ) : (
        <>
          {/* 2. Metric Charts */}
          <Panel className="space-y-4">
            <SectionHeader
              title="Measured Evaluation Charts"
              description="Visual summary of all seven measured metrics across identical network conditions. No fabricated improvements are injected."
            />
            <ComparisonCharts
              approachA={suite.aggregate.approachA}
              approachB={suite.aggregate.approachB}
            />
          </Panel>

          {/* 3. Seven Metric Definitions, Formulas & Measured Aggregates */}
          <Panel className="space-y-4">
            <SectionHeader
              title="Metric Definitions, Formulas, and Measured Aggregates"
              description={suite.baselineDisclaimer}
              action={
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <Calculator className="w-4 h-4 text-blue-600" aria-hidden="true" />
                  <span>7 verified metrics</span>
                </div>
              }
            />

            <div className="divide-y divide-slate-200/80">
              {suite.metricDefinitions.map((metric) => {
                const aText = formatMetricValue(metric.key, suite.aggregate.approachA);
                const bText = formatMetricValue(metric.key, suite.aggregate.approachB);

                return (
                  <div
                    key={metric.key}
                    className="py-4 first:pt-1 last:pb-1 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center"
                  >
                    <div className="lg:col-span-7 space-y-2">
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-mono text-xs text-blue-600 font-semibold tabular-nums">
                          {metric.index}
                        </span>
                        <h3 className="text-sm font-semibold text-[#0F1E36]">
                          {metric.name}
                        </h3>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {metric.definition}
                      </p>
                      <p className="font-mono text-xs text-[#0F1E36] bg-slate-50/90 border border-slate-200/80 rounded-xl px-3 py-2">
                        Formula: {metric.formula}
                      </p>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        {metric.interpretationNote}
                      </p>
                    </div>

                    <div className="lg:col-span-5 grid grid-cols-2 divide-x divide-slate-200/80 bg-slate-50/70 border border-slate-200/90 rounded-xl">
                      <div className="px-4 py-3.5 space-y-1">
                        <div className="text-xs font-medium text-slate-500">Approach A (Baseline)</div>
                        <div className="font-mono text-lg font-bold text-amber-700 tabular-nums">
                          {aText}
                        </div>
                      </div>
                      <div className="px-4 py-3.5 space-y-1">
                        <div className="text-xs font-medium text-slate-500">Approach B (Versioned)</div>
                        <div className="font-mono text-lg font-bold text-blue-700 tabular-nums">
                          {bText}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </Panel>

          {/* 4. Multi-Run Results Table */}
          <Panel className="space-y-4">
            <SectionHeader
              title="Individual Simulation Run Breakdown"
              description={`Raw per-run measurements for all ${suite.runs.length} seeded runs.`}
            />
            <ExperimentRunsTable runs={suite.runs} />
          </Panel>
        </>
      )}
    </div>
  );
}
