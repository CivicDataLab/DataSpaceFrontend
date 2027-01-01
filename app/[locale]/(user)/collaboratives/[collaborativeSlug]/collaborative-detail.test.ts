import assert from 'node:assert/strict';
import { test } from 'node:test';

import '../../../../../lib/test-paths.mjs';

import type { CollaborativeRecord } from './collaborative-detail.ts';

process.env.NEXT_PUBLIC_BACKEND_URL = 'https://api.example.org';

const { collaborativeExploreData, matchesWords, searchWords } =
  await import('./collaborative-detail.ts');

const person = {
  fullName: 'Asha Rao',
  profilePicture: { url: '/media/asha.png' },
};
const organization = {
  name: 'CivicDataLab',
  logo: { url: '/media/cdl.png' },
};

const event = {
  status: 'PUBLISHED',
  id: 'e1',
  urlSlug: 'budget-meet-abc123',
  name: 'Budget Meet',
  location: 'Guwahati',
  startDate: '2026-11-12',
  endDate: '2026-11-27',
  isIndividualEvent: false,
  user: person,
  organization,
};
const publication = {
  status: 'PUBLISHED',
  id: 'p1',
  urlSlug: 'gender-brief-abc123',
  title: 'Gender Brief',
  description: 'What the budget says',
  publicationDate: '2026-03-05',
  created: '2026-04-01T10:00:00Z',
  downloadCount: 7,
  isIndividualPublication: true,
  resourceType: { name: 'Policy Brief' },
  user: person,
  organization: null,
  sectors: [{ name: 'Gender' }],
  geographies: [{ name: 'Assam' }, { name: 'Bihar' }],
};
const dataset = {
  id: 'd1',
  urlSlug: 'health-abc123',
  title: 'Health Indicators',
  status: 'PUBLISHED',
  modified: '2026-08-05T10:00:00Z',
  downloadCount: 3,
};
const useCase = {
  id: 'u1',
  urlSlug: 'maternal-care-abc123',
  title: 'Maternal Care',
  status: 'PUBLISHED',
  modified: '2026-09-22T10:00:00Z',
};

/** The parts of the API answer a test cares about. */
function rows(collaborative: object, linkBase?: string) {
  return collaborativeExploreData(
    collaborative as CollaborativeRecord,
    linkBase
  );
}

test('all four kinds become rows that link to their own pages', () => {
  const data = rows({
    useCases: [useCase],
    publications: [publication],
    events: [event],
    datasets: [dataset],
  });

  assert.deepEqual(
    [data.useCases, data.publications, data.events, data.datasets].map(
      ([row]) => [row.kind, row.title, row.href]
    ),
    [
      ['use-case', 'Maternal Care', '/usecases/maternal-care-abc123'],
      ['publication', 'Gender Brief', '/publications/gender-brief-abc123'],
      ['event', 'Budget Meet', '/events/budget-meet-abc123'],
      ['dataset', 'Health Indicators', '/datasets/health-abc123'],
    ]
  );
});

test('drafts an owner has connected are left out of the preview', () => {
  const data = rows({
    useCases: [useCase, { ...useCase, id: 'u2', status: 'DRAFT' }],
    datasets: [dataset, { ...dataset, id: 'd2', status: 'DRAFT' }],
    publications: [publication, { ...publication, id: 'p2', status: 'DRAFT' }],
    events: [event, { ...event, id: 'e2', status: 'DRAFT' }],
  });
  assert.deepEqual(
    [data.useCases, data.datasets, data.publications, data.events].map(
      (list) => list.length
    ),
    [1, 1, 1, 1]
  );
});

test('a collaborative with nothing connected gives empty lists', () => {
  const empty = {
    useCases: [],
    publications: [],
    events: [],
    datasets: [],
    organisations: [],
    people: [],
  };
  assert.deepEqual(rows({}), empty);
  assert.deepEqual(
    rows({ useCases: null, publications: null, events: null, datasets: null }),
    empty
  );
});

test('an event shows its dates, place and host', () => {
  const [row] = rows({ events: [event] }).events;
  assert.equal(row.dateLabel, '12 Nov 2026 – 27 Nov 2026');
  assert.equal(row.sortDate, '2026-11-12');
  assert.equal(row.description, 'Guwahati');
  assert.equal(row.publisherName, 'CivicDataLab');
  assert.equal(row.publisherImage, 'https://api.example.org/media/cdl.png');
});

test('an event without a place or dates leaves them out', () => {
  const [row] = rows({
    events: [
      { ...event, urlSlug: '', location: ' ', startDate: null, endDate: null },
    ],
  }).events;
  assert.equal(row.dateLabel, null);
  assert.equal(row.sortDate, null);
  assert.equal(row.description, '');
  assert.equal(row.href, '/events/e1');
});

test('an individual event names the person, not the organisation', () => {
  const [row] = rows({
    events: [{ ...event, isIndividualEvent: true }],
  }).events;
  assert.equal(row.publisherName, 'Asha Rao');
  assert.equal(row.publisherImage, 'https://api.example.org/media/asha.png');
});

test('special characters in a name are kept and can be searched', () => {
  const name = 'Women & “Budgets” <2027> — महिला';
  const [row] = rows({ events: [{ ...event, name }] }).events;
  assert.equal(row.title, name);
  assert.ok(matchesWords(row.searchText, searchWords('WOMEN & महिला')));
  assert.ok(matchesWords(row.searchText, searchWords('guwahati')));
  assert.ok(!matchesWords(row.searchText, searchWords('women delhi')));
});

test('a publication shows its date, downloads, places and author', () => {
  const [row] = rows({ publications: [publication] }).publications;
  assert.equal(row.dateLabel, 'March 5, 2026');
  assert.equal(row.downloadCount, 7);
  assert.equal(row.geography, 'Assam, Bihar');
  assert.equal(row.sector, 'Gender');
  assert.equal(row.publisherName, 'Asha Rao');
  assert.ok(matchesWords(row.searchText, searchWords('policy brief')));
});

test('a publication without a date falls back to when it was added', () => {
  const [row] = rows({
    publications: [{ ...publication, publicationDate: null }],
  }).publications;
  assert.equal(row.sortDate, '2026-04-01T10:00:00Z');
});

test('on a subdomain every kind links to the main site', () => {
  const base = 'https://civicdataspace.in';
  const data = rows(
    {
      useCases: [useCase],
      publications: [publication],
      events: [event],
      datasets: [dataset],
    },
    base
  );
  for (const [row] of [
    data.useCases,
    data.publications,
    data.events,
    data.datasets,
  ]) {
    assert.ok(row.href.startsWith(`${base}/`), row.href);
  }
});
