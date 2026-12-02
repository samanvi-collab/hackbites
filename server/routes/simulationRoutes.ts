import type {NextFunction, Request, Response} from 'express';
import {Router} from 'express';
import {CORE_MODULES} from '../../shared/modules.ts';
import type {ApiHealthResponse} from '../../shared/types.ts';
import {experimentRunner} from '../services/experimentRunner.ts';
import {incidentManager} from '../services/incidentManager.ts';
import {networkSimulator} from '../services/networkSimulator.ts';
import {simulationStore} from '../services/simulationStore.ts';
import {
  DomainError,
  validateCoordinatorActionInput,
  validateCreateIncidentInput,
  validateExperimentConfigInput,
  validateNetworkConfigInput,
  validateOwnershipEventInput,
  validateResolveConflictInput,
  validateStepAdvanceInput,
  validateSubmitOwnershipEventBatchInput,
} from '../validation/incidentValidation.ts';

export const simulationRouter = Router();

simulationRouter.get('/health', (_req, res) => {
  const payload: ApiHealthResponse = {
    status: 'ok',
    service: 'who-owns-this-incident-simulation-api',
    simulationEngineReady: true,
  };
  res.json(payload);
});

simulationRouter.get('/simulation/bootstrap', (_req, res) => {
  res.json(simulationStore.getBootstrapSnapshot());
});

simulationRouter.post('/simulation/reset', (_req, res) => {
  res.json(simulationStore.resetToDeterministicSeed());
});

simulationRouter.get('/modules', (_req, res) => {
  res.json({modules: CORE_MODULES});
});

// Incident Management & Deterministic Ownership State Machine Routes

simulationRouter.get('/incidents', (_req, res) => {
  res.json({incidents: incidentManager.listIncidents()});
});

simulationRouter.post('/incidents', (req, res, next) => {
  try {
    const input = validateCreateIncidentInput(req.body);
    const created = incidentManager.createIncident(input);
    networkSimulator.syncAfterExternalMutation();
    res.status(201).json({incident: created});
  } catch (error) {
    next(error);
  }
});

simulationRouter.get('/incidents/:incidentId', (req, res, next) => {
  try {
    const incident = incidentManager.getIncident(req.params.incidentId);
    res.json({incident});
  } catch (error) {
    next(error);
  }
});

simulationRouter.post('/incidents/:incidentId/provisional-claims', (req, res, next) => {
  try {
    const event = validateOwnershipEventInput(req.params.incidentId, req.body);
    const coordinatorDisconnected =
      typeof req.body === 'object' &&
      req.body !== null &&
      'coordinatorDisconnected' in req.body
        ? Boolean((req.body as {coordinatorDisconnected?: unknown}).coordinatorDisconnected)
        : true;
    const incident = incidentManager.recordProvisionalClaim(
      req.params.incidentId,
      event,
      coordinatorDisconnected
    );
    res.status(201).json({incident});
  } catch (error) {
    next(error);
  }
});

simulationRouter.post('/incidents/:incidentId/events', (req, res, next) => {
  try {
    const event = validateOwnershipEventInput(req.params.incidentId, req.body);
    const result = incidentManager.submitOwnershipEvent(req.params.incidentId, event);
    networkSimulator.syncAfterExternalMutation();
    res.json(result);
  } catch (error) {
    next(error);
  }
});

simulationRouter.post('/incidents/:incidentId/reconcile', (req, res, next) => {
  try {
    const body = req.body as {events?: unknown} | undefined;
    if (body && Array.isArray(body.events)) {
      const events = validateSubmitOwnershipEventBatchInput(req.params.incidentId, body);
      const result = incidentManager.reconcileEventBatch(req.params.incidentId, events);
      networkSimulator.syncAfterExternalMutation();
      res.json(result);
      return;
    }

    const result = incidentManager.reconcilePendingProvisionalClaims(req.params.incidentId);
    networkSimulator.syncAfterExternalMutation();
    res.json(result);
  } catch (error) {
    next(error);
  }
});

simulationRouter.post('/incidents/:incidentId/resolve', (req, res, next) => {
  try {
    const resolutionInput = validateResolveConflictInput(req.body);
    const incident = incidentManager.resolveConflict(req.params.incidentId, resolutionInput);
    networkSimulator.syncAfterExternalMutation();
    res.json({incident});
  } catch (error) {
    next(error);
  }
});

// Deterministic Network Partition Simulator & Coordinator Routes

simulationRouter.get('/network/state', (_req, res) => {
  res.json(networkSimulator.getSnapshot());
});

simulationRouter.post('/network/reset', (req, res, next) => {
  try {
    const seed =
      typeof req.body === 'object' &&
      req.body !== null &&
      typeof (req.body as {seed?: unknown}).seed === 'string' &&
      (req.body as {seed: string}).seed.trim().length > 0
        ? (req.body as {seed: string}).seed.trim()
        : undefined;
    res.json(networkSimulator.reset(seed));
  } catch (error) {
    next(error);
  }
});

simulationRouter.post('/network/config', (req, res, next) => {
  try {
    const config = validateNetworkConfigInput(req.body);
    res.json(networkSimulator.updateConfig(config));
  } catch (error) {
    next(error);
  }
});

simulationRouter.post('/network/disconnect', (_req, res) => {
  res.json(networkSimulator.disconnectNetwork());
});

simulationRouter.post('/network/restore', (_req, res) => {
  res.json(networkSimulator.restoreNetwork());
});

simulationRouter.post('/network/coordinator-action', (req, res, next) => {
  try {
    const input = validateCoordinatorActionInput(req.body);
    res.status(201).json(networkSimulator.submitCoordinatorAction(input));
  } catch (error) {
    next(error);
  }
});

simulationRouter.post('/network/advance-step', (req, res, next) => {
  try {
    const steps = validateStepAdvanceInput(req.body);
    res.json(networkSimulator.advanceStep(steps));
  } catch (error) {
    next(error);
  }
});

simulationRouter.post('/network/deliver-message/:messageId', (req, res, next) => {
  try {
    res.json(networkSimulator.deliverSingleMessage(req.params.messageId));
  } catch (error) {
    next(error);
  }
});

simulationRouter.post('/network/deliver-pending', (_req, res, next) => {
  try {
    res.json(networkSimulator.deliverAllPending());
  } catch (error) {
    next(error);
  }
});

simulationRouter.post('/network/replay', (_req, res, next) => {
  try {
    res.json(networkSimulator.replayScenario());
  } catch (error) {
    next(error);
  }
});

simulationRouter.post('/network/resolve/:incidentId', (req, res, next) => {
  try {
    const resolutionInput = validateResolveConflictInput(req.body);
    res.json(networkSimulator.resolveConflict(req.params.incidentId, resolutionInput));
  } catch (error) {
    next(error);
  }
});

// Baseline Comparison & Evaluation Metrics Experiment Routes

simulationRouter.get('/experiments/state', (_req, res) => {
  res.json(experimentRunner.getLatestResult());
});

simulationRouter.post('/experiments/run', (req, res, next) => {
  try {
    const config = validateExperimentConfigInput(req.body ?? {});
    const result = experimentRunner.runExperiment(config);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

simulationRouter.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof DomainError) {
    res.status(error.statusCode).json({
      error: error.code,
      message: error.message,
    });
    return;
  }

  console.error('Unhandled simulation API error:', error);
  res.status(500).json({
    error: 'INTERNAL_ERROR',
    message: 'An unexpected error occurred in the simulation backend.',
  });
});
