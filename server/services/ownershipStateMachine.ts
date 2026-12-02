import type {
  AuthorisationRole,
  EventProcessingResult,
  Incident,
  OwnershipAuditEntry,
  OwnershipEvent,
  OwnershipEventClassification,
  ProvisionalClaim,
  ReconciliationResult,
  ResolveConflictInput,
} from '../../shared/types.ts';
import {ConflictStateError, ValidationError} from '../validation/incidentValidation.ts';

function cloneIncident(incident: Incident): Incident {
  return {
    ...incident,
    eventHistory: [...incident.eventHistory],
    provisionalClaims: [...incident.provisionalClaims],
    conflictClaims: [...incident.conflictClaims],
  };
}

function createAuditEntry(params: {
  kind: OwnershipAuditEntry['kind'];
  incident: Incident;
  eventId: string | null;
  coordinatorId: string;
  responderId: string | null;
  eventType: OwnershipAuditEntry['eventType'];
  classification: OwnershipEventClassification | null;
  baseEpoch: number;
  resultingEpoch: number;
  logicalTime: number;
  recordedAt: string;
  previousOwnerId: string | null;
  resultingOwnerId: string | null;
  resultingStatus: Incident['status'];
  reason: string;
  eventSnapshot?: OwnershipEvent;
}): OwnershipAuditEntry {
  const sequenceIndex = params.incident.eventHistory.length + 1;
  return {
    auditId: `${params.incident.incidentId}-AUD-${String(sequenceIndex).padStart(4, '0')}`,
    kind: params.kind,
    incidentId: params.incident.incidentId,
    eventId: params.eventId,
    coordinatorId: params.coordinatorId,
    responderId: params.responderId,
    eventType: params.eventType,
    classification: params.classification,
    baseEpoch: params.baseEpoch,
    resultingEpoch: params.resultingEpoch,
    logicalTime: params.logicalTime,
    recordedAt: params.recordedAt,
    previousOwnerId: params.previousOwnerId,
    resultingOwnerId: params.resultingOwnerId,
    resultingStatus: params.resultingStatus,
    reason: params.reason,
    ...(params.eventSnapshot ? {eventSnapshot: params.eventSnapshot} : {}),
  };
}

function validateSemanticTransition(incident: Incident, event: OwnershipEvent): string | null {
  switch (event.eventType) {
    case 'ACCEPT': {
      if (incident.status !== 'UNASSIGNED' || incident.committedOwnerId !== null) {
        return `Cannot ACCEPT incident "${incident.incidentId}" because it is already committed to "${incident.committedOwnerId}" at epoch ${incident.ownershipEpoch}. Use HANDOFF or RELEASE instead.`;
      }
      return null;
    }
    case 'HANDOFF': {
      if (incident.status !== 'COMMITTED' || incident.committedOwnerId === null) {
        return `Cannot HANDOFF incident "${incident.incidentId}" because it currently has no committed owner.`;
      }
      if (event.fromResponderId && event.fromResponderId !== incident.committedOwnerId) {
        return `HANDOFF source responder "${event.fromResponderId}" does not match current committed owner "${incident.committedOwnerId}".`;
      }
      if (event.responderId === incident.committedOwnerId) {
        return `HANDOFF target responder "${event.responderId}" already owns incident "${incident.incidentId}".`;
      }
      return null;
    }
    case 'RELEASE': {
      if (incident.status !== 'COMMITTED' || incident.committedOwnerId === null) {
        return `Cannot RELEASE incident "${incident.incidentId}" because it currently has no committed owner.`;
      }
      if (event.responderId !== incident.committedOwnerId) {
        return `Responder "${event.responderId}" cannot RELEASE incident "${incident.incidentId}" owned by "${incident.committedOwnerId}".`;
      }
      return null;
    }
  }
}

