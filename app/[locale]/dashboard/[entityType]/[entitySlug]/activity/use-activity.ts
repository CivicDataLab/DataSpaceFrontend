'use client';

import { useQuery } from '@tanstack/react-query';

import { GraphQL } from '@/lib/api';
import { useReviewOwner } from '../provider-flow/review/use-review';
import { activityLogEnabledQuery } from './queries';

/**
 * Whether this organisation's activity is recorded. `undefined` until the
 * server has answered; a backend that cannot answer counts as off.
 */
export function useActivityLogEnabled() {
  const { entitySlug, organisation, headers } = useReviewOwner();
  const query = useQuery(
    ['activity_log_enabled', entitySlug],
    () => GraphQL(activityLogEnabledQuery, headers),
    { enabled: organisation, retry: false }
  );
  if (!organisation || query.isError) return false;
  return query.data?.activityLogEnabled;
}
