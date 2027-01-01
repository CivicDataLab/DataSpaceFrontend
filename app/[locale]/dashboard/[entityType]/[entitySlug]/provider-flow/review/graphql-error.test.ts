import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ClientError } from 'graphql-request';

import { withServerMessage } from '../../../../../../../lib/graphql-error.ts';

const refusal = (status: number, errors?: Array<{ message: string }>) =>
  new ClientError({ status, errors: errors as never }, { query: 'mutation x' });

test('a refusal reads as the server’s own words, whole', () => {
  const error = withServerMessage(
    refusal(200, [{ message: 'You lack permission: ask an admin.' }])
  );
  assert.equal(error.message, 'You lack permission: ask an admin.');
  assert.ok(error instanceof ClientError);
});

test('other failures keep their own message', () => {
  for (const error of [
    refusal(403, [{ message: 'Forbidden' }]),
    refusal(504),
    refusal(200, [{ message: '  ' }]),
    new TypeError('Failed to fetch'),
  ]) {
    const before = error.message;
    assert.equal(withServerMessage(error).message, before);
  }
  assert.equal(withServerMessage(undefined), undefined);
});