function applyCommittedTransition(
  incident: Incident,
  event: OwnershipEvent
): {
  nextOwnerId: string | null;
  nextStatus: Incident['status'];
  nextEpoch: number;
  reason: string;
} {
  const nextEpoch = incident.ownershipEpoch + 1;

  if (event.eventType === 'ACCEPT') {
    return {
      nextOwnerId: event.responderId,
      nextStatus: 'COMMITTED',
      nextEpoch,
      reason: `Responder "${event.responderId}" committed ACCEPT via ${event.coordinatorId}; epoch incremented ${incident.ownershipEpoch} -> ${nextEpoch}.`,
    };
  }

  if (event.eventType === 'HANDOFF') {
    return {
      nextOwnerId: event.responderId,
      nextStatus: 'COMMITTED',
      nextEpoch,
      reason: `Ownership handed off from "${incident.committedOwnerId}" to "${event.responderId}" via ${event.coordinatorId}; epoch incremented ${incident.ownershipEpoch} -> ${nextEpoch}.`,
    };
  }

  return {
    nextOwnerId: null,
    nextStatus: 'UNASSIGNED',
    nextEpoch,
    reason: `Responder "${event.responderId}" released ownership via ${event.coordinatorId}; epoch incremented ${incident.ownershipEpoch} -> ${nextEpoch}.`,
  };
}

function areClaimsCompatible(a: OwnershipEvent, b: OwnershipEvent): boolean {
  return a.eventType === b.eventType && a.responderId === b.responderId;
}

/**
 * Records a provisional local claim from a coordinator without mutating global
 * committed ownership or ownershipEpoch. Disconnected coordinators cannot claim
 * global authority through this operation.
 */
export function recordProvisionalClaim(
  incident: Incident,
  event: OwnershipEvent,
  coordinatorDisconnected: boolean
): Incident {
  if (event.incidentId !== incident.incidentId) {
    throw new ValidationError(
      `Event incidentId "${event.incidentId}" does not match target incident "${incident.incidentId}".`
    );
  }

  const alreadyQueued = incident.provisionalClaims.some(
    (claim) => claim.event.eventId === event.eventId
  );
  if (alreadyQueued) {
    throw new ConflictStateError(
      `Provisional claim with eventId "${event.eventId}" is already queued.`
    );
  }

  const nextIncident = cloneIncident(incident);
  const claimId = `PROV-${event.coordinatorId}-${event.eventId}`;
  const provisionalClaim: ProvisionalClaim = {
    claimId,
    event,
    isAuthoritative: false,
    recordedAt: event.receivedAt,
    coordinatorDisconnected,
  };

  const auditEntry = createAuditEntry({
    kind: 'PROVISIONAL_CLAIM_RECORDED',
    incident: nextIncident,
    eventId: event.eventId,
    coordinatorId: event.coordinatorId,
    responderId: event.responderId,
    eventType: event.eventType,
    classification: null,
    baseEpoch: event.baseEpoch,
    resultingEpoch: nextIncident.ownershipEpoch,
    logicalTime: event.logicalTime,
    recordedAt: event.receivedAt,
    previousOwnerId: nextIncident.committedOwnerId,
    resultingOwnerId: nextIncident.committedOwnerId,
    resultingStatus: nextIncident.status,
    reason: coordinatorDisconnected
      ? `Disconnected ${event.coordinatorId} recorded provisional local ${event.eventType} for "${event.responderId}" at observed epoch ${event.baseEpoch} (not globally authoritative).`
      : `${event.coordinatorId} staged provisional ${event.eventType} for "${event.responderId}" at observed epoch ${event.baseEpoch} pending commit.`,
    eventSnapshot: event,
  });

  return {
    ...nextIncident,
    provisionalClaims: [...nextIncident.provisionalClaims, provisionalClaim],
    eventHistory: [...nextIncident.eventHistory, auditEntry],
  };
}

/**
 * Processes a single delivered ownership event against the authoritative state machine.
 * Never uses timestamps alone to determine ownership.
 */
