import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  ALL_FILTER_LIMIT,
  connectedGroups,
  editorPath,
  nextSearchPage,
  readSearchPage,
  resourceKey,
  SEARCH_PAGE_SIZE,
  searchParams,
  searchView,
  toResourceRow,
  withReviewBadges,
  type KindSearch,
} from './resource-rows.ts';
import type { ResourceKind } from './types.ts';

function rowsOf(kind: ResourceKind, count: number) {
  return Array.from({ length: count }, (_, index) =>
    toResourceRow(kind, { id: index + 1, title: `${kind} ${index + 1}` })
  );
}

function search(
  kind: ResourceKind,
  more: Partial<KindSearch> = {}
): KindSearch {
  return {
    kind,
    rows: [],
    isLoading: false,
    isError: false,
    hasMore: false,
    ...more,
  };
}

const nothingConnected = new Set<string>();

test('a row says its kind, first sector and first geography', () => {
  const row = toResourceRow('dataset', {
    id: 'a1',
    title: ' Rainfall ',
    sectors: ['Climate', 'Water'],
    geographies: [{ name: 'Assam' }],
  });
  assert.equal(row.title, 'Rainfall');
  assert.equal(row.subtitle, 'Dataset · Climate · Assam');
});

test('an event row uses its name and location', () => {
  const row = toResourceRow('event', {
    id: 'e1',
    name: 'Open Data Day',
    location: 'Delhi',
  });
  assert.equal(row.title, 'Open Data Day');
  assert.equal(row.subtitle, 'Event · Delhi');
});

test('missing details leave no stray separators or blank titles', () => {
  const row = toResourceRow('usecase', {
    id: 7,
    title: '  ',
    sectors: [null],
    geographies: null,
  });
  assert.equal(row.title, 'Untitled use case');
  assert.equal(row.subtitle, 'Use Case');
});

test('the same id in two kinds gives two different keys', () => {
  assert.notEqual(resourceKey('dataset', 7), resourceKey('usecase', 7));
  assert.equal(resourceKey('usecase', 7), resourceKey('usecase', '7'));
});

test('groups follow the display order and skip empty kinds', () => {
  const groups = connectedGroups({
    events: [{ id: 'e', name: 'Meet' }],
    publications: [],
    useCases: null,
    datasets: [{ id: 'd', title: 'Data', status: 'DRAFT' }],
  });
  assert.deepEqual(
    groups.map((group) => group.kind),
    ['dataset', 'event']
  );
  assert.equal(groups[0]?.rows[0]?.badge, 'Draft');
  assert.deepEqual(connectedGroups({}), []);
});

test('only an unpublished item opens its editor', () => {
  const draft = { id: 4, title: 'x', status: 'DRAFT' };
  assert.equal(editorPath(toResourceRow('dataset', draft)), 'dataset/4/edit');
  assert.equal(
    editorPath(toResourceRow('usecase', { ...draft, status: 'ARCHIVED' })),
    'usecases/edit/4'
  );
  assert.equal(
    editorPath(toResourceRow('dataset', { ...draft, status: 'PUBLISHED' })),
    null
  );
  assert.equal(editorPath(toResourceRow('event', { id: 4, name: 'x' })), null);
  assert.equal(
    editorPath(toResourceRow('publication', draft)),
    'publications/edit/4/publish'
  );
  assert.equal(
    editorPath(toResourceRow('event', draft)),
    'events/edit/4/preview'
  );
});

test('a draft in review or sent back says so; others keep their badge', () => {
  const groups = connectedGroups({
    datasets: [
      { id: 'a', status: 'DRAFT' },
      { id: 'b', status: 'DRAFT' },
      { id: 'c', status: 'PUBLISHED' },
    ],
    events: [{ id: 'd', status: 'DRAFT' }],
  });
  const states = {
    'DATASET:a': 'PENDING',
    'DATASET:c': 'PENDING',
    'EVENT:d': 'CHANGES_REQUESTED',
  } as const;
  const rows = withReviewBadges(
    groups,
    (type, id) => states[`${type}:${id}` as keyof typeof states]
  ).flatMap((group) => group.rows);
  assert.deepEqual(
    rows.map((row) => [row.id, row.badge, row.badgeStatus]),
    [
      ['a', 'In review', 'info'],
      ['b', 'Draft', undefined],
      ['c', undefined, undefined],
      ['d', 'Changes requested', 'attention'],
    ]
  );
});

