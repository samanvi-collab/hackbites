import type {
  AuthorisationRole,
  CoordinatorNodeSummary,
  Incident,
  IncidentSeedSummary,
  ReplayAction,
  ResponderOption,
} from '../../shared/types.ts';

export const DETERMINISTIC_SCENARIO = {
  scenarioId: 'FLOOD-BASIN-2026-ALPHA',
  scenarioName: 'Lower River Basin Flood Response — Partition Drill',
  deterministicSeed: 'SEED-4092-DELTA',
  initialResetTimestamp: '2026-12-02T12:00:00.000Z',
} as const;

export const AUTHORISED_COORDINATOR_IDS: readonly string[] = ['coord-a', 'coord-b'];

export const AUTHORISED_RESOLUTION_ROLES: readonly AuthorisationRole[] = [
  'INCIDENT_COMMANDER',
  'OPERATIONS_LEAD',
];

export const DETERMINISTIC_RESPONDERS: readonly ResponderOption[] = [
  {
    responderId: 'resp-alpha',
    label: 'Unit Alpha',
    unitType: 'Swiftwater Rescue Team',
  },
  {
    responderId: 'resp-bravo',
    label: 'Unit Bravo',
    unitType: 'High-Clearance Pump Crew',
  },
  {
    responderId: 'resp-charlie',
    label: 'Unit Charlie',
    unitType: 'Mobile Generator Squad',
  },
  {
    responderId: 'resp-delta',
    label: 'Unit Delta',
    unitType: 'Amphibious Medical Evac',
  },
] as const;

export const DEFAULT_PARTITION_REPLAY_SCRIPT: readonly ReplayAction[] = [
  {
    type: 'SET_CONFIG',
    config: {
      messageDelaySteps: 2,
      dropProbability: 0,
      duplicateProbability: 0.35,
    },
  },
  {type: 'DISCONNECT'},
  {
    type: 'COORDINATOR_CLAIM',
    coordinatorId: 'coord-a',
    incidentId: 'INC-101',
    responderId: 'resp-alpha',
    eventType: 'ACCEPT',
  },
  {
    type: 'COORDINATOR_CLAIM',
    coordinatorId: 'coord-b',
    incidentId: 'INC-101',
    responderId: 'resp-bravo',
    eventType: 'ACCEPT',
  },
  {type: 'RESTORE'},
  {type: 'DELIVER_ALL_PENDING'},
] as const;

export const INITIAL_AUTHORITATIVE_INCIDENTS: readonly Incident[] = [
  {
    incidentId: 'INC-101',
    title: 'North Levee Pump Station Failure',
    description:
      'Primary dewatering pump at North Levee Station 3 has lost grid power during rising river stage; requires mobile generator team dispatch.',
    priority: 'CRITICAL',
    location: 'Sector North-3',
    status: 'UNASSIGNED',
    committedOwnerId: null,
    ownershipEpoch: 0,
    eventHistory: [],
    provisionalClaims: [],
    conflictClaims: [],
  },
  {
    incidentId: 'INC-102',
    title: 'East Bridge Medical Evacuation',
    description:
      'Floodwaters have isolated the east approach clinic; water-rescue ambulance unit required for patient transfer.',
    priority: 'CRITICAL',
    location: 'Sector East-1',
    status: 'UNASSIGNED',
    committedOwnerId: null,
    ownershipEpoch: 0,
    eventHistory: [],
    provisionalClaims: [],
    conflictClaims: [],
  },
  {
    incidentId: 'INC-103',
    title: 'Substation 4 Flooded Access Road',
    description:
      'Standing water blocks standard utility vehicles at Substation 4; high-clearance crew needed for perimeter isolation.',
    priority: 'HIGH',
    location: 'Sector South-2',
    status: 'UNASSIGNED',
    committedOwnerId: null,
    ownershipEpoch: 0,
    eventHistory: [],
    provisionalClaims: [],
    conflictClaims: [],
  },
] as const;

export const INITIAL_INCIDENTS: readonly IncidentSeedSummary[] = [
  {
    id: 'inc-01',
    code: 'INC-101',
    title: 'North Levee Pump Station Failure',
    sector: 'Sector North-3',
    severity: 'Critical',
    reportedStep: 1,
    ownershipState: 'UNASSIGNED',
    recordedOwner: null,
  },
  {
    id: 'inc-02',
    code: 'INC-102',
    title: 'East Bridge Medical Evacuation',
    sector: 'Sector East-1',
    severity: 'Critical',
    reportedStep: 2,
    ownershipState: 'UNASSIGNED',
    recordedOwner: null,
  },
  {
    id: 'inc-03',
    code: 'INC-103',
    title: 'Substation 4 Flooded Access Road',
    sector: 'Sector South-2',
    severity: 'High',
    reportedStep: 3,
    ownershipState: 'UNASSIGNED',
    recordedOwner: null,
  },
] as const;

export const INITIAL_COORDINATORS: readonly CoordinatorNodeSummary[] = [
  {
    id: 'coord-a',
    label: 'Coordinator A (North Command)',
    sector: 'North Relay Zone',
    linkState: 'CONNECTED',
    logicalClock: 0,
    pendingOutboxCount: 0,
  },
  {
    id: 'coord-b',
    label: 'Coordinator B (South Relay)',
    sector: 'South Relay Zone',
    linkState: 'CONNECTED',
    logicalClock: 0,
    pendingOutboxCount: 0,
  },
] as const;