export function processOwnershipEvent(
  incident: Incident,
  event: OwnershipEvent,
  processedEventIds: Set<string>
): EventProcessingResult {
  if (event.incidentId !== incident.incidentId) {
    throw new ValidationError(
      `Event incidentId "${event.incidentId}" does not match target incident "${incident.incidentId}".`
    );
  }

  const nextIncident = cloneIncident(incident);

  // 1. DUPLICATE check (idempotency via unique eventId)
  if (processedEventIds.has(event.eventId)) {
    const reason = `Duplicate event "${event.eventId}" ignored; no additional ownership transition created.`;
    const auditEntry = createAuditEntry({
      kind: 'EVENT_PROCESSED',
      incident: nextIncident,
      eventId: event.eventId,
      coordinatorId: event.coordinatorId,
      responderId: event.responderId,
      eventType: event.eventType,
      classification: 'DUPLICATE',
      baseEpoch: event.baseEpoch,
      resultingEpoch: nextIncident.ownershipEpoch,
      logicalTime: event.logicalTime,
      recordedAt: event.receivedAt,
      previousOwnerId: nextIncident.committedOwnerId,
      resultingOwnerId: nextIncident.committedOwnerId,
      resultingStatus: nextIncident.status,
      reason,
      eventSnapshot: event,
    });

    const updated: Incident = {
      ...nextIncident,
      eventHistory: [...nextIncident.eventHistory, auditEntry],
    };

    return {
      event,
      classification: 'DUPLICATE',
      committed: false,
      reason,
      incident: updated,
    };
  }

  // 2. Future epoch check (cannot reference an epoch not yet reached)
  if (event.baseEpoch > nextIncident.ownershipEpoch) {
    throw new ValidationError(
      `Event "${event.eventId}" references future baseEpoch ${event.baseEpoch}, but current ownershipEpoch is ${nextIncident.ownershipEpoch}.`
    );
  }

  // 3. STALE check (older ownership epoch already superseded)
  if (event.baseEpoch < nextIncident.ownershipEpoch) {
    processedEventIds.add(event.eventId);
    const reason = `Stale ${event.eventType} event "${event.eventId}" from superseded epoch ${event.baseEpoch} (current epoch ${nextIncident.ownershipEpoch}); committed ownership preserved.`;
    const auditEntry = createAuditEntry({
      kind: 'EVENT_PROCESSED',
      incident: nextIncident,
      eventId: event.eventId,
      coordinatorId: event.coordinatorId,
      responderId: event.responderId,
      eventType: event.eventType,
      classification: 'STALE',
      baseEpoch: event.baseEpoch,
      resultingEpoch: nextIncident.ownershipEpoch,
      logicalTime: event.logicalTime,
      recordedAt: event.receivedAt,
      previousOwnerId: nextIncident.committedOwnerId,
      resultingOwnerId: nextIncident.committedOwnerId,
      resultingStatus: nextIncident.status,
      reason,
      eventSnapshot: event,
    });

    const updated: Incident = {
      ...nextIncident,
      eventHistory: [...nextIncident.eventHistory, auditEntry],
    };

    return {
      event,
      classification: 'STALE',
      committed: false,
      reason,
      incident: updated,
    };
  }

  // 4. UNRESOLVED conflict barrier (incident already awaiting authorised human intervention)
  if (nextIncident.status === 'UNRESOLVED') {
    processedEventIds.add(event.eventId);
    const reason = `Incident "${nextIncident.incidentId}" has an unresolved ownership conflict at epoch ${nextIncident.ownershipEpoch}; event "${event.eventId}" requires authorised human resolution first.`;
    const auditEntry = createAuditEntry({
      kind: 'EVENT_PROCESSED',
      incident: nextIncident,
      eventId: event.eventId,
      coordinatorId: event.coordinatorId,
      responderId: event.responderId,
      eventType: event.eventType,
      classification: 'UNRESOLVED',
      baseEpoch: event.baseEpoch,
      resultingEpoch: nextIncident.ownershipEpoch,
      logicalTime: event.logicalTime,
      recordedAt: event.receivedAt,
      previousOwnerId: nextIncident.committedOwnerId,
      resultingOwnerId: nextIncident.committedOwnerId,
      resultingStatus: nextIncident.status,
      reason,
      eventSnapshot: event,
    });

    const updated: Incident = {
      ...nextIncident,
      conflictClaims: [...nextIncident.conflictClaims, event],
      eventHistory: [...nextIncident.eventHistory, auditEntry],
    };

    return {
      event,
      classification: 'UNRESOLVED',
      committed: false,
      reason,
      incident: updated,
    };
  }

  // 5. Semantic transition validation at current ownershipEpoch
  const semanticError = validateSemanticTransition(nextIncident, event);
  if (semanticError !== null) {
    throw new ConflictStateError(semanticError);
  }

  // 6. VALID transition -> commit and increment ownershipEpoch
  processedEventIds.add(event.eventId);
  const transition = applyCommittedTransition(nextIncident, event);

  const auditEntry = createAuditEntry({
    kind: 'EVENT_PROCESSED',
    incident: nextIncident,
    eventId: event.eventId,
    coordinatorId: event.coordinatorId,
    responderId: event.responderId,
    eventType: event.eventType,
    classification: 'VALID',
    baseEpoch: event.baseEpoch,
    resultingEpoch: transition.nextEpoch,
    logicalTime: event.logicalTime,
    recordedAt: event.receivedAt,
    previousOwnerId: nextIncident.committedOwnerId,
    resultingOwnerId: transition.nextOwnerId,
    resultingStatus: transition.nextStatus,
    reason: transition.reason,
    eventSnapshot: event,
  });

  const updated: Incident = {
    ...nextIncident,
    committedOwnerId: transition.nextOwnerId,
    status: transition.nextStatus,
    ownershipEpoch: transition.nextEpoch,
    eventHistory: [...nextIncident.eventHistory, auditEntry],
  };

  return {
    event,
    classification: 'VALID',
    committed: true,
    reason: transition.reason,
    incident: updated,
  };
}

