'use client';

import { useState } from 'react';
import Link from 'next/link';
import { IconDownload } from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Button,
  DataTable,
  Icon,
  toast,
  type FilterField,
  type TablePaginationState,
} from 'opub-ui';

import { GraphQL } from '@/lib/api';
import styles from '../dataset/listing.module.scss';
import { useReviewOwner } from '../provider-flow/review/use-review';
import {
  errorMessage,
  listingQueryOptions,
  TABLE_PAGE_SIZE,
} from '../provider-flow/table-listing';
import {
  actionOptions,
  itemTypeOptions,
  toActivityFilter,
  toTableRow,
  truncatedMessage,
  type ActivityTableRow,
} from './activity';
import { activityCsvQuery, activityQuery } from './queries';

type Cell = { row: { original: ActivityTableRow } };

function saveCsv(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

const dateColumn = { accessorKey: 'createdAt', header: 'Date' };

const memberColumn = {
  accessorKey: 'member',
  header: 'Member',
  cell: ({ row }: Cell) =>
    row.original.memberId ? (
      <Link
        href={`?member=${encodeURIComponent(row.original.memberId)}`}
        className="text-textInteractive underline"
      >
        {row.original.member}
      </Link>
    ) : (
      row.original.member
    ),
};

const itemColumns = [
  { accessorKey: 'action', header: 'Action' },
  { accessorKey: 'itemType', header: 'Type', meta: { responsive: 'md' } },
  { accessorKey: 'item', header: 'Item', meta: { truncate: true } },
  {
    accessorKey: 'changed',
    header: 'Changed fields',
    meta: { responsive: 'lg', truncate: true },
  },
];

const filterConfig = [
  { columnId: 'action', type: 'multiSelect' as const, options: actionOptions },
  {
    columnId: 'itemType',
    type: 'multiSelect' as const,
    options: itemTypeOptions,
  },
  { columnId: 'createdAt', type: 'date' as const, isRange: true },
];

/** The log of one member, or of everyone when `memberId` is absent. */
export default function ActivityLog({ memberId }: { memberId?: string }) {
  const { entitySlug, headers } = useReviewOwner();
  const [filters, setFilters] = useState<FilterField[]>([]);
  const [search, setSearch] = useState('');
  const [pagination, setPagination] = useState<TablePaginationState>({
    limit: TABLE_PAGE_SIZE,
    offset: 0,
  });
  const filter = toActivityFilter({
    filters,
    search,
    memberId,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });

  const log = useQuery(
    ['organization_activity', entitySlug, filter, pagination],
    () => GraphQL(activityQuery, headers, { filters: filter, pagination }),
    listingQueryOptions
  );

  const download = useMutation(
    () => GraphQL(activityCsvQuery, headers, { filters: filter }),
    {
      onSuccess: ({ organizationActivityCsv: csv }) => {
        saveCsv(csv.filename, csv.content);
        if (csv.truncated) toast(truncatedMessage(csv.rowCount));
        // The export is itself an entry in the log.
        void log.refetch();
      },
      onError: (error: unknown) => {
        toast(`Could not download the log: ${errorMessage(error)}`);
      },
    }
  );

  const columns = [
    dateColumn,
    ...(memberId ? [] : [memberColumn]),
    ...itemColumns,
  ];
  const filtered = Object.keys(filter).some(
    (key) => key !== 'timezone' && key !== 'memberId'
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end">
        <Button
          kind="neutral"
          icon={<Icon source={IconDownload} />}
          loading={download.isLoading}
          disabled={download.isLoading}
          onClick={() => download.mutate()}
        >
          Download CSV
        </Button>
      </div>
      <div className={styles.listing}>
        <DataTable
          columnContentTypes={columns.map(() => 'text' as const)}
          columns={columns}
          rows={(log.data?.organizationActivity.items ?? []).map(toTableRow)}
          hideSelection
          style={{ borderRadius: '20px' }}
          withServer
          title="Activity"
          subtitle="What was done in your organisation, newest first."
          placeholder="Search activity..."
          sortColumns={[]}
          filters={filterConfig}
          filterState={filters}
          onFiltersChange={setFilters}
          searchState={search}
          onSearchChange={setSearch}
          paginationState={pagination}
          onPaginationChange={setPagination}
          totalRows={log.data?.organizationActivity.totalCount ?? 0}
          defaultRowCount={TABLE_PAGE_SIZE}
          labels={{
            empty: filtered
              ? 'No records match your filters'
              : 'No activity yet',
          }}
          loading={log.isFetching}
          loadError={log.isError && !log.isFetching}
          onRetry={() => log.refetch()}
        />
      </div>
    </div>
  );
}
