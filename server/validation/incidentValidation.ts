import type {
  AuthorisationRole,
  ConflictResolutionAction,
  CoordinatorId,
  CreateIncidentInput,
  ExperimentConfig,
  ExperimentScenarioProfile,
  IncidentPriority,
  NetworkConfig,
  OwnershipEvent,
  OwnershipEventType,
  ResolveConflictInput,
  SubmitOwnershipEventInput,
} from '../../shared/types.ts';
import {
  AUTHORISED_COORDINATOR_IDS,
  AUTHORISED_RESOLUTION_ROLES,
} from '../data/deterministicSeed.ts';

export class DomainError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode: number, code: string) {
    super(message);
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class ValidationError extends DomainError {
  constructor(message: string) {
    super(message, 400, 'VALIDATION_ERROR');
  }
}

export class ForbiddenError extends DomainError {
  constructor(message: string) {
    super(message, 403, 'FORBIDDEN');
  }
}

export class NotFoundError extends DomainError {
  constructor(message: string) {
    super(message, 404, 'NOT_FOUND');
  }
}

export class ConflictStateError extends DomainError {
  constructor(message: string) {
    super(message, 409, 'CONFLICT_STATE');
  }
}

const VALID_PRIORITIES: readonly IncidentPriority[] = ['CRITICAL', 'HIGH', 'MODERATE'];
const VALID_EVENT_TYPES: readonly OwnershipEventType[] = ['ACCEPT', 'HANDOFF', 'RELEASE'];
const VALID_RESOLUTION_ACTIONS: readonly ConflictResolutionAction[] = [
  'ASSIGN_OWNER',
  'RELEASE_TO_UNASSIGNED',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertNonEmptyString(value: unknown, fieldName: string, maxLength = 200): string {
  if (typeof value !== 'string') {
    throw new ValidationError(`${fieldName} must be a string.`);
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new ValidationError(`${fieldName} must not be empty.`);
  }
  if (trimmed.length > maxLength) {
    throw new ValidationError(`${fieldName} must not exceed ${maxLength} characters.`);
  }
  return trimmed;
}

function assertNonNegativeInt(value: unknown, fieldName: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new ValidationError(`${fieldName} must be a non-negative integer.`);
  }
  return value;
}

function assertPositiveInt(value: unknown, fieldName: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new ValidationError(`${fieldName} must be a positive integer (>= 1).`);
  }
  return value;
}

export function validateCreateIncidentInput(raw: unknown): CreateIncidentInput {
  if (!isRecord(raw)) {
    throw new ValidationError('Request body must be a JSON object.');
  }

  let incidentId: string | undefined;
  if (raw.incidentId !== undefined) {
    incidentId = assertNonEmptyString(raw.incidentId, 'incidentId', 64);
    if (!/^[A-Za-z0-9_-]+$/.test(incidentId)) {
      throw new ValidationError('incidentId may only contain letters, numbers, hyphens, and underscores.');
    }
  }

  const title = assertNonEmptyString(raw.title, 'title', 140);
  const description = assertNonEmptyString(raw.description, 'description', 600);
  const location = assertNonEmptyString(raw.location, 'location', 120);

  if (
    typeof raw.priority !== 'string' ||
    !VALID_PRIORITIES.includes(raw.priority as IncidentPriority)
  ) {
    throw new ValidationError(
      `priority must be one of: ${VALID_PRIORITIES.join(', ')}.`
    );
  }

  return {
    incidentId,
    title,
    description,
    priority: raw.priority as IncidentPriority,
    location,
  };
}

export function validateOwnershipEventInput(
  incidentId: string,
  raw: unknown,
  authorisedCoordinators: readonly string[] = AUTHORISED_COORDINATOR_IDS
): OwnershipEvent {
  const validIncidentId = assertNonEmptyString(incidentId, 'incidentId', 64);

  if (!isRecord(raw)) {
    throw new ValidationError('Ownership event payload must be a JSON object.');
  }

  const eventId = assertNonEmptyString(raw.eventId, 'eventId', 96);
  const responderId = assertNonEmptyString(raw.responderId, 'responderId', 64);
  const coordinatorId = assertNonEmptyString(raw.coordinatorId, 'coordinatorId', 64);

  if (!authorisedCoordinators.includes(coordinatorId)) {
    throw new ForbiddenError(
      `Coordinator "${coordinatorId}" is not authorised to submit ownership events.`
    );
  }

  if (
    typeof raw.eventType !== 'string' ||
    !VALID_EVENT_TYPES.includes(raw.eventType as OwnershipEventType)
  ) {
    throw new ValidationError(
      `eventType must be one of: ${VALID_EVENT_TYPES.join(', ')}.`
    );
  }

  const baseEpoch = assertNonNegativeInt(raw.baseEpoch, 'baseEpoch');
  const localSequence = assertPositiveInt(raw.localSequence, 'localSequence');
  const logicalTime = assertNonNegativeInt(raw.logicalTime, 'logicalTime');

  let receivedAt: string;
  if (raw.receivedAt !== undefined) {
    receivedAt = assertNonEmptyString(raw.receivedAt, 'receivedAt', 64);
    if (Number.isNaN(Date.parse(receivedAt))) {
      throw new ValidationError('receivedAt must be a valid ISO-8601 date string.');
    }
  } else {
    receivedAt = new Date().toISOString();
  }

  let fromResponderId: string | undefined;
  if (raw.fromResponderId !== undefined) {
    fromResponderId = assertNonEmptyString(raw.fromResponderId, 'fromResponderId', 64);
  }

  return {
    eventId,
    incidentId: validIncidentId,
    responderId,
    coordinatorId,
    eventType: raw.eventType as OwnershipEventType,
    baseEpoch,
    localSequence,
    logicalTime,
    receivedAt,
    ...(fromResponderId ? {fromResponderId} : {}),
  };
}

