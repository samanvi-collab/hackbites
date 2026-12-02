export type CoreModuleId =
  | 'incident-management'
  | 'coordinator-simulation'
  | 'network-partition'
  | 'ownership-state-machine'
  | 'baseline-comparison'
  | 'evaluation-metrics'
  | 'event-history';

export type WorkspaceViewId = 'overview' | CoreModuleId;

export type TopNavGroup = 'overview' | 'operations' | 'reconciliation' | 'evaluation';

export type ModuleFoundationStatus = 'Foundation Ready' | 'Scheduled';

export interface ModuleDescriptor {
  readonly id: CoreModuleId;
  readonly index: string;
  readonly title: string;
  readonly shortTitle: string;
  readonly group: TopNavGroup;
  readonly status: ModuleFoundationStatus;
  readonly summary: string;
  readonly responsibilities: readonly string[];
  readonly plannedInputs: readonly string[];
  readonly plannedOutputs: readonly string[];
  readonly backendEndpoint: string;
}

export type IncidentSeverity = 'Critical' | 'High' | 'Moderate';

export type IncidentPriority = 'CRITICAL' | 'HIGH' | 'MODERATE';

export type IncidentStatus =
  | 'UNASSIGNED'
  | 'COMMITTED'
  | 'UNRESOLVED';

export type OwnershipLifecycleState =
  | 'UNASSIGNED'
  | 'PROVISIONALLY_CLAIMED'
  | 'CONFIRMED'
  | 'CONFLICT_DETECTED'
  | 'RECONCILED';

export type OwnershipEventType = 'ACCEPT' | 'HANDOFF' | 'RELEASE';

export type OwnershipEventClassification =
  | 'VALID'
  | 'STALE'
  | 'DUPLICATE'
  | 'CONFLICT'
  | 'UNRESOLVED';

export type AuthorisationRole = 'INCIDENT_COMMANDER' | 'OPERATIONS_LEAD';

export type ConflictResolutionAction = 'ASSIGN_OWNER' | 'RELEASE_TO_UNASSIGNED';

export interface OwnershipEvent {
  readonly eventId: string;
  readonly incidentId: string;
  readonly responderId: string;
  readonly coordinatorId: string;
  readonly eventType: OwnershipEventType;
  readonly baseEpoch: number;
  readonly localSequence: number;
  readonly logicalTime: number;
  readonly receivedAt: string;
  readonly fromResponderId?: string;
}

export interface ProvisionalClaim {
  readonly claimId: string;
  readonly event: OwnershipEvent;
  readonly isAuthoritative: false;
  readonly recordedAt: string;
  readonly coordinatorDisconnected: boolean;
}

export type AuditRecordKind =
  | 'EVENT_PROCESSED'
  | 'PROVISIONAL_CLAIM_RECORDED'
  | 'CONFLICT_RESOLVED';

export interface OwnershipAuditEntry {
  readonly auditId: string;
  readonly kind: AuditRecordKind;
  readonly incidentId: string;
  readonly eventId: string | null;
  readonly coordinatorId: string;
  readonly responderId: string | null;
  readonly eventType: OwnershipEventType | null;
  readonly classification: OwnershipEventClassification | null;
  readonly baseEpoch: number;
  readonly resultingEpoch: number;
  readonly logicalTime: number;
  readonly recordedAt: string;
  readonly previousOwnerId: string | null;
  readonly resultingOwnerId: string | null;
  readonly resultingStatus: IncidentStatus;
  readonly reason: string;
  readonly eventSnapshot?: OwnershipEvent;
}

export interface Incident {
  readonly incidentId: string;
  readonly title: string;
  readonly description: string;
  readonly priority: IncidentPriority;
  readonly location: string;
  readonly status: IncidentStatus;
  readonly committedOwnerId: string | null;
  readonly ownershipEpoch: number;
  readonly eventHistory: readonly OwnershipAuditEntry[];
  readonly provisionalClaims: readonly ProvisionalClaim[];
  readonly conflictClaims: readonly OwnershipEvent[];
}

export interface CreateIncidentInput {
  readonly incidentId?: string;
  readonly title: string;
  readonly description: string;
  readonly priority: IncidentPriority;
  readonly location: string;
}

export interface SubmitOwnershipEventInput {
  readonly eventId: string;
  readonly responderId: string;
  readonly coordinatorId: string;
  readonly eventType: OwnershipEventType;
  readonly baseEpoch: number;
  readonly localSequence: number;
  readonly logicalTime: number;
  readonly receivedAt?: string;
  readonly fromResponderId?: string;
}

