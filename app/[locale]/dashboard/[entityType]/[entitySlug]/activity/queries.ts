/**
 * Typed by hand like events/queries.ts: CI generates types from the deployed
 * schema, which gets these operations only after the backend ships.
 */
import type { TypedDocumentNode } from '@graphql-typed-document-node/core';
import gql from 'graphql-tag';

import type { ActivityFilter, ActivityRow } from './activity';

function operation<TData, TVariables extends Record<string, unknown>>(
  source: string
) {
  return gql(source) as TypedDocumentNode<TData, TVariables>;
}

export type ActivityMember = {
  id: string;
  name: string;
  lastActiveAt?: string | null;
  actionCount: number;
  isCurrentMember: boolean;
};

/** On its own, so a backend without it breaks no other query. */
export const activityLogEnabledQuery = operation<
  { activityLogEnabled: boolean },
  Record<string, never>
>(`
  query activityLogEnabled {
    activityLogEnabled
  }
`);

export const activityMembersQuery = operation<
  { organizationActivityMembers: ActivityMember[] },
  Record<string, never>
>(`
  query organizationActivityMembers {
    organizationActivityMembers {
      id
      name
      lastActiveAt
      actionCount
      isCurrentMember
    }
  }
`);

export const activityQuery = operation<
  { organizationActivity: { items: ActivityRow[]; totalCount: number } },
  { filters: ActivityFilter; pagination: { offset: number; limit: number } }
>(`
  query organizationActivity(
    $filters: OrganizationActivityFilter
    $pagination: OffsetPaginationInput
  ) {
    organizationActivity(filters: $filters, pagination: $pagination) {
      items {
        id
        createdAt
        memberId
        memberName
        action
        itemType
        itemName
        changedFields
        count
      }
      totalCount
    }
  }
`);

export const activityCsvQuery = operation<
  {
    organizationActivityCsv: {
      filename: string;
      content: string;
      rowCount: number;
      truncated: boolean;
    };
  },
  { filters: ActivityFilter }
>(`
  query organizationActivityCsv($filters: OrganizationActivityFilter) {
    organizationActivityCsv(filters: $filters) {
      filename
      content
      rowCount
      truncated
    }
  }
`);
