import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {IncidentManager} from '../services/incidentManager.ts';
import {NetworkSimulator} from '../services/networkSimulator.ts';
import {ConflictStateError} from '../validation/incidentValidation.ts';

describe('Deterministic Network Partition Simulator & Dual Coordinators', () => {
  it('starts with both coordinators connected and synchronized on epoch 0', () => {
    const manager = new IncidentManager();
    const sim = new NetworkSimulator(manager);
    const snap = sim.getSnapshot();

    assert.equal(snap.linkState, 'CONNECTED');
    assert.equal(snap.coordinators.length, 2);
    assert.equal(snap.coordinators[0]?.linkState, 'CONNECTED');
    assert.equal(snap.coordinators[1]?.linkState, 'CONNECTED');
    assert.equal(snap.coordinators[0]?.localIncidents[0]?.observedEpoch, 0);
    assert.equal(snap.coordinators[1]?.localIncidents[0]?.observedEpoch, 0);
  });

  it('isolates coordinator provisional claims during partition and surfaces CONFLICT as UNRESOLVED after restoration', () => {
    const manager = new IncidentManager();
    const sim = new NetworkSimulator(manager);

    sim.disconnectNetwork();

    const afterCoordA = sim.submitCoordinatorAction({
      coordinatorId: 'coord-a',
      incidentId: 'INC-101',
      responderId: 'resp-alpha',
      eventType: 'ACCEPT',
    });

    const coordA = afterCoordA.coordinators.find((c) => c.id === 'coord-a');
    const coordB = afterCoordA.coordinators.find((c) => c.id === 'coord-b');
    assert.equal(coordA?.localIncidents[0]?.provisionalClaim?.responderId, 'resp-alpha');
    assert.equal(coordA?.localIncidents[0]?.provisionalClaim?.isAuthoritative, false);
    assert.equal(coordA?.localEventHistory.length, 1);
    // Coordinator B must NOT see Coordinator A's claim while partitioned
    assert.equal(coordB?.localIncidents[0]?.provisionalClaim, null);
    assert.equal(coordB?.localEventHistory.length, 0);

    const afterCoordB = sim.submitCoordinatorAction({
      coordinatorId: 'coord-b',
      incidentId: 'INC-101',
      responderId: 'resp-bravo',
      eventType: 'ACCEPT',
    });

    // Authoritative ownership remains UNASSIGNED during partition
    const authIncident = afterCoordB.authoritativeIncidents.find(
      (i) => i.incidentId === 'INC-101'
    );
    assert.equal(authIncident?.status, 'UNASSIGNED');
    assert.equal(authIncident?.committedOwnerId, null);
    assert.equal(authIncident?.ownershipEpoch, 0);
    assert.equal(afterCoordB.counts.pending, 2);

    // Cannot deliver while partitioned
    assert.throws(() => sim.deliverAllPending(), ConflictStateError);

    // Restore network and exchange queued claims
    sim.restoreNetwork();
    const reconciled = sim.deliverAllPending();

    const postAuth = reconciled.authoritativeIncidents.find((i) => i.incidentId === 'INC-101');
    assert.equal(postAuth?.status, 'UNRESOLVED');
    assert.equal(postAuth?.committedOwnerId, null);
    assert.equal(postAuth?.ownershipEpoch, 0);
    assert.equal(reconciled.counts.delivered, 2);
    assert.equal(reconciled.messages[0]?.outcome, 'CONFLICT');
    assert.equal(reconciled.messages[1]?.outcome, 'CONFLICT');

    // Resolve via authorised commander
    const resolved = sim.resolveConflict('INC-101', {
      authorisedBy: 'Cmdr. Vance',
      authorisationRole: 'INCIDENT_COMMANDER',
      resolutionAction: 'ASSIGN_OWNER',
      selectedResponderId: 'resp-bravo',
      rationale: 'Unit Bravo closest to pump station.',
    });
    const resolvedInc = resolved.authoritativeIncidents.find((i) => i.incidentId === 'INC-101');
    assert.equal(resolvedInc?.status, 'COMMITTED');
    assert.equal(resolvedInc?.committedOwnerId, 'resp-bravo');
    assert.equal(resolvedInc?.ownershipEpoch, 1);
    // Connected coordinators both sync to epoch 1 and Unit Bravo
    assert.equal(resolved.coordinators[0]?.localIncidents[0]?.observedEpoch, 1);
    assert.equal(resolved.coordinators[1]?.localIncidents[0]?.observedCommittedOwnerId, 'resp-bravo');
  });

  it('handles deterministic packet drops and duplicate packets safely', () => {
    const manager = new IncidentManager();
    const sim = new NetworkSimulator(manager);

    sim.updateConfig({
      messageDelaySteps: 1,
      dropProbability: 1,
      duplicateProbability: 0,
    });

    const afterDrop = sim.submitCoordinatorAction({
      coordinatorId: 'coord-a',
      incidentId: 'INC-102',
      responderId: 'resp-delta',
      eventType: 'ACCEPT',
    });
    assert.equal(afterDrop.counts.pending, 1);

    const steppedDrop = sim.advanceStep(1);
    assert.equal(steppedDrop.counts.dropped, 1);
    assert.equal(steppedDrop.messages[0]?.status, 'DROPPED');
    assert.equal(steppedDrop.messages[0]?.outcome, 'DROPPED_BY_LINK');
    assert.equal(
      steppedDrop.authoritativeIncidents.find((i) => i.incidentId === 'INC-102')?.status,
      'UNASSIGNED'
    );

    // Now configure 0% drop and 100% duplicate delivery
    sim.updateConfig({
      messageDelaySteps: 0,
      dropProbability: 0,
      duplicateProbability: 1,
    });

    const afterDup = sim.submitCoordinatorAction({
      coordinatorId: 'coord-a',
      incidentId: 'INC-102',
      responderId: 'resp-delta',
      eventType: 'ACCEPT',
    });

    assert.equal(afterDup.counts.delivered, 1);
    assert.equal(afterDup.counts.duplicated, 1);
    const inc102 = afterDup.authoritativeIncidents.find((i) => i.incidentId === 'INC-102');
    assert.equal(inc102?.committedOwnerId, 'resp-delta');
    assert.equal(inc102?.ownershipEpoch, 1);
    const dupMsg = afterDup.messages.find((m) => m.status === 'DUPLICATED');
    assert.equal(dupMsg?.outcome, 'DUPLICATE');
  });

  it('detects out-of-order message delivery and classifies late older-epoch events as STALE', () => {
    const manager = new IncidentManager();
    const sim = new NetworkSimulator(manager);

    sim.updateConfig({
      messageDelaySteps: 2,
      dropProbability: 0,
      duplicateProbability: 0,
    });

    sim.submitCoordinatorAction({
      coordinatorId: 'coord-a',
      incidentId: 'INC-103',
      responderId: 'resp-alpha',
      eventType: 'ACCEPT',
    });
    const queuedBoth = sim.submitCoordinatorAction({
      coordinatorId: 'coord-a',
      incidentId: 'INC-103',
      responderId: 'resp-charlie',
      eventType: 'ACCEPT',
    });

    const msg1 = queuedBoth.messages[0];
    const msg2 = queuedBoth.messages[1];
    assert.ok(msg1 && msg2);

    // Deliver second message (localSequence 2) before first message (localSequence 1)
    sim.deliverSingleMessage(msg2.messageId);
    const afterOutOfOrder = sim.deliverSingleMessage(msg1.messageId);

    const lateMsg1 = afterOutOfOrder.messages.find((m) => m.messageId === msg1.messageId);
    assert.equal(lateMsg1?.outOfOrderDetected, true);
    assert.equal(lateMsg1?.outcome, 'STALE');
    assert.equal(afterOutOfOrder.counts.outOfOrder, 1);
    assert.equal(
      afterOutOfOrder.authoritativeIncidents.find((i) => i.incidentId === 'INC-103')
        ?.committedOwnerId,
      'resp-charlie'
    );
  });

  it('replays deterministic scenarios with identical outcomes', () => {
    const manager = new IncidentManager();
    const sim = new NetworkSimulator(manager);

    const firstReplay = sim.replayScenario();
    const secondReplay = sim.replayScenario();

    assert.deepEqual(
      firstReplay.messages.map((m) => ({
        messageId: m.messageId,
        status: m.status,
        outcome: m.outcome,
        delaySteps: m.delaySteps,
      })),
      secondReplay.messages.map((m) => ({
        messageId: m.messageId,
        status: m.status,
        outcome: m.outcome,
        delaySteps: m.delaySteps,
      }))
    );
    assert.deepEqual(firstReplay.counts, secondReplay.counts);
  });
});
