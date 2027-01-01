import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { DetailsDraft } from '../../../../publications/model';
import {
  isoDate,
  prefillTitle,
  publicationErrors,
  publicationFileStep,
} from './publication-form.ts';
import {
  canDeleteDraft,
  newSession,
  publishFirstSteps,
} from './resource-save.ts';
import { runSaveSteps } from './save-steps.ts';

const TODAY = '2026-12-31';
const LIMITS = { extensions: ['pdf', 'docx'], maxMegabytes: 50 };
const option = { label: 'Health', value: '1' };

const complete: DetailsDraft = {
  title: 'Annual report',
  description: 'What we learned.',
  publicationDate: TODAY,
  license: 'CC_BY_4_0_ATTRIBUTION',
  resourceTypeId: 'report',
  sectors: [option],
  geographies: [option],
  externalSourceLink: '',
  contributors: [{ id: '5', name: 'Asha' }],
};

function file(name: string, size = 10): File {
  const made = new File(['x'], name, { lastModified: 1 });
  Object.defineProperty(made, 'size', { value: size });
  return made;
}

const check = (picked: File | null, details = complete) =>
  publicationErrors(picked, details, LIMITS, TODAY);

test('a complete publication has no errors', () => {
  assert.deepEqual(check(file('report.pdf')), {});
});

test('names every missing field', () => {
  const errors = check(null, {
    title: ' ',
    description: '',
    publicationDate: '',
    license: '',
    resourceTypeId: '',
    sectors: [],
    geographies: [],
    externalSourceLink: '',
    contributors: [],
  });
  assert.deepEqual(Object.keys(errors).sort(), [
    'contributors',
    'description',
    'file',
    'geographies',
    'license',
    'publicationDate',
    'resourceTypeId',
    'sectors',
    'title',
  ]);
});

test('refuses a wrong file type and says which types work', () => {
  assert.match(check(file('notes.txt')).file ?? '', /notes\.txt.*PDF, DOCX/);
  assert.ok(check(file('pdf')).file);
  assert.equal(check(file('REPORT.PDF')).file, undefined);
});

test('refuses a file over the limit, and takes one exactly at it', () => {
  const limit = 50 * 1024 * 1024;
  assert.match(check(file('report.pdf', limit + 1)).file ?? '', /50MB/);
  assert.equal(check(file('report.pdf', limit)).file, undefined);
});

test('refuses a publication date in the future', () => {
  const dated = (publicationDate: string) =>
    check(file('report.pdf'), { ...complete, publicationDate }).publicationDate;
  assert.match(dated('2027-01-01') ?? '', /future/);
  assert.equal(dated(TODAY), undefined);
});

test('today is the local date, with leading zeros', () => {
  assert.equal(isoDate(new Date(2026, 0, 5, 0, 30)), '2026-01-05');
  assert.equal(isoDate(new Date(2026, 11, 31, 23, 30)), '2026-12-31');
});

test('a file fills the title until someone types their own', () => {
  assert.equal(prefillTitle('', '', 'report'), 'report');
  assert.equal(prefillTitle('report', 'report', 'report-v2'), 'report-v2');
  assert.equal(prefillTitle('My title', 'report', 'report-v2'), 'My title');
});

/** A backend that remembers which files the publication holds. */
function backend() {
  const session = newSession();
  const blocks: string[] = [];
  const log: string[] = [];
  const failures = new Map<string, Error>();
  const attempt = (name: string) => {
    log.push(name);
    const failure = failures.get(name);
    if (failure) throw failure;
  };
  const save = (picked: File, title = 'Annual report') =>
    runSaveSteps(
      publishFirstSteps(
        session,
        { title },
        {
          create: async () => {
            attempt('create');
            return 'pub-1';
          },
          update: async () => attempt('update'),
          publish: async () => attempt('publish'),
          connect: async () => attempt('connect'),
        },
        [
          publicationFileStep(session, picked, {
            list: async () => [...blocks],
            remove: async (id) => {
              blocks.splice(blocks.indexOf(id), 1);
            },
            upload: async (_id, uploaded) => {
              blocks.push(uploaded.name);
              attempt('upload');
            },
          }),
        ]
      ),
      session.finished
    );
  return { session, blocks, log, failures, save };
}

test('uploads the file before publishing', async () => {
  const { log, blocks, save } = backend();
  await save(file('report.pdf'));
  assert.deepEqual(log, ['create', 'upload', 'publish', 'connect']);
  assert.deepEqual(blocks, ['report.pdf']);
});

test('Retry after a refused publish uploads nothing again', async () => {
  const { log, failures, save, session } = backend();
  failures.set('publish', new Error('Description is required.'));
  await assert.rejects(save(file('report.pdf')), /Description is required/);
  assert.equal(canDeleteDraft(session), true);
  failures.clear();
  await save(file('report.pdf'));
  assert.deepEqual(log.slice(3), ['publish', 'connect']);
});

test('a file changed before Retry replaces the first one', async () => {
  const { blocks, failures, save } = backend();
  failures.set('publish', new Error('Refused.'));
  await assert.rejects(save(file('draft.pdf')));
  failures.clear();
  await save(file('final.pdf'));
  assert.deepEqual(blocks, ['final.pdf']);
});

test('an upload whose reply was lost does not leave the file twice', async () => {
  const { blocks, failures, save } = backend();
  failures.set('upload', new TypeError('Failed to fetch'));
  await assert.rejects(save(file('report.pdf')));
  failures.clear();
  await save(file('report.pdf'));
  assert.deepEqual(blocks, ['report.pdf']);
});

test('connect failing after publish never publishes or uploads again', async () => {
  const { log, failures, save, session } = backend();
  failures.set('connect', new Error('Not connected.'));
  await assert.rejects(save(file('report.pdf')), /Not connected/);
  assert.equal(canDeleteDraft(session), false);
  failures.clear();
  await save(file('report.pdf'));
  assert.deepEqual(log.slice(4), ['connect']);
});
