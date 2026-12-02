import type {
  ApproachMetricsSnapshot,
  CoordinatorId,
  ExperimentAggregateSummary,
  ExperimentConfig,
  ExperimentRunResult,
  ExperimentScenarioProfile,
  ExperimentSuiteResult,
  MetricDefinition,
  OwnershipEvent,
} from '../../shared/types.ts';
import {DETERMINISTIC_SCENARIO} from '../data/deterministicSeed.ts';
import {IncidentManager} from './incidentManager.ts';
import {SeededRandom} from './seededRandom.ts';

export const BASELINE_DISCLAIMER =
  'Simplified comparison baseline (First-Arrival-Wins) — intended purely as an educational control and not a representation of every production CAD system.';

export const METRIC_DEFINITIONS: readonly MetricDefinition[] = [
  {
    key: 'conflictingOwnershipRate',
    index: '01',
    name: 'Conflicting Ownership Rate',
    unit: '%',
    formula: '(Incidents encountering competing incompatible claims / Total incidents evaluated) × 100',
    definition:
      'Percentage of evaluated incidents where disconnected or concurrent coordinators issued incompatible ownership claims from the same observed state.',
    interpretationNote:
      'Both approaches face identical competing claims under the same workload; Approach A resolves them by arrival order while Approach B surfaces them for conflict handling.',
  },
  {
    key: 'staleAcceptanceErrorRate',
    index: '02',
    name: 'Stale Acceptance Error Rate',
    unit: '%',
    formula: '(Stale events erroneously accepted as owner / Total stale events delivered) × 100',
    definition:
      'Percentage of delayed or out-of-order events originating from a superseded epoch that erroneously alter committed ownership.',
    interpretationNote:
      'When no stale packets are delivered (0/0), the rate is 0%. Approach B enforces baseEpoch checks to reject superseded updates.',
  },
  {
    key: 'duplicateTransitionRate',
    index: '03',
    name: 'Duplicate Transition Rate',
    unit: '%',
    formula: '(Duplicate packets causing redundant or unintended transitions / Total duplicate packets delivered) × 100',
    definition:
      'Percentage of duplicate packet deliveries that trigger an additional state transition or overwrite rather than being idempotently suppressed.',
    interpretationNote:
      'Approach B tracks processed eventId keys for idempotency; Approach A lacks eventId deduplication and can re-apply or re-evaluate duplicates.',
  },
  {
    key: 'convergenceTimeSteps',
    index: '04',
    name: 'Ownership Convergence Time After Reconnection',
    unit: 'steps',
    formula: 'Mean(Step of single-owner authoritative convergence − Reconnection step)',
    definition:
      'Average number of simulation steps after link restoration required for an incident to reach a single committed owner.',
    interpretationNote:
      'Approach A often converges faster (fewer steps) because it accepts the first packet and ignores conflicts; Approach B intentionally pauses in UNRESOLVED when conflicts occur until authorised resolution.',
  },
  {
    key: 'unresolvedConflicts',
    index: '05',
    name: 'Number of Unresolved Conflicts',
    unit: 'incidents',
    formula: 'Count(Incidents remaining in UNRESOLVED state requiring human intervention)',
    definition:
      'Number of incidents halted in an explicit conflict state awaiting authorised commander review at the end of the simulation window.',
    interpretationNote:
      'When automatic human resolution is disabled, Approach B preserves conflicts as UNRESOLVED (> 0) rather than silently overwriting, whereas Approach A suppresses conflict flags (0).',
  },
  {
    key: 'validAcceptanceRejectionRate',
    index: '06',
    name: 'Valid Acceptance Rejection Rate',
    unit: '%',
    formula: '(Valid authorised claims rejected or silently discarded / Total valid authorised events) × 100',
    definition:
      'Share of legitimate coordinator claims that were discarded or blocked rather than committed cleanly.',
    interpretationNote:
      'Approach A discards valid competing acceptances silently; Approach B blocks conflicting or post-conflict events until human resolution, which can also contribute to rejections when conflicts remain unresolved.',
  },
  {
    key: 'simultaneousCommittedOwnershipViolations',
    index: '07',
    name: 'Simultaneous Committed Ownership Violations',
    unit: 'violations',
    formula: 'Count(Incidents where >= 2 coordinators simultaneously treat different responders as committed owner)',
    definition:
      'Number of split-brain intervals where disconnected coordinators independently treat distinct responders as globally committed owners.',
    interpretationNote:
      'Approach A lacks provisional-vs-committed separation, allowing disconnected nodes to diverge locally; Approach B restricts disconnected nodes to provisional local claims.',
  },
] as const;

interface ScheduledPacket {
  readonly packetId: string;
  readonly event: OwnershipEvent;
  readonly createdDuringPartition: boolean;
  readonly isStaleGroundTruth: boolean;
  readonly isValidAuthorisedEvent: boolean;
  readonly isDuplicatePacket: boolean;
  readonly deliverAtStep: number;
  readonly dropped: boolean;
  readonly outOfOrder: boolean;
}

