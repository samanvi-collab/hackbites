import type {
  AuthorisationRole,
  CoordinatorId,
  CoordinatorLocalEventRecord,
  CoordinatorLocalIncidentView,
  CoordinatorState,
  Incident,
  LinkConnectivityState,
  NetworkConfig,
  NetworkMessage,
  NetworkSimulationSnapshot,
  OwnershipEvent,
  OwnershipEventType,
  ReplayAction,
  ResolveConflictInput,
} from '../../shared/types.ts';
import {
  DEFAULT_PARTITION_REPLAY_SCRIPT,
  DETERMINISTIC_RESPONDERS,
  DETERMINISTIC_SCENARIO,
  INITIAL_AUTHORITATIVE_INCIDENTS,
  INITIAL_COORDINATORS,
} from '../data/deterministicSeed.ts';
import {
  ConflictStateError,
  NotFoundError,
} from '../validation/incidentValidation.ts';
import {IncidentManager, incidentManager as sharedIncidentManager} from './incidentManager.ts';
import {SeededRandom} from './seededRandom.ts';

function cloneCoordinator(coord: CoordinatorState): CoordinatorState {
  return {
    ...coord,
    localIncidents: coord.localIncidents.map((item) => ({
      ...item,
      provisionalClaim: item.provisionalClaim ? {...item.provisionalClaim} : null,
    })),
    localEventHistory: [...coord.localEventHistory],
  };
}

function buildInitialLocalIncidents(
  incidents: readonly Incident[],
  step: number
): CoordinatorLocalIncidentView[] {
  return incidents.map((inc) => ({
    incidentId: inc.incidentId,
    title: inc.title,
    priority: inc.priority,
    location: inc.location,
    observedEpoch: inc.ownershipEpoch,
    observedCommittedOwnerId: inc.committedOwnerId,
    observedStatus: inc.status,
    provisionalClaim: null,
    lastSyncedStep: step,
  }));
}

export class NetworkSimulator {
  private readonly manager: IncidentManager;
  private prng: SeededRandom;
  private config: NetworkConfig;
  private currentStep: number;
  private linkState: LinkConnectivityState;
  private coordinators: Map<CoordinatorId, CoordinatorState>;
  private messages: NetworkMessage[];
  private messageCounter: number;
  private highestDeliveredSeq: Record<CoordinatorId, number>;
  private replayLog: ReplayAction[];
  private isReplaying: boolean;

  constructor(manager: IncidentManager = sharedIncidentManager) {
    this.manager = manager;
    this.config = {
      seed: DETERMINISTIC_SCENARIO.deterministicSeed,
      messageDelaySteps: 1,
      dropProbability: 0,
      duplicateProbability: 0,
    };
    this.prng = new SeededRandom(this.config.seed);
    this.currentStep = 0;
    this.linkState = 'CONNECTED';
    this.coordinators = new Map();
    this.messages = [];
    this.messageCounter = 0;
    this.highestDeliveredSeq = {'coord-a': 0, 'coord-b': 0};
    this.replayLog = [];
    this.isReplaying = false;

    this.initializeCoordinators();
  }

  private initializeCoordinators(): void {
    const authoritativeIncidents = this.manager.listIncidents();
    this.coordinators.clear();
    for (const seedCoord of INITIAL_COORDINATORS) {
      const id = seedCoord.id as CoordinatorId;
      this.coordinators.set(id, {
        id,
        label: seedCoord.label,
        sector: seedCoord.sector,
        linkState: this.linkState,
        logicalClock: 0,
        localSequence: 0,
        pendingOutboxCount: 0,
        localIncidents: buildInitialLocalIncidents(authoritativeIncidents, this.currentStep),
        localEventHistory: [],
      });
    }
  }

  private recordReplayAction(action: ReplayAction): void {
    if (!this.isReplaying) {
      this.replayLog.push(action);
    }
  }

  private nextMessageId(): string {
    this.messageCounter += 1;
    return `MSG-${String(this.messageCounter).padStart(4, '0')}`;
  }

  private deterministicTimestamp(): string {
    const baseMs = Date.parse(DETERMINISTIC_SCENARIO.initialResetTimestamp);
    const offsetMs = this.currentStep * 10000 + this.messageCounter * 250;
    return new Date(baseMs + offsetMs).toISOString();
  }

