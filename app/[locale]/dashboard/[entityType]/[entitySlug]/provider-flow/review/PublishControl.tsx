'use client';

import { useState, type ReactNode } from 'react';
import { IconSend } from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Badge, Button, Spinner, Text, toast } from 'opub-ui';

import { GraphQL } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import { errorMessage } from '../../collaboratives/edit/collaborative-summary';
import { NoteDialog, RequestUnpublishDialog } from './NoteDialog';
import {
  approveReviewMutation,
  sendBackReviewMutation,
  submitForReviewMutation,
} from './queries';
import { ReviewChanges } from './ReviewChanges';
import { reviewBadge, type ReviewItemType } from './review-state';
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
  const approveUnpublish = useMutation(
    (reviewId: string) => GraphQL(approveReviewMutation, headers, { reviewId }),
    handlers('Unpublished', `Could not unpublish this ${noun}.`)
  );
  const withdraw = useWithdrawReview(onChanged);
  /** Which note is being written, if any. */
  const [dialog, setDialog] = useState<'send-back' | 'request' | null>(null);
  const closeDialog = () => setDialog(null);
  const sendBack = (reviewId: string) => (note: string) =>
    GraphQL(sendBackReviewMutation, headers, { reviewId, note });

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

  if (mode === 'approve-unpublish' && review) {
    return (
      <div className="flex w-full flex-col items-center gap-3">
        <Badge status="info">Unpublish requested</Badge>
        <Text color="subdued" alignment="center">
          Requested by {review.submittedByName} on{' '}
          {formatDate(review.submittedAt)}.
        </Text>
        <Text alignment="center" breakWord>
          {review.requestNote}
        </Text>
        <div className="flex flex-wrap justify-center gap-3">
          <Button
            kind="secondary"
            disabled={approveUnpublish.isLoading}
            onClick={() => setDialog('send-back')}
          >
            Decline
          </Button>
          <Button
            kind="primary"
            className={buttonClassName}
            loading={approveUnpublish.isLoading}
            onClick={() => approveUnpublish.mutate(review.id)}
          >
            Approve unpublish
          </Button>
        </div>
        {dialog === 'send-back' ? (
          <NoteDialog
            title="Decline this request"
            label="Why is it staying published?"
            missing="Say why it is staying published."
            submitLabel="Decline"
            send={sendBack(review.id)}
            done="Request declined"
            failed="Could not decline this request."
            onSettled={settled}
            onClose={closeDialog}
          />
        ) : null}
      </div>
    );
  }

  if (mode === 'unpublish-requested') {
    return (
      <div className="flex w-full flex-col items-center gap-3">
        <Badge status="info">Unpublish requested</Badge>
        <Text color="subdued" alignment="center">
          An organisation admin has to answer your request. This {noun} stays
          public until then.
        </Text>
        <Text alignment="center" breakWord>
          {review?.requestNote}
        </Text>
        <Button
          kind="secondary"
          loading={withdraw.isLoading}
          onClick={() => withdraw.mutate({ itemType, itemId, request: true })}
        >
          Withdraw request
        </Button>
      </div>
    );
  }

  if (mode === 'request-unpublish' || mode === 'unpublish-declined') {
    return (
      <div className="flex w-full flex-col items-center gap-3">
        {mode === 'unpublish-declined' && review ? (
          <ReviewerNote
            label="Unpublish request declined"
            note={review.note}
            by={review.reviewedByName}
          />
        ) : null}
        <Text color="subdued" alignment="center">
          This {noun} is published. Only an organisation admin can change or
          unpublish it.
        </Text>
        <Button kind="secondary" onClick={() => setDialog('request')}>
          Request unpublish
        </Button>
        {dialog === 'request' ? (
          <RequestUnpublishDialog
            itemType={itemType}
            itemId={itemId}
            noun={noun}
            onClose={closeDialog}
          />
        ) : null}
      </div>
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
        <ReviewChanges reviewId={review.id} />
        <div className="flex flex-wrap justify-center gap-3">
          <Button
            kind="secondary"
            disabled={approve.isLoading}
            onClick={() => setDialog('send-back')}
          >
            Send back
          </Button>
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
        {dialog === 'send-back' ? (
          <NoteDialog
            title={`Send back this ${noun}`}
            label="What needs to change?"
            submitLabel="Send back"
            send={sendBack(review.id)}
            done="Sent back for changes"
            failed={`Could not send this ${noun} back.`}
            onSettled={settled}
            onClose={closeDialog}
          />
        ) : null}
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
        <ReviewerNote
          label={badge?.label}
          status={badge?.status}
          note={review.note}
          by={review.reviewedByName}
        />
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

/** What the admin wrote when saying no. */
function ReviewerNote({
  label,
  status = 'attention',
  note,
  by,
}: {
  label?: string;
  status?: 'success' | 'warning' | 'info' | 'attention';
  note: string;
  by?: string | null;
}) {
  return (
    <div
      role="status"
      className="flex w-full flex-col items-center gap-2 rounded-2 bg-surfaceSubdued p-4"
    >
      {label ? <Badge status={status}>{label}</Badge> : null}
      <Text alignment="center" breakWord>
        {note}
      </Text>
      {by ? (
        <Text variant="bodySm" color="subdued">
          {by}
        </Text>
      ) : null}
    </div>
  );
}
