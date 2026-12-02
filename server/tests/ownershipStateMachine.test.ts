import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {IncidentManager} from '../services/incidentManager.ts';
import {
  ConflictStateError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
  validateCreateIncidentInput,
  validateOwnershipEventInput,
  validateResolveConflictInput,
  validateSubmitOwnershipEventBatchInput,
} from '../validation/incidentValidation.ts';

describe('Incident Management & Deterministic Ownership State Machine', () => {
  it('seeds deterministic incidents and validates incident creation', () => {
    const manager = new IncidentManager();
    const seeded = manager.listIncidents();
    assert.equal(seeded.length, 3);
    assert.equal(seeded[0]?.incidentId, 'INC-101');
    assert.equal(seeded[0]?.status, 'UNASSIGNED');
    assert.equal(seeded[0]?.committedOwnerId, null);
    assert.equal(seeded[0]?.ownershipEpoch, 0);

    const created = manager.createIncident(
      validateCreateIncidentInput({
        title: 'West Canal Spillway Breach',
        description: 'Sandbag reinforcement team required at spillway gate 2.',
        priority: 'CRITICAL',
        location: 'Sector West-4',
      })
    );
    assert.equal(created.incidentId, 'INC-104');
    assert.equal(created.status, 'UNASSIGNED');
    assert.equal(created.ownershipEpoch, 0);

    assert.throws(
      () =>
        manager.createIncident(
          validateCreateIncidentInput({
            incidentId: 'INC-101',
            title: 'Duplicate ID Test',
            description: 'Should fail on duplicate incidentId.',
            priority: 'HIGH',
            location: 'Sector North-1',
          })
        ),
      ConflictStateError
    );

    assert.throws(
      () =>
        validateCreateIncidentInput({
          title: '   ',
          description: 'Invalid empty title',
          priority: 'HIGH',
          location: 'Sector North-1',
        }),
      ValidationError
    );

    assert.throws(() => manager.getIncident('INC-999'), NotFoundError);
  });

  it('commits VALID ACCEPT, HANDOFF, and RELEASE transitions and increments ownershipEpoch', () => {
    const manager = new IncidentManager();

    const acceptResult = manager.submitOwnershipEvent('INC-101', {
      eventId: 'evt-accept-1',
      incidentId: 'INC-101',
      responderId: 'resp-alpha',
      coordinatorId: 'coord-a',
      eventType: 'ACCEPT',
      baseEpoch: 0,
      localSequence: 1,
      logicalTime: 1,
      receivedAt: '2026-12-02T12:01:00.000Z',
    });

    assert.equal(acceptResult.classification, 'VALID');
    assert.equal(acceptResult.committed, true);
    assert.equal(acceptResult.incident.committedOwnerId, 'resp-alpha');
    assert.equal(acceptResult.incident.status, 'COMMITTED');
    assert.equal(acceptResult.incident.ownershipEpoch, 1);

    const handoffResult = manager.submitOwnershipEvent('INC-101', {
      eventId: 'evt-handoff-1',
      incidentId: 'INC-101',
      responderId: 'resp-bravo',
      fromResponderId: 'resp-alpha',
      coordinatorId: 'coord-a',
      eventType: 'HANDOFF',
      baseEpoch: 1,
      localSequence: 2,
      logicalTime: 2,
      receivedAt: '2026-12-02T12:02:00.000Z',
    });

    assert.equal(handoffResult.classification, 'VALID');
    assert.equal(handoffResult.committed, true);
    assert.equal(handoffResult.incident.committedOwnerId, 'resp-bravo');
    assert.equal(handoffResult.incident.status, 'COMMITTED');
    assert.equal(handoffResult.incident.ownershipEpoch, 2);

    const releaseResult = manager.submitOwnershipEvent('INC-101', {
      eventId: 'evt-release-1',
      incidentId: 'INC-101',
      responderId: 'resp-bravo',
      coordinatorId: 'coord-b',
      eventType: 'RELEASE',
      baseEpoch: 2,
      localSequence: 1,
      logicalTime: 3,
      receivedAt: '2026-12-02T12:03:00.000Z',
    });

    assert.equal(releaseResult.classification, 'VALID');
    assert.equal(releaseResult.committed, true);
    assert.equal(releaseResult.incident.committedOwnerId, null);
    assert.equal(releaseResult.incident.status, 'UNASSIGNED');
    assert.equal(releaseResult.incident.ownershipEpoch, 3);
    assert.equal(releaseResult.incident.eventHistory.length, 3);
  });

  it('rejects semantically invalid transitions without mutating committed ownership', () => {
    const manager = new IncidentManager();

    // Cannot HANDOFF an UNASSIGNED incident
    assert.throws(
      () =>
        manager.submitOwnershipEvent('INC-101', {
          eventId: 'evt-bad-handoff',
          incidentId: 'INC-101',
          responderId: 'resp-alpha',
          coordinatorId: 'coord-a',
          eventType: 'HANDOFF',
          baseEpoch: 0,
          localSequence: 1,
          logicalTime: 1,
          receivedAt: '2026-12-02T12:01:00.000Z',
        }),
      ConflictStateError
    );

    // Commit ACCEPT first
    manager.submitOwnershipEvent('INC-101', {
      eventId: 'evt-ok-accept',
      incidentId: 'INC-101',
      responderId: 'resp-alpha',
      coordinatorId: 'coord-a',
      eventType: 'ACCEPT',
      baseEpoch: 0,
      localSequence: 1,
      logicalTime: 1,
      receivedAt: '2026-12-02T12:01:00.000Z',
    });

    // Non-owner cannot RELEASE
    assert.throws(
      () =>
        manager.submitOwnershipEvent('INC-101', {
          eventId: 'evt-wrong-release',
          incidentId: 'INC-101',
          responderId: 'resp-bravo',
          coordinatorId: 'coord-b',
          eventType: 'RELEASE',
          baseEpoch: 1,
          localSequence: 1,
          logicalTime: 2,
          receivedAt: '2026-12-02T12:02:00.000Z',
        }),
      ConflictStateError
    );

    const current = manager.getIncident('INC-101');
    assert.equal(current.committedOwnerId, 'resp-alpha');
    assert.equal(current.ownershipEpoch, 1);
  });

  it('separates provisional local claims from committed global ownership', () => {
    const manager = new IncidentManager();

    const afterProvisional = manager.recordProvisionalClaim(
      'INC-102',
      {
        eventId: 'evt-prov-a1',
        incidentId: 'INC-102',
        responderId: 'resp-alpha',
        coordinatorId: 'coord-a',
        eventType: 'ACCEPT',
        baseEpoch: 0,
        localSequence: 1,
        logicalTime: 1,
        receivedAt: '2026-12-02T12:01:00.000Z',
      },
      true
    );

    assert.equal(afterProvisional.status, 'UNASSIGNED');
    assert.equal(afterProvisional.committedOwnerId, null);
    assert.equal(afterProvisional.ownershipEpoch, 0);
    assert.equal(afterProvisional.provisionalClaims.length, 1);
    assert.equal(afterProvisional.provisionalClaims[0]?.isAuthoritative, false);
    assert.equal(afterProvisional.provisionalClaims[0]?.coordinatorDisconnected, true);
    assert.equal(afterProvisional.eventHistory.length, 1);
    assert.equal(afterProvisional.eventHistory[0]?.kind, 'PROVISIONAL_CLAIM_RECORDED');
  });

  it('classifies DUPLICATE events idempotently without extra transitions or epoch increments', () => {
    const manager = new IncidentManager();

    const first = manager.submitOwnershipEvent('INC-101', {
      eventId: 'evt-dup-1',
      incidentId: 'INC-101',
      responderId: 'resp-alpha',
      coordinatorId: 'coord-a',
      eventType: 'ACCEPT',
      baseEpoch: 0,
      localSequence: 1,
      logicalTime: 1,
      receivedAt: '2026-12-02T12:01:00.000Z',
    });
    assert.equal(first.classification, 'VALID');
    assert.equal(first.incident.ownershipEpoch, 1);

    const duplicate = manager.submitOwnershipEvent('INC-101', {
      eventId: 'evt-dup-1',
      incidentId: 'INC-101',
      responderId: 'resp-alpha',
      coordinatorId: 'coord-a',
      eventType: 'ACCEPT',
      baseEpoch: 0,
      localSequence: 1,
      logicalTime: 1,
      receivedAt: '2026-12-02T12:04:00.000Z',
    });

    assert.equal(duplicate.classification, 'DUPLICATE');
    assert.equal(duplicate.committed, false);
    assert.equal(duplicate.incident.committedOwnerId, 'resp-alpha');
    assert.equal(duplicate.incident.ownershipEpoch, 1);
    assert.equal(duplicate.incident.eventHistory.length, 2);
    assert.equal(duplicate.incident.eventHistory[1]?.classification, 'DUPLICATE');
  });

  it('classifies STALE events from superseded epochs without overwriting newer committed ownership', () => {
    const manager = new IncidentManager();

    manager.submitOwnershipEvent('INC-101', {
      eventId: 'evt-epoch0-commit',
      incidentId: 'INC-101',
      responderId: 'resp-alpha',
      coordinatorId: 'coord-a',
      eventType: 'ACCEPT',
      baseEpoch: 0,
      localSequence: 1,
      logicalTime: 1,
      receivedAt: '2026-12-02T12:01:00.000Z',
    });

    // Later arrival carrying older baseEpoch: 0, even with a newer receivedAt timestamp
    const staleResult = manager.submitOwnershipEvent('INC-101', {
      eventId: 'evt-delayed-stale',
      incidentId: 'INC-101',
      responderId: 'resp-charlie',
      coordinatorId: 'coord-b',
      eventType: 'ACCEPT',
      baseEpoch: 0,
      localSequence: 1,
      logicalTime: 2,
      receivedAt: '2026-12-02T12:15:00.000Z',
    });

    assert.equal(staleResult.classification, 'STALE');
    assert.equal(staleResult.committed, false);
    assert.equal(staleResult.incident.committedOwnerId, 'resp-alpha');
    assert.equal(staleResult.incident.ownershipEpoch, 1);
    assert.equal(staleResult.incident.status, 'COMMITTED');
    assert.equal(staleResult.incident.eventHistory.length, 2);
  });

  it('detects CONFLICT across incompatible claims at the same baseEpoch regardless of timestamps and halts as UNRESOLVED', () => {
    const manager = new IncidentManager();

    // Two disconnected coordinators record incompatible provisional claims at observed epoch 0
    manager.recordProvisionalClaim(
      'INC-102',
      {
        eventId: 'evt-coord-a-claim',
        incidentId: 'INC-102',
        responderId: 'resp-alpha',
        coordinatorId: 'coord-a',
        eventType: 'ACCEPT',
        baseEpoch: 0,
        localSequence: 1,
        logicalTime: 1,
        receivedAt: '2026-12-02T12:05:00.000Z', // Later timestamp
      },
      true
    );

    manager.recordProvisionalClaim(
      'INC-102',
      {
        eventId: 'evt-coord-b-claim',
        incidentId: 'INC-102',
        responderId: 'resp-bravo',
        coordinatorId: 'coord-b',
        eventType: 'ACCEPT',
        baseEpoch: 0,
        localSequence: 1,
        logicalTime: 1,
        receivedAt: '2026-12-02T12:01:00.000Z', // Earlier timestamp
      },
      true
    );

    const reconciled = manager.reconcilePendingProvisionalClaims('INC-102');

    assert.equal(reconciled.conflictDetected, true);
    assert.equal(reconciled.outcomes.length, 2);
    assert.equal(reconciled.outcomes[0]?.classification, 'CONFLICT');
    assert.equal(reconciled.outcomes[1]?.classification, 'CONFLICT');
    assert.equal(reconciled.incident.status, 'UNRESOLVED');
    assert.equal(reconciled.incident.committedOwnerId, null);
    assert.equal(reconciled.incident.ownershipEpoch, 0);
    assert.equal(reconciled.incident.conflictClaims.length, 2);
    assert.equal(reconciled.incident.provisionalClaims.length, 0);

    // Subsequent claim at baseEpoch 0 while UNRESOLVED is classified UNRESOLVED and blocked
    const blocked = manager.submitOwnershipEvent('INC-102', {
      eventId: 'evt-while-unresolved',
      incidentId: 'INC-102',
      responderId: 'resp-delta',
      coordinatorId: 'coord-a',
      eventType: 'ACCEPT',
      baseEpoch: 0,
      localSequence: 2,
      logicalTime: 2,
      receivedAt: '2026-12-02T12:06:00.000Z',
    });

    assert.equal(blocked.classification, 'UNRESOLVED');
    assert.equal(blocked.committed, false);
    assert.equal(blocked.incident.status, 'UNRESOLVED');
    assert.equal(blocked.incident.committedOwnerId, null);
  });

  it('handles duplicate events inside a reconciliation batch as DUPLICATE without false commit', () => {
    const manager = new IncidentManager();

    const batchResult = manager.reconcileEventBatch('INC-103', [
      {
        eventId: 'evt-batch-1',
        incidentId: 'INC-103',
        responderId: 'resp-alpha',
        coordinatorId: 'coord-a',
        eventType: 'ACCEPT',
        baseEpoch: 0,
        localSequence: 1,
        logicalTime: 1,
        receivedAt: '2026-12-02T12:01:00.000Z',
      },
      {
        eventId: 'evt-batch-1',
        incidentId: 'INC-103',
        responderId: 'resp-alpha',
        coordinatorId: 'coord-a',
        eventType: 'ACCEPT',
        baseEpoch: 0,
        localSequence: 1,
        logicalTime: 1,
        receivedAt: '2026-12-02T12:01:05.000Z',
      },
      {
        eventId: 'evt-batch-2',
        incidentId: 'INC-103',
        responderId: 'resp-bravo',
        coordinatorId: 'coord-b',
        eventType: 'ACCEPT',
        baseEpoch: 0,
        localSequence: 1,
        logicalTime: 1,
        receivedAt: '2026-12-02T12:01:10.000Z',
      },
    ]);

    assert.equal(batchResult.conflictDetected, true);
    assert.equal(batchResult.incident.status, 'UNRESOLVED');
    assert.equal(batchResult.incident.committedOwnerId, null);
    assert.deepEqual(
      batchResult.outcomes.map((o) => o.classification),
      ['CONFLICT', 'CONFLICT', 'DUPLICATE']
    );
  });

  it('requires authorised human intervention to resolve UNRESOLVED conflicts and increments ownershipEpoch', () => {
    const manager = new IncidentManager();

    manager.reconcileEventBatch('INC-101', [
      {
        eventId: 'evt-c1',
        incidentId: 'INC-101',
        responderId: 'resp-alpha',
        coordinatorId: 'coord-a',
        eventType: 'ACCEPT',
        baseEpoch: 0,
        localSequence: 1,
        logicalTime: 1,
        receivedAt: '2026-12-02T12:01:00.000Z',
      },
      {
        eventId: 'evt-c2',
        incidentId: 'INC-101',
        responderId: 'resp-bravo',
        coordinatorId: 'coord-b',
        eventType: 'ACCEPT',
        baseEpoch: 0,
        localSequence: 1,
        logicalTime: 1,
        receivedAt: '2026-12-02T12:02:00.000Z',
      },
    ]);

    // Unauthorised role rejected
    assert.throws(
      () =>
        validateResolveConflictInput({
          authorisedBy: 'Trainee User',
          authorisationRole: 'OBSERVER',
          resolutionAction: 'ASSIGN_OWNER',
          selectedResponderId: 'resp-bravo',
          rationale: 'Attempted unauthorised override.',
        }),
      ForbiddenError
    );

    const validResolution = validateResolveConflictInput({
      authorisedBy: 'Cmdr. Elena Vance',
      authorisationRole: 'INCIDENT_COMMANDER',
      resolutionAction: 'ASSIGN_OWNER',
      selectedResponderId: 'resp-bravo',
      rationale: 'Unit Bravo has high-clearance boat closest to North Levee.',
    });

    const resolved = manager.resolveConflict('INC-101', validResolution);

    assert.equal(resolved.status, 'COMMITTED');
    assert.equal(resolved.committedOwnerId, 'resp-bravo');
    assert.equal(resolved.ownershipEpoch, 1);
    assert.equal(resolved.conflictClaims.length, 0);
    assert.equal(
      resolved.eventHistory[resolved.eventHistory.length - 1]?.kind,
      'CONFLICT_RESOLVED'
    );

    // Any delayed packet from epoch 0 arriving after resolution must be STALE
    const postResolutionStale = manager.submitOwnershipEvent('INC-101', {
      eventId: 'evt-late-epoch0',
      incidentId: 'INC-101',
      responderId: 'resp-alpha',
      coordinatorId: 'coord-a',
      eventType: 'ACCEPT',
      baseEpoch: 0,
      localSequence: 2,
      logicalTime: 4,
      receivedAt: '2026-12-02T12:30:00.000Z',
    });

    assert.equal(postResolutionStale.classification, 'STALE');
    assert.equal(postResolutionStale.incident.committedOwnerId, 'resp-bravo');
    assert.equal(postResolutionStale.incident.ownershipEpoch, 1);
  });

  it('validates coordinator authorisation and batch payload structures strictly', () => {
    assert.throws(
      () =>
        validateOwnershipEventInput('INC-101', {
          eventId: 'evt-unauth',
          responderId: 'resp-alpha',
          coordinatorId: 'coord-rogue',
          eventType: 'ACCEPT',
          baseEpoch: 0,
          localSequence: 1,
          logicalTime: 1,
        }),
      ForbiddenError
    );

    assert.throws(
      () =>
        validateOwnershipEventInput('INC-101', {
          eventId: 'evt-bad-epoch',
          responderId: 'resp-alpha',
          coordinatorId: 'coord-a',
          eventType: 'ACCEPT',
          baseEpoch: -1,
          localSequence: 1,
          logicalTime: 1,
        }),
      ValidationError
    );

    assert.throws(
      () => validateSubmitOwnershipEventBatchInput('INC-101', {events: []}),
      ValidationError
    );
  });
});
