import type {
  ApiHealthResponse,
  CoordinatorId,
  CreateIncidentInput,
  ExperimentConfig,
  ExperimentSuiteResult,
  Incident,
  NetworkConfig,
  NetworkSimulationSnapshot,
  OwnershipEventType,
  ReconciliationResult,
  ResolveConflictInput,
  SimulationBootstrapResponse,
} from '../../shared/types.ts';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
    },
    ...init,
  });

  if (!response.ok) {
    let errorMessage = `Simulation API request failed (${response.status} ${response.statusText})`;
    try {
      const parsed = (await response.json()) as {message?: string};
      if (parsed.message) {
        errorMessage = parsed.message;
      }
    } catch {
      // Fallback to HTTP status message
    }
    throw new Error(errorMessage);
  }

  return (await response.json()) as T;
}

export function fetchSimulationBootstrap(): Promise<SimulationBootstrapResponse> {
  return requestJson<SimulationBootstrapResponse>('/api/simulation/bootstrap');
}

export function resetSimulationScenario(): Promise<SimulationBootstrapResponse> {
  return requestJson<SimulationBootstrapResponse>('/api/simulation/reset', {
    method: 'POST',
  });
}

export function fetchApiHealth(): Promise<ApiHealthResponse> {
  return requestJson<ApiHealthResponse>('/api/health');
}

// Network Partition & Dual Coordinator Simulation API

export function fetchNetworkSimulationState(): Promise<NetworkSimulationSnapshot> {
  return requestJson<NetworkSimulationSnapshot>('/api/network/state');
}

export function resetNetworkSimulation(seed?: string): Promise<NetworkSimulationSnapshot> {
  return requestJson<NetworkSimulationSnapshot>('/api/network/reset', {
    method: 'POST',
    body: JSON.stringify(seed ? {seed} : {}),
  });
}

export function updateNetworkConfig(
  config: Partial<NetworkConfig>
): Promise<NetworkSimulationSnapshot> {
  return requestJson<NetworkSimulationSnapshot>('/api/network/config', {
    method: 'POST',
    body: JSON.stringify(config),
  });
}

export function disconnectNetwork(): Promise<NetworkSimulationSnapshot> {
  return requestJson<NetworkSimulationSnapshot>('/api/network/disconnect', {
    method: 'POST',
  });
}

export function restoreNetwork(): Promise<NetworkSimulationSnapshot> {
  return requestJson<NetworkSimulationSnapshot>('/api/network/restore', {
    method: 'POST',
  });
}

export function submitCoordinatorAction(params: {
  readonly coordinatorId: CoordinatorId;
  readonly incidentId: string;
  readonly responderId: string;
  readonly eventType: OwnershipEventType;
}): Promise<NetworkSimulationSnapshot> {
  return requestJson<NetworkSimulationSnapshot>('/api/network/coordinator-action', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export function advanceNetworkStep(steps = 1): Promise<NetworkSimulationSnapshot> {
  return requestJson<NetworkSimulationSnapshot>('/api/network/advance-step', {
    method: 'POST',
    body: JSON.stringify({steps}),
  });
}

export function deliverSingleMessage(messageId: string): Promise<NetworkSimulationSnapshot> {
  return requestJson<NetworkSimulationSnapshot>(
    `/api/network/deliver-message/${encodeURIComponent(messageId)}`,
    {
      method: 'POST',
    }
  );
}

export function deliverAllPendingMessages(): Promise<NetworkSimulationSnapshot> {
  return requestJson<NetworkSimulationSnapshot>('/api/network/deliver-pending', {
    method: 'POST',
  });
}

export function replayNetworkScenario(): Promise<NetworkSimulationSnapshot> {
  return requestJson<NetworkSimulationSnapshot>('/api/network/replay', {
    method: 'POST',
  });
}

export function resolveNetworkConflict(
  incidentId: string,
  input: ResolveConflictInput
): Promise<NetworkSimulationSnapshot> {
  return requestJson<NetworkSimulationSnapshot>(
    `/api/network/resolve/${encodeURIComponent(incidentId)}`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  );
}

// Baseline Comparison & Evaluation Metrics Experiments API

export function fetchExperimentState(): Promise<ExperimentSuiteResult> {
  return requestJson<ExperimentSuiteResult>('/api/experiments/state');
}

export function runComparisonExperiment(
  config: ExperimentConfig
): Promise<ExperimentSuiteResult> {
  return requestJson<ExperimentSuiteResult>('/api/experiments/run', {
    method: 'POST',
    body: JSON.stringify(config),
  });
}

// Incident Management & Reconciliation API

export async function fetchIncidents(): Promise<readonly Incident[]> {
  const data = await requestJson<{incidents: Incident[]}>('/api/incidents');
  return data.incidents;
}

export async function fetchIncidentById(incidentId: string): Promise<Incident> {
  const data = await requestJson<{incident: Incident}>(
    `/api/incidents/${encodeURIComponent(incidentId)}`
  );
  return data.incident;
}

export async function createIncident(input: CreateIncidentInput): Promise<Incident> {
  const data = await requestJson<{incident: Incident}>('/api/incidents', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.incident;
}

export function reconcileIncidentPendingClaims(
  incidentId: string
): Promise<ReconciliationResult> {
  return requestJson<ReconciliationResult>(
    `/api/incidents/${encodeURIComponent(incidentId)}/reconcile`,
    {
      method: 'POST',
      body: JSON.stringify({}),
    }
  );
}


