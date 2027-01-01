import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  actionLabel,
  actionOptions,
  EMPTY,
  formatWhen,
  itemTypeLabel,
  noticeKey,
  OUTSIDER,
  toActivityFilter,
  toTableRow,
  truncatedMessage,
} from './activity.ts';

const row = {
  id: '1',
  createdAt: '2027-01-02T10:30:00Z',
  memberId: '7',
  memberName: 'Asha',
  action: 'EDIT',
  itemType: 'AI_MODEL',
  itemName: 'Rainfall',
  changedFields: ['title', 'short_description'],
  count: 1,
};

test('actions and item types read in plain words', () => {
  assert.equal(actionLabel('SEND_BACK'), 'Sent back');
  assert.equal(itemTypeLabel('PROMPT_DATASET'), 'Prompt dataset');
  assert.equal(actionOptions.length, 15);
});

test('unknown and missing values still read', () => {
  assert.equal(actionLabel('NEW_THING'), 'New thing');
  assert.equal(actionLabel(undefined), EMPTY);
  assert.equal(itemTypeLabel(null), EMPTY);
});

test('table filters become the API filter', () => {
  assert.deepEqual(
    toActivityFilter({
      filters: [
        { field: 'action', condition: 'in', value: 'EDIT,PUBLISH' },
        { field: 'itemType', condition: 'in', value: 'DATASET' },
        { field: 'createdAt', condition: 'gte', value: '2027-01-01' },
        { field: 'createdAt', condition: 'lte', value: '2027-01-02' },
      ],
      search: ' rain ',
      memberId: '7',
      timezone: 'Asia/Kolkata',
    }),
    {
      memberId: '7',
      actions: ['EDIT', 'PUBLISH'],
      itemTypes: ['DATASET'],
      dateFrom: '2027-01-01',
      dateTo: '2027-01-02',
      search: 'rain',
      timezone: 'Asia/Kolkata',
    }
  );
});

test('empty filters are left out, and one date end is not the other', () => {
  assert.deepEqual(
    toActivityFilter({
      filters: [
        { field: 'action', condition: 'in', value: '' },
        { field: 'createdAt', condition: 'lte', value: '2027-01-02' },
        { field: 'status', condition: 'in', value: 'x' },
      ],
      search: '  ',
      memberId: null,
      timezone: 'UTC',
    }),
    { dateTo: '2027-01-02', timezone: 'UTC' }
  );
});

test('a member’s row', () => {
  const shown = toTableRow(row);
  assert.equal(shown.member, 'Asha');
  assert.equal(shown.action, 'Edited');
  assert.equal(shown.itemType, 'AI model');
  assert.equal(shown.changed, 'Title, Short description');
});

test('outsiders are unnamed and counted', () => {
  const shown = toTableRow({
    ...row,
    memberId: null,
    memberName: 'Someone',
    action: 'DOWNLOAD',
    itemName: null,
    changedFields: null,
    count: 12,
  });
  assert.equal(shown.member, OUTSIDER);
  assert.equal(shown.action, 'Downloaded (12 times)');
  assert.equal(shown.item, EMPTY);
  assert.equal(shown.changed, EMPTY);
});

test('times show with the hour, and bad ones as a dash', () => {
  assert.match(formatWhen(row.createdAt, 'UTC'), /^02 Jan 2027.*10:30$/);
  assert.equal(formatWhen('nonsense'), EMPTY);
  assert.equal(formatWhen(null), EMPTY);
});

test('truncation message and notice key', () => {
  assert.match(truncatedMessage(5000), /first 5000 rows/);
  assert.notEqual(noticeKey('1', 'org'), noticeKey('2', 'org'));
});
