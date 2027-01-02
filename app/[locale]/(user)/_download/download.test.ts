import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  download,
  fileNameFrom,
  isBackendDownload,
  linkRequest,
} from './download.ts';

const api = 'https://api.example.org';
const id = '8e2eb3c6-4d53-4b82-a826-2d21cb004393';

test('our download links are recognised', () => {
  for (const path of ['resource', 'chart', 'chart_image']) {
    assert.ok(
      isBackendDownload(`${api}/api/download/${path}/${id}`, `${api}/`)
    );
  }
  assert.ok(
    isBackendDownload(`${api}/api/publications/blocks/${id}/download/`, api)
  );
  assert.equal(linkRequest('x/resource/1'), 'x/resource/1?link=1');
});

test('other links never get the token', () => {
  for (const href of [
    '#files-and-media',
    `https://elsewhere.org/api/download/resource/${id}`,
    `${api}.elsewhere.org/api/download/resource/${id}`,
    `${api}/api/graphql`,
    `${api}/api/download/resource/${id}/../../graphql`,
  ]) {
    assert.equal(isBackendDownload(href, api), false, href);
  }
  assert.equal(
    isBackendDownload(`${api}/api/download/resource/${id}`, ''),
    false
  );
});

test('the server’s file name is kept', () => {
  assert.equal(fileNameFrom('attachment; filename="a b.pdf"'), 'a b.pdf');
  assert.equal(
    fileNameFrom("attachment; filename*=utf-8''r%C3%A9sum%C3%A9.csv"),
    'résumé.csv'
  );
  assert.equal(
    fileNameFrom("attachment; filename*=utf-8''%E0%A4%A"),
    'download'
  );
  assert.equal(fileNameFrom(null), 'download');
});

async function run(answer: () => Response, token?: string) {
  const did: string[] = [];
  await download('file', token, {
    fetch: async (url) => {
      did.push(`fetch ${url}`);
      return answer();
    },
    go: (url) => did.push(`go ${url}`),
    save: () => did.push('save'),
    fail: () => did.push('fail'),
    close: () => {},
  });
  return did;
}

test('a link answer is opened, bytes are saved', async () => {
  assert.deepEqual(await run(() => Response.json({ url: 's3' }), 't'), [
    'fetch file?link=1',
    'go s3',
  ]);
  assert.deepEqual(await run(() => new Response('bytes'), 't'), [
    'fetch file?link=1',
    'save',
  ]);
});

test('an answered request is never repeated', async () => {
  for (const answer of [
    () => new Response('no', { status: 500 }),
    () => Response.json({}),
  ]) {
    assert.deepEqual(await run(answer, 't'), ['fetch file?link=1', 'fail']);
  }
});

test('no token or no answer uses the plain link', async () => {
  assert.deepEqual(await run(() => new Response()), ['go file']);
  assert.deepEqual(
    await run(() => {
      throw new TypeError('offline');
    }, 't'),
    ['fetch file?link=1', 'fail', 'go file']
  );
});
