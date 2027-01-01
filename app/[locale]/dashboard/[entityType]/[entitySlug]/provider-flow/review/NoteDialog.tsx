'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Dialog, TextField, toast } from 'opub-ui';

import { GraphQL } from '@/lib/api';
import { errorMessage } from '../../collaboratives/edit/collaborative-summary';
import { requestUnpublishMutation } from './queries';
import { noteProblem, type ReviewItemType } from './review-state';
import { refreshReviews, useReviewOwner } from './use-review';

/** A required note, sent once. Rendered only while it is open. */
export function NoteDialog({
  title,
  label,
  missing,
  submitLabel,
  send,
  done,
  failed,
  onSettled,
  onClose,
}: {
  title: string;
  label: string;
  /** Said under an empty field. */
  missing?: string;
  submitLabel: string;
  send: (note: string) => Promise<unknown>;
  done: string;
  failed: string;
  onSettled: () => Promise<unknown>;
  onClose: () => void;
}) {
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const problem = noteProblem(note, missing);

  const mutation = useMutation(() => send(note.trim()), {
    onSuccess: () => {
      toast(done);
      onClose();
    },
    onError: (error: unknown) => {
      toast(errorMessage(error, failed));
    },
    onSettled,
  });

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <Dialog.Content title={title}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            setTried(true);
            if (!problem) mutation.mutate();
          }}
        >
          <TextField
            name="reviewNote"
            label={label}
            requiredIndicator
            multiline={4}
            value={note}
            onChange={setNote}
            error={tried ? problem : undefined}
          />
          <div className="flex justify-end gap-3">
            <Button kind="tertiary" onClick={onClose}>
              Cancel
            </Button>
            <Button kind="primary" submit loading={mutation.isLoading}>
              {submitLabel}
            </Button>
          </div>
        </form>
      </Dialog.Content>
    </Dialog>
  );
}

export function RequestUnpublishDialog({
  itemType,
  itemId,
  noun,
  onClose,
}: {
  itemType: ReviewItemType;
  itemId: string;
  noun: string;
  onClose: () => void;
}) {
  const { headers } = useReviewOwner();
  const queryClient = useQueryClient();
  return (
    <NoteDialog
      title={`Request to unpublish this ${noun}`}
      label="Why should it be unpublished?"
      missing="Say why it should be unpublished."
      submitLabel="Request unpublish"
      send={(note) =>
        GraphQL(requestUnpublishMutation, headers, { itemType, itemId, note })
      }
      done="Unpublish requested"
      failed={`Could not request to unpublish this ${noun}.`}
      onSettled={() => refreshReviews(queryClient)}
      onClose={onClose}
    />
  );
}