  private refreshOutboxCounts(): void {
    for (const [coordId, coord] of this.coordinators.entries()) {
      const pendingCount = this.messages.filter(
        (m) => m.sourceCoordinatorId === coordId && m.status === 'PENDING'
      ).length;
      this.coordinators.set(coordId, {
        ...coord,
        linkState: this.linkState,
        pendingOutboxCount: pendingCount,
      });
    }
  }

  private syncConnectedCoordinators(): void {
    if (this.linkState !== 'CONNECTED') {
      return;
    }

    const authoritativeIncidents = this.manager.listIncidents();

    for (const [coordId, coord] of this.coordinators.entries()) {
      const updatedViews: CoordinatorLocalIncidentView[] = authoritativeIncidents.map((inc) => {
        const existingView = coord.localIncidents.find((v) => v.incidentId === inc.incidentId);
        const hasPendingForIncident = this.messages.some(
          (m) =>
            m.sourceCoordinatorId === coordId &&
            m.event.incidentId === inc.incidentId &&
            m.status === 'PENDING'
        );

        return {
          incidentId: inc.incidentId,
          title: inc.title,
          priority: inc.priority,
          location: inc.location,
          observedEpoch: inc.ownershipEpoch,
          observedCommittedOwnerId: inc.committedOwnerId,
          observedStatus: inc.status,
          provisionalClaim: hasPendingForIncident ? (existingView?.provisionalClaim ?? null) : null,
          lastSyncedStep: this.currentStep,
        };
      });

      this.coordinators.set(coordId, {
        ...coord,
        linkState: 'CONNECTED',
        localIncidents: updatedViews,
      });
    }

    this.refreshOutboxCounts();
  }

  public getSnapshot(): NetworkSimulationSnapshot {
    this.refreshOutboxCounts();

    const coordinators = Array.from(this.coordinators.values(), cloneCoordinator);
    const authoritativeIncidents = this.manager.listIncidents();
    const pending = this.messages.filter((m) => m.status === 'PENDING').length;
    const delivered = this.messages.filter((m) => m.status === 'DELIVERED').length;
    const dropped = this.messages.filter((m) => m.status === 'DROPPED').length;
    const duplicated = this.messages.filter(
      (m) => m.status === 'DUPLICATED' || m.isDuplicatePacket
    ).length;
    const outOfOrder = this.messages.filter((m) => m.outOfOrderDetected).length;

    return {
      seed: this.config.seed,
      currentStep: this.currentStep,
      linkState: this.linkState,
      config: {...this.config},
      coordinators,
      authoritativeIncidents,
      messages: this.messages.map((m) => ({...m, event: {...m.event}})),
      responders: DETERMINISTIC_RESPONDERS,
      replayLogLength: this.replayLog.length,
      counts: {
        pending,
        delivered,
        dropped,
        duplicated,
        outOfOrder,
      },
    };
  }

  public reset(seedOverride?: string): NetworkSimulationSnapshot {
    const nextSeed = seedOverride ?? DETERMINISTIC_SCENARIO.deterministicSeed;
    this.manager.seed(INITIAL_AUTHORITATIVE_INCIDENTS);
    this.config = {
      seed: nextSeed,
      messageDelaySteps: 1,
      dropProbability: 0,
      duplicateProbability: 0,
    };
    this.prng = new SeededRandom(nextSeed);
    this.currentStep = 0;
    this.linkState = 'CONNECTED';
    this.messages = [];
    this.messageCounter = 0;
    this.highestDeliveredSeq = {'coord-a': 0, 'coord-b': 0};
    if (!this.isReplaying) {
      this.replayLog = [];
    }
    this.initializeCoordinators();
    return this.getSnapshot();
  }

  public updateConfig(partial: Partial<NetworkConfig>): NetworkSimulationSnapshot {
    this.recordReplayAction({type: 'SET_CONFIG', config: partial});

    const seedChanged = partial.seed !== undefined && partial.seed !== this.config.seed;
    this.config = {
      ...this.config,
      ...partial,
    };
    if (seedChanged) {
      this.prng = new SeededRandom(this.config.seed);
    }

    return this.getSnapshot();
  }

  public disconnectNetwork(): NetworkSimulationSnapshot {
    this.recordReplayAction({type: 'DISCONNECT'});
    this.linkState = 'PARTITIONED';
    this.refreshOutboxCounts();
    return this.getSnapshot();
  }