test('the search text is escaped in the address', () => {
  const params = new URLSearchParams(searchParams('a&b=c #1', 2).slice(1));
  assert.equal(params.get('query'), 'a&b=c #1');
  assert.equal(params.get('page'), '2');
  assert.equal(params.get('sort'), 'relevance');
  assert.equal(params.get('size'), String(SEARCH_PAGE_SIZE));
  assert.equal(params.get('b'), null);
});

test('a search page keeps usable results and counts all of them', () => {
  const page = readSearchPage('event', {
    results: [{ id: 'e1', name: 'Meet' }, null, { name: 'no id' }],
    total: 3,
  });
  assert.deepEqual(
    page.rows.map((row) => row.key),
    ['event-e1']
  );
  assert.equal(page.received, 3);
  assert.equal(page.total, 3);
});

test('an answer that is not a result page is an error, not "no match"', () => {
  for (const body of [null, 'oops', {}, { results: 'x' }]) {
    assert.throws(() => readSearchPage('event', body), /could not be read/);
  }
});

test('paging stops at the last page', () => {
  const full = { rows: [], received: SEARCH_PAGE_SIZE, total: 45 };
  assert.equal(nextSearchPage([full]), 2);
  assert.equal(nextSearchPage([full, full]), 3);
  assert.equal(
    nextSearchPage([full, full, { ...full, received: 5 }]),
    undefined
  );
  assert.equal(
    nextSearchPage([{ ...full, total: SEARCH_PAGE_SIZE }]),
    undefined
  );
  assert.equal(nextSearchPage([]), undefined);
});

test('"All" lists the first few of each kind that are not connected', () => {
  const rows = rowsOf('dataset', 5);
  const view = searchView(
    [
      search('dataset', { rows, hasMore: true }),
      search('event', { rows: rowsOf('event', 1) }),
    ],
    'all',
    new Set(['dataset-1'])
  );
  assert.deepEqual(
    view.rows.map((row) => row.key),
    ['dataset-2', 'dataset-3', 'dataset-4', 'event-1']
  );
  assert.equal(ALL_FILTER_LIMIT, 3);
  assert.equal(view.canLoadMore, false);
});

test('one kind lists everything loaded and can load more', () => {
  const view = searchView(
    [
      search('dataset', { rows: rowsOf('dataset', 5), hasMore: true }),
      search('event', { rows: rowsOf('event', 1) }),
    ],
    'dataset',
    nothingConnected
  );
  assert.equal(view.rows.length, 5);
  assert.equal(view.canLoadMore, true);
});

test('a failed kind is named and does not hide the others', () => {
  const searches = [
    search('dataset', { rows: rowsOf('dataset', 1) }),
    search('event', { isError: true }),
  ];
  const view = searchView(searches, 'all', nothingConnected);
  assert.equal(view.rows.length, 1);
  assert.deepEqual(view.failed, ['event']);
  assert.deepEqual(
    searchView(searches, 'dataset', nothingConnected).failed,
    []
  );
});

test('"no match" needs an answer, and never replaces an error', () => {
  const noMatch = (searches: KindSearch[]) =>
    searchView(searches, 'all', nothingConnected).noMatch;
  assert.equal(noMatch([search('dataset'), search('event')]), true);
  assert.equal(
    noMatch([search('dataset'), search('event', { isLoading: true })]),
    false
  );
  assert.equal(noMatch([search('event', { isError: true })]), false);
});

test('when every match so far is connected, the next page is offered', () => {
  const view = searchView(
    [search('dataset', { rows: rowsOf('dataset', 1), hasMore: true })],
    'all',
    new Set(['dataset-1'])
  );
  assert.equal(view.canLoadMore, true);
  assert.equal(view.noMatch, false);
});
