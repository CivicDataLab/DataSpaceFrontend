import assert from 'node:assert/strict';
import { test } from 'node:test';

import { backendDownloadPath, signedInDownloadHref } from './link.ts';

const api = 'https://api.example.org';
const id = '8e2eb3c6-4d53-4b82-a826-2d21cb004393';

test('backend downloads go through the app', () => {
  for (const path of ['resource', 'chart', 'chart_image']) {
    assert.equal(
      signedInDownloadHref(`${api}/api/download/${path}/${id}`, `${api}/`),
      `/api/download/${path}/${id}`
    );
  }
  assert.equal(
    signedInDownloadHref(`${api}/api/publications/blocks/${id}/download/`, api),
    `/api/download/publications/blocks/${id}/download`
  );
});

test('other links are left alone', () => {
  for (const href of [
    '#files-and-media',
    `https://elsewhere.org/api/download/resource/${id}`,
    `${api}/api/graphql`,
    `${api}/api/download/resource/not-an-id`,
  ]) {
    assert.equal(signedInDownloadHref(href, api), href);
  }
});

test('the route reaches only download views', () => {
  assert.equal(
    backendDownloadPath(`publications/blocks/${id}/download`),
    `api/publications/blocks/${id}/download/`
  );
  assert.equal(backendDownloadPath(`resource/${id}/../../graphql`), null);
  assert.equal(backendDownloadPath(`graphql`), null);
});