export interface ResolveConflictInput {
  readonly authorisedBy: string;
  readonly authorisationRole: string;
  readonly resolutionAction: ConflictResolutionAction;
  readonly selectedResponderId: string | null;
  readonly rationale: string;
  readonly logicalTime?: number;
}

export interface EventProcessingResult {
  readonly event: OwnershipEvent;
  readonly classification: OwnershipEventClassification;
  readonly committed: boolean;
  readonly reason: string;
  readonly incident: Incident;
}

export interface ReconciliationResult {
  readonly incident: Incident;
  readonly outcomes: readonly EventProcessingResult[];
  readonly conflictDetected: boolean;
}

export interface IncidentSeedSummary {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly sector: string;
  readonly severity: IncidentSeverity;
  readonly reportedStep: number;
  readonly ownershipState: OwnershipLifecycleState;
  readonly recordedOwner: string | null;
}

export type LinkConnectivityState = 'CONNECTED' | 'PARTITIONED';

export interface CoordinatorNodeSummary {
  readonly id: string;
  readonly label: string;
  readonly sector: string;
  readonly linkState: LinkConnectivityState;
  readonly logicalClock: number;
  readonly pendingOutboxCount: number;
}

export interface SimulationBootstrapResponse {
  readonly scenarioId: string;
  readonly scenarioName: string;
  readonly deterministicSeed: string;
  readonly currentStep: number;
  readonly linkState: LinkConnectivityState;
  readonly incidents: readonly IncidentSeedSummary[];
  readonly coordinators: readonly CoordinatorNodeSummary[];
  readonly modules: readonly ModuleDescriptor[];
  readonly lastResetTimestamp: string;
}

export interface ApiHealthResponse {
  readonly status: 'ok';
  readonly service: string;
  readonly simulationEngineReady: boolean;
}

// Stage 3: Independent Coordinator Simulation & Deterministic Network Partition Simulator

export type CoordinatorId = 'coord-a' | 'coord-b';

export type NetworkMessageStatus = 'PENDING' | 'DELIVERED' | 'DROPPED' | 'DUPLICATED';

export type MessageDeliveryOutcome =
  | OwnershipEventClassification
  | 'DROPPED_BY_LINK'
  | 'SEMANTIC_REJECTED'
  | 'QUEUED';

export interface CoordinatorLocalIncidentView {
  readonly incidentId: string;
  readonly title: string;
  readonly priority: IncidentPriority;
  readonly location: string;
  readonly observedEpoch: number;
  readonly observedCommittedOwnerId: string | null;
  readonly observedStatus: IncidentStatus;
  readonly provisionalClaim: {
    readonly eventId: string;
    readonly responderId: string;
    readonly eventType: OwnershipEventType;
    readonly baseEpoch: number;
    readonly localSequence: number;
    readonly isAuthoritative: false;
  } | null;
  readonly lastSyncedStep: number;
}

export interface CoordinatorLocalEventRecord {
  readonly localRecordId: string;
  readonly event: OwnershipEvent;
  readonly recordedAtStep: number;
  readonly linkStateAtCreation: LinkConnectivityState;
  readonly visibility: 'PROVISIONAL_LOCAL' | 'DISPATCHED_TO_LINK';
  readonly note: string;
}

export interface CoordinatorState {
  readonly id: CoordinatorId;
  readonly label: string;
  readonly sector: string;
  readonly linkState: LinkConnectivityState;
  readonly logicalClock: number;
  readonly localSequence: number;
  readonly pendingOutboxCount: number;
  readonly localIncidents: readonly CoordinatorLocalIncidentView[];
  readonly localEventHistory: readonly CoordinatorLocalEventRecord[];
}

export interface NetworkConfig {
  readonly seed: string;
  readonly messageDelaySteps: number;
  readonly dropProbability: number;
  readonly duplicateProbability: number;
}

export interface NetworkMessage {
  readonly messageId: string;
  readonly event: OwnershipEvent;
  readonly sourceCoordinatorId: CoordinatorId;
  readonly destination: 'AUTHORITATIVE_STATE_MACHINE';
  readonly createdAtStep: number;
  readonly deliverAtStep: number;
  readonly delaySteps: number;
  readonly deliveryAttempts: number;
  readonly status: NetworkMessageStatus;
  readonly isDuplicatePacket: boolean;
  readonly originalMessageId: string | null;
  readonly outOfOrderDetected: boolean;
  readonly outcome: MessageDeliveryOutcome | null;
  readonly outcomeReason: string | null;
}