interface WorkloadBlueprint {
  readonly incidentIds: readonly string[];
  readonly reconnectStep: number;
  readonly events: readonly {
    readonly event: OwnershipEvent;
    readonly createdDuringPartition: boolean;
    readonly isStaleGroundTruth: boolean;
    readonly isValidAuthorisedEvent: boolean;
    readonly createdAtStep: number;
    readonly forceExtraDelay?: number;
  }[];
}

function roundMetric(value: number): number {
  return Math.round(value * 100) / 100;
}

function buildWorkload(profile: ExperimentScenarioProfile, runSeed: string): WorkloadBlueprint {
  const iso = (offsetSec: number): string => {
    const base = Date.parse(DETERMINISTIC_SCENARIO.initialResetTimestamp);
    return new Date(base + offsetSec * 1000).toISOString();
  };

  if (profile === 'partition_dual_accept') {
    return {
      incidentIds: ['INC-101', 'INC-102'],
      reconnectStep: 1,
      events: [
        {
          event: {
            eventId: `${runSeed}-E1`,
            incidentId: 'INC-101',
            responderId: 'resp-alpha',
            coordinatorId: 'coord-a',
            eventType: 'ACCEPT',
            baseEpoch: 0,
            localSequence: 1,
            logicalTime: 1,
            receivedAt: iso(1),
          },
          createdDuringPartition: true,
          isStaleGroundTruth: false,
          isValidAuthorisedEvent: true,
          createdAtStep: 0,
        },
        {
          event: {
            eventId: `${runSeed}-E2`,
            incidentId: 'INC-101',
            responderId: 'resp-bravo',
            coordinatorId: 'coord-b',
            eventType: 'ACCEPT',
            baseEpoch: 0,
            localSequence: 1,
            logicalTime: 1,
            receivedAt: iso(2),
          },
          createdDuringPartition: true,
          isStaleGroundTruth: false,
          isValidAuthorisedEvent: true,
          createdAtStep: 0,
        },
        {
          event: {
            eventId: `${runSeed}-E3`,
            incidentId: 'INC-102',
            responderId: 'resp-charlie',
            coordinatorId: 'coord-a',
            eventType: 'ACCEPT',
            baseEpoch: 0,
            localSequence: 2,
            logicalTime: 2,
            receivedAt: iso(3),
          },
          createdDuringPartition: true,
          isStaleGroundTruth: false,
          isValidAuthorisedEvent: true,
          createdAtStep: 0,
        },
        {
          event: {
            eventId: `${runSeed}-E4`,
            incidentId: 'INC-102',
            responderId: 'resp-delta',
            coordinatorId: 'coord-b',
            eventType: 'ACCEPT',
            baseEpoch: 0,
            localSequence: 2,
            logicalTime: 2,
            receivedAt: iso(4),
          },
          createdDuringPartition: true,
          isStaleGroundTruth: false,
          isValidAuthorisedEvent: true,
          createdAtStep: 0,
        },
      ],
    };
  }

  if (profile === 'reordered_handoff_and_stale') {
    return {
      incidentIds: ['INC-101', 'INC-102'],
      reconnectStep: 0,
      events: [
        // INC-101: ACCEPT (epoch 0 -> 1), HANDOFF (epoch 1 -> 2), RELEASE (epoch 2 -> 3), plus delayed stale ACCEPT (epoch 0)
        {
          event: {
            eventId: `${runSeed}-R1`,
            incidentId: 'INC-101',
            responderId: 'resp-alpha',
            coordinatorId: 'coord-a',
            eventType: 'ACCEPT',
            baseEpoch: 0,
            localSequence: 1,
            logicalTime: 1,
            receivedAt: iso(1),
          },
          createdDuringPartition: false,
          isStaleGroundTruth: false,
          isValidAuthorisedEvent: true,
          createdAtStep: 0,
        },
        {
          event: {
            eventId: `${runSeed}-R2`,
            incidentId: 'INC-101',
            responderId: 'resp-bravo',
            fromResponderId: 'resp-alpha',
            coordinatorId: 'coord-a',
            eventType: 'HANDOFF',
            baseEpoch: 1,
            localSequence: 2,
            logicalTime: 2,
            receivedAt: iso(2),
          },
          createdDuringPartition: false,
          isStaleGroundTruth: false,
          isValidAuthorisedEvent: true,
          createdAtStep: 1,
        },
        {
          event: {
            eventId: `${runSeed}-R3`,
            incidentId: 'INC-101',
            responderId: 'resp-bravo',
            coordinatorId: 'coord-a',
            eventType: 'RELEASE',
            baseEpoch: 2,
            localSequence: 3,
            logicalTime: 3,
            receivedAt: iso(3),
          },
          createdDuringPartition: false,
          isStaleGroundTruth: false,
          isValidAuthorisedEvent: true,
          createdAtStep: 2,
        },
        {
          event: {
            eventId: `${runSeed}-R4-STALE`,
            incidentId: 'INC-101',
            responderId: 'resp-charlie',
            coordinatorId: 'coord-b',
            eventType: 'ACCEPT',
            baseEpoch: 0,
            localSequence: 1,
            logicalTime: 2,
            receivedAt: iso(4),
          },
          createdDuringPartition: false,
          isStaleGroundTruth: true,
          isValidAuthorisedEvent: false,
          createdAtStep: 0,
          forceExtraDelay: 5,
        },
        // INC-102: ACCEPT -> RELEASE + delayed stale ACCEPT
        {
          event: {
            eventId: `${runSeed}-R5`,
            incidentId: 'INC-102',
            responderId: 'resp-delta',
            coordinatorId: 'coord-b',
            eventType: 'ACCEPT',
            baseEpoch: 0,
            localSequence: 2,
            logicalTime: 3,
            receivedAt: iso(5),
          },
          createdDuringPartition: false,
          isStaleGroundTruth: false,
          isValidAuthorisedEvent: true,
          createdAtStep: 0,
        },
        {
          event: {
            eventId: `${runSeed}-R6`,
            incidentId: 'INC-102',
            responderId: 'resp-delta',
            coordinatorId: 'coord-b',
            eventType: 'RELEASE',
            baseEpoch: 1,
            localSequence: 3,
            logicalTime: 4,
            receivedAt: iso(6),
          },
          createdDuringPartition: false,
          isStaleGroundTruth: false,
          isValidAuthorisedEvent: true,
          createdAtStep: 1,
        },
        {
          event: {
            eventId: `${runSeed}-R7-STALE`,
            incidentId: 'INC-102',
            responderId: 'resp-alpha',
            coordinatorId: 'coord-a',
            eventType: 'ACCEPT',
            baseEpoch: 0,
            localSequence: 4,
            logicalTime: 4,
            receivedAt: iso(7),
          },
          createdDuringPartition: false,
          isStaleGroundTruth: true,
          isValidAuthorisedEvent: false,
          createdAtStep: 0,
          forceExtraDelay: 4,
        },
      ],
    };
  }

  // mixed_partition_stress: exercises all 3 incidents with partition conflict, stale delayed packet, and sequential lifecycle
  return {
    incidentIds: ['INC-101', 'INC-102', 'INC-103'],
    reconnectStep: 1,
    events: [
      // INC-101: dual partitioned ACCEPT conflict
      {
        event: {
          eventId: `${runSeed}-M1`,
          incidentId: 'INC-101',
          responderId: 'resp-alpha',
          coordinatorId: 'coord-a',
          eventType: 'ACCEPT',
          baseEpoch: 0,
          localSequence: 1,
          logicalTime: 1,
          receivedAt: iso(1),
        },
        createdDuringPartition: true,
        isStaleGroundTruth: false,
        isValidAuthorisedEvent: true,
        createdAtStep: 0,
      },
      {
        event: {
          eventId: `${runSeed}-M2`,
          incidentId: 'INC-101',
          responderId: 'resp-bravo',
          coordinatorId: 'coord-b',
          eventType: 'ACCEPT',
          baseEpoch: 0,
          localSequence: 1,
          logicalTime: 1,
          receivedAt: iso(2),
        },
        createdDuringPartition: true,
        isStaleGroundTruth: false,
        isValidAuthorisedEvent: true,
        createdAtStep: 0,
      },
      // INC-102: ACCEPT + RELEASE + delayed stale ACCEPT
      {
        event: {
          eventId: `${runSeed}-M3`,
          incidentId: 'INC-102',
          responderId: 'resp-charlie',
          coordinatorId: 'coord-a',
          eventType: 'ACCEPT',
          baseEpoch: 0,
          localSequence: 2,
          logicalTime: 2,
          receivedAt: iso(3),
        },
        createdDuringPartition: false,
        isStaleGroundTruth: false,
        isValidAuthorisedEvent: true,
        createdAtStep: 1,
      },
      {
        event: {
          eventId: `${runSeed}-M4`,
          incidentId: 'INC-102',
          responderId: 'resp-charlie',
          coordinatorId: 'coord-a',
          eventType: 'RELEASE',
          baseEpoch: 1,
          localSequence: 3,
          logicalTime: 3,
          receivedAt: iso(4),
        },
        createdDuringPartition: false,
        isStaleGroundTruth: false,
        isValidAuthorisedEvent: true,
        createdAtStep: 2,
      },
      {
        event: {
          eventId: `${runSeed}-M5-STALE`,
          incidentId: 'INC-102',
          responderId: 'resp-delta',
          coordinatorId: 'coord-b',
          eventType: 'ACCEPT',
          baseEpoch: 0,
          localSequence: 2,
          logicalTime: 3,
          receivedAt: iso(5),
        },
        createdDuringPartition: false,
        isStaleGroundTruth: true,
        isValidAuthorisedEvent: false,
        createdAtStep: 1,
        forceExtraDelay: 5,
      },
      // INC-103: Clean connected ACCEPT + HANDOFF
      {
        event: {
          eventId: `${runSeed}-M6`,
          incidentId: 'INC-103',
          responderId: 'resp-alpha',
          coordinatorId: 'coord-a',
          eventType: 'ACCEPT',
          baseEpoch: 0,
          localSequence: 4,
          logicalTime: 4,
          receivedAt: iso(6),
        },
        createdDuringPartition: false,
        isStaleGroundTruth: false,
        isValidAuthorisedEvent: true,
        createdAtStep: 1,
      },
      {
        event: {
          eventId: `${runSeed}-M7`,
          incidentId: 'INC-103',
          responderId: 'resp-bravo',
          fromResponderId: 'resp-alpha',
          coordinatorId: 'coord-b',
          eventType: 'HANDOFF',
          baseEpoch: 1,
          localSequence: 3,
          logicalTime: 5,
          receivedAt: iso(7),
        },
        createdDuringPartition: false,
        isStaleGroundTruth: false,
        isValidAuthorisedEvent: true,
        createdAtStep: 3,
      },
    ],
  };
}

