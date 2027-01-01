'use client';

import { useState, type ReactNode } from 'react';
import { IconSend } from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Badge,
  Button,
  Dialog,
  Spinner,
  Text,
  TextField,
  toast,
} from 'opub-ui';

import { GraphQL } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import { errorMessage } from '../../collaboratives/edit/collaborative-summary';
import {
  approveReviewMutation,
  sendBackReviewMutation,
  submitForReviewMutation,
} from './queries';
import { noteProblem, reviewBadge, type ReviewItemType } from './review-state';
import {
  refreshReviews,
  usePublishAccess,
  useReviewOwner,
  useWithdrawReview,
} from './use-review';

interface PublishControlProps {
  itemType: ReviewItemType;
  itemId: string;
  /** "dataset", "use case", ... for the messages. */
  noun: string;
  published: boolean;
  /** The same checks that enable the page's Publish button. */
  ready: boolean;
  /** Saves what is on screen before it is submitted or approved. */
  before?: () => Promise<unknown>;
  /** Loads the item again after its review or status changed. */
  onChanged: () => unknown;
  /** Where the page goes after its own Publish, if it leaves; approval follows. */
  onApproved?: () => unknown;
  /** For pages whose Publish button has its own look, so these match it. */
  buttonClassName?: string;
  /** The page's own Publish button, shown to those who may publish. */
  children: ReactNode;
}

/**
 * What stands where a Publish button stood: the button itself for an
 * organisation admin or an individual, the review controls otherwise.
 */
export function PublishControl({
  itemType,
  itemId,
  noun,
  published,
  ready,
  before,
  onChanged,
  onApproved,
  buttonClassName,
  children,
}: PublishControlProps) {
  const { headers } = useReviewOwner();
  const queryClient = useQueryClient();
  const { mode, review, retry } = usePublishAccess({
    itemType,
    itemId,
    published,
  });

  const settled = async () => {
    await refreshReviews(queryClient);
    await onChanged();
  };
  const handlers = (done: string, failed: string) => ({
    onSuccess: () => {
      toast(done);
    },
    onError: (error: unknown) => {
      toast(errorMessage(error, failed));
    },
    onSettled: settled,
  });

  const submit = useMutation(
    async () => {
      await before?.();
      return GraphQL(submitForReviewMutation, headers, { itemType, itemId });
    },
    handlers('Sent for review', `Could not submit this ${noun} for review.`)
  );
  const approve = useMutation(
    async (reviewId: string) => {
      await before?.();
      return GraphQL(approveReviewMutation, headers, { reviewId });
    },
    {
      ...handlers('Approved and published', `Could not publish this ${noun}.`),
      onSuccess: () => {
        toast('Approved and published');
        onApproved?.();
      },
    }
  );
  const withdraw = useWithdrawReview(onChanged);

  if (mode === 'publish') return <>{children}</>;

  if (mode === 'loading') {
    return (
      <div className="flex justify-center">
        <Spinner />
      </div>
    );
  }

  if (mode === 'error') {
    return (
      <div role="alert" className="flex w-full flex-col items-center gap-3">
        <Text color="critical">
          Could not check whether you can publish here.
        </Text>
        <Button kind="secondary" onClick={retry}>
          Try again
        </Button>
      </div>
    );
  }

  if (mode === 'live') {
    return (
      <Text color="subdued" alignment="center">
        This {noun} is published. Only an organisation admin can change or
        unpublish it.
      </Text>
    );
  }

  const badge = reviewBadge(review?.state);

  if (mode === 'approve' && review) {
    return (
      <div className="flex w-full flex-col items-center gap-3">
        {badge ? <Badge status={badge.status}>{badge.label}</Badge> : null}
        <Text color="subdued" alignment="center">
          Submitted by {review.submittedByName} on{' '}
          {formatDate(review.submittedAt)}.
        </Text>
        <div className="flex flex-wrap justify-center gap-3">
          <SendBack
            reviewId={review.id}
            noun={noun}
            disabled={approve.isLoading}
            onSettled={settled}
          />
          <Button
            kind="primary"
            className={buttonClassName}
            disabled={!ready}
            loading={approve.isLoading}
            onClick={() => approve.mutate(review.id)}
            icon={<IconSend size={16} />}
          >
            Approve &amp; publish
          </Button>
        </div>
      </div>
    );
  }

  if (mode === 'in-review') {
    return (
      <div className="flex w-full flex-col items-center gap-3">
        {badge ? <Badge status={badge.status}>{badge.label}</Badge> : null}
        <Text color="subdued" alignment="center">
          An organisation admin has to approve this {noun} before it is public.
          Withdraw it to change it.
        </Text>
        <Button
          kind="secondary"
          loading={withdraw.isLoading}
          onClick={() => withdraw.mutate({ itemType, itemId })}
        >
          Withdraw
        </Button>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col items-center gap-3">
      {mode === 'changes' && review ? (
        <div
          role="status"
          className="flex w-full flex-col items-center gap-2 rounded-2 bg-surfaceSubdued p-4"
        >
          {badge ? <Badge status={badge.status}>{badge.label}</Badge> : null}
          <Text alignment="center" breakWord>
            {review.note}
          </Text>
          {review.reviewedByName ? (
            <Text variant="bodySm" color="subdued">
              {review.reviewedByName}
            </Text>
          ) : null}
        </div>
      ) : (
        <Text color="subdued" alignment="center">
          An organisation admin reviews this {noun} before it is public.
        </Text>
      )}
      <Button
        kind="primary"
        className={buttonClassName}
        disabled={!ready}
        loading={submit.isLoading}
        onClick={() => submit.mutate()}
        icon={<IconSend size={16} />}
      >
        Submit for review
      </Button>
    </div>
  );
}

function SendBack({
  reviewId,
  noun,
  disabled,
  onSettled,
}: {
  reviewId: string;
  noun: string;
  disabled: boolean;
  onSettled: () => Promise<unknown>;
}) {
  const { headers } = useReviewOwner();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const problem = noteProblem(note);

  const sendBack = useMutation(
    () =>
      GraphQL(sendBackReviewMutation, headers, {
        reviewId,
        note: note.trim(),
      }),
    {
      onSuccess: () => {
        toast('Sent back for changes');
        setOpen(false);
      },
      onError: (error: unknown) => {
        toast(errorMessage(error, `Could not send this ${noun} back.`));
      },
      onSettled,
    }
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button
        kind="secondary"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        Send back
      </Button>
      {open ? (
        <Dialog.Content title={`Send back this ${noun}`}>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              setTried(true);
              if (!problem) sendBack.mutate();
            }}
          >
            <TextField
              name="reviewNote"
              label="What needs to change?"
              requiredIndicator
              multiline={4}
              value={note}
              onChange={setNote}
              error={tried ? problem : undefined}
            />
            <div className="flex justify-end gap-3">
              <Button kind="tertiary" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button kind="primary" submit loading={sendBack.isLoading}>
                Send back
              </Button>
            </div>
          </form>
        </Dialog.Content>
      ) : null}
    </Dialog>
  );
}