export function validateSubmitOwnershipEventBatchInput(
  incidentId: string,
  raw: unknown,
  authorisedCoordinators: readonly string[] = AUTHORISED_COORDINATOR_IDS
): readonly OwnershipEvent[] {
  if (!isRecord(raw) || !Array.isArray(raw.events)) {
    throw new ValidationError('Request body must contain an "events" array.');
  }
  if (raw.events.length === 0) {
    throw new ValidationError('"events" array must not be empty.');
  }
  if (raw.events.length > 100) {
    throw new ValidationError('"events" array cannot exceed 100 events per batch.');
  }
  return raw.events.map((item: SubmitOwnershipEventInput | unknown) =>
    validateOwnershipEventInput(incidentId, item, authorisedCoordinators)
  );
}

export function validateResolveConflictInput(raw: unknown): ResolveConflictInput & {
  readonly authorisationRole: AuthorisationRole;
} {
  if (!isRecord(raw)) {
    throw new ValidationError('Conflict resolution payload must be a JSON object.');
  }

  const authorisedBy = assertNonEmptyString(raw.authorisedBy, 'authorisedBy', 80);
  const authorisationRoleRaw = assertNonEmptyString(
    raw.authorisationRole,
    'authorisationRole',
    64
  );

  if (!AUTHORISED_RESOLUTION_ROLES.includes(authorisationRoleRaw as AuthorisationRole)) {
    throw new ForbiddenError(
      `Role "${authorisationRoleRaw}" is not authorised to resolve ownership conflicts. Required: ${AUTHORISED_RESOLUTION_ROLES.join(' or ')}.`
    );
  }

  if (
    typeof raw.resolutionAction !== 'string' ||
    !VALID_RESOLUTION_ACTIONS.includes(raw.resolutionAction as ConflictResolutionAction)
  ) {
    throw new ValidationError(
      `resolutionAction must be one of: ${VALID_RESOLUTION_ACTIONS.join(', ')}.`
    );
  }

  const resolutionAction = raw.resolutionAction as ConflictResolutionAction;
  let selectedResponderId: string | null = null;

  if (resolutionAction === 'ASSIGN_OWNER') {
    selectedResponderId = assertNonEmptyString(
      raw.selectedResponderId,
      'selectedResponderId',
      64
    );
  } else if (raw.selectedResponderId !== null && raw.selectedResponderId !== undefined) {
    throw new ValidationError(
      'selectedResponderId must be null when resolutionAction is RELEASE_TO_UNASSIGNED.'
    );
  }

  const rationale = assertNonEmptyString(raw.rationale, 'rationale', 400);

  let logicalTime: number | undefined;
  if (raw.logicalTime !== undefined) {
    logicalTime = assertNonNegativeInt(raw.logicalTime, 'logicalTime');
  }

  return {
    authorisedBy,
    authorisationRole: authorisationRoleRaw as AuthorisationRole,
    resolutionAction,
    selectedResponderId,
    rationale,
    ...(logicalTime !== undefined ? {logicalTime} : {}),
  };
}

function assertProbability(value: unknown, fieldName: string): number {
  if (typeof value !== 'number' || Number.isNaN(value) || value < 0 || value > 1) {
    throw new ValidationError(`${fieldName} must be a number between 0 and 1.`);
  }
  return Math.round(value * 1000) / 1000;
}

