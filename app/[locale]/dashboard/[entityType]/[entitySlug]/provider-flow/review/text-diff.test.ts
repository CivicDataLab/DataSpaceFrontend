import assert from 'node:assert/strict';
import { test } from 'node:test';

import { diffText, type DiffPart } from './text-diff.ts';

const marked = (parts: DiffPart[]) =>
  parts.filter((part) => part.changed).map((part) => part.text);
const joined = (parts: DiffPart[]) => parts.map((part) => part.text).join('');

test('marks only the words that changed, on both sides', () => {
  const diff = diffText('Rainfall data for Assam', 'Rainfall data for Odisha');
  assert.deepEqual(marked(diff.before), ['Assam']);
  assert.deepEqual(marked(diff.after), ['Odisha']);
});

test('keeps each side readable, line breaks included', () => {
  const diff = diffText('one\ntwo', 'one\nthree\ntwo');
  assert.equal(joined(diff.before), 'one\ntwo');
  assert.equal(joined(diff.after), 'one\nthree\ntwo');
  assert.deepEqual(marked(diff.before), []);
  assert.deepEqual(marked(diff.after), ['three']);
});

test('an added or removed value is wholly marked', () => {
  assert.deepEqual(marked(diffText('', 'new').after), ['new']);
  assert.deepEqual(marked(diffText('old', '').before), ['old']);
});

test('very long texts are shown as replaced instead of compared', () => {
  const long = Array.from({ length: 1200 }, (_, n) => `w${n}`).join(' ');
  const diff = diffText(long, `${long} more`);
  assert.equal(joined(diff.after), `${long} more`);
  assert.ok(marked(diff.after).length > 1);
});