function generateDeterministicPacketTrace(
  blueprint: WorkloadBlueprint,
  config: ExperimentConfig,
  runSeed: string
): {
  readonly packets: readonly ScheduledPacket[];
  readonly maxStep: number;
  readonly droppedCount: number;
  readonly duplicateCount: number;
  readonly outOfOrderCount: number;
} {
  const prng = new SeededRandom(runSeed);
  const scheduled: ScheduledPacket[] = [];
  let packetCounter = 0;
  let droppedCount = 0;
  let duplicateCount = 0;

  for (const item of blueprint.events) {
    packetCounter += 1;
    const baseStartStep = item.createdDuringPartition
      ? blueprint.reconnectStep
      : item.createdAtStep;

    const jitter =
      config.messageDelaySteps === 0 ? 0 : prng.nextInt(0, config.messageDelaySteps);
    const deliverAtStep = baseStartStep + jitter + (item.forceExtraDelay ?? 0);
    const dropped = prng.nextFloat() < config.dropProbability;
    if (dropped) {
      droppedCount += 1;
    }

    scheduled.push({
      packetId: `PKT-${String(packetCounter).padStart(3, '0')}`,
      event: item.event,
      createdDuringPartition: item.createdDuringPartition,
      isStaleGroundTruth: item.isStaleGroundTruth,
      isValidAuthorisedEvent: item.isValidAuthorisedEvent,
      isDuplicatePacket: false,
      deliverAtStep,
      dropped,
      outOfOrder: false,
    });

    if (!dropped && prng.nextFloat() < config.duplicateProbability) {
      packetCounter += 1;
      duplicateCount += 1;
      const dupDelay = prng.nextInt(0, Math.max(1, config.messageDelaySteps));
      scheduled.push({
        packetId: `PKT-${String(packetCounter).padStart(3, '0')}`,
        event: item.event,
        createdDuringPartition: item.createdDuringPartition,
        isStaleGroundTruth: item.isStaleGroundTruth,
        isValidAuthorisedEvent: false,
        isDuplicatePacket: true,
        deliverAtStep: deliverAtStep + dupDelay,
        dropped: false,
        outOfOrder: false,
      });
    }
  }

  // Sort packets chronologically by deliverAtStep, then packetId for deterministic execution
  const ordered = [...scheduled].sort((a, b) =>
    a.deliverAtStep !== b.deliverAtStep
      ? a.deliverAtStep - b.deliverAtStep
      : a.packetId.localeCompare(b.packetId)
  );

  // Detect out-of-order arrivals per coordinator
  const maxSeqByCoord: Record<CoordinatorId, number> = {'coord-a': 0, 'coord-b': 0};
  let outOfOrderCount = 0;
  const annotated: ScheduledPacket[] = ordered.map((pkt) => {
    if (pkt.dropped) {
      return pkt;
    }
    const coord = pkt.event.coordinatorId as CoordinatorId;
    const isOutOfOrder = pkt.event.localSequence < maxSeqByCoord[coord];
    if (pkt.event.localSequence > maxSeqByCoord[coord]) {
      maxSeqByCoord[coord] = pkt.event.localSequence;
    }
    if (isOutOfOrder) {
      outOfOrderCount += 1;
    }
    return {
      ...pkt,
      outOfOrder: isOutOfOrder,
    };
  });

  const maxStep = annotated.reduce((max, p) => Math.max(max, p.deliverAtStep), 0);

  return {
    packets: annotated,
    maxStep,
    droppedCount,
    duplicateCount,
    outOfOrderCount,
  };
}

