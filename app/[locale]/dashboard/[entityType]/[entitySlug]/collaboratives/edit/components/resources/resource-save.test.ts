import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ClientError } from 'graphql-request';

import {
  eventFieldErrors,
  eventWriteInput,
  type EventDraft,
} from '../../../../events/model.ts';
import {
  canDeleteDraft,
  failureMessage,
  newSession,
  publishFirstSteps,
  requireItemId,
  requireSuccess,
} from './resource-save.ts';
import { runSaveSteps } from './save-steps.ts';

const event: EventDraft = {
  name: 'Data meetup',
  location: 'Delhi',
  startDate: '2027-01-10',
  endDate: '2027-01-11',
  lumaEmbed: 'https://lu.ma/embed/event/evt-1/simple',
};

/** What the GraphQL client throws when the backend refuses a call. */
function refusal(message: string) {
  return new ClientError(
    {
      status: 200,
      data: null,
      errors: [
        {
          message,
          locations: [{ line: 2, column: 3 }],
          path: ['publishEvent'],
        },
      ] as never,
    },
    { query: 'mutation publishEventWizard { … }', variables: { id: 'event-1' } }
  );
}

/** What it throws when a gateway answers with a page of its own. */
const gatewayTimeout = new ClientError(
  { status: 504, error: '<html>504 Gateway Time-out</html>' },
  { query: 'mutation publishEventWizard { … }' }
);

/** Saves the way the drawer does, with calls that can be told to fail. */
function drawer() {
  const session = newSession();
  const log: string[] = [];
  const failures: Record<string, unknown> = {};
  const call =
    (name: string) =>
    async (...args: unknown[]) => {
      log.push(
        [name, ...args.filter((arg) => typeof arg === 'string')].join(' ')
      );
      if (failures[name]) throw failures[name];
      return 'event-1';
    };
  const save = async (draft: EventDraft) => {
    const steps = publishFirstSteps(session, eventWriteInput(draft), {
      create: call('create'),
      update: async (id) => void (await call('update')(id)),
      publish: async (id) => void (await call('publish')(id)),
      connect: async (id) => void (await call('connect')(id)),
    });
    await runSaveSteps(steps, session.finished);
  };
  return { session, log, failures, save };
}

test('an event without its required fields is refused in the form', () => {
  const errors = eventFieldErrors(
    { name: ' ', location: '', startDate: '', endDate: '', lumaEmbed: '' },
    true
  );
  assert.deepEqual(Object.keys(errors).sort(), [
    'endDate',
    'location',
    'lumaEmbed',
    'name',
    'startDate',
  ]);
});

test('an event cannot end before it starts, but can end the same day', () => {
  assert.ok(
    eventFieldErrors({ ...event, endDate: '2027-01-09' }, true).endDate
  );
  assert.deepEqual(
    eventFieldErrors({ ...event, endDate: '2027-01-10' }, true),
    {}
  );
});

test('only a Luma embed is accepted', () => {
  for (const lumaEmbed of [
    'https://example.com/embed/event',
    'http://lu.ma/embed/event/evt-1',
    'https://lu.ma/evt-1',
  ]) {
    assert.ok(eventFieldErrors({ ...event, lumaEmbed }, true).lumaEmbed);
  }
});

test('saves in order: create, publish, connect', async () => {
  const { log, save } = drawer();
  await save(event);
  assert.deepEqual(log, ['create', 'publish event-1', 'connect event-1']);
});

test('a refused publish keeps the draft, and Retry does not create it again', async () => {
  const { log, failures, save, session } = drawer();
  failures.publish = refusal('Location is required.');
  await assert.rejects(save(event));
  assert.equal(canDeleteDraft(session), true);
  delete failures.publish;
  await save(event);
  assert.deepEqual(log, [
    'create',
    'publish event-1',
    'publish event-1',
    'connect event-1',
  ]);
});

test('an edit before Retry updates the same draft once', async () => {
  const { log, failures, save } = drawer();
  failures.publish = refusal('Location is required.');
  await assert.rejects(save(event));
  delete failures.publish;
  await save({ ...event, location: 'Pune' });
  assert.deepEqual(log.slice(2), [
    'update event-1',
    'publish event-1',
    'connect event-1',
  ]);
});

