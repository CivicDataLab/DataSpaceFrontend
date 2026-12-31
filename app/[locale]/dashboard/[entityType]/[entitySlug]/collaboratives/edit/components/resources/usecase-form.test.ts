import assert from 'node:assert/strict';
import { test } from 'node:test';

import { canDeleteDraft, newSession } from './resource-save.ts';
import { runSaveSteps } from './save-steps.ts';
import {
  getUseCaseContent,
  getUseCaseErrors,
  getUseCaseSteps,
  type UseCaseForm,
  type UseCaseValues,
} from './usecase-form.ts';

const option = { label: 'Health', value: '1' };

function image(name: string, size = 10): File {
  const made = new File(['x'], name, { lastModified: 1 });
  Object.defineProperty(made, 'size', { value: size });
  return made;
}

const complete: UseCaseForm = {
  thumbnail: image('cover.png'),
  title: 'Maternal health',
  content: '<p>Text</p>',
  sectors: [option],
  sdgs: [option],
  datasets: [option],
};

test('a complete use case has no errors', () => {
  assert.deepEqual(getUseCaseErrors(complete), {});
});

test('names every missing field', () => {
  const errors = getUseCaseErrors({
    thumbnail: null,
    title: ' ',
    content: '',
    sectors: [],
    sdgs: [],
    datasets: [],
  });
  assert.deepEqual(Object.keys(errors), [
    'thumbnail',
    'title',
    'content',
    'sectors',
    'sdgs',
    'datasets',
  ]);
});

test('refuses a thumbnail of the wrong type or over 20MB', () => {
  const problem = (thumbnail: File) =>
    getUseCaseErrors({ ...complete, thumbnail }).thumbnail;
  assert.match(problem(image('cover.svg')) ?? '', /JPG, JPEG, PNG, WEBP/);
  assert.match(problem(image('cover.png', 20 * 1024 * 1024 + 1)) ?? '', /20MB/);
  assert.equal(problem(image('cover.WEBP', 20 * 1024 * 1024)), undefined);
});

test('the content is one text block that stays the same on every try', () => {
  const document = getUseCaseContent('<p>Text</p>');
  assert.equal(document.version, 1);
  assert.deepEqual(
    document.blocks.map((block) => block.type),
    ['text']
  );
  assert.deepEqual(document, getUseCaseContent('<p>Text</p>'));
});

const values: UseCaseValues = {
  title: 'Maternal health',
  summary: '{"version":1}',
  thumbnail: image('cover.png'),
  sectors: ['s1'],
  sdgs: ['g1'],
  datasets: ['d1'],
};

function backend() {
  const session = newSession();
  const log: string[] = [];
  let failing = '';
  const call = (name: string) => async () => {
    log.push(name);
    if (name === failing) throw new Error(`${name} refused`);
  };
  return {
    session,
    log,
    failOn: (name: string) => {
      failing = name;
    },
    save: (next = values) =>
      runSaveSteps(
        getUseCaseSteps(session, next, {
          create: async () => {
            await call('create')();
            return '42';
          },
          saveDetails: call('details'),
          classify: call('classify'),
          setDatasets: call('datasets'),
          connect: call('connect'),
          publish: call('publish'),
        }),
        session.finished
      ),
  };
}

test('saves in order: create, fill, connect, publish', async () => {
  const { log, save } = backend();
  await save();
  assert.deepEqual(log, [
    'create',
    'details',
    'classify',
    'datasets',
    'connect',
    'publish',
  ]);
});

test('Retry after a refused publish sends only what changed', async () => {
  const { log, failOn, save } = backend();
  failOn('publish');
  await assert.rejects(save(), /publish refused/);
  failOn('');
  await save({ ...values, sectors: ['s1', 's2'] });
  assert.deepEqual(log.slice(6), ['classify', 'publish']);
});

test('a new thumbnail is saved again before Retry publishes', async () => {
  const { log, failOn, save } = backend();
  failOn('publish');
  await assert.rejects(save());
  failOn('');
  await save({ ...values, thumbnail: image('other.png') });
  assert.deepEqual(log.slice(6), ['details', 'publish']);
});

test('a draft is deleted on close only until it is connected', async () => {
  const refusedConnect = backend();
  refusedConnect.failOn('connect');
  await assert.rejects(refusedConnect.save());
  assert.equal(canDeleteDraft(refusedConnect.session), true);

  const refusedPublish = backend();
  refusedPublish.failOn('publish');
  await assert.rejects(refusedPublish.save());
  assert.equal(canDeleteDraft(refusedPublish.session), false);
});