  public restoreNetwork(): NetworkSimulationSnapshot {
    this.recordReplayAction({type: 'RESTORE'});
    this.linkState = 'CONNECTED';

    // Schedule queued offline messages for delivery according to deterministic delay config
    this.messages = this.messages.map((msg) => {
      if (msg.status !== 'PENDING') {
        return msg;
      }
      const assignedDelay =
        this.config.messageDelaySteps === 0
          ? 0
          : this.prng.nextInt(1, this.config.messageDelaySteps);
      return {
        ...msg,
        delaySteps: assignedDelay,
        deliverAtStep: this.currentStep + assignedDelay,
        outcomeReason:
          assignedDelay === 0
            ? 'Link restored; queued message ready for immediate delivery.'
            : `Link restored; queued message scheduled for delivery at step ${this.currentStep + assignedDelay}.`,
      };
    });

    this.syncConnectedCoordinators();
    return this.getSnapshot();
  }

  public submitCoordinatorAction(params: {
    readonly coordinatorId: CoordinatorId;
    readonly incidentId: string;
    readonly responderId: string;
    readonly eventType: OwnershipEventType;
  }): NetworkSimulationSnapshot {
    this.recordReplayAction({
      type: 'COORDINATOR_CLAIM',
      coordinatorId: params.coordinatorId,
      incidentId: params.incidentId,
      responderId: params.responderId,
      eventType: params.eventType,
    });

    const coord = this.coordinators.get(params.coordinatorId);
    if (!coord) {
      throw new NotFoundError(`Coordinator "${params.coordinatorId}" not found.`);
    }

    // Validate incident exists in authoritative store
    this.manager.getIncident(params.incidentId);

    const localView = coord.localIncidents.find((v) => v.incidentId === params.incidentId);
    if (!localView) {
      throw new NotFoundError(
        `Incident "${params.incidentId}" not present in coordinator "${params.coordinatorId}" local view.`
      );
    }

    const nextLogicalClock = coord.logicalClock + 1;
    const nextLocalSequence = coord.localSequence + 1;
    const eventId = `EVT-${params.coordinatorId.toUpperCase()}-${String(nextLocalSequence).padStart(3, '0')}-${params.incidentId}`;
    const receivedAt = this.deterministicTimestamp();

    const event: OwnershipEvent = {
      eventId,
      incidentId: params.incidentId,
      responderId: params.responderId,
      coordinatorId: params.coordinatorId,
      eventType: params.eventType,
      baseEpoch: localView.observedEpoch,
      localSequence: nextLocalSequence,
      logicalTime: nextLogicalClock,
      receivedAt,
      ...(params.eventType === 'HANDOFF' && localView.observedCommittedOwnerId
        ? {fromResponderId: localView.observedCommittedOwnerId}
        : {}),
    };

    const isPartitioned = this.linkState === 'PARTITIONED';

    // Record local history strictly inside this coordinator's isolated state
    const localRecord: CoordinatorLocalEventRecord = {
      localRecordId: `LOC-${params.coordinatorId.toUpperCase()}-${String(nextLocalSequence).padStart(3, '0')}`,
      event,
      recordedAtStep: this.currentStep,
      linkStateAtCreation: this.linkState,
      visibility: isPartitioned ? 'PROVISIONAL_LOCAL' : 'DISPATCHED_TO_LINK',
      note: isPartitioned
        ? `Partitioned: recorded provisional ${event.eventType} for ${event.responderId} locally at observed epoch ${event.baseEpoch} (not globally authoritative).`
        : `Connected: dispatched ${event.eventType} for ${event.responderId} at observed epoch ${event.baseEpoch} to link.`,
    };

    const updatedLocalIncidents = coord.localIncidents.map((view) => {
      if (view.incidentId !== params.incidentId) {
        return view;
      }
      return {
        ...view,
        provisionalClaim: {
          eventId: event.eventId,
          responderId: event.responderId,
          eventType: event.eventType,
          baseEpoch: event.baseEpoch,
          localSequence: event.localSequence,
          isAuthoritative: false as const,
        },
      };
    });

    this.coordinators.set(params.coordinatorId, {
      ...coord,
      logicalClock: nextLogicalClock,
      localSequence: nextLocalSequence,
      localIncidents: updatedLocalIncidents,
      localEventHistory: [...coord.localEventHistory, localRecord],
    });

    // If partitioned, record non-authoritative provisional claim in IncidentManager audit trail
    // without mutating committedOwnerId or ownershipEpoch, and without exposing to the peer coordinator.
    if (isPartitioned) {
      this.manager.recordProvisionalClaim(params.incidentId, event, true);
    }

    // Enqueue network message
    const delaySteps = isPartitioned
      ? Math.max(1, this.config.messageDelaySteps)
      : this.config.messageDelaySteps === 0
        ? 0
        : this.prng.nextInt(1, this.config.messageDelaySteps);

    const message: NetworkMessage = {
      messageId: this.nextMessageId(),
      event,
      sourceCoordinatorId: params.coordinatorId,
      destination: 'AUTHORITATIVE_STATE_MACHINE',
      createdAtStep: this.currentStep,
      deliverAtStep: this.currentStep + delaySteps,
      delaySteps,
      deliveryAttempts: 0,
      status: 'PENDING',
      isDuplicatePacket: false,
      originalMessageId: null,
      outOfOrderDetected: false,
      outcome: 'QUEUED',
      outcomeReason: isPartitioned
        ? 'Queued in coordinator outbox while network is partitioned.'
        : delaySteps === 0
          ? 'In flight for immediate delivery.'
          : `In flight with ${delaySteps}-step simulated delay (due at step ${this.currentStep + delaySteps}).`,
    };

    this.messages.push(message);
    this.refreshOutboxCounts();

    // If connected and zero delay, immediately deliver through the simulated link
    if (!isPartitioned && delaySteps === 0) {
      this.processDeliveryQueue([message.messageId]);
    }

    return this.getSnapshot();
  }