test('connect failing after publish retries only the connection', async () => {
  const { log, failures, save, session } = drawer();
  failures.connect = new Error('Only a published event can be linked.');
  await assert.rejects(save(event));
  assert.equal(session.finished.has('publish'), true);
  assert.equal(canDeleteDraft(session), false);
  delete failures.connect;
  await save(event);
  assert.deepEqual(log.slice(2), ['connect event-1', 'connect event-1']);
});

test('nothing is deleted when nothing was created', async () => {
  const { failures, save, session } = drawer();
  failures.create = refusal('Not allowed.');
  await assert.rejects(save(event));
  assert.equal(canDeleteDraft(session), false);
});

test('a draft is kept when the publish answer was lost', async () => {
  for (const lost of [
    new TypeError('Failed to fetch'),
    new DOMException('signal timed out', 'TimeoutError'),
    gatewayTimeout,
  ]) {
    const { failures, save, session } = drawer();
    failures.publish = lost;
    await assert.rejects(save(event));
    assert.equal(canDeleteDraft(session), false);
    // A clear refusal later does not say what the lost call did.
    failures.publish = refusal('Location is required.');
    await assert.rejects(save(event));
    assert.equal(canDeleteDraft(session), false);
  }
});

test('a draft is deleted when only an earlier step lost its answer', async () => {
  const { failures, save, session } = drawer();
  failures.publish = refusal('Location is required.');
  await assert.rejects(save(event));
  failures.update = new TypeError('Failed to fetch');
  await assert.rejects(save({ ...event, name: 'New name' }));
  assert.equal(canDeleteDraft(session), true);
});

test('a refused publish shows what the backend said and nothing else', async () => {
  const { failures, save } = drawer();
  const said = 'Cannot publish yet: add a location.';
  failures.publish = refusal(said);
  await assert.rejects(save(event), (error: Error) => {
    assert.match(error.message, /"request":/);
    assert.equal(failureMessage(error, 'Try again.'), said);
    return true;
  });
  // The way the Collaborative page reports a refused connection.
  assert.equal(
    failureMessage(new Error('Not in draft status.'), 'Try again.'),
    'Not in draft status.'
  );
});

test('without a word from the backend the form shows its own message', () => {
  for (const error of [
    gatewayTimeout,
    refusal(' '),
    new TypeError('Failed to fetch'),
    new DOMException('signal timed out', 'TimeoutError'),
    undefined,
  ]) {
    assert.equal(failureMessage(error, 'Try again.'), 'Try again.');
  }
});

test('a mutation envelope counts as saved only with success', () => {
  assert.deepEqual(
    requireSuccess({ success: true, data: { id: '7' } }, 'Failed.'),
    { id: '7' }
  );
  assert.throws(() => requireSuccess(null, 'Failed.'), /^Error: Failed\.$/);
  assert.throws(
    () =>
      requireSuccess(
        {
          success: false,
          errors: { fieldErrors: [{ messages: ['End date is required.'] }] },
        },
        'Failed.'
      ),
    /End date is required\./
  );
});

test('an item answer counts as saved only with an id', () => {
  assert.equal(requireItemId({ id: 12 }, 'Failed.'), '12');
  assert.throws(() => requireItemId({}, 'Failed.'), /Failed\./);
  assert.throws(() => requireItemId(null, 'Failed.'), /Failed\./);
  assert.throws(
    () =>
      requireItemId({ messages: [{ message: 'No permission.' }] }, 'Failed.'),
    /No permission\./
  );
});

test('without the right to publish: connect first, then submit for review', async () => {
  const session = newSession();
  const log: string[] = [];
  let refuse = true;
  const call = (name: string) => async () => void log.push(name);
  const save = () =>
    runSaveSteps(
      publishFirstSteps(session, eventWriteInput(event), {
        create: async () => {
          log.push('create');
          return 'event-1';
        },
        update: call('update'),
        publish: call('publish'),
        connect: call('connect'),
        submit: async (id) => {
          log.push(`submit ${id}`);
          if (refuse) throw refusal('Already in review.');
        },
      }),
      session.finished
    );

  await assert.rejects(save(), /Already in review/);
  assert.deepEqual(log, ['create', 'connect', 'submit event-1']);
  // It is connected by now, so closing must not delete it.
  assert.equal(canDeleteDraft(session), false);
  assert.equal(session.finished.has('publish'), false);

  refuse = false;
  await save();
  assert.deepEqual(log.slice(3), ['submit event-1']);
});