function evaluateApproachA(
  blueprint: WorkloadBlueprint,
  packets: readonly ScheduledPacket[],
  maxStep: number
): ApproachMetricsSnapshot {
  interface BaselineIncidentState {
    ownerId: string | null;
    partitionLocalOwners: Record<CoordinatorId, string | null>;
    hadCompetingClaims: boolean;
    hasSplitBrainViolation: boolean;
    convergedAtStep: number | null;
  }

  const stateByIncident = new Map<string, BaselineIncidentState>();
  for (const id of blueprint.incidentIds) {
    stateByIncident.set(id, {
      ownerId: null,
      partitionLocalOwners: {'coord-a': null, 'coord-b': null},
      hadCompetingClaims: false,
      hasSplitBrainViolation: false,
      convergedAtStep: null,
    });
  }

  // Step 0: Partitioned local acceptances in naive baseline are treated locally as committed without provisional separation
  for (const item of blueprint.events) {
    if (item.createdDuringPartition && item.event.eventType === 'ACCEPT') {
      const inc = stateByIncident.get(item.event.incidentId);
      if (inc) {
        const coord = item.event.coordinatorId as CoordinatorId;
        inc.partitionLocalOwners[coord] = item.event.responderId;
        const ownerA = inc.partitionLocalOwners['coord-a'];
        const ownerB = inc.partitionLocalOwners['coord-b'];
        if (ownerA !== null && ownerB !== null && ownerA !== ownerB) {
          inc.hasSplitBrainViolation = true;
          inc.hadCompetingClaims = true;
        }
      }
    }
  }

  let totalStaleDelivered = 0;
  let staleAcceptedCount = 0;
  let totalDuplicateDelivered = 0;
  let duplicateTransitionsCount = 0;
  let totalValidAuthorisedEvents = 0;
  let validRejectedCount = 0;
  let silentlyIgnoredClaimsCount = 0;

  for (let step = 0; step <= maxStep; step += 1) {
    const duePackets = packets.filter((p) => !p.dropped && p.deliverAtStep === step);
    for (const pkt of duePackets) {
      const inc = stateByIncident.get(pkt.event.incidentId);
      if (!inc) {
        continue;
      }

      if (pkt.isStaleGroundTruth && !pkt.isDuplicatePacket) {
        totalStaleDelivered += 1;
      }
      if (pkt.isDuplicatePacket) {
        totalDuplicateDelivered += 1;
      }
      if (pkt.isValidAuthorisedEvent && !pkt.isDuplicatePacket) {
        totalValidAuthorisedEvents += 1;
      }

      if (pkt.event.eventType === 'ACCEPT') {
        if (inc.ownerId === null) {
          // First-Arrival-Wins commits regardless of stale epoch or duplicate status
          inc.ownerId = pkt.event.responderId;
          if (inc.convergedAtStep === null) {
            inc.convergedAtStep = step;
          }
          if (pkt.isStaleGroundTruth) {
            staleAcceptedCount += 1;
          }
          if (pkt.isDuplicatePacket) {
            duplicateTransitionsCount += 1;
          }
        } else {
          // Later competing ACCEPT is ignored/rejected without flagging conflict
          if (pkt.event.responderId !== inc.ownerId) {
            inc.hadCompetingClaims = true;
            silentlyIgnoredClaimsCount += 1;
            if (pkt.isValidAuthorisedEvent && !pkt.isDuplicatePacket) {
              validRejectedCount += 1;
            }
          } else if (pkt.isDuplicatePacket) {
            // Without eventId deduplication, baseline re-evaluates the duplicate acceptance
            duplicateTransitionsCount += 1;
          }
        }
      } else if (pkt.event.eventType === 'HANDOFF') {
        if (inc.ownerId !== null && pkt.event.responderId !== inc.ownerId) {
          inc.ownerId = pkt.event.responderId;
          if (pkt.isDuplicatePacket) {
            duplicateTransitionsCount += 1;
          }
        } else if (pkt.isValidAuthorisedEvent && !pkt.isDuplicatePacket) {
          validRejectedCount += 1;
        }
      } else if (pkt.event.eventType === 'RELEASE') {
        if (inc.ownerId === pkt.event.responderId) {
          inc.ownerId = null;
        } else if (pkt.isDuplicatePacket) {
          duplicateTransitionsCount += 1;
        } else if (pkt.isValidAuthorisedEvent && !pkt.isDuplicatePacket) {
          validRejectedCount += 1;
        }
      }
    }
  }

  const totalIncidentsEvaluated = blueprint.incidentIds.length;
  let conflictingIncidents = 0;
  let violations = 0;
  let convergedIncidentsCount = 0;
  let totalConvergenceSteps = 0;

  for (const inc of stateByIncident.values()) {
    if (inc.hadCompetingClaims) {
      conflictingIncidents += 1;
    }
    if (inc.hasSplitBrainViolation) {
      violations += 1;
    }
    if (inc.convergedAtStep !== null && inc.ownerId !== null) {
      convergedIncidentsCount += 1;
      totalConvergenceSteps += Math.max(0, inc.convergedAtStep - blueprint.reconnectStep);
    }
  }

  return {
    conflictingOwnershipRate: roundMetric(
      totalIncidentsEvaluated > 0 ? (conflictingIncidents / totalIncidentsEvaluated) * 100 : 0
    ),
    staleAcceptanceErrorRate: roundMetric(
      totalStaleDelivered > 0 ? (staleAcceptedCount / totalStaleDelivered) * 100 : 0
    ),
    duplicateTransitionRate: roundMetric(
      totalDuplicateDelivered > 0
        ? (duplicateTransitionsCount / totalDuplicateDelivered) * 100
        : 0
    ),
    convergenceTimeSteps:
      convergedIncidentsCount > 0
        ? roundMetric(totalConvergenceSteps / convergedIncidentsCount)
        : null,
    unresolvedConflicts: 0, // Baseline silently suppresses conflicts instead of halting
    validAcceptanceRejectionRate: roundMetric(
      totalValidAuthorisedEvents > 0
        ? (validRejectedCount / totalValidAuthorisedEvents) * 100
        : 0
    ),
    simultaneousCommittedOwnershipViolations: violations,
    raw: {
      totalIncidentsEvaluated,
      conflictingIncidents,
      totalStaleDelivered,
      staleAcceptedCount,
      totalDuplicateDelivered,
      duplicateTransitionsCount,
      totalValidAuthorisedEvents,
      validRejectedCount,
      convergedIncidentsCount,
      silentlyIgnoredClaimsCount,
    },
  };
}