export function validateNetworkConfigInput(raw: unknown): Partial<NetworkConfig> {
  if (!isRecord(raw)) {
    throw new ValidationError('Network configuration payload must be a JSON object.');
  }

  let seed: string | undefined;
  if (raw.seed !== undefined) {
    seed = assertNonEmptyString(raw.seed, 'seed', 64);
  }

  let messageDelaySteps: number | undefined;
  if (raw.messageDelaySteps !== undefined) {
    messageDelaySteps = assertNonNegativeInt(raw.messageDelaySteps, 'messageDelaySteps');
    if (messageDelaySteps > 10) {
      throw new ValidationError('messageDelaySteps must be between 0 and 10.');
    }
  }

  let dropProbability: number | undefined;
  if (raw.dropProbability !== undefined) {
    dropProbability = assertProbability(raw.dropProbability, 'dropProbability');
  }

  let duplicateProbability: number | undefined;
  if (raw.duplicateProbability !== undefined) {
    duplicateProbability = assertProbability(raw.duplicateProbability, 'duplicateProbability');
  }

  return {
    ...(seed !== undefined ? {seed} : {}),
    ...(messageDelaySteps !== undefined ? {messageDelaySteps} : {}),
    ...(dropProbability !== undefined ? {dropProbability} : {}),
    ...(duplicateProbability !== undefined ? {duplicateProbability} : {}),
  };
}

export function validateCoordinatorActionInput(raw: unknown): {
  readonly coordinatorId: CoordinatorId;
  readonly incidentId: string;
  readonly responderId: string;
  readonly eventType: OwnershipEventType;
} {
  if (!isRecord(raw)) {
    throw new ValidationError('Coordinator action payload must be a JSON object.');
  }

  const coordinatorIdRaw = assertNonEmptyString(raw.coordinatorId, 'coordinatorId', 32);
  if (coordinatorIdRaw !== 'coord-a' && coordinatorIdRaw !== 'coord-b') {
    throw new ForbiddenError(
      `Coordinator "${coordinatorIdRaw}" is not authorised in this simulation.`
    );
  }

  const incidentId = assertNonEmptyString(raw.incidentId, 'incidentId', 64);
  const responderId = assertNonEmptyString(raw.responderId, 'responderId', 64);

  if (
    typeof raw.eventType !== 'string' ||
    !VALID_EVENT_TYPES.includes(raw.eventType as OwnershipEventType)
  ) {
    throw new ValidationError(
      `eventType must be one of: ${VALID_EVENT_TYPES.join(', ')}.`
    );
  }

  return {
    coordinatorId: coordinatorIdRaw,
    incidentId,
    responderId,
    eventType: raw.eventType as OwnershipEventType,
  };
}

export function validateStepAdvanceInput(raw: unknown): number {
  if (raw === undefined || raw === null) {
    return 1;
  }
  if (!isRecord(raw)) {
    throw new ValidationError('Step payload must be a JSON object.');
  }
  if (raw.steps === undefined) {
    return 1;
  }
  const steps = assertPositiveInt(raw.steps, 'steps');
  if (steps > 20) {
    throw new ValidationError('steps must not exceed 20 per advance call.');
  }
  return steps;
}

const VALID_EXPERIMENT_PROFILES: readonly ExperimentScenarioProfile[] = [
  'partition_dual_accept',
  'reordered_handoff_and_stale',
  'mixed_partition_stress',
];

export function validateExperimentConfigInput(raw: unknown): ExperimentConfig {
  if (!isRecord(raw)) {
    throw new ValidationError('Experiment configuration payload must be a JSON object.');
  }

  const seed =
    raw.seed !== undefined
      ? assertNonEmptyString(raw.seed, 'seed', 64)
      : 'EXP-2026-ALPHA';

  const runCount =
    raw.runCount !== undefined ? assertPositiveInt(raw.runCount, 'runCount') : 5;
  if (runCount > 20) {
    throw new ValidationError('runCount must be between 1 and 20.');
  }

  const profileRaw =
    raw.scenarioProfile !== undefined ? raw.scenarioProfile : 'mixed_partition_stress';
  if (
    typeof profileRaw !== 'string' ||
    !VALID_EXPERIMENT_PROFILES.includes(profileRaw as ExperimentScenarioProfile)
  ) {
    throw new ValidationError(
      `scenarioProfile must be one of: ${VALID_EXPERIMENT_PROFILES.join(', ')}.`
    );
  }

  const messageDelaySteps =
    raw.messageDelaySteps !== undefined
      ? assertNonNegativeInt(raw.messageDelaySteps, 'messageDelaySteps')
      : 2;
  if (messageDelaySteps > 5) {
    throw new ValidationError('messageDelaySteps must be between 0 and 5.');
  }

  const dropProbability =
    raw.dropProbability !== undefined
      ? assertProbability(raw.dropProbability, 'dropProbability')
      : 0.1;

  const duplicateProbability =
    raw.duplicateProbability !== undefined
      ? assertProbability(raw.duplicateProbability, 'duplicateProbability')
      : 0.25;

  const autoResolveConflicts =
    raw.autoResolveConflicts !== undefined
      ? Boolean(raw.autoResolveConflicts)
      : true;

  return {
    seed,
    runCount,
    scenarioProfile: profileRaw as ExperimentScenarioProfile,
    messageDelaySteps,
    dropProbability,
    duplicateProbability,
    autoResolveConflicts,
  };
}


