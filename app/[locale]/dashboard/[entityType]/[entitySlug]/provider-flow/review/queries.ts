/**
 * Typed by hand like events/queries.ts: CI generates types from the deployed
 * schema, which gets these operations only after the backend ships.
 */
import type { TypedDocumentNode } from '@graphql-typed-document-node/core';
import gql from 'graphql-tag';

import type {
  PublishAccess,
  PublishReview,
  ReviewItemType,
  ReviewState,
} from './review-state';

function operation<TData, TVariables extends Record<string, unknown>>(
  source: string
) {
  return gql(source) as TypedDocumentNode<TData, TVariables>;
}

const REVIEW_FIELDS = `
  id
  itemType
  itemId
  itemTitle
  datasetId
  state
  note
  submittedByName
  submittedAt
  reviewedByName
  reviewedAt
`;

// Asked for only by the two reads, which fall back without them.
const UNPUBLISH_FIELDS = `
  action
  requestNote
`;

type Item = { itemType: ReviewItemType; itemId: string };

export const canPublishHereQuery = operation<
  { canPublishHere: boolean },
  Record<string, never>
>(`
  query canPublishHere {
    canPublishHere
  }
`);

const publishAccess = (fields: string) =>
  operation<{ publishAccess: PublishAccess }, Item>(`
  query publishAccess($itemType: ReviewItemType!, $itemId: String!) {
    publishAccess(itemType: $itemType, itemId: $itemId) {
      canPublish
      review {${fields}}
    }
  }
`);

export const publishAccessQuery = publishAccess(
  REVIEW_FIELDS + UNPUBLISH_FIELDS
);
export const publishAccessBaseQuery = publishAccess(REVIEW_FIELDS);

const publishReviews = (fields: string) =>
  operation<{ publishReviews: PublishReview[] }, { state?: ReviewState }>(`
  query publishReviews($state: ReviewState) {
    publishReviews(state: $state) {${fields}}
  }
`);

export const publishReviewsQuery = publishReviews(
  REVIEW_FIELDS + UNPUBLISH_FIELDS
);
export const publishReviewsBaseQuery = publishReviews(REVIEW_FIELDS);

export const submitForReviewMutation = operation<
  { submitForReview: PublishReview },
  Item
>(`
  mutation submitForReview($itemType: ReviewItemType!, $itemId: String!) {
    submitForReview(itemType: $itemType, itemId: $itemId) {${REVIEW_FIELDS}}
  }
`);

export const withdrawReviewMutation = operation<
  { withdrawReview: PublishReview },
  Item
>(`
  mutation withdrawReview($itemType: ReviewItemType!, $itemId: String!) {
    withdrawReview(itemType: $itemType, itemId: $itemId) {${REVIEW_FIELDS}}
  }
`);

export const approveReviewMutation = operation<
  { approveReview: PublishReview },
  { reviewId: string }
>(`
  mutation approveReview($reviewId: ID!) {
    approveReview(reviewId: $reviewId) {${REVIEW_FIELDS}}
  }
`);

export const sendBackReviewMutation = operation<
  { sendBackReview: PublishReview },
  { reviewId: string; note: string }
>(`
  mutation sendBackReview($reviewId: ID!, $note: String!) {
    sendBackReview(reviewId: $reviewId, note: $note) {${REVIEW_FIELDS}}
  }
`);

export const requestUnpublishMutation = operation<
  { requestUnpublish: PublishReview },
  Item & { note: string }
>(`
  mutation requestUnpublish(
    $itemType: ReviewItemType!
    $itemId: String!
    $note: String!
  ) {
    requestUnpublish(itemType: $itemType, itemId: $itemId, note: $note) {${REVIEW_FIELDS}}
  }
`);

export const reviewChangesQuery = operation<
  {
    reviewChanges: {
      baselineAt: string | null;
      changes: { label: string; before: string; after: string }[];
    };
  },
  { reviewId: string }
>(`
  query reviewChanges($reviewId: ID!) {
    reviewChanges(reviewId: $reviewId) {
      baselineAt
      changes {
        label
        before
        after
      }
    }
  }
`);
