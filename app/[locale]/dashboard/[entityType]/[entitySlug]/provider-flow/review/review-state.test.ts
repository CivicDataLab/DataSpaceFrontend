import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  editLock,
  lacksUnpublishRequests,
  listingActions,
  listingBadge,
  listingReview,
  noteProblem,
  publishMode,
  reviewBadge,
  reviewHref,
  reviewsByItem,
  reviewTypeLabel,
  type PublishAccess,
  type PublishReview,
  type ReviewItemType,
  type ReviewState,
} from './review-state.ts';

function review(
  state: ReviewState,
  itemType: ReviewItemType = 'DATASET',
  itemId = '1'
): PublishReview {
  return {
    id: 'r1',
    itemType,
    itemId,
    itemTitle: 'Rainfall',
    state,
    note: '',
    submittedByName: 'Asha',
    submittedAt: '2027-01-01T10:00:00Z',
  };
}

const access = (canPublish: boolean, state?: ReviewState): PublishAccess => ({
  canPublish,
  review: state ? review(state) : null,
});

const mode = (value: PublishAccess | undefined, published = false) =>
  publishMode({ organisation: true, published, access: value });

test('an individual account publishes its own items without asking', () => {
  assert.equal(
    publishMode({ organisation: false, published: false }),
    'publish'
  );
});

test('unknown or failed access never shows Publish', () => {
  assert.equal(mode(undefined), 'loading');
  assert.equal(
    publishMode({ organisation: true, published: false, failed: true }),
    'error'
  );
});

test('a publisher publishes, and approves what is waiting', () => {
  assert.equal(mode(access(true)), 'publish');
  assert.equal(mode(access(true, 'PENDING')), 'approve');
  assert.equal(mode(access(true, 'CHANGES_REQUESTED')), 'publish');
  // A stale pending review on a published item must not offer approval.
  assert.equal(mode(access(true, 'PENDING'), true), 'publish');
});

test('an editor submits, waits, and resubmits', () => {
  assert.equal(mode(access(false)), 'submit');
  assert.equal(mode(access(false, 'WITHDRAWN')), 'submit');
  // Approved, then unpublished by an admin.
  assert.equal(mode(access(false, 'APPROVED')), 'submit');
  assert.equal(mode(access(false, 'PENDING')), 'in-review');
  assert.equal(mode(access(false, 'CHANGES_REQUESTED')), 'changes');
});

test('an editor can do nothing with a published item', () => {
  for (const state of [undefined, 'PENDING', 'CHANGES_REQUESTED'] as const) {
    assert.equal(mode(access(false, state), true), 'live');
  }
});

test('only live and pending items are locked for an editor', () => {
  assert.equal(editLock('live'), 'published');
  assert.equal(editLock('in-review'), 'pending');
  for (const open of [
    'publish',
    'approve',
    'submit',
    'changes',
    'loading',
    'error',
  ] as const) {
    assert.equal(editLock(open), null, open);
  }
});

test('reviews are found by type and id, because number ids can clash', () => {
  const found = reviewsByItem([
    review('PENDING', 'USE_CASE', '7'),
    review('CHANGES_REQUESTED', 'AI_MODEL', '7'),
  ]);
  assert.equal(found.get('USE_CASE:7')?.state, 'PENDING');
  assert.equal(found.get('AI_MODEL:7')?.state, 'CHANGES_REQUESTED');
  assert.equal(found.get('DATASET:7'), undefined);
});

test('a listing shows the review state of an unpublished item only', () => {
  assert.deepEqual(listingBadge(false, 'Draft'), {
    label: 'Draft',
    status: 'warning',
  });
  assert.equal(listingBadge(false, 'Draft', 'PENDING').label, 'In review');
  assert.equal(
    listingBadge(false, 'Draft', 'CHANGES_REQUESTED').label,
    'Changes requested'
  );
  assert.equal(listingBadge(false, 'Draft', 'WITHDRAWN').label, 'Draft');
  assert.deepEqual(listingBadge(true, 'Published', 'PENDING'), {
    label: 'Published',
    status: 'success',
  });
  assert.equal(reviewBadge('APPROVED'), null);
  assert.equal(reviewBadge(undefined), null);
});

test('row actions for a publisher are what they were', () => {
  const canPublish = true;
  assert.deepEqual(listingActions({ published: true, canPublish }), [
    'unpublish',
    'delete',
  ]);
  assert.deepEqual(
    listingActions({ published: false, canPublish, review: 'PENDING' }),
    ['edit', 'delete']
  );
});

test('an editor cannot unpublish or delete a live or pending item', () => {
  const canPublish = false;
  assert.deepEqual(listingActions({ published: true, canPublish }), []);
  assert.deepEqual(
    listingActions({ published: false, canPublish, review: 'PENDING' }),
    ['withdraw']
  );
  assert.deepEqual(listingActions({ published: false, canPublish }), [
    'edit',
    'delete',
  ]);
  assert.deepEqual(
    listingActions({
      published: false,
      canPublish,
      review: 'CHANGES_REQUESTED',
    }),
    ['edit', 'delete']
  );
});

