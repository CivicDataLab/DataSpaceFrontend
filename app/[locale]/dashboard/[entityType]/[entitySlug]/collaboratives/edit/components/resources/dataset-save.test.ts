import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  draftToDiscard,
  fillBlanks,
  missingToPublish,
  saveAndPublishDataset,
  startDatasetProgress,
  type DatasetApi,
  type DatasetValues,
} from './dataset-save.ts';

type Details = { tags: string[] };

/** Records every call and refuses the one named in `failOn`. */
function fakeApi() {
  const calls: string[] = [];
  const control = { failOn: '' };
  const call = async (name: string) => {
    calls.push(name);
    if (name === control.failOn) throw new Error(`${name} refused`);
  };
  const api: DatasetApi<Details, string> = {
    create: async () => {
      await call('create');
      return 'd1';
    },
    saveTitle: (id, title) => call(`title ${id} ${title}`),
    saveDetails: (id, details) => call(`details ${id} ${details.tags}`),
    uploadFile: async (id, file) => {
      await call(`upload ${id} ${file}`);
      return `stored-${file}`;
    },
    deleteFile: (storedId) => call(`delete ${storedId}`),
    connect: (id) => call(`connect ${id}`),
    publish: (id) => call(`publish ${id}`),
  };
  return { api, calls, control };
}

function values(...files: string[]): DatasetValues<Details, string> {
  return {
    title: 'Rainfall',
    details: { tags: ['rain'] },
    files: files.map((file) => ({ key: file, file })),
  };
}

test('creates, fills, connects and then publishes', async () => {
  const { api, calls } = fakeApi();
  await saveAndPublishDataset(
    values('a.csv', 'b.csv'),
    api,
    startDatasetProgress()
  );
  assert.deepEqual(calls, [
    'create',
    'title d1 Rainfall',
    'details d1 rain',
    'upload d1 a.csv',
    'upload d1 b.csv',
    'connect d1',
    'publish d1',
  ]);
});

test('a refused file does not upload the earlier files again', async () => {
  const { api, calls, control } = fakeApi();
  const progress = startDatasetProgress();
  control.failOn = 'upload d1 b.csv';
  await assert.rejects(
    saveAndPublishDataset(values('a.csv', 'b.csv'), api, progress),
    /refused/
  );
  assert.ok(!calls.includes('connect d1'));

  calls.length = 0;
  control.failOn = '';
  await saveAndPublishDataset(values('a.csv', 'b.csv'), api, progress);
  assert.deepEqual(calls, ['upload d1 b.csv', 'connect d1', 'publish d1']);
});

test('a name changed before Retry is saved again', async () => {
  const { api, calls, control } = fakeApi();
  const progress = startDatasetProgress();
  control.failOn = 'connect d1';
  await assert.rejects(saveAndPublishDataset(values(), api, progress));

  calls.length = 0;
  control.failOn = '';
  await saveAndPublishDataset(
    { ...values(), title: 'Rainfall 2026' },
    api,
    progress
  );
  assert.deepEqual(calls, [
    'title d1 Rainfall 2026',
    'connect d1',
    'publish d1',
  ]);
});

test('a file taken out after a failure is deleted, and can come back', async () => {
  const { api, calls, control } = fakeApi();
  const progress = startDatasetProgress();
  control.failOn = 'connect d1';
  await assert.rejects(
    saveAndPublishDataset(values('a.csv', 'b.csv'), api, progress)
  );

  calls.length = 0;
  await assert.rejects(saveAndPublishDataset(values('b.csv'), api, progress));
  assert.deepEqual(calls, ['delete stored-a.csv', 'connect d1']);

  calls.length = 0;
  control.failOn = '';
  await saveAndPublishDataset(values('b.csv', 'a.csv'), api, progress);
  assert.deepEqual(calls, ['upload d1 a.csv', 'connect d1', 'publish d1']);
});

test('an imported dataset is filled and no second one is created', async () => {
  const { api, calls } = fakeApi();
  await saveAndPublishDataset(values(), api, startDatasetProgress('imp'));
  assert.deepEqual(calls, [
    'title imp Rainfall',
    'details imp rain',
    'connect imp',
    'publish imp',
  ]);
});

test('closing discards a draft that was never sent to be connected', async () => {
  const { api, control } = fakeApi();
  const progress = startDatasetProgress();
  assert.equal(draftToDiscard(progress), null);
  control.failOn = 'title d1 Rainfall';
  await assert.rejects(saveAndPublishDataset(values(), api, progress));
  assert.equal(draftToDiscard(progress), 'd1');
  assert.equal(draftToDiscard(startDatasetProgress('imp')), 'imp');
});

test('closing never deletes a dataset that is, or may be, connected', async () => {
  for (const failOn of ['connect d1', 'publish d1', '']) {
    const { api, control } = fakeApi();
    const progress = startDatasetProgress();
    control.failOn = failOn;
    await saveAndPublishDataset(values('a.csv'), api, progress).catch(() => {});
    assert.equal(draftToDiscard(progress), null, `after "${failOn}"`);
  }
});

test('tags and a file are required to publish', () => {
  assert.deepEqual(missingToPublish(1, 1), {});
  assert.deepEqual(Object.keys(missingToPublish(0, 1)), ['tags']);
  assert.deepEqual(Object.keys(missingToPublish(1, 0)), ['files']);
});

test('imported values fill only what is still empty', () => {
  assert.deepEqual(
    fillBlanks(
      { name: 'Mine', description: '  ', tags: [] as string[], license: '' },
      { name: 'Theirs', description: 'Text', tags: ['a'], license: 'MIT' }
    ),
    { name: 'Mine', description: 'Text', tags: ['a'], license: 'MIT' }
  );
});