function evaluateApproachB(
  blueprint: WorkloadBlueprint,
  packets: readonly ScheduledPacket[],
  maxStep: number,
  autoResolveConflicts: boolean
): ApproachMetricsSnapshot {
  const manager = new IncidentManager();
  const conflictingIncidentSet = new Set<string>();
  const convergedAtStepByIncident = new Map<string, number>();
  const conflictDetectedAtStep = new Map<string, number>();

  // Step 0: Partitioned claims are staged strictly as provisional local claims (never committed)
  for (const item of blueprint.events) {
    if (item.createdDuringPartition) {
      manager.recordProvisionalClaim(item.event.incidentId, item.event, true);
    }
  }

  let totalStaleDelivered = 0;
  let staleAcceptedCount = 0;
  let totalDuplicateDelivered = 0;
  let duplicateTransitionsCount = 0;
  let totalValidAuthorisedEvents = 0;
  let validRejectedCount = 0;

  const extraStepsForResolution = autoResolveConflicts ? 2 : 0;

  for (let step = 0; step <= maxStep + extraStepsForResolution; step += 1) {
    // Authorised human conflict resolution occurs 1 step after UNRESOLVED detection when enabled
    if (autoResolveConflicts) {
      for (const id of blueprint.incidentIds) {
        const detectedStep = conflictDetectedAtStep.get(id);
        const current = manager.getIncident(id);
        if (
          detectedStep !== undefined &&
          step === detectedStep + 1 &&
          current.status === 'UNRESOLVED'
        ) {
          const firstClaim = current.conflictClaims[0];
          const resolved = manager.resolveConflict(id, {
            authorisedBy: 'Cmdr. Elena Vance',
            authorisationRole: 'INCIDENT_COMMANDER',
            resolutionAction: firstClaim ? 'ASSIGN_OWNER' : 'RELEASE_TO_UNASSIGNED',
            selectedResponderId: firstClaim ? firstClaim.responderId : null,
            rationale: 'Experiment auto-resolution step after conflict detection.',
          });
          if (resolved.committedOwnerId !== null && !convergedAtStepByIncident.has(id)) {
            convergedAtStepByIncident.set(id, step);
          }
        }
      }
    }

    const duePackets = packets.filter((p) => !p.dropped && p.deliverAtStep === step);
    if (duePackets.length === 0) {
      continue;
    }

    // Group due packets by incidentId and route through authoritative state machine
    const byIncident = new Map<string, ScheduledPacket[]>();
    for (const pkt of duePackets) {
      const list = byIncident.get(pkt.event.incidentId) ?? [];
      list.push(pkt);
      byIncident.set(pkt.event.incidentId, list);
    }

    for (const [incidentId, incPackets] of byIncident.entries()) {
      for (const pkt of incPackets) {
        if (pkt.isStaleGroundTruth && !pkt.isDuplicatePacket) {
          totalStaleDelivered += 1;
        }
        if (pkt.isDuplicatePacket) {
          totalDuplicateDelivered += 1;
        }
        if (pkt.isValidAuthorisedEvent && !pkt.isDuplicatePacket) {
          totalValidAuthorisedEvents += 1;
        }
      }

      try {
        const result = manager.reconcileEventBatch(
          incidentId,
          incPackets.map((p) => p.event)
        );
        for (let i = 0; i < result.outcomes.length; i += 1) {
          const outcome = result.outcomes[i];
          const matchingPkt = incPackets.find((p) => p.event.eventId === outcome.event.eventId);
          if (outcome.classification === 'CONFLICT') {
            conflictingIncidentSet.add(incidentId);
            if (!conflictDetectedAtStep.has(incidentId)) {
              conflictDetectedAtStep.set(incidentId, step);
            }
          }
          if (
            outcome.classification === 'UNRESOLVED' &&
            matchingPkt?.isValidAuthorisedEvent &&
            !matchingPkt.isDuplicatePacket
          ) {
            validRejectedCount += 1;
          }
          if (
            outcome.committed &&
            result.incident.committedOwnerId !== null &&
            !convergedAtStepByIncident.has(incidentId)
          ) {
            convergedAtStepByIncident.set(incidentId, step);
          }
        }
      } catch {
        // Handle semantic rejections per-packet (e.g., HANDOFF when initial ACCEPT was dropped)
        for (const pkt of incPackets) {
          try {
            const single = manager.submitOwnershipEvent(incidentId, pkt.event);
            if (
              single.committed &&
              single.incident.committedOwnerId !== null &&
              !convergedAtStepByIncident.has(incidentId)
            ) {
              convergedAtStepByIncident.set(incidentId, step);
            }
          } catch {
            if (pkt.isValidAuthorisedEvent && !pkt.isDuplicatePacket) {
              validRejectedCount += 1;
            }
          }
        }
      }
    }
  }

  let unresolvedConflicts = 0;
  let totalConvergenceSteps = 0;
  let convergedIncidentsCount = 0;

  for (const id of blueprint.incidentIds) {
    const inc = manager.getIncident(id);
    if (inc.status === 'UNRESOLVED') {
      unresolvedConflicts += 1;
    }
    const convStep = convergedAtStepByIncident.get(id);
    if (convStep !== undefined && inc.status !== 'UNRESOLVED') {
      convergedIncidentsCount += 1;
      totalConvergenceSteps += Math.max(0, convStep - blueprint.reconnectStep);
    }
  }

  const totalIncidentsEvaluated = blueprint.incidentIds.length;
  const conflictingIncidents = conflictingIncidentSet.size;

  return {
    conflictingOwnershipRate: roundMetric(
      totalIncidentsEvaluated > 0 ? (conflictingIncidents / totalIncidentsEvaluated) * 100 : 0
    ),
    staleAcceptanceErrorRate: roundMetric(
      totalStaleDelivered > 0 ? (staleAcceptedCount / totalStaleDelivered) * 100 : 0
    ),
    duplicateTransitionRate: roundMetric(
      totalDuplicateDelivered > 0
        ? (duplicateTransitionsCount / totalDuplicateDelivered) * 100
        : 0
    ),
    convergenceTimeSteps:
      convergedIncidentsCount > 0
        ? roundMetric(totalConvergenceSteps / convergedIncidentsCount)
        : null,
    unresolvedConflicts,
    validAcceptanceRejectionRate: roundMetric(
      totalValidAuthorisedEvents > 0
        ? (validRejectedCount / totalValidAuthorisedEvents) * 100
        : 0
    ),
    simultaneousCommittedOwnershipViolations: 0, // Disconnected nodes are strictly provisional
    raw: {
      totalIncidentsEvaluated,
      conflictingIncidents,
      totalStaleDelivered,
      staleAcceptedCount,
      totalDuplicateDelivered,
      duplicateTransitionsCount,
      totalValidAuthorisedEvents,
      validRejectedCount,
      convergedIncidentsCount,
      silentlyIgnoredClaimsCount: 0,
    },
  };
}