/**
 * Reconciles a batch of events (such as queued provisional claims arriving upon
 * partition heal). Detects incompatible claims originating from the same observed
 * ownershipEpoch without using timestamps alone to pick a winner.
 */
export function reconcileEvents(
  incident: Incident,
  events: readonly OwnershipEvent[],
  processedEventIds: Set<string>
): ReconciliationResult {
  if (events.length === 0) {
    throw new ValidationError('At least one event is required for reconciliation.');
  }

  for (const event of events) {
    if (event.incidentId !== incident.incidentId) {
      throw new ValidationError(
        `Event incidentId "${event.incidentId}" does not match target incident "${incident.incidentId}".`
      );
    }
    if (!processedEventIds.has(event.eventId) && event.baseEpoch > incident.ownershipEpoch) {
      throw new ValidationError(
        `Event "${event.eventId}" references future baseEpoch ${event.baseEpoch}, above current ownershipEpoch ${incident.ownershipEpoch}.`
      );
    }
  }

  let workingIncident = cloneIncident(incident);
  const outcomes: EventProcessingResult[] = [];
  const currentEpochCandidates: OwnershipEvent[] = [];
  const inBatchDuplicates: OwnershipEvent[] = [];

  // First pass: handle already-processed DUPLICATE and STALE events immediately
  const seenInBatch = new Set<string>();
  for (const event of events) {
    if (processedEventIds.has(event.eventId)) {
      const dupResult = processOwnershipEvent(workingIncident, event, processedEventIds);
      workingIncident = dupResult.incident;
      outcomes.push(dupResult);
      continue;
    }

    if (seenInBatch.has(event.eventId)) {
      inBatchDuplicates.push(event);
      continue;
    }
    seenInBatch.add(event.eventId);

    if (event.baseEpoch < workingIncident.ownershipEpoch) {
      const staleResult = processOwnershipEvent(workingIncident, event, processedEventIds);
      workingIncident = staleResult.incident;
      outcomes.push(staleResult);
      continue;
    }

    currentEpochCandidates.push(event);
  }

  const finalizeWithDuplicates = (
    targetIncident: Incident,
    conflictDetected: boolean
  ): ReconciliationResult => {
    let finalIncident = targetIncident;
    for (const dupEvent of inBatchDuplicates) {
      const dupResult = processOwnershipEvent(finalIncident, dupEvent, processedEventIds);
      finalIncident = dupResult.incident;
      outcomes.push(dupResult);
    }
    return {
      incident: finalIncident,
      outcomes,
      conflictDetected,
    };
  };

  if (currentEpochCandidates.length === 0) {
    return finalizeWithDuplicates(workingIncident, workingIncident.status === 'UNRESOLVED');
  }

  // If incident is already UNRESOLVED, route candidates through processOwnershipEvent -> UNRESOLVED
  if (workingIncident.status === 'UNRESOLVED') {
    for (const candidate of currentEpochCandidates) {
      const res = processOwnershipEvent(workingIncident, candidate, processedEventIds);
      workingIncident = res.incident;
      outcomes.push(res);
    }
    return finalizeWithDuplicates(workingIncident, true);
  }

  // Validate semantic preconditions for all current-epoch candidates before deciding commit vs conflict
  for (const candidate of currentEpochCandidates) {
    const semanticError = validateSemanticTransition(workingIncident, candidate);
    if (semanticError !== null) {
      throw new ConflictStateError(semanticError);
    }
  }

  // Check if all current-epoch candidates are mutually compatible
  const reference = currentEpochCandidates[0];
  const hasIncompatibleClaim = currentEpochCandidates.some(
    (candidate) => !areClaimsCompatible(reference, candidate)
  );

  if (hasIncompatibleClaim) {
    // CONFLICT detected! Never silently overwrite using timestamps.
    // Transition incident to UNRESOLVED requiring authorised human intervention.
    const nextConflictClaims = [...workingIncident.conflictClaims, ...currentEpochCandidates];
    let updatedHistory = [...workingIncident.eventHistory];

    for (const candidate of currentEpochCandidates) {
      processedEventIds.add(candidate.eventId);
      const reason = `Conflict detected at observed epoch ${candidate.baseEpoch}: incompatible ${candidate.eventType} claim by ${candidate.coordinatorId} for "${candidate.responderId}". Halted as UNRESOLVED for authorised human intervention.`;
      const tempIncidentSnapshot: Incident = {
        ...workingIncident,
        status: 'UNRESOLVED',
        conflictClaims: nextConflictClaims,
        eventHistory: updatedHistory,
      };
      const auditEntry = createAuditEntry({
        kind: 'EVENT_PROCESSED',
        incident: tempIncidentSnapshot,
        eventId: candidate.eventId,
        coordinatorId: candidate.coordinatorId,
        responderId: candidate.responderId,
        eventType: candidate.eventType,
        classification: 'CONFLICT',
        baseEpoch: candidate.baseEpoch,
        resultingEpoch: workingIncident.ownershipEpoch,
        logicalTime: candidate.logicalTime,
        recordedAt: candidate.receivedAt,
        previousOwnerId: workingIncident.committedOwnerId,
        resultingOwnerId: workingIncident.committedOwnerId,
        resultingStatus: 'UNRESOLVED',
        reason,
        eventSnapshot: candidate,
      });
      updatedHistory = [...updatedHistory, auditEntry];

      outcomes.push({
        event: candidate,
        classification: 'CONFLICT',
        committed: false,
        reason,
        incident: {
          ...workingIncident,
          status: 'UNRESOLVED',
          conflictClaims: nextConflictClaims,
          eventHistory: updatedHistory,
        },
      });
    }

    workingIncident = {
      ...workingIncident,
      status: 'UNRESOLVED',
      conflictClaims: nextConflictClaims,
      eventHistory: updatedHistory,
    };

    return finalizeWithDuplicates(workingIncident, true);
  }

  // All candidates at current epoch are compatible: first commits VALID, any remaining become STALE
  for (const candidate of currentEpochCandidates) {
    const res = processOwnershipEvent(workingIncident, candidate, processedEventIds);
    workingIncident = res.incident;
    outcomes.push(res);
  }

  return finalizeWithDuplicates(workingIncident, false);
}

