'use client';

// Docs: ./architecture.md
import Link from 'next/link';
import { notFound, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Button,
  DataTable,
  Spinner,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
} from 'opub-ui';

import { GraphQL } from '@/lib/api';
import styles from '../dataset/listing.module.scss';
import {
  useCanPublishHere,
  useReviewOwner,
} from '../provider-flow/review/use-review';
import {
  listingQueryOptions,
  TABLE_PAGE_SIZE,
} from '../provider-flow/table-listing';
import { formatWhen } from './activity';
import ActivityLog from './ActivityLog';
import { activityMembersQuery } from './queries';
import { useActivityLogEnabled } from './use-activity';

type MemberRow = {
  id: string;
  name: string;
  current: boolean;
  lastActive: string;
  actions: number;
};

const columns = [
  {
    accessorKey: 'name',
    header: 'Name',
    searchable: true,
    meta: { truncate: true },
    cell: ({ row }: { row: { original: MemberRow } }) => (
      <span className="flex max-w-40 flex-col items-start md:max-w-none md:flex-row md:items-center md:gap-2">
        <Link
          href={`?member=${encodeURIComponent(row.original.id)}`}
          title={row.original.name}
          className="max-w-full truncate text-textInteractive underline"
        >
          {row.original.name}
        </Link>
        {row.original.current ? null : (
          <Text variant="bodySm" color="subdued">
            Past member
          </Text>
        )}
      </span>
    ),
  },
  {
    accessorKey: 'lastActive',
    header: 'Last active',
    meta: { responsive: 'md' },
  },
  { accessorKey: 'actions', header: 'Actions' },
];

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-4 py-16 text-center">
      {children}
    </div>
  );
}

function Loader() {
  return (
    <Notice>
      <Spinner />
    </Notice>
  );
}

function Activity() {
  const { entitySlug, headers, dashboardPath } = useReviewOwner();
  const router = useRouter();
  const params = useSearchParams();
  const memberId = params.get('member');
  const view = params.get('view') === 'all' ? 'all' : 'members';

  const members = useQuery(
    ['organization_activity_members', entitySlug],
    () => GraphQL(activityMembersQuery, headers),
    listingQueryOptions
  );

  if (memberId) {
    const member = members.data?.organizationActivityMembers.find(
      (item) => item.id === memberId
    );
    const back = (
      <Link href="?" className="text-textInteractive underline">
        Back to all members
      </Link>
    );

    if (members.data && !member) {
      return (
        <Notice>
          <Text>This person has no activity in this organisation.</Text>
          {back}
        </Notice>
      );
    }

    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Text variant="headingMd" as="h1">
            {member?.name ?? 'Member'}
          </Text>
          {back}
        </div>
        <ActivityLog key={memberId} memberId={memberId} />
      </div>
    );
  }

  const rows: MemberRow[] = (
    members.data?.organizationActivityMembers ?? []
  ).map((member) => ({
    id: member.id,
    name: member.name,
    current: member.isCurrentMember,
    lastActive: formatWhen(member.lastActiveAt),
    actions: member.actionCount,
  }));

  return (
    <Tabs
      value={view}
      onValueChange={(next: string) =>
        router.push(
          `${dashboardPath}/activity${next === 'all' ? '?view=all' : ''}`
        )
      }
    >
      <TabList>
        <Tab value="members">Members</Tab>
        <Tab value="all">All members</Tab>
      </TabList>
      <TabPanel value="members">
        <div className={`pt-3 ${styles.listing}`}>
          <DataTable
            columnContentTypes={columns.map(() => 'text' as const)}
            columns={columns}
            rows={rows}
            hideSelection
            style={{ borderRadius: '20px' }}
            title="Members"
            subtitle="Everyone who is or was part of your organisation."
            placeholder="Search members..."
            sortColumns={['name', 'actions']}
            defaultRowCount={TABLE_PAGE_SIZE}
            labels={{ empty: 'No members yet' }}
            loading={members.isFetching}
            loadError={members.isError && !members.isFetching}
            onRetry={() => members.refetch()}
          />
        </div>
      </TabPanel>
      <TabPanel value="all">
        <div className="pt-3">
          <ActivityLog />
        </div>
      </TabPanel>
    </Tabs>
  );
}

export default function ActivityPage() {
  const { organisation } = useReviewOwner();
  const { canPublish, failed, retry } = useCanPublishHere();
  const enabled = useActivityLogEnabled();

  if (!organisation) return notFound();

  if (failed) {
    return (
      <Notice>
        <Text>Couldn&apos;t confirm your access to the activity log.</Text>
        <Button onClick={retry}>Try again</Button>
      </Notice>
    );
  }

  if (canPublish === undefined || enabled === undefined) return <Loader />;

  if (!canPublish) {
    return (
      <Notice>
        <Text>Only organisation admins can see the activity log.</Text>
      </Notice>
    );
  }

  if (!enabled) return notFound();

  return (
    <div className="flex h-full flex-col md:mt-5 lg:mt-2">
      <Activity />
    </div>
  );
}