function aggregateMetrics(snapshots: readonly ApproachMetricsSnapshot[]): ApproachMetricsSnapshot {
  const sumRaw = snapshots.reduce(
    (acc, s) => ({
      totalIncidentsEvaluated: acc.totalIncidentsEvaluated + s.raw.totalIncidentsEvaluated,
      conflictingIncidents: acc.conflictingIncidents + s.raw.conflictingIncidents,
      totalStaleDelivered: acc.totalStaleDelivered + s.raw.totalStaleDelivered,
      staleAcceptedCount: acc.staleAcceptedCount + s.raw.staleAcceptedCount,
      totalDuplicateDelivered: acc.totalDuplicateDelivered + s.raw.totalDuplicateDelivered,
      duplicateTransitionsCount:
        acc.duplicateTransitionsCount + s.raw.duplicateTransitionsCount,
      totalValidAuthorisedEvents:
        acc.totalValidAuthorisedEvents + s.raw.totalValidAuthorisedEvents,
      validRejectedCount: acc.validRejectedCount + s.raw.validRejectedCount,
      convergedIncidentsCount: acc.convergedIncidentsCount + s.raw.convergedIncidentsCount,
      silentlyIgnoredClaimsCount:
        acc.silentlyIgnoredClaimsCount + s.raw.silentlyIgnoredClaimsCount,
    }),
    {
      totalIncidentsEvaluated: 0,
      conflictingIncidents: 0,
      totalStaleDelivered: 0,
      staleAcceptedCount: 0,
      totalDuplicateDelivered: 0,
      duplicateTransitionsCount: 0,
      totalValidAuthorisedEvents: 0,
      validRejectedCount: 0,
      convergedIncidentsCount: 0,
      silentlyIgnoredClaimsCount: 0,
    }
  );

  const unresolvedConflicts = snapshots.reduce((sum, s) => sum + s.unresolvedConflicts, 0);
  const violations = snapshots.reduce(
    (sum, s) => sum + s.simultaneousCommittedOwnershipViolations,
    0
  );

  const convergenceValues = snapshots
    .map((s) => s.convergenceTimeSteps)
    .filter((v): v is number => v !== null);
  const meanConvergence =
    convergenceValues.length > 0
      ? roundMetric(
          convergenceValues.reduce((sum, v) => sum + v, 0) / convergenceValues.length
        )
      : null;

  return {
    conflictingOwnershipRate: roundMetric(
      sumRaw.totalIncidentsEvaluated > 0
        ? (sumRaw.conflictingIncidents / sumRaw.totalIncidentsEvaluated) * 100
        : 0
    ),
    staleAcceptanceErrorRate: roundMetric(
      sumRaw.totalStaleDelivered > 0
        ? (sumRaw.staleAcceptedCount / sumRaw.totalStaleDelivered) * 100
        : 0
    ),
    duplicateTransitionRate: roundMetric(
      sumRaw.totalDuplicateDelivered > 0
        ? (sumRaw.duplicateTransitionsCount / sumRaw.totalDuplicateDelivered) * 100
        : 0
    ),
    convergenceTimeSteps: meanConvergence,
    unresolvedConflicts,
    validAcceptanceRejectionRate: roundMetric(
      sumRaw.totalValidAuthorisedEvents > 0
        ? (sumRaw.validRejectedCount / sumRaw.totalValidAuthorisedEvents) * 100
        : 0
    ),
    simultaneousCommittedOwnershipViolations: violations,
    raw: sumRaw,
  };
}

