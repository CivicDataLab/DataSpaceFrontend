import assert from 'node:assert/strict';
import { test } from 'node:test';

import { eventFieldErrors, type EventDraft } from '../../../../events/model.ts';
import { requireItemId, requireSuccess } from './resource-save.ts';

const event: EventDraft = {
  name: 'Data meetup',
  location: 'Delhi',
  startDate: '2027-01-10',
  endDate: '2027-01-11',
  lumaEmbed: 'https://lu.ma/embed/event/evt-1/simple',
};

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
