'use client';

import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DataTable, Spinner, Text } from 'opub-ui';

import styles from '../dataset/listing.module.scss';
import {
  reviewHref,
  reviewTypeLabel,
} from '../provider-flow/review/review-state';
import {
  useCanPublishHere,
  usePublishReviews,
  useReviewOwner,
} from '../provider-flow/review/use-review';
import { formatUpdated, TABLE_PAGE_SIZE } from '../provider-flow/table-listing';

type ReviewRow = {
  id: string;
  item: string;
  href: string;
  type: string;
  request: string;
  submittedBy: string;
  submitted: string;
};

const columns = [
  {
    accessorKey: 'item',
    header: 'Item',
    meta: { truncate: true },
    cell: ({ row }: { row: { original: ReviewRow } }) => (
      <Link
        href={row.original.href}
        title={row.original.item}
        className="block truncate text-textInteractive underline"
      >
        {row.original.item}
      </Link>
    ),
  },
  { accessorKey: 'type', header: 'Type' },
  { accessorKey: 'request', header: 'Request' },
  {
    accessorKey: 'submittedBy',
    header: 'Submitted by',
    meta: { optional: true },
  },
  {
    accessorKey: 'submitted',
    header: 'Submitted on',
    meta: { optional: true },
  },
];

/** Every publish and unpublish request that waits for an admin. */
export default function ReviewsPage() {
  const { organisation, dashboardPath } = useReviewOwner();
  const { canPublish, failed, retry } = useCanPublishHere();
  const pending = usePublishReviews('PENDING');

  if (!organisation) return notFound();

  if (canPublish === undefined && !failed) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }

  if (canPublish === false) {
    return (
      <div className="py-16 text-center">
        <Text>Only organisation admins can review submissions.</Text>
      </div>
    );
  }

  const rows: ReviewRow[] = pending.reviews.map((review) => ({
    id: review.id,
    item: review.itemTitle || 'Untitled',
    href: reviewHref(dashboardPath, review.itemType, review.itemId),
    type: reviewTypeLabel(review.itemType),
    request: review.action === 'UNPUBLISH' ? 'Unpublish' : 'Publish',
    submittedBy: review.submittedByName,
    submitted: formatUpdated(review.submittedAt),
  }));

  return (
    <div className={`flex h-full flex-col md:mt-5 lg:mt-2 ${styles.listing}`}>
      <DataTable
        columnContentTypes={columns.map(() => 'text' as const)}
        columns={columns}
        rows={rows}
        hideSelection
        style={{ borderRadius: '20px' }}
        title="Reviews"
        subtitle="Approve or send back what your organisation's editors submitted."
        defaultRowCount={TABLE_PAGE_SIZE}
        labels={{ empty: 'Nothing is waiting for review' }}
        loading={pending.loading}
        loadError={(failed || pending.failed) && !pending.loading}
        onRetry={() => {
          retry();
          pending.retry();
        }}
      />
    </div>
  );
}