  public advanceStep(steps = 1): NetworkSimulationSnapshot {
    this.recordReplayAction({type: 'ADVANCE_STEP', steps});

    for (let i = 0; i < steps; i += 1) {
      this.currentStep += 1;
      if (this.linkState === 'CONNECTED') {
        const dueIds = this.messages
          .filter((m) => m.status === 'PENDING' && m.deliverAtStep <= this.currentStep)
          .map((m) => m.messageId);
        if (dueIds.length > 0) {
          this.processDeliveryQueue(dueIds);
        } else {
          this.syncConnectedCoordinators();
        }
      }
    }

    return this.getSnapshot();
  }

  public deliverSingleMessage(messageId: string): NetworkSimulationSnapshot {
    this.recordReplayAction({type: 'DELIVER_MESSAGE', messageId});

    if (this.linkState === 'PARTITIONED') {
      throw new ConflictStateError(
        'Cannot deliver pending messages while the network is partitioned. Restore network connectivity first.'
      );
    }

    const msg = this.messages.find((m) => m.messageId === messageId);
    if (!msg) {
      throw new NotFoundError(`Message "${messageId}" not found.`);
    }
    if (msg.status !== 'PENDING') {
      throw new ConflictStateError(
        `Message "${messageId}" is already in status "${msg.status}" and cannot be redelivered manually.`
      );
    }

    this.processDeliveryQueue([messageId]);
    return this.getSnapshot();
  }

  public deliverAllPending(): NetworkSimulationSnapshot {
    this.recordReplayAction({type: 'DELIVER_ALL_PENDING'});

    if (this.linkState === 'PARTITIONED') {
      throw new ConflictStateError(
        'Cannot exchange or deliver pending messages while the network is partitioned. Restore network connectivity first.'
      );
    }

    const pendingIds = this.messages
      .filter((m) => m.status === 'PENDING')
      .map((m) => m.messageId);

    if (pendingIds.length > 0) {
      this.processDeliveryQueue(pendingIds);
    } else {
      this.syncConnectedCoordinators();
    }

    return this.getSnapshot();
  }

