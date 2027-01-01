import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isFlowPath, publicationIdIn } from './embed.ts';

const base = '/en/dashboard/organization/acme';

test('every step of the four editors is inside the flow', () => {
  for (const path of [
    'events/edit/1/details',
    'events/edit/1/preview',
    'usecases/edit/2/builder',
    'publications/new/files',
    'publications/edit/3/publish',
    'dataset/4/edit/resources',
  ]) {
    assert.ok(isFlowPath(`${base}/${path}`), path);
  }
});

test('listings, sign-in and other pages are outside it', () => {
  for (const path of [
    `${base}/events`,
    `${base}/publications`,
    `${base}/dataset`,
    `${base}/usecases`,
    '/login',
    'blank',
  ]) {
    assert.ok(!isFlowPath(path), path);
  }
});

test('a publication is known once its address names it', () => {
  assert.equal(publicationIdIn(`${base}/publications/edit/a-1/files`), 'a-1');
  assert.equal(publicationIdIn(`${base}/publications/new/files`), null);
});
