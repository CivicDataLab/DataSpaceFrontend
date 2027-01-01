/**
 * What an editor or an organisation admin may see and do around publishing.
 * Pure, so `node --test` covers it. The server enforces the same rules.
 * Docs: ./README.md
 */

export type ReviewItemType =
  | 'DATASET' // prompt datasets too
  | 'AI_MODEL'
  | 'USE_CASE'
  | 'COLLABORATIVE'
  | 'PUBLICATION'
  | 'EVENT'
  | 'CHART'
  | 'CHART_IMAGE';

export type ReviewState =
  'PENDING' | 'APPROVED' | 'CHANGES_REQUESTED' | 'WITHDRAWN';

export type ReviewAction = 'PUBLISH' | 'UNPUBLISH';

/** A review as listings read it: an open unpublish request is its own state. */
export type ListingReview = ReviewState | 'UNPUBLISH_PENDING';

export interface PublishReview {
  id: string;
  itemType: ReviewItemType;
  itemId: string;
  itemTitle: string;
  datasetId?: string | null;
  state: ReviewState;
  note: string;
  submittedByName: string;
  submittedAt: string;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  /** Missing from a backend without unpublish requests. */
  action?: ReviewAction;
  /** Why an editor asked to unpublish. */
  requestNote?: string;
}

export interface PublishAccess {
  canPublish: boolean;
  review?: PublishReview | null;
  /** True when the backend has unpublish requests. */
  unpublishRequests?: boolean;
}

/** Only an unknown field means an older backend; anything else is a failure. */
export function lacksUnpublishRequests(error: unknown): boolean {
  return /Cannot query field .(action|requestNote). /.test(
    error instanceof Error ? error.message : ''
  );
}

export type PublishMode =
  | 'loading'
  | 'error'
  /** Show the page's own Publish or Unpublish button. */
  | 'publish'
  | 'approve'
  | 'submit'
  | 'in-review'
  | 'changes'
  /** Published, and this person may not change it. */
  | 'live'
  /** Published; an editor may ask, is waiting, or was told no. */
  | 'request-unpublish'
  | 'unpublish-requested'
  | 'unpublish-declined'
  /** A publisher answers an editor's unpublish request. */
  | 'approve-unpublish';

export function publishMode({
  organisation,
  published,
  access,
  failed = false,
}: {
  /** False for an individual account, which publishes its own items. */
  organisation: boolean;
  published: boolean;
  access?: PublishAccess;
  failed?: boolean;
}): PublishMode {
  if (!organisation) return 'publish';
  // Unknown access never shows a Publish button.
  if (!access) return failed ? 'error' : 'loading';
  const unpublish = access.review?.action === 'UNPUBLISH';
  // A finished or stale unpublish request says nothing about a draft.
  const state = unpublish && !published ? undefined : access.review?.state;
  if (access.canPublish) {
    if (state !== 'PENDING') return 'publish';
    if (unpublish) return 'approve-unpublish';
    return published ? 'publish' : 'approve';
  }
  if (published) {
    if (!access.unpublishRequests) return 'live';
    if (unpublish && state === 'PENDING') return 'unpublish-requested';
    if (unpublish && state === 'CHANGES_REQUESTED') return 'unpublish-declined';
    return 'request-unpublish';
  }
  if (state === 'PENDING') return 'in-review';
  if (state === 'CHANGES_REQUESTED') return 'changes';
  return 'submit';
}

/** Why the item is read-only for this person, or null when they may edit it. */
export function editLock(mode: PublishMode): 'published' | 'pending' | null {
  if (
    mode === 'live' ||
    mode === 'request-unpublish' ||
    mode === 'unpublish-requested' ||
    mode === 'unpublish-declined'
  ) {
    return 'published';
  }
  return mode === 'in-review' ? 'pending' : null;
}

export function reviewKey(itemType: ReviewItemType, itemId: string | number) {
  return `${itemType}:${itemId}`;
}

