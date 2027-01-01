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
  publishAccessBaseQuery,
  publishAccessQuery,
  publishReviewsBaseQuery,
  publishReviewsQuery,
  submitForReviewMutation,
  withdrawReviewMutation,
} from './queries';
import {
  editLock,
  lacksUnpublishRequests,
  publishMode,
  reviewsByItem,
  type ReviewItemType,
  type ReviewState,
} from './review-state';

/** Roles and reviews change under us, so never trust a cached answer. */
const FRESH = { staleTime: 0, refetchOnMount: 'always' as const };

/**
 * Reads with the unpublish fields, or without them from a backend that does not
 * have them yet. ponytail: drop once every backend has unpublish requests.
 */
async function withFallback<TData>(
  full: () => Promise<TData>,
  base: () => Promise<TData>
) {
  try {
    return { data: await full(), unpublishRequests: true };
  } catch (error) {
    if (!lacksUnpublishRequests(error)) throw error;
    return { data: await base(), unpublishRequests: false };
  }
}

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
    () => {
      const item = { itemType, itemId };
      return withFallback(
        () => GraphQL(publishAccessQuery, headers, item),
        () => GraphQL(publishAccessBaseQuery, headers, item)
      );
    },
    { enabled: organisation && Boolean(itemId), ...FRESH }
  );
  const access = query.data && {
    ...query.data.data.publishAccess,
    unpublishRequests: query.data.unpublishRequests,
  };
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
    () =>
      withFallback(
        () => GraphQL(publishReviewsQuery, headers, { state }),
        () => GraphQL(publishReviewsBaseQuery, headers, { state })
      ),
    { enabled: organisation, ...FRESH }
  );
  const reviews = query.data?.data.publishReviews ?? [];
  return {
    reviews,
    unpublishRequests: query.data?.unpublishRequests ?? false,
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
    ({
      itemType,
      itemId,
    }: {
      itemType: ReviewItemType;
      itemId: string;
      /** An unpublish request rather than a submission. */
      request?: boolean;
    }) => GraphQL(withdrawReviewMutation, headers, { itemType, itemId }),
    {
      onSuccess: (_, { request }) =>
        toast(request ? 'Request withdrawn' : 'Withdrawn from review'),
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