  private processDeliveryQueue(targetMessageIds: readonly string[]): void {
    const survivingByIncident = new Map<string, NetworkMessage[]>();
    const spawnedDuplicateIds: string[] = [];

    for (const msgId of targetMessageIds) {
      const idx = this.messages.findIndex((m) => m.messageId === msgId);
      if (idx === -1) {
        continue;
      }
      const msg = this.messages[idx];
      if (msg.status !== 'PENDING') {
        continue;
      }

      const attempts = msg.deliveryAttempts + 1;

      // 1. Deterministic drop roll
      const dropRoll = this.prng.nextFloat();
      if (dropRoll < this.config.dropProbability) {
        this.messages[idx] = {
          ...msg,
          deliveryAttempts: attempts,
          status: 'DROPPED',
          outcome: 'DROPPED_BY_LINK',
          outcomeReason: `Packet dropped by simulated network loss (roll ${dropRoll.toFixed(3)} < ${this.config.dropProbability}).`,
        };
        continue;
      }

      // 2. Deterministic duplicate packet generation roll (only on original packets)
      if (!msg.isDuplicatePacket) {
        const dupRoll = this.prng.nextFloat();
        if (dupRoll < this.config.duplicateProbability) {
          const dupMsgId = this.nextMessageId();
          const duplicateMsg: NetworkMessage = {
            ...msg,
            messageId: dupMsgId,
            createdAtStep: this.currentStep,
            deliverAtStep: this.currentStep,
            delaySteps: 0,
            deliveryAttempts: 0,
            status: 'PENDING',
            isDuplicatePacket: true,
            originalMessageId: msg.messageId,
            outOfOrderDetected: false,
            outcome: 'QUEUED',
            outcomeReason: `Duplicate packet spawned from ${msg.messageId} (roll ${dupRoll.toFixed(3)} < ${this.config.duplicateProbability}).`,
          };
          this.messages.push(duplicateMsg);
          spawnedDuplicateIds.push(dupMsgId);
        }
      }

      // 3. Out-of-order detection per source coordinator sequence
      const prevMaxSeq = this.highestDeliveredSeq[msg.sourceCoordinatorId];
      const isOutOfOrder = msg.event.localSequence < prevMaxSeq;
      if (msg.event.localSequence > prevMaxSeq) {
        this.highestDeliveredSeq[msg.sourceCoordinatorId] = msg.event.localSequence;
      }

      this.messages[idx] = {
        ...msg,
        deliveryAttempts: attempts,
        outOfOrderDetected: isOutOfOrder,
      };

      const bucket = survivingByIncident.get(msg.event.incidentId) ?? [];
      bucket.push(this.messages[idx]);
      survivingByIncident.set(msg.event.incidentId, bucket);
    }

    // 4. Deliver surviving batches to the authoritative Ownership State Machine
    for (const [incidentId, batchMessages] of survivingByIncident.entries()) {
      const events = batchMessages.map((m) => m.event);
      try {
        const result = this.manager.reconcileEventBatch(incidentId, events);
        const usedOutcomeIndices = new Set<number>();

        const findMatchingOutcome = (msg: NetworkMessage) => {
          // Prefer matching non-DUPLICATE outcome for original packets, and DUPLICATE outcome for duplicate packets
          const preferredIndex = result.outcomes.findIndex(
            (o, idx) =>
              !usedOutcomeIndices.has(idx) &&
              o.event.eventId === msg.event.eventId &&
              (msg.isDuplicatePacket
                ? o.classification === 'DUPLICATE'
                : o.classification !== 'DUPLICATE')
          );
          if (preferredIndex !== -1) {
            usedOutcomeIndices.add(preferredIndex);
            return result.outcomes[preferredIndex];
          }
          const fallbackIndex = result.outcomes.findIndex(
            (o, idx) => !usedOutcomeIndices.has(idx) && o.event.eventId === msg.event.eventId
          );
          if (fallbackIndex !== -1) {
            usedOutcomeIndices.add(fallbackIndex);
            return result.outcomes[fallbackIndex];
          }
          return undefined;
        };

        for (const deliveredMsg of batchMessages) {
          const outcome = findMatchingOutcome(deliveredMsg);
          const msgIdx = this.messages.findIndex((m) => m.messageId === deliveredMsg.messageId);
          if (msgIdx !== -1 && outcome) {
            const finalStatus =
              deliveredMsg.isDuplicatePacket || outcome.classification === 'DUPLICATE'
                ? 'DUPLICATED'
                : 'DELIVERED';
            const outOfOrderPrefix = deliveredMsg.outOfOrderDetected
              ? '[Out-of-Order Arrival] '
              : '';
            this.messages[msgIdx] = {
              ...this.messages[msgIdx],
              status: finalStatus,
              outcome: outcome.classification,
              outcomeReason: `${outOfOrderPrefix}${outcome.reason}`,
            };
          }
        }
      } catch (error: unknown) {
        // Fallback: deliver individually so a single semantic error does not block sibling messages
        for (const singleMsg of batchMessages) {
          const msgIdx = this.messages.findIndex((m) => m.messageId === singleMsg.messageId);
          if (msgIdx === -1) {
            continue;
          }
          try {
            const singleRes = this.manager.submitOwnershipEvent(incidentId, singleMsg.event);
            const finalStatus = singleMsg.isDuplicatePacket ? 'DUPLICATED' : 'DELIVERED';
            const outOfOrderPrefix = singleMsg.outOfOrderDetected
              ? '[Out-of-Order Arrival] '
              : '';
            this.messages[msgIdx] = {
              ...this.messages[msgIdx],
              status: finalStatus,
              outcome: singleRes.classification,
              outcomeReason: `${outOfOrderPrefix}${singleRes.reason}`,
            };
          } catch (singleErr: unknown) {
            const message =
              singleErr instanceof Error
                ? singleErr.message
                : error instanceof Error
                  ? error.message
                  : 'Semantic rejection by ownership state machine.';
            this.messages[msgIdx] = {
              ...this.messages[msgIdx],
              status: singleMsg.isDuplicatePacket ? 'DUPLICATED' : 'DELIVERED',
              outcome: 'SEMANTIC_REJECTED',
              outcomeReason: message,
            };
          }
        }
      }
    }

    // 5. Process any spawned duplicate packets immediately in the same delivery wave
    //    so operators observe duplicate suppression clearly without stale lingering packets
    if (spawnedDuplicateIds.length > 0) {
      this.processSpawnedDuplicates(spawnedDuplicateIds);
    }

    this.syncConnectedCoordinators();
  }

