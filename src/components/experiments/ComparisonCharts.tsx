import type {ApproachMetricsSnapshot} from '../../../shared/types.ts';

interface ComparisonChartsProps {
  approachA: ApproachMetricsSnapshot;
  approachB: ApproachMetricsSnapshot;
}

interface ChartRow {
  readonly label: string;
  readonly shortLabel: string;
  readonly aValue: number;
  readonly bValue: number;
  readonly unit: string;
}

export function ComparisonCharts({approachA, approachB}: ComparisonChartsProps) {
  const rateRows: readonly ChartRow[] = [
    {
      label: 'Conflicting Ownership Rate',
      shortLabel: 'Conflicting %',
      aValue: approachA.conflictingOwnershipRate,
      bValue: approachB.conflictingOwnershipRate,
      unit: '%',
    },
    {
      label: 'Stale Acceptance Error Rate',
      shortLabel: 'Stale Error %',
      aValue: approachA.staleAcceptanceErrorRate,
      bValue: approachB.staleAcceptanceErrorRate,
      unit: '%',
    },
    {
      label: 'Duplicate Transition Rate',
      shortLabel: 'Duplicate %',
      aValue: approachA.duplicateTransitionRate,
      bValue: approachB.duplicateTransitionRate,
      unit: '%',
    },
    {
      label: 'Valid Acceptance Rejection Rate',
      shortLabel: 'Valid Rejected %',
      aValue: approachA.validAcceptanceRejectionRate,
      bValue: approachB.validAcceptanceRejectionRate,
      unit: '%',
    },
  ];

  const countRows: readonly ChartRow[] = [
    {
      label: 'Convergence Time (steps)',
      shortLabel: 'Convergence',
      aValue: approachA.convergenceTimeSteps ?? 0,
      bValue: approachB.convergenceTimeSteps ?? 0,
      unit: 's',
    },
    {
      label: 'Unresolved Conflicts',
      shortLabel: 'Unresolved',
      aValue: approachA.unresolvedConflicts,
      bValue: approachB.unresolvedConflicts,
      unit: '',
    },
    {
      label: 'Simultaneous Ownership Violations',
      shortLabel: 'Violations',
      aValue: approachA.simultaneousCommittedOwnershipViolations,
      bValue: approachB.simultaneousCommittedOwnershipViolations,
      unit: '',
    },
  ];

  const maxCountValue = Math.max(
    4,
    ...countRows.flatMap((r) => [Math.ceil(r.aValue), Math.ceil(r.bValue)])
  );

  return (
    <div className="space-y-5">
      {/* Compact Highlight Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 border border-slate-200/90 rounded-xl bg-slate-50/60">
        <div className="px-4 py-3 space-y-1">
          <div className="text-xs font-medium text-slate-500">Split-Brain Violations</div>
          <div className="flex items-baseline gap-2 font-mono text-sm tabular-nums">
            <span className="font-bold text-amber-700">
              A: {approachA.simultaneousCommittedOwnershipViolations}
            </span>
            <span className="text-slate-300">/</span>
            <span className="font-bold text-blue-700">
              B: {approachB.simultaneousCommittedOwnershipViolations}
            </span>
          </div>
        </div>
        <div className="px-4 py-3 space-y-1">
          <div className="text-xs font-medium text-slate-500">Stale Error Rate</div>
          <div className="flex items-baseline gap-2 font-mono text-sm tabular-nums">
            <span className="font-bold text-amber-700">
              A: {approachA.staleAcceptanceErrorRate}%
            </span>
            <span className="text-slate-300">/</span>
            <span className="font-bold text-blue-700">
              B: {approachB.staleAcceptanceErrorRate}%
            </span>
          </div>
        </div>
        <div className="px-4 py-3 space-y-1">
          <div className="text-xs font-medium text-slate-500">Duplicate Transitions</div>
          <div className="flex items-baseline gap-2 font-mono text-sm tabular-nums">
            <span className="font-bold text-amber-700">
              A: {approachA.duplicateTransitionRate}%
            </span>
            <span className="text-slate-300">/</span>
            <span className="font-bold text-blue-700">
              B: {approachB.duplicateTransitionRate}%
            </span>
          </div>
        </div>
        <div className="px-4 py-3 space-y-1">
          <div className="text-xs font-medium text-slate-500">Unresolved Conflicts</div>
          <div className="flex items-baseline gap-2 font-mono text-sm tabular-nums">
            <span className="font-bold text-amber-700">A: {approachA.unresolvedConflicts}</span>
            <span className="text-slate-300">/</span>
            <span className="font-bold text-[#0F1E36]">B: {approachB.unresolvedConflicts}</span>
          </div>
        </div>
      </div>

      {/* Shared Legend */}
      <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600 font-medium">
        <div className="flex flex-wrap items-center gap-5">
          <div className="flex items-center gap-2">
            <span className="inline-block w-3 h-3 rounded-xs bg-amber-500" aria-hidden="true" />
            <span>Approach A: First-Arrival-Wins Baseline</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-block w-3 h-3 rounded-xs bg-blue-600" aria-hidden="true" />
            <span>Approach B: Versioned Conflict-Aware Ownership</span>
          </div>
        </div>
        <span className="text-xs font-mono text-slate-400">
          Identical packet schedule per run
        </span>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Chart 1: Percentage Rate Metrics (0 - 100%) */}
        <div className="bg-slate-50/70 border border-slate-200/90 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[#0F1E36]">
              Error &amp; Rejection Rates (0%–100%)
            </h3>
            <span className="text-xs font-mono text-slate-500">Measured %</span>
          </div>

          <svg
            viewBox="0 0 520 236"
            className="w-full h-auto"
            role="img"
            aria-label="Grouped bar chart comparing Approach A and Approach B percentage error and rejection rates"
          >
            <title>Percentage Error and Rejection Rates Comparison</title>
            {[0, 25, 50, 75, 100].map((tick) => {
              const y = 188 - (tick / 100) * 150;
              return (
                <g key={tick}>
                  <line
                    x1={46}
                    y1={y}
                    x2={504}
                    y2={y}
                    stroke={tick === 0 ? '#CBD5E1' : '#E2E8F0'}
                    strokeWidth={tick === 0 ? 1.25 : 1}
                    strokeDasharray={tick === 0 ? undefined : '3 3'}
                  />
                  <text
                    x={38}
                    y={y + 4}
                    textAnchor="end"
                    fill="#64748B"
                    fontSize={10}
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {tick}%
                  </text>
                </g>
              );
            })}

            {rateRows.map((row, idx) => {
              const groupCenter = 104 + idx * 112;
              const barWidth = 28;
              const aHeight = Math.max(2, (row.aValue / 100) * 150);
              const bHeight = Math.max(2, (row.bValue / 100) * 150);
              const aY = 188 - aHeight;
              const bY = 188 - bHeight;

              return (
                <g key={row.label}>
                  <rect
                    x={groupCenter - barWidth - 3}
                    y={aY}
                    width={barWidth}
                    height={aHeight}
                    rx={4}
                    fill="#F59E0B"
                  />
                  <text
                    x={groupCenter - barWidth / 2 - 3}
                    y={aY - 6}
                    textAnchor="middle"
                    fill="#B45309"
                    fontSize={10}
                    fontWeight={600}
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {row.aValue}%
                  </text>

                  <rect
                    x={groupCenter + 3}
                    y={bY}
                    width={barWidth}
                    height={bHeight}
                    rx={4}
                    fill="#2563EB"
                  />
                  <text
                    x={groupCenter + barWidth / 2 + 3}
                    y={bY - 6}
                    textAnchor="middle"
                    fill="#1D4ED8"
                    fontSize={10}
                    fontWeight={600}
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {row.bValue}%
                  </text>

                  <text
                    x={groupCenter}
                    y={214}
                    textAnchor="middle"
                    fill="#334155"
                    fontSize={11}
                    fontWeight={500}
                    fontFamily="DM Sans, sans-serif"
                  >
                    {row.shortLabel}
                  </text>
                </g>
              );
            })}
          </svg>
          <p className="text-[11px] text-slate-500">
            Lower error rates indicate fewer unsafe or redundant transitions; valid rejection rises
            when safety halts occur on conflict.
          </p>
        </div>

        {/* Chart 2: Convergence Time, Unresolved Conflicts & Split-Brain Violations */}
        <div className="bg-slate-50/70 border border-slate-200/90 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[#0F1E36]">
              Convergence Steps, Unresolved Halts &amp; Split-Brain Violations
            </h3>
            <span className="text-xs font-mono text-slate-500">Count / Steps</span>
          </div>

          <svg
            viewBox="0 0 520 236"
            className="w-full h-auto"
            role="img"
            aria-label="Grouped bar chart comparing Approach A and Approach B convergence steps, unresolved conflicts, and split-brain violations"
          >
            <title>Convergence Time, Unresolved Conflicts, and Violations Comparison</title>
            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const tickVal = Math.round(maxCountValue * ratio * 10) / 10;
              const y = 188 - ratio * 150;
              return (
                <g key={ratio}>
                  <line
                    x1={46}
                    y1={y}
                    x2={504}
                    y2={y}
                    stroke={ratio === 0 ? '#CBD5E1' : '#E2E8F0'}
                    strokeWidth={ratio === 0 ? 1.25 : 1}
                    strokeDasharray={ratio === 0 ? undefined : '3 3'}
                  />
                  <text
                    x={38}
                    y={y + 4}
                    textAnchor="end"
                    fill="#64748B"
                    fontSize={10}
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {tickVal}
                  </text>
                </g>
              );
            })}

            {countRows.map((row, idx) => {
              const groupCenter = 122 + idx * 145;
              const barWidth = 32;
              const aDisplay =
                idx === 0 && approachA.convergenceTimeSteps === null ? 'N/A' : `${row.aValue}${row.unit}`;
              const bDisplay =
                idx === 0 && approachB.convergenceTimeSteps === null ? 'N/A' : `${row.bValue}${row.unit}`;
              const aHeight = Math.max(2, (row.aValue / maxCountValue) * 150);
              const bHeight = Math.max(2, (row.bValue / maxCountValue) * 150);
              const aY = 188 - aHeight;
              const bY = 188 - bHeight;

              return (
                <g key={row.label}>
                  <rect
                    x={groupCenter - barWidth - 4}
                    y={aY}
                    width={barWidth}
                    height={aHeight}
                    rx={4}
                    fill="#F59E0B"
                  />
                  <text
                    x={groupCenter - barWidth / 2 - 4}
                    y={aY - 6}
                    textAnchor="middle"
                    fill="#B45309"
                    fontSize={10}
                    fontWeight={600}
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {aDisplay}
                  </text>

                  <rect
                    x={groupCenter + 4}
                    y={bY}
                    width={barWidth}
                    height={bHeight}
                    rx={4}
                    fill="#2563EB"
                  />
                  <text
                    x={groupCenter + barWidth / 2 + 4}
                    y={bY - 6}
                    textAnchor="middle"
                    fill="#1D4ED8"
                    fontSize={10}
                    fontWeight={600}
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {bDisplay}
                  </text>

                  <text
                    x={groupCenter}
                    y={214}
                    textAnchor="middle"
                    fill="#334155"
                    fontSize={11}
                    fontWeight={500}
                    fontFamily="DM Sans, sans-serif"
                  >
                    {row.shortLabel}
                  </text>
                </g>
              );
            })}
          </svg>
          <p className="text-[11px] text-slate-500">
            0 violations guarantees at most one committed owner per incident at every simulation step.
          </p>
        </div>
      </div>
    </div>
  );
}