/** The server answers the latest review of each item, so one entry per item. */
export function reviewsByItem(
  reviews: PublishReview[]
): Map<string, PublishReview> {
  return new Map(
    reviews.map((review) => [reviewKey(review.itemType, review.itemId), review])
  );
}

export interface StatusBadge {
  label: string;
  status: 'success' | 'warning' | 'info' | 'attention';
}

export function listingReview(
  review?: PublishReview
): ListingReview | undefined {
  if (review?.action !== 'UNPUBLISH') return review?.state;
  return review.state === 'PENDING' ? 'UNPUBLISH_PENDING' : undefined;
}

/** The badge a review adds to an unpublished item, if any. */
export function reviewBadge(state?: ListingReview | null): StatusBadge | null {
  if (state === 'PENDING') return { label: 'In review', status: 'info' };
  if (state === 'CHANGES_REQUESTED') {
    return { label: 'Changes requested', status: 'attention' };
  }
  return null;
}

export function listingBadge(
  published: boolean,
  publishedLabel: string,
  review?: ListingReview | null
): StatusBadge {
  if (published && review === 'UNPUBLISH_PENDING') {
    return { label: 'Unpublish requested', status: 'info' };
  }
  if (published) return { label: publishedLabel, status: 'success' };
  return reviewBadge(review) ?? { label: publishedLabel, status: 'warning' };
}

export type ListingAction =
  | 'edit'
  | 'unpublish'
  | 'withdraw'
  | 'delete'
  | 'request-unpublish'
  | 'withdraw-request';

/** `canPublish` undefined means not known yet, so publisher actions stay hidden. */
export function listingActions({
  published,
  review,
  canPublish,
  canRequestUnpublish = false,
}: {
  published: boolean;
  review?: ListingReview | null;
  canPublish: boolean | undefined;
  canRequestUnpublish?: boolean;
}): ListingAction[] {
  if (canPublish) {
    return [published ? 'unpublish' : 'edit', 'delete'];
  }
  if (published) {
    if (canPublish !== false || !canRequestUnpublish) return [];
    return review === 'UNPUBLISH_PENDING'
      ? ['withdraw-request']
      : ['request-unpublish'];
  }
  if (review === 'PENDING') {
    return canPublish === false ? ['withdraw'] : [];
  }
  return ['edit', 'delete'];
}

const REVIEW_TYPES: Record<
  ReviewItemType,
  { label: string; path: (id: string) => string }
> = {
  DATASET: { label: 'Dataset', path: (id) => `dataset/${id}/edit/publish` },
  AI_MODEL: {
    label: 'AI Model',
    path: (id) => `aimodels/edit/${id}/publish`,
  },
  USE_CASE: {
    label: 'Use Case',
    path: (id) => `usecases/edit/${id}/publish`,
  },
  COLLABORATIVE: {
    label: 'Collaborative',
    path: (id) => `collaboratives/edit/${id}/publish`,
  },
  PUBLICATION: {
    label: 'Publication',
    path: (id) => `publications/edit/${id}/publish`,
  },
  EVENT: { label: 'Event', path: (id) => `events/edit/${id}/preview` },
  CHART: { label: 'Chart', path: (id) => `charts/${id}/edit/publish` },
  CHART_IMAGE: {
    label: 'Chart image',
    path: (id) => `charts/image/${id}/edit/publish`,
  },
};

export function reviewTypeLabel(itemType: ReviewItemType) {
  return REVIEW_TYPES[itemType]?.label ?? 'Item';
}

/** The item's publish step, where it is approved or sent back. */
export function reviewHref(
  /** `/dashboard/<type>/<slug>` */
  dashboardPath: string,
  itemType: ReviewItemType,
  itemId: string
) {
  return `${dashboardPath}/${REVIEW_TYPES[itemType].path(encodeURIComponent(itemId))}`;
}

/** A note or reason is required. Returns the problem, or undefined. */
export function noteProblem(
  note: string,
  problem = 'Say what needs to change.'
): string | undefined {
  return note.trim() ? undefined : problem;
}
