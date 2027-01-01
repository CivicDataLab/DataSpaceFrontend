'use client';

import { useParams } from 'next/navigation';
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { toast } from 'opub-ui';

import { GraphQL } from '@/lib/api';
import { errorMessage } from '../../collaboratives/edit/collaborative-summary';
import {
  canPublishHereQuery,
  publishAccessQuery,
  publishReviewsQuery,
  submitForReviewMutation,
  withdrawReviewMutation,
} from './queries';
import {
  editLock,
  publishMode,
  reviewKey,
  reviewsByItem,
  type ReviewItemType,
  type ReviewState,
} from './review-state';

/** Roles and reviews change under us, so never trust a cached answer. */
const FRESH = { staleTime: 0, refetchOnMount: 'always' as const };

/** Only organisation items are reviewed; individuals publish their own. */
export function useReviewOwner() {
  const params = useParams<{ entityType: string; entitySlug: string }>();
  return {
    entityType: params.entityType,
    entitySlug: params.entitySlug,
    organisation: params.entityType === 'organization',
    headers: { [params.entityType]: params.entitySlug },
    dashboardPath: `/dashboard/${params.entityType}/${params.entitySlug}`,
  };
}

export async function submitForReview(
  headers: Record<string, string>,
  itemType: ReviewItemType,
  itemId: string
): Promise<void> {
  await GraphQL(submitForReviewMutation, headers, { itemType, itemId });
}

/** `canPublish` is undefined until the server has answered. */
export function useCanPublishHere() {
  const { entitySlug, organisation, headers } = useReviewOwner();
  const query = useQuery(
    ['can_publish_here', entitySlug],
    () => GraphQL(canPublishHereQuery, headers),
    { enabled: organisation, ...FRESH }
  );
  return {
    canPublish: organisation ? query.data?.canPublishHere : true,
    failed: organisation && query.isError,
    retry: () => void query.refetch(),
  };
}

export function usePublishAccess({
  itemType,
  itemId,
  published,
}: {
  itemType: ReviewItemType;
  itemId: string;
  published: boolean;
}) {
  const { entitySlug, organisation, headers } = useReviewOwner();
  const query = useQuery(
    ['publish_access', entitySlug, itemType, itemId],
    () => GraphQL(publishAccessQuery, headers, { itemType, itemId }),
    { enabled: organisation && Boolean(itemId), ...FRESH }
  );
  const access = query.data?.publishAccess;
  const mode = publishMode({
    organisation,
    published,
    access,
    failed: query.isError,
  });
  return {
    mode,
    lock: editLock(mode),
    review: access?.review ?? null,
    retry: () => void query.refetch(),
  };
}

/** The latest review of each item of this organisation, keyed by type and id. */
export function usePublishReviews(state?: ReviewState) {
  const { entitySlug, organisation, headers } = useReviewOwner();
  const query = useQuery(
    ['publish_reviews', entitySlug, state ?? 'latest'],
    () => GraphQL(publishReviewsQuery, headers, { state }),
    { enabled: organisation, ...FRESH }
  );
  const reviews = query.data?.publishReviews ?? [];
  return {
    reviews,
    byItem: reviewsByItem(reviews),
    loading: organisation && query.isFetching,
    failed: organisation && query.isError,
    retry: () => void query.refetch(),
  };
}

export function refreshReviews(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries(['publish_access']),
    queryClient.invalidateQueries(['publish_reviews']),
  ]);
}

export function useWithdrawReview(onChanged?: () => unknown) {
  const { headers } = useReviewOwner();
  const queryClient = useQueryClient();
  return useMutation(
    (item: { itemType: ReviewItemType; itemId: string }) =>
      GraphQL(withdrawReviewMutation, headers, item),
    {
      onSuccess: () => toast('Withdrawn from review'),
      onError: (error: unknown) => {
        toast(errorMessage(error, 'Could not withdraw this from review.'));
      },
      // After a refusal too: an admin may have answered it meanwhile.
      onSettled: async () => {
        await refreshReviews(queryClient);
        await onChanged?.();
      },
    }
  );
}

/** What a listing needs to badge its rows and to choose their actions. */
export function useListingReviews() {
  const { canPublish } = useCanPublishHere();
  const { byItem } = usePublishReviews();
  const withdraw = useWithdrawReview();
  return {
    canPublish,
    state: (itemType: ReviewItemType, itemId: string | number) =>
      byItem.get(reviewKey(itemType, itemId))?.state,
    withdraw: (itemType: ReviewItemType, itemId: string | number) =>
      withdraw.mutate({ itemType, itemId: String(itemId) }),
  };
}
