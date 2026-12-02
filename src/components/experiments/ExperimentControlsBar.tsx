import {Play} from 'lucide-react';
import type {ExperimentConfig, ExperimentScenarioProfile} from '../../../shared/types.ts';
import {Button} from '../ui/Button.tsx';

interface ExperimentControlsBarProps {
  config: ExperimentConfig;
  isRunning: boolean;
  onChange: (next: ExperimentConfig) => void;
  onRun: () => void;
}

export function ExperimentControlsBar({
  config,
  isRunning,
  onChange,
  onRun,
}: ExperimentControlsBarProps) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="space-y-1.5">
          <label htmlFor="exp-profile" className="block text-xs font-medium text-slate-700">
            Workload Profile
          </label>
          <select
            id="exp-profile"
            value={config.scenarioProfile}
            disabled={isRunning}
            onChange={(e) =>
              onChange({
                ...config,
                scenarioProfile: e.target.value as ExperimentScenarioProfile,
              })
            }
            className="w-full h-10 bg-white border border-slate-300 rounded-lg px-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          >
            <option value="mixed_partition_stress">
              Mixed Partition + Stale + Handoff Stress
            </option>
            <option value="partition_dual_accept">
              Flood Partition Split-Accept Drill
            </option>
            <option value="reordered_handoff_and_stale">
              Out-of-Order Handoff &amp; Stale Delivery
            </option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="exp-seed" className="block text-xs font-medium text-slate-700">
            Experiment Seed
          </label>
          <input
            id="exp-seed"
            type="text"
            value={config.seed}
            disabled={isRunning}
            onChange={(e) => onChange({...config, seed: e.target.value})}
            className="w-full h-10 bg-white border border-slate-300 rounded-lg px-2.5 font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>

        <div className="space-y-1.5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="exp-runs" className="font-medium text-slate-700">
              Simulation Runs
            </label>
            <span className="font-mono text-blue-700 font-semibold tabular-nums">
              {config.runCount} {config.runCount === 1 ? 'run' : 'runs'}
            </span>
          </div>
          <div className="h-10 flex items-center">
            <input
              id="exp-runs"
              type="range"
              min={1}
              max={20}
              step={1}
              value={config.runCount}
              disabled={isRunning}
              onChange={(e) => onChange({...config, runCount: Number(e.target.value)})}
              className="w-full accent-blue-600 cursor-pointer"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="exp-resolve-mode" className="block text-xs font-medium text-slate-700">
            Human Resolution Mode (Approach B)
          </label>
          <select
            id="exp-resolve-mode"
            value={config.autoResolveConflicts ? 'auto' : 'manual'}
            disabled={isRunning}
            onChange={(e) =>
              onChange({...config, autoResolveConflicts: e.target.value === 'auto'})
            }
            className="w-full h-10 bg-white border border-slate-300 rounded-lg px-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          >
            <option value="auto">Authorised resolution (+1 step after conflict)</option>
            <option value="manual">Leave conflicts UNRESOLVED</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50/70 border border-slate-200/80 rounded-xl p-4">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="exp-delay" className="font-medium text-slate-700">
              Message Delay
            </label>
            <span className="font-mono text-blue-700 font-semibold tabular-nums">
              0–{config.messageDelaySteps}{' '}
              {config.messageDelaySteps === 1 ? 'step' : 'steps'}
            </span>
          </div>
          <input
            id="exp-delay"
            type="range"
            min={0}
            max={5}
            step={1}
            value={config.messageDelaySteps}
            disabled={isRunning}
            onChange={(e) =>
              onChange({...config, messageDelaySteps: Number(e.target.value)})
            }
            className="w-full accent-blue-600 cursor-pointer"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="exp-drop" className="font-medium text-slate-700">
              Drop Probability
            </label>
            <span className="font-mono text-blue-700 font-semibold tabular-nums">
              {Math.round(config.dropProbability * 100)}%
            </span>
          </div>
          <input
            id="exp-drop"
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(config.dropProbability * 100)}
            disabled={isRunning}
            onChange={(e) =>
              onChange({...config, dropProbability: Number(e.target.value) / 100})
            }
            className="w-full accent-blue-600 cursor-pointer"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="exp-dup" className="font-medium text-slate-700">
              Duplicate Probability
            </label>
            <span className="font-mono text-blue-700 font-semibold tabular-nums">
              {Math.round(config.duplicateProbability * 100)}%
            </span>
          </div>
          <input
            id="exp-dup"
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(config.duplicateProbability * 100)}
            disabled={isRunning}
            onChange={(e) =>
              onChange({...config, duplicateProbability: Number(e.target.value) / 100})
            }
            className="w-full accent-blue-600 cursor-pointer"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <p className="text-xs text-slate-500">
          Both Approach A and Approach B execute against the identical packet schedule per run.
        </p>
        <Button
          variant="navy"
          disabled={isRunning || config.seed.trim().length === 0}
          onClick={onRun}
        >
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isRunning ? 'Running Experiment...' : 'Run Experiment'}</span>
        </Button>
      </div>
    </div>
  );
}