export interface ResponderOption {
  readonly responderId: string;
  readonly label: string;
  readonly unitType: string;
}

export type ReplayAction =
  | {readonly type: 'SET_CONFIG'; readonly config: Partial<NetworkConfig>}
  | {readonly type: 'DISCONNECT'}
  | {readonly type: 'RESTORE'}
  | {
      readonly type: 'COORDINATOR_CLAIM';
      readonly coordinatorId: CoordinatorId;
      readonly incidentId: string;
      readonly responderId: string;
      readonly eventType: OwnershipEventType;
    }
  | {readonly type: 'ADVANCE_STEP'; readonly steps: number}
  | {readonly type: 'DELIVER_MESSAGE'; readonly messageId: string}
  | {readonly type: 'DELIVER_ALL_PENDING'}
  | {
      readonly type: 'RESOLVE_CONFLICT';
      readonly incidentId: string;
      readonly input: ResolveConflictInput;
    };

export interface NetworkSimulationSnapshot {
  readonly seed: string;
  readonly currentStep: number;
  readonly linkState: LinkConnectivityState;
  readonly config: NetworkConfig;
  readonly coordinators: readonly CoordinatorState[];
  readonly authoritativeIncidents: readonly Incident[];
  readonly messages: readonly NetworkMessage[];
  readonly responders: readonly ResponderOption[];
  readonly replayLogLength: number;
  readonly counts: {
    readonly pending: number;
    readonly delivered: number;
    readonly dropped: number;
    readonly duplicated: number;
    readonly outOfOrder: number;
  };
}

// Stage 4: Baseline Comparison & Evaluation Metrics

export type ExperimentScenarioProfile =
  | 'partition_dual_accept'
  | 'reordered_handoff_and_stale'
  | 'mixed_partition_stress';

export interface ExperimentConfig {
  readonly seed: string;
  readonly runCount: number;
  readonly scenarioProfile: ExperimentScenarioProfile;
  readonly messageDelaySteps: number;
  readonly dropProbability: number;
  readonly duplicateProbability: number;
  readonly autoResolveConflicts: boolean;
}

export interface ApproachMetricsSnapshot {
  readonly conflictingOwnershipRate: number;
  readonly staleAcceptanceErrorRate: number;
  readonly duplicateTransitionRate: number;
  readonly convergenceTimeSteps: number | null;
  readonly unresolvedConflicts: number;
  readonly validAcceptanceRejectionRate: number;
  readonly simultaneousCommittedOwnershipViolations: number;
  // Raw measured numerators and denominators for transparent verification
  readonly raw: {
    readonly totalIncidentsEvaluated: number;
    readonly conflictingIncidents: number;
    readonly totalStaleDelivered: number;
    readonly staleAcceptedCount: number;
    readonly totalDuplicateDelivered: number;
    readonly duplicateTransitionsCount: number;
    readonly totalValidAuthorisedEvents: number;
    readonly validRejectedCount: number;
    readonly convergedIncidentsCount: number;
    readonly silentlyIgnoredClaimsCount: number;
  };
}

export interface ExperimentRunResult {
  readonly runIndex: number;
  readonly runSeed: string;
  readonly deliveredPackets: number;
  readonly droppedPackets: number;
  readonly duplicatePackets: number;
  readonly outOfOrderPackets: number;
  readonly approachA: ApproachMetricsSnapshot;
  readonly approachB: ApproachMetricsSnapshot;
}

export interface MetricDefinition {
  readonly key:
    | 'conflictingOwnershipRate'
    | 'staleAcceptanceErrorRate'
    | 'duplicateTransitionRate'
    | 'convergenceTimeSteps'
    | 'unresolvedConflicts'
    | 'validAcceptanceRejectionRate'
    | 'simultaneousCommittedOwnershipViolations';
  readonly index: string;
  readonly name: string;
  readonly unit: string;
  readonly formula: string;
  readonly definition: string;
  readonly interpretationNote: string;
}

export interface ExperimentAggregateSummary {
  readonly approachA: ApproachMetricsSnapshot;
  readonly approachB: ApproachMetricsSnapshot;
}

export interface ExperimentSuiteResult {
  readonly experimentId: string;
  readonly executedAt: string;
  readonly config: ExperimentConfig;
  readonly baselineDisclaimer: string;
  readonly metricDefinitions: readonly MetricDefinition[];
  readonly runs: readonly ExperimentRunResult[];
  readonly aggregate: ExperimentAggregateSummary;
}


