'use client';

import { useState } from 'react';

import { RequestUnpublishDialog } from './NoteDialog';
import { listingReview, reviewKey, type ReviewItemType } from './review-state';
import {
  useCanPublishHere,
  usePublishReviews,
  useWithdrawReview,
} from './use-review';

/** What a listing needs to badge its rows and to choose their actions. */
export function useListingReviews() {
  const { canPublish } = useCanPublishHere();
  const { byItem, unpublishRequests } = usePublishReviews();
  const withdraw = useWithdrawReview();
  const [target, setTarget] = useState<{
    itemType: ReviewItemType;
    itemId: string;
    noun: string;
  } | null>(null);

  const state = (itemType: ReviewItemType, itemId: string | number) =>
    listingReview(byItem.get(reviewKey(itemType, itemId)));

  return {
    state,
    /** Spread into `listingRowActions`. */
    row: (itemType: ReviewItemType, id: string | number) => {
      const item = { itemType, itemId: String(id) };
      const review = state(itemType, id);
      return {
        canPublish,
        canRequestUnpublish: unpublishRequests,
        review,
        onWithdraw: () =>
          withdraw.mutate({
            ...item,
            request: review === 'UNPUBLISH_PENDING',
          }),
        onRequestUnpublish: (noun: string) => setTarget({ ...item, noun }),
      };
    },
    /** Render once, beside the table. */
    dialog: target ? (
      <RequestUnpublishDialog {...target} onClose={() => setTarget(null)} />
    ) : null,
  };
}