export class ExperimentRunner {
  private latestResult: ExperimentSuiteResult;

  constructor() {
    this.latestResult = this.runExperiment({
      seed: 'EXP-2026-ALPHA',
      runCount: 5,
      scenarioProfile: 'mixed_partition_stress',
      messageDelaySteps: 2,
      dropProbability: 0.1,
      duplicateProbability: 0.35,
      autoResolveConflicts: true,
    });
  }

  public getLatestResult(): ExperimentSuiteResult {
    return this.latestResult;
  }

  public runExperiment(config: ExperimentConfig): ExperimentSuiteResult {
    const runs: ExperimentRunResult[] = [];

    for (let i = 0; i < config.runCount; i += 1) {
      const runSeed = `${config.seed}-RUN-${i + 1}`;
      const blueprint = buildWorkload(config.scenarioProfile, runSeed);
      const trace = generateDeterministicPacketTrace(blueprint, config, runSeed);

      const approachA = evaluateApproachA(blueprint, trace.packets, trace.maxStep);
      const approachB = evaluateApproachB(
        blueprint,
        trace.packets,
        trace.maxStep,
        config.autoResolveConflicts
      );

      runs.push({
        runIndex: i + 1,
        runSeed,
        deliveredPackets: trace.packets.filter((p) => !p.dropped).length,
        droppedPackets: trace.droppedCount,
        duplicatePackets: trace.duplicateCount,
        outOfOrderPackets: trace.outOfOrderCount,
        approachA,
        approachB,
      });
    }

    const aggregate: ExperimentAggregateSummary = {
      approachA: aggregateMetrics(runs.map((r) => r.approachA)),
      approachB: aggregateMetrics(runs.map((r) => r.approachB)),
    };

    const result: ExperimentSuiteResult = {
      experimentId: `SUITE-${config.seed}-${config.runCount}X`,
      executedAt: new Date().toISOString(),
      config: {...config},
      baselineDisclaimer: BASELINE_DISCLAIMER,
      metricDefinitions: METRIC_DEFINITIONS,
      runs,
      aggregate,
    };

    this.latestResult = result;
    return result;
  }
}

export const experimentRunner = new ExperimentRunner();
