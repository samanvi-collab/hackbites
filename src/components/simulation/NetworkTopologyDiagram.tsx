import type {CoordinatorState, LinkConnectivityState, NetworkConfig} from '../../../shared/types.ts';

interface NetworkTopologyDiagramProps {
  linkState: LinkConnectivityState;
  config: NetworkConfig;
  coordinators: readonly CoordinatorState[];
  pendingCount: number;
  currentStep: number;
}

export function NetworkTopologyDiagram({
  linkState,
  config,
  coordinators,
  pendingCount,
  currentStep,
}: NetworkTopologyDiagramProps) {
  const coordA = coordinators.find((c) => c.id === 'coord-a');
  const coordB = coordinators.find((c) => c.id === 'coord-b');
  const isPartitioned = linkState === 'PARTITIONED';

  return (
    <div className="bg-slate-50/70 border border-slate-200/90 rounded-2xl p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <span className="text-xs font-semibold text-[#0F1E36]">
          Simulated Relay Topology
        </span>
        <span className="text-xs font-mono text-slate-500 tabular-nums">
          Step {currentStep} · Delay 0–{config.messageDelaySteps}s · Drop{' '}
          {Math.round(config.dropProbability * 100)}% · Dup{' '}
          {Math.round(config.duplicateProbability * 100)}%
        </span>
      </div>

      <svg
        viewBox="0 0 760 160"
        className="w-full h-auto"
        role="img"
        aria-label={`Network topology showing Coordinator A and Coordinator B ${
          isPartitioned ? 'partitioned from' : 'connected to'
        } the Authoritative State Machine`}
      >
        <title>Coordinator Network Connection Diagram</title>
        <defs>
          <filter id="topology-node-shadow" x="-8%" y="-8%" width="116%" height="124%">
            <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#0F172A" floodOpacity="0.06" />
          </filter>
        </defs>

        {/* Links from Coordinator A & B to Authoritative Hub */}
        <line
          x1={196}
          y1={48}
          x2={300}
          y2={78}
          stroke={isPartitioned ? '#D97706' : '#2563EB'}
          strokeWidth={2}
          strokeDasharray={isPartitioned ? '6 5' : undefined}
        />
        <line
          x1={564}
          y1={48}
          x2={460}
          y2={78}
          stroke={isPartitioned ? '#D97706' : '#2563EB'}
          strokeWidth={2}
          strokeDasharray={isPartitioned ? '6 5' : undefined}
        />

        {/* Peer-to-peer awareness line (broken during partition) */}
        <line
          x1={196}
          y1={36}
          x2={564}
          y2={36}
          stroke={isPartitioned ? '#DC2626' : '#059669'}
          strokeWidth={1.5}
          strokeDasharray={isPartitioned ? '4 6' : undefined}
        />

        {/* Link Status Label on top bridge */}
        <rect
          x={290}
          y={16}
          width={180}
          height={24}
          rx={8}
          fill="#FFFFFF"
          stroke={isPartitioned ? '#D97706' : '#059669'}
          strokeWidth={1.25}
          filter="url(#topology-node-shadow)"
        />
        <text
          x={380}
          y={32}
          textAnchor="middle"
          fill={isPartitioned ? '#B45309' : '#047857'}
          fontSize={11}
          fontWeight={600}
          fontFamily="IBM Plex Mono, monospace"
        >
          {isPartitioned ? 'LINK PARTITIONED' : 'LINK CONNECTED'}
        </text>

        {/* Coordinator A Node */}
        <rect
          x={16}
          y={18}
          width={180}
          height={64}
          rx={10}
          fill="#FFFFFF"
          stroke="#CBD5E1"
          strokeWidth={1.25}
          filter="url(#topology-node-shadow)"
        />
        <text
          x={28}
          y={39}
          fill="#0F1E36"
          fontSize={12}
          fontWeight={600}
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          Coordinator A
        </text>
        <text
          x={28}
          y={56}
          fill="#475569"
          fontSize={10}
          fontFamily="IBM Plex Mono, monospace"
        >
          Clock {coordA?.logicalClock ?? 0} · Outbox {coordA?.pendingOutboxCount ?? 0}
        </text>
        <text
          x={28}
          y={71}
          fill={isPartitioned ? '#B45309' : '#047857'}
          fontSize={10}
          fontWeight={600}
          fontFamily="IBM Plex Mono, monospace"
        >
          {isPartitioned ? 'ISOLATED LOCAL' : 'ONLINE'}
        </text>

        {/* Coordinator B Node */}
        <rect
          x={564}
          y={18}
          width={180}
          height={64}
          rx={10}
          fill="#FFFFFF"
          stroke="#CBD5E1"
          strokeWidth={1.25}
          filter="url(#topology-node-shadow)"
        />
        <text
          x={576}
          y={39}
          fill="#0F1E36"
          fontSize={12}
          fontWeight={600}
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          Coordinator B
        </text>
        <text
          x={576}
          y={56}
          fill="#475569"
          fontSize={10}
          fontFamily="IBM Plex Mono, monospace"
        >
          Clock {coordB?.logicalClock ?? 0} · Outbox {coordB?.pendingOutboxCount ?? 0}
        </text>
        <text
          x={576}
          y={71}
          fill={isPartitioned ? '#B45309' : '#047857'}
          fontSize={10}
          fontWeight={600}
          fontFamily="IBM Plex Mono, monospace"
        >
          {isPartitioned ? 'ISOLATED LOCAL' : 'ONLINE'}
        </text>

        {/* Authoritative Ownership State Machine Hub */}
        <rect
          x={250}
          y={74}
          width={260}
          height={68}
          rx={10}
          fill="#FFFFFF"
          stroke="#2563EB"
          strokeWidth={1.5}
          filter="url(#topology-node-shadow)"
        />
        <text
          x={380}
          y={97}
          textAnchor="middle"
          fill="#0F1E36"
          fontSize={12}
          fontWeight={600}
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          Authoritative State Machine
        </text>
        <text
          x={380}
          y={114}
          textAnchor="middle"
          fill="#1D4ED8"
          fontSize={10}
          fontWeight={500}
          fontFamily="IBM Plex Mono, monospace"
        >
          Epoch-Versioned Commit Authority
        </text>
        <text
          x={380}
          y={130}
          textAnchor="middle"
          fill="#475569"
          fontSize={10}
          fontFamily="IBM Plex Mono, monospace"
        >
          {pendingCount} pending {pendingCount === 1 ? 'message' : 'messages'} in transit
        </text>
      </svg>
    </div>
  );
}
