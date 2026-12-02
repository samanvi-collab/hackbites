import {CORE_MODULES} from '../../shared/modules.ts';
import type {
  CoordinatorNodeSummary,
  Incident,
  IncidentSeedSummary,
  IncidentSeverity,
  OwnershipLifecycleState,
  SimulationBootstrapResponse,
} from '../../shared/types.ts';
import {DETERMINISTIC_SCENARIO} from '../data/deterministicSeed.ts';
import {networkSimulator} from './networkSimulator.ts';

function mapPriorityToSeverity(priority: Incident['priority']): IncidentSeverity {
  if (priority === 'CRITICAL') {
    return 'Critical';
  }
  if (priority === 'HIGH') {
    return 'High';
  }
  return 'Moderate';
}

function mapIncidentStatusToLifecycle(incident: Incident): OwnershipLifecycleState {
  if (incident.status === 'UNRESOLVED') {
    return 'CONFLICT_DETECTED';
  }
  if (incident.status === 'COMMITTED') {
    return 'CONFIRMED';
  }
  if (incident.provisionalClaims.length > 0) {
    return 'PROVISIONALLY_CLAIMED';
  }
  return 'UNASSIGNED';
}

function toIncidentSeedSummary(incident: Incident, index: number): IncidentSeedSummary {
  return {
    id: `inc-${String(index + 1).padStart(2, '0')}`,
    code: incident.incidentId,
    title: incident.title,
    sector: incident.location,
    severity: mapPriorityToSeverity(incident.priority),
    reportedStep: index + 1,
    ownershipState: mapIncidentStatusToLifecycle(incident),
    recordedOwner: incident.committedOwnerId,
  };
}

class SimulationStore {
  public getBootstrapSnapshot(): SimulationBootstrapResponse {
    const netSnapshot = networkSimulator.getSnapshot();
    const incidents = netSnapshot.authoritativeIncidents.map((incident, index) =>
      toIncidentSeedSummary(incident, index)
    );

    const coordinators: CoordinatorNodeSummary[] = netSnapshot.coordinators.map((c) => ({
      id: c.id,
      label: c.label,
      sector: c.sector,
      linkState: c.linkState,
      logicalClock: c.logicalClock,
      pendingOutboxCount: c.pendingOutboxCount,
    }));

    return {
      scenarioId: DETERMINISTIC_SCENARIO.scenarioId,
      scenarioName: DETERMINISTIC_SCENARIO.scenarioName,
      deterministicSeed: netSnapshot.seed,
      currentStep: netSnapshot.currentStep,
      linkState: netSnapshot.linkState,
      incidents,
      coordinators,
      modules: CORE_MODULES,
      lastResetTimestamp: DETERMINISTIC_SCENARIO.initialResetTimestamp,
    };
  }

  public resetToDeterministicSeed(): SimulationBootstrapResponse {
    networkSimulator.reset();
    return this.getBootstrapSnapshot();
  }
}

export const simulationStore = new SimulationStore();
