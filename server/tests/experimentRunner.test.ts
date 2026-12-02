import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {ExperimentRunner} from '../services/experimentRunner.ts';
import {
  ValidationError,
  validateExperimentConfigInput,
} from '../validation/incidentValidation.ts';

describe('Baseline Comparison & Multi-Run Evaluation Metrics', () => {
  it('evaluates all 7 metrics across identical network traces deterministically', () => {
    const runner = new ExperimentRunner();

    const first = runner.runExperiment({
      seed: 'DET-BENCH-01',
      runCount: 4,
      scenarioProfile: 'mixed_partition_stress',
      messageDelaySteps: 2,
      dropProbability: 0.1,
      duplicateProbability: 0.4,
      autoResolveConflicts: true,
    });

    const second = runner.runExperiment({
      seed: 'DET-BENCH-01',
      runCount: 4,
      scenarioProfile: 'mixed_partition_stress',
      messageDelaySteps: 2,
      dropProbability: 0.1,
      duplicateProbability: 0.4,
      autoResolveConflicts: true,
    });

    assert.equal(first.runs.length, 4);
    assert.equal(first.metricDefinitions.length, 7);
    assert.deepEqual(first.runs, second.runs);
    assert.deepEqual(first.aggregate, second.aggregate);
  });

  it('shows honest trade-off in partition_dual_accept where Approach A converges faster while Approach B prevents split-brain violations and preserves unresolved conflicts', () => {
    const runner = new ExperimentRunner();

    // Without autoResolveConflicts, Approach B leaves conflicts UNRESOLVED for human intervention
    const unresolvedSuite = runner.runExperiment({
      seed: 'PARTITION-SPLIT-01',
      runCount: 3,
      scenarioProfile: 'partition_dual_accept',
      messageDelaySteps: 1,
      dropProbability: 0,
      duplicateProbability: 0,
      autoResolveConflicts: false,
    });

    // Approach A silently picks first arrival (0 flagged unresolved conflicts, fast convergence, but split-brain violations & discarded valid claims)
    assert.equal(unresolvedSuite.aggregate.approachA.unresolvedConflicts, 0);
    assert.ok(
      unresolvedSuite.aggregate.approachA.simultaneousCommittedOwnershipViolations > 0
    );
    assert.ok(unresolvedSuite.aggregate.approachA.validAcceptanceRejectionRate > 0);
    assert.ok(unresolvedSuite.aggregate.approachA.convergenceTimeSteps !== null);

    // Approach B eliminates split-brain violations and preserves unresolved conflicts
    assert.equal(
      unresolvedSuite.aggregate.approachB.simultaneousCommittedOwnershipViolations,
      0
    );
    assert.ok(unresolvedSuite.aggregate.approachB.unresolvedConflicts > 0);

    // With autoResolveConflicts enabled, Approach B takes additional steps for human resolution vs Approach A
    const resolvedSuite = runner.runExperiment({
      seed: 'PARTITION-SPLIT-01',
      runCount: 3,
      scenarioProfile: 'partition_dual_accept',
      messageDelaySteps: 1,
      dropProbability: 0,
      duplicateProbability: 0,
      autoResolveConflicts: true,
    });

    assert.equal(resolvedSuite.aggregate.approachB.unresolvedConflicts, 0);
    assert.ok(resolvedSuite.aggregate.approachB.convergenceTimeSteps !== null);
    assert.ok(resolvedSuite.aggregate.approachA.convergenceTimeSteps !== null);
    assert.ok(
      resolvedSuite.aggregate.approachB.convergenceTimeSteps >=
        resolvedSuite.aggregate.approachA.convergenceTimeSteps
    );
  });

  it('measures stale acceptance errors and duplicate transitions under reordered_handoff_and_stale', () => {
    const runner = new ExperimentRunner();

    const suite = runner.runExperiment({
      seed: 'STALE-DUP-TEST',
      runCount: 3,
      scenarioProfile: 'reordered_handoff_and_stale',
      messageDelaySteps: 1,
      dropProbability: 0,
      duplicateProbability: 1,
      autoResolveConflicts: true,
    });

    assert.ok(suite.aggregate.approachA.staleAcceptanceErrorRate > 0);
    assert.equal(suite.aggregate.approachB.staleAcceptanceErrorRate, 0);
    assert.ok(suite.aggregate.approachA.duplicateTransitionRate > 0);
    assert.equal(suite.aggregate.approachB.duplicateTransitionRate, 0);
  });

  it('validates experiment configuration inputs strictly', () => {
    assert.throws(
      () => validateExperimentConfigInput({runCount: 25}),
      ValidationError
    );
    assert.throws(
      () => validateExperimentConfigInput({scenarioProfile: 'invalid_profile'}),
      ValidationError
    );
    assert.throws(
      () => validateExperimentConfigInput({dropProbability: 1.5}),
      ValidationError
    );
  });
});
