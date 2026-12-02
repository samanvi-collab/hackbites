import type {
  AuthorisationRole,
  CreateIncidentInput,
  EventProcessingResult,
  Incident,
  OwnershipEvent,
  ReconciliationResult,
  ResolveConflictInput,
} from '../../shared/types.ts';
import {INITIAL_AUTHORITATIVE_INCIDENTS} from '../data/deterministicSeed.ts';
import {ConflictStateError, NotFoundError} from '../validation/incidentValidation.ts';
import {
  processOwnershipEvent,
  recordProvisionalClaim,
  reconcileEvents,
  reconcileProvisionalClaims,
  resolveOwnershipConflict,
} from './ownershipStateMachine.ts';

function cloneIncident(incident: Incident): Incident {
  return {
    ...incident,
    eventHistory: [...incident.eventHistory],
    provisionalClaims: [...incident.provisionalClaims],
    conflictClaims: [...incident.conflictClaims],
  };
}

export class IncidentManager {
  private incidents: Map<string, Incident>;
  private processedEventIds: Set<string>;
  private nextCustomIncidentNumber: number;

  constructor(initialIncidents: readonly Incident[] = INITIAL_AUTHORITATIVE_INCIDENTS) {
    this.incidents = new Map();
    this.processedEventIds = new Set();
    this.nextCustomIncidentNumber = 104;
    this.seed(initialIncidents);
  }

  public seed(initialIncidents: readonly Incident[] = INITIAL_AUTHORITATIVE_INCIDENTS): void {
    this.incidents.clear();
    this.processedEventIds.clear();
    this.nextCustomIncidentNumber = 104;
    for (const item of initialIncidents) {
      this.incidents.set(item.incidentId, cloneIncident(item));
    }
  }

  public listIncidents(): Incident[] {
    return Array.from(this.incidents.values(), cloneIncident);
  }

  public getIncident(incidentId: string): Incident {
    const incident = this.incidents.get(incidentId);
    if (!incident) {
      throw new NotFoundError(`Incident "${incidentId}" was not found.`);
    }
    return cloneIncident(incident);
  }

  public createIncident(input: CreateIncidentInput): Incident {
    const incidentId =
      input.incidentId ?? `INC-${this.nextCustomIncidentNumber++}`;

    if (this.incidents.has(incidentId)) {
      throw new ConflictStateError(`Incident "${incidentId}" already exists.`);
    }

    const created: Incident = {
      incidentId,
      title: input.title,
      description: input.description,
      priority: input.priority,
      location: input.location,
      status: 'UNASSIGNED',
      committedOwnerId: null,
      ownershipEpoch: 0,
      eventHistory: [],
      provisionalClaims: [],
      conflictClaims: [],
    };

    this.incidents.set(incidentId, created);
    return cloneIncident(created);
  }

  public recordProvisionalClaim(
    incidentId: string,
    event: OwnershipEvent,
    coordinatorDisconnected: boolean
  ): Incident {
    const current = this.getIncident(incidentId);
    const updated = recordProvisionalClaim(current, event, coordinatorDisconnected);
    this.incidents.set(incidentId, updated);
    return cloneIncident(updated);
  }

  public submitOwnershipEvent(
    incidentId: string,
    event: OwnershipEvent
  ): EventProcessingResult {
    const current = this.getIncident(incidentId);
    const result = processOwnershipEvent(current, event, this.processedEventIds);
    this.incidents.set(incidentId, result.incident);
    return {
      ...result,
      incident: cloneIncident(result.incident),
    };
  }

  public reconcileEventBatch(
    incidentId: string,
    events: readonly OwnershipEvent[]
  ): ReconciliationResult {
    const current = this.getIncident(incidentId);
    const result = reconcileEvents(current, events, this.processedEventIds);
    this.incidents.set(incidentId, result.incident);
    return {
      ...result,
      incident: cloneIncident(result.incident),
    };
  }

  public reconcilePendingProvisionalClaims(incidentId: string): ReconciliationResult {
    const current = this.getIncident(incidentId);
    const result = reconcileProvisionalClaims(current, this.processedEventIds);
    this.incidents.set(incidentId, result.incident);
    return {
      ...result,
      incident: cloneIncident(result.incident),
    };
  }

  public resolveConflict(
    incidentId: string,
    input: ResolveConflictInput & {readonly authorisationRole: AuthorisationRole}
  ): Incident {
    const current = this.getIncident(incidentId);
    const updated = resolveOwnershipConflict(current, input);
    this.incidents.set(incidentId, updated);
    return cloneIncident(updated);
  }

  public hasProcessedEvent(eventId: string): boolean {
    return this.processedEventIds.has(eventId);
  }
}

export const incidentManager = new IncidentManager();