/**
 * Reconciles all buffered provisional claims on an incident and clears processed
 * provisional claims while preserving the complete append-only eventHistory.
 */
export function reconcileProvisionalClaims(
  incident: Incident,
  processedEventIds: Set<string>
): ReconciliationResult {
  if (incident.provisionalClaims.length === 0) {
    throw new ValidationError(
      `Incident "${incident.incidentId}" has no pending provisional claims to reconcile.`
    );
  }

  const eventsToReconcile = incident.provisionalClaims.map((claim) => claim.event);
  const result = reconcileEvents(incident, eventsToReconcile, processedEventIds);

  return {
    ...result,
    incident: {
      ...result.incident,
      provisionalClaims: [],
    },
  };
}

/**
 * Authorised human intervention operation resolving an UNRESOLVED ownership conflict.
 * Increments ownershipEpoch and appends an immutable CONFLICT_RESOLVED audit record.
 */
export function resolveOwnershipConflict(
  incident: Incident,
  input: ResolveConflictInput & {readonly authorisationRole: AuthorisationRole}
): Incident {
  if (incident.status !== 'UNRESOLVED') {
    throw new ConflictStateError(
      `Incident "${incident.incidentId}" is not in UNRESOLVED conflict status (current status: ${incident.status}).`
    );
  }

  const nextIncident = cloneIncident(incident);
  const nextEpoch = nextIncident.ownershipEpoch + 1;
  const nextOwnerId =
    input.resolutionAction === 'ASSIGN_OWNER' ? input.selectedResponderId : null;
  const nextStatus: Incident['status'] =
    input.resolutionAction === 'ASSIGN_OWNER' ? 'COMMITTED' : 'UNASSIGNED';

  const logicalTime =
    input.logicalTime ??
    nextIncident.eventHistory.reduce(
      (maxTime, entry) => Math.max(maxTime, entry.logicalTime),
      0
    ) + 1;

  const recordedAt = new Date().toISOString();
  const reason =
    input.resolutionAction === 'ASSIGN_OWNER'
      ? `Authorised resolution by ${input.authorisedBy} (${input.authorisationRole}): assigned committed ownership to "${nextOwnerId}" (${input.rationale}). Epoch incremented ${nextIncident.ownershipEpoch} -> ${nextEpoch}.`
      : `Authorised resolution by ${input.authorisedBy} (${input.authorisationRole}): released incident to UNASSIGNED (${input.rationale}). Epoch incremented ${nextIncident.ownershipEpoch} -> ${nextEpoch}.`;

  const auditEntry = createAuditEntry({
    kind: 'CONFLICT_RESOLVED',
    incident: nextIncident,
    eventId: null,
    coordinatorId: `${input.authorisationRole}:${input.authorisedBy}`,
    responderId: nextOwnerId,
    eventType: null,
    classification: 'VALID',
    baseEpoch: nextIncident.ownershipEpoch,
    resultingEpoch: nextEpoch,
    logicalTime,
    recordedAt,
    previousOwnerId: nextIncident.committedOwnerId,
    resultingOwnerId: nextOwnerId,
    resultingStatus: nextStatus,
    reason,
  });

  return {
    ...nextIncident,
    committedOwnerId: nextOwnerId,
    status: nextStatus,
    ownershipEpoch: nextEpoch,
    conflictClaims: [],
    provisionalClaims: [],
    eventHistory: [...nextIncident.eventHistory, auditEntry],
  };
}
