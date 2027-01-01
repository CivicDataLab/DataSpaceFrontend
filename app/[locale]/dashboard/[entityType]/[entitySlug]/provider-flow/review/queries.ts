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

type Item = { itemType: ReviewItemType; itemId: string };

export const canPublishHereQuery = operation<
  { canPublishHere: boolean },
  Record<string, never>
>(`
  query canPublishHere {
    canPublishHere
  }
`);

export const publishAccessQuery = operation<
  { publishAccess: PublishAccess },
  Item
>(`
  query publishAccess($itemType: ReviewItemType!, $itemId: String!) {
    publishAccess(itemType: $itemType, itemId: $itemId) {
      canPublish
      review {${REVIEW_FIELDS}}
    }
  }
`);

export const publishReviewsQuery = operation<
  { publishReviews: PublishReview[] },
  { state?: ReviewState }
>(`
  query publishReviews($state: ReviewState) {
    publishReviews(state: $state) {${REVIEW_FIELDS}}
  }
`);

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