test('publisher actions stay hidden until the role is known', () => {
  const canPublish = undefined;
  assert.deepEqual(listingActions({ published: true, canPublish }), []);
  assert.deepEqual(
    listingActions({ published: false, canPublish, review: 'PENDING' }),
    []
  );
});

test('each type opens its own publish step', () => {
  const base = '/dashboard/organization/cdl';
  const steps: Array<[ReviewItemType, string, string]> = [
    ['DATASET', 'Dataset', 'dataset/9/edit/publish'],
    ['AI_MODEL', 'AI Model', 'aimodels/edit/9/publish'],
    ['USE_CASE', 'Use Case', 'usecases/edit/9/publish'],
    ['COLLABORATIVE', 'Collaborative', 'collaboratives/edit/9/publish'],
    ['PUBLICATION', 'Publication', 'publications/edit/9/publish'],
    ['EVENT', 'Event', 'events/edit/9/preview'],
    ['CHART', 'Chart', 'charts/9/edit/publish'],
    ['CHART_IMAGE', 'Chart image', 'charts/image/9/edit/publish'],
  ];
  for (const [type, label, path] of steps) {
    assert.equal(reviewTypeLabel(type), label);
    assert.equal(reviewHref(base, type, '9'), `${base}/${path}`);
  }
  assert.equal(reviewTypeLabel('OTHER' as ReviewItemType), 'Item');
  assert.equal(
    reviewHref(base, 'EVENT', '../x'),
    `${base}/events/edit/..%2Fx/preview`
  );
});

test('a send-back note cannot be blank', () => {
  assert.equal(noteProblem('  \n'), 'Say what needs to change.');
  assert.equal(noteProblem('Add a source.'), undefined);
});

const unpublishAccess = (
  canPublish: boolean,
  state?: ReviewState
): PublishAccess => ({
  canPublish,
  unpublishRequests: true,
  review: state ? { ...review(state), action: 'UNPUBLISH' } : null,
});

test('an editor asks to unpublish, waits, and may ask again', () => {
  const live = (state?: ReviewState) =>
    mode(unpublishAccess(false, state), true);
  assert.equal(live(), 'request-unpublish');
  assert.equal(live('WITHDRAWN'), 'request-unpublish');
  assert.equal(live('PENDING'), 'unpublish-requested');
  assert.equal(live('CHANGES_REQUESTED'), 'unpublish-declined');
  for (const locked of [
    'request-unpublish',
    'unpublish-requested',
    'unpublish-declined',
  ] as const) {
    assert.equal(editLock(locked), 'published', locked);
  }
});

test('a publisher answers a pending unpublish request only', () => {
  assert.equal(
    mode(unpublishAccess(true, 'PENDING'), true),
    'approve-unpublish'
  );
  assert.equal(
    mode(unpublishAccess(true, 'CHANGES_REQUESTED'), true),
    'publish'
  );
});

test('a finished unpublish request says nothing about a draft', () => {
  assert.equal(
    mode(unpublishAccess(false, 'CHANGES_REQUESTED'), false),
    'submit'
  );
  assert.equal(mode(unpublishAccess(true, 'PENDING'), false), 'publish');
  const declined = unpublishAccess(false, 'CHANGES_REQUESTED').review!;
  assert.equal(listingReview(declined), undefined);
  assert.equal(
    listingBadge(false, 'Draft', 'UNPUBLISH_PENDING').label,
    'Draft'
  );
});

test('a listing shows and offers the unpublish request', () => {
  const pending = listingReview(unpublishAccess(false, 'PENDING').review!);
  assert.equal(pending, 'UNPUBLISH_PENDING');
  assert.equal(listingReview(review('PENDING')), 'PENDING');
  assert.equal(listingReview(undefined), undefined);
  assert.equal(
    listingBadge(true, 'Published', pending).label,
    'Unpublish requested'
  );
  const row = {
    published: true,
    canPublish: false,
    canRequestUnpublish: true,
  };
  assert.deepEqual(listingActions(row), ['request-unpublish']);
  assert.deepEqual(listingActions({ ...row, review: pending }), [
    'withdraw-request',
  ]);
  assert.deepEqual(listingActions({ ...row, canPublish: true }), [
    'unpublish',
    'delete',
  ]);
  assert.deepEqual(listingActions({ ...row, canPublish: undefined }), []);
});

test('only an unknown unpublish field means an older backend', () => {
  for (const field of ['action', 'requestNote']) {
    assert.ok(
      lacksUnpublishRequests(
        new Error(`Cannot query field '${field}' on type 'TypePublishReview'.`)
      )
    );
  }
  assert.ok(!lacksUnpublishRequests(new Error('You lack permission.')));
  assert.ok(
    !lacksUnpublishRequests(
      new Error("Cannot query field 'publishAccess' on type 'Query'.")
    )
  );
  assert.ok(!lacksUnpublishRequests(undefined));
});

test('a reason is required, with its own wording', () => {
  assert.equal(noteProblem(' ', 'Say why.'), 'Say why.');
});
