'use client';

import { useQuery } from '@tanstack/react-query';
import { Button, Spinner, Text } from 'opub-ui';

import { GraphQL } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import { reviewChangesQuery } from './queries';
import { diffText, type DiffPart } from './text-diff';
import { useReviewOwner } from './use-review';

/**
 * For the admin, above Approve: what differs from the version last reviewed.
 * It never blocks the decision.
 */
export function ReviewChanges({ reviewId }: { reviewId: string }) {
  const { headers } = useReviewOwner();
  const query = useQuery(
    ['review_changes', reviewId],
    () => GraphQL(reviewChangesQuery, headers, { reviewId }),
    { staleTime: 0, refetchOnMount: 'always' }
  );

  if (query.isLoading) return <Spinner />;

  if (query.isError || !query.data) {
    return (
      <div role="alert" className="flex flex-col items-center gap-2">
        <Text color="critical">Could not load what changed.</Text>
        <Button kind="tertiary" onClick={() => void query.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const { baselineAt, changes } = query.data.reviewChanges;
  // A first submission has nothing to compare with.
  if (!baselineAt) return null;

  return (
    <section
      aria-label="Changes since the last review"
      className="flex w-full flex-col gap-3 rounded-2 bg-surfaceSubdued p-4 text-left"
    >
      <Text as="h3" variant="headingSm">
        Changes since the version submitted on {formatDate(baselineAt)}
      </Text>
      {changes.length === 0 ? (
        <Text color="subdued">Nothing has changed.</Text>
      ) : (
        changes.map((change, index) => {
          const diff = diffText(change.before, change.after);
          return (
            <div
              key={`${change.label}-${index}`}
              className="flex flex-col gap-2"
            >
              <Text fontWeight="semibold">{change.label}</Text>
              <div className="grid gap-2 md:grid-cols-2">
                <Side name="Before" parts={diff.before} />
                <Side name="Now" parts={diff.after} />
              </div>
            </div>
          );
        })
      )}
    </section>
  );
}

function Side({ name, parts }: { name: 'Before' | 'Now'; parts: DiffPart[] }) {
  const Mark = name === 'Before' ? 'del' : 'ins';
  return (
    <div className="min-w-0 rounded-2 border-1 border-solid border-borderSubdued bg-surfaceDefault p-3">
      <Text variant="bodySm" color="subdued">
        {name}
      </Text>
      <div className="max-h-48 overflow-y-auto whitespace-pre-wrap break-words">
        {parts.length === 0 ? (
          <Text color="subdued">Empty</Text>
        ) : (
          parts.map((part, index) =>
            part.changed ? (
              <Mark
                key={index}
                className={
                  name === 'Before'
                    ? 'bg-surfaceCritical text-textCritical'
                    : 'bg-surfaceSuccess text-textSuccess no-underline'
                }
              >
                {part.text}
              </Mark>
            ) : (
              <span key={index}>{part.text}</span>
            )
          )
        )}
      </div>
    </div>
  );
}
