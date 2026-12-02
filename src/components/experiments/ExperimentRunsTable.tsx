import type {ExperimentRunResult} from '../../../shared/types.ts';

interface ExperimentRunsTableProps {
  runs: readonly ExperimentRunResult[];
}

export function ExperimentRunsTable({runs}: ExperimentRunsTableProps) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200/80">
      <table className="w-full text-left border-collapse text-xs">
        <thead>
          <tr className="bg-slate-50/90 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            <th className="py-2.5 px-3">Run</th>
            <th className="py-2.5 px-3">Seed</th>
            <th className="py-2.5 px-3">Network Trace</th>
            <th className="py-2.5 px-3">A: Stale / Dup</th>
            <th className="py-2.5 px-3">A: Violations / Ignored</th>
            <th className="py-2.5 px-3">B: Stale / Dup</th>
            <th className="py-2.5 px-3">B: Unresolved</th>
            <th className="py-2.5 px-3 text-right">Convergence</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 tabular-nums bg-white">
          {runs.map((run) => (
            <tr key={run.runSeed} className="hover:bg-slate-50/70">
              <td className="py-2.5 px-3 font-mono text-xs text-blue-700 font-semibold whitespace-nowrap">
                #{run.runIndex}
              </td>
              <td className="py-2.5 px-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                {run.runSeed}
              </td>
              <td className="py-2.5 px-3 text-xs text-slate-600 font-mono">
                {run.deliveredPackets} del · {run.droppedPackets} drop · {run.duplicatePackets} dup ·{' '}
                {run.outOfOrderPackets} ooo
              </td>
              <td className="py-2.5 px-3 font-mono text-xs text-amber-700 font-medium whitespace-nowrap">
                {run.approachA.staleAcceptanceErrorRate}% / {run.approachA.duplicateTransitionRate}%
              </td>
              <td className="py-2.5 px-3 font-mono text-xs text-amber-700 font-medium">
                {run.approachA.simultaneousCommittedOwnershipViolations} viol ·{' '}
                {run.approachA.raw.silentlyIgnoredClaimsCount} ign
              </td>
              <td className="py-2.5 px-3 font-mono text-xs text-blue-700 font-medium whitespace-nowrap">
                {run.approachB.staleAcceptanceErrorRate}% / {run.approachB.duplicateTransitionRate}%
              </td>
              <td className="py-2.5 px-3 font-mono text-xs text-[#0F1E36] font-medium whitespace-nowrap">
                {run.approachB.unresolvedConflicts}
              </td>
              <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-700 whitespace-nowrap">
                {run.approachA.convergenceTimeSteps !== null
                  ? `${run.approachA.convergenceTimeSteps}s`
                  : 'N/A'}{' '}
                vs{' '}
                {run.approachB.convergenceTimeSteps !== null
                  ? `${run.approachB.convergenceTimeSteps}s`
                  : 'Halted'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
