import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  connectedContentText,
  errorMessage,
  firstIncompleteCollaborativeEditStep,
  isCollaborativeContentComplete,
} from './collaborative-summary.ts';

test('any one of the four kinds completes the content step', () => {
  for (const field of ['datasets', 'useCases', 'publications', 'events']) {
    assert.equal(
      isCollaborativeContentComplete({ [field]: [{}] }),
      true,
      field
    );
  }
});

test('nothing connected is not complete', () => {
  assert.equal(isCollaborativeContentComplete({}), false);
  assert.equal(
    isCollaborativeContentComplete({ datasets: [], events: null }),
    false
  );
});

test('the review text counts every connected kind', () => {
  assert.equal(
    connectedContentText({
      datasets: [{}],
      useCases: [{}],
      publications: [{}, {}],
      events: [{}],
    }),
    '1 dataset, 1 use case, 2 publications and 1 event connected.'
  );
});

test('a dataset and a use case keep the wording the regression tests read', () => {
  assert.equal(
    connectedContentText({ datasets: [{}], useCases: [{}] }),
    '1 dataset and 1 use case connected.'
  );
});

test('kinds with nothing connected are left out', () => {
  assert.equal(
    connectedContentText({ datasets: [], events: [{}, {}] }),
    '2 events connected.'
  );
});

test('with nothing connected the text asks for one of the four', () => {
  assert.equal(
    connectedContentText({ datasets: null }),
    'Add at least one dataset, use case, publication or event to continue.'
  );
});

test('the wizard opens on content until something is connected', () => {
  const about = {
    title: 'Clean Air',
    summary: '<p>Text</p>',
    sectors: [{}],
    sdgs: [{}],
  };
  assert.equal(firstIncompleteCollaborativeEditStep(about), 'content');
  assert.equal(
    firstIncompleteCollaborativeEditStep({ ...about, events: [{}] }),
    'publish'
  );
});

test('a refused GraphQL call shows only what the server said', () => {
  const refused = 'Collaborative with ID 4 is not in draft status.';
  const error = Object.assign(
    new Error(`${refused}: {"response":{},"request":{"query":"mutation"}}`),
    { response: { status: 200, errors: [{ message: refused }] } }
  );
  assert.equal(errorMessage(error, 'Fallback'), refused);
});

test('other errors show their message, or the fallback without one', () => {
  assert.equal(errorMessage(new Error('No network'), 'Fallback'), 'No network');
  assert.equal(
    errorMessage(
      Object.assign(
        new Error('GraphQL Error (Code: 502): {"response":{},"request":{}}'),
        { response: { status: 502 } }
      ),
      'Fallback'
    ),
    'Fallback'
  );
  for (const error of [null, 'text', {}, new Error(' ')]) {
    assert.equal(errorMessage(error, 'Fallback'), 'Fallback');
  }
});