  private processSpawnedDuplicates(duplicateIds: readonly string[]): void {
    for (const dupId of duplicateIds) {
      const idx = this.messages.findIndex((m) => m.messageId === dupId);
      if (idx === -1) {
        continue;
      }
      const dupMsg = this.messages[idx];
      try {
        const res = this.manager.submitOwnershipEvent(dupMsg.event.incidentId, dupMsg.event);
        this.messages[idx] = {
          ...dupMsg,
          deliveryAttempts: dupMsg.deliveryAttempts + 1,
          status: 'DUPLICATED',
          outcome: res.classification,
          outcomeReason: res.reason,
        };
      } catch (err: unknown) {
        this.messages[idx] = {
          ...dupMsg,
          deliveryAttempts: dupMsg.deliveryAttempts + 1,
          status: 'DUPLICATED',
          outcome: 'SEMANTIC_REJECTED',
          outcomeReason:
            err instanceof Error ? err.message : 'Duplicate packet rejected by state machine.',
        };
      }
    }
  }

  public resolveConflict(
    incidentId: string,
    input: ResolveConflictInput & {readonly authorisationRole: AuthorisationRole}
  ): NetworkSimulationSnapshot {
    this.recordReplayAction({
      type: 'RESOLVE_CONFLICT',
      incidentId,
      input,
    });

    this.manager.resolveConflict(incidentId, input);
    this.syncConnectedCoordinators();
    return this.getSnapshot();
  }

  public replayScenario(): NetworkSimulationSnapshot {
    const scriptToReplay: readonly ReplayAction[] =
      this.replayLog.length > 0 ? [...this.replayLog] : DEFAULT_PARTITION_REPLAY_SCRIPT;

    this.isReplaying = true;
    try {
      this.reset(this.config.seed);

      for (const action of scriptToReplay) {
        switch (action.type) {
          case 'SET_CONFIG':
            this.updateConfig(action.config);
            break;
          case 'DISCONNECT':
            this.disconnectNetwork();
            break;
          case 'RESTORE':
            this.restoreNetwork();
            break;
          case 'COORDINATOR_CLAIM':
            this.submitCoordinatorAction({
              coordinatorId: action.coordinatorId,
              incidentId: action.incidentId,
              responderId: action.responderId,
              eventType: action.eventType,
            });
            break;
          case 'ADVANCE_STEP':
            this.advanceStep(action.steps);
            break;
          case 'DELIVER_MESSAGE':
            this.deliverSingleMessage(action.messageId);
            break;
          case 'DELIVER_ALL_PENDING':
            this.deliverAllPending();
            break;
          case 'RESOLVE_CONFLICT': {
            const role = action.input.authorisationRole as AuthorisationRole;
            this.resolveConflict(action.incidentId, {
              ...action.input,
              authorisationRole: role,
            });
            break;
          }
        }
      }
    } finally {
      this.isReplaying = false;
      this.replayLog = [...scriptToReplay];
    }

    return this.getSnapshot();
  }

  public syncAfterExternalMutation(): void {
    this.syncConnectedCoordinators();
  }
}

export const networkSimulator = new NetworkSimulator();
