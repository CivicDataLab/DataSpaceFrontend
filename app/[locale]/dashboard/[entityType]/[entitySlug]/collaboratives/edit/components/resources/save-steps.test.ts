import assert from 'node:assert/strict';
import { test } from 'node:test';

import { runSaveSteps, type FinishedSteps } from './save-steps.ts';

function recorder(failOn?: string) {
  const calls: string[] = [];
  let failing = failOn;
  return {
    calls,
    recover: () => {
      failing = undefined;
    },
    step: (name: string, input?: string) => ({
      name,
      input,
      run: async () => {
        calls.push(name);
        if (name === failing) throw new Error(`${name} failed`);
      },
    }),
  };
}

test('runs every step once, in order', async () => {
  const { calls, step } = recorder();
  await runSaveSteps(
    [step('create'), step('publish'), step('connect')],
    new Map()
  );
  assert.deepEqual(calls, ['create', 'publish', 'connect']);
});

test('stops at the step that fails and reports its error', async () => {
  const { calls, step } = recorder('publish');
  await assert.rejects(
    runSaveSteps(
      [step('create'), step('publish'), step('connect')],
      new Map()
    ),
    /publish failed/
  );
  assert.deepEqual(calls, ['create', 'publish']);
});

test('a retry carries on from the failed step', async () => {
  const { calls, step, recover } = recorder('connect');
  const finished: FinishedSteps = new Map();
  const steps = [step('create'), step('publish'), step('connect')];
  await assert.rejects(runSaveSteps(steps, finished));
  recover();
  await runSaveSteps(steps, finished);
  assert.deepEqual(calls, ['create', 'publish', 'connect', 'connect']);
});

test('a step runs again when the values it sends have changed', async () => {
  const { calls, step, recover } = recorder('publish');
  const finished: FinishedSteps = new Map();
  await assert.rejects(
    runSaveSteps(
      [step('create'), step('details', 'old title'), step('publish')],
      finished
    )
  );
  recover();
  await runSaveSteps(
    [step('create'), step('details', 'new title'), step('publish')],
    finished
  );
  assert.deepEqual(calls, [
    'create',
    'details',
    'publish',
    'details',
    'publish',
  ]);
});
