'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'opub-ui';

import {
  canDeleteDraft,
  failureMessage,
  newSession,
  noteFailure,
  type SaveSession,
} from './resource-save';
import { runSaveSteps, type SaveStep } from './save-steps';
import type { AddResourceSheetProps } from './types';

interface ResourceSaveOptions extends Pick<
  AddResourceSheetProps,
  'onClose' | 'onAdded' | 'onBusy'
> {
  /** "publication", "event" or "use case", for the messages. */
  noun: string;
  deleteDraft: (id: string) => Promise<unknown>;
}

export interface ResourceSave {
  /** How many times the submit button was pressed. */
  attempts: number;
  saving: boolean;
  /** Published already, only the connection is missing. */
  locked: boolean;
  error: string;
  submit: (
    problems: object,
    makeSteps: (session: SaveSession) => SaveStep[]
  ) => void;
  close: () => void;
}

/** Runs the save steps of one drawer and keeps what a retry needs. */
export function useResourceSave({
  noun,
  onClose,
  onAdded,
  onBusy,
  deleteDraft,
}: ResourceSaveOptions): ResourceSave {
  const session = useRef(newSession());
  const [attempts, setAttempts] = useState(0);
  const [saving, setSaving] = useState(false);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    onBusy?.(saving);
    return () => onBusy?.(false);
  }, [onBusy, saving]);

  const save = async (steps: SaveStep[]): Promise<void> => {
    const { finished } = session.current;
    setSaving(true);
    setError('');
    try {
      await runSaveSteps(steps, finished);
    } catch (failure: unknown) {
      noteFailure(session.current, steps, failure);
      setLocked(finished.has('publish'));
      setError(
        failureMessage(failure, `Could not add the ${noun}. Please try again.`)
      );
      // A use case is connected before it is published: show its draft.
      if (finished.has('connect')) onAdded();
      return;
    } finally {
      setSaving(false);
    }
    toast(`The ${noun} is published and added to this Collaborative`);
    onAdded();
    onClose();
  };

  return {
    attempts,
    saving,
    locked,
    error,
    submit: (problems, makeSteps) => {
      setAttempts((count) => count + 1);
      if (Object.keys(problems).length > 0) return;
      void save(makeSteps(session.current));
    },
    close: () => {
      if (canDeleteDraft(session.current)) {
        deleteDraft(session.current.id).catch((failure: unknown) =>
          toast(
            failureMessage(
              failure,
              `The ${noun} was created but could not be removed.`
            )
          )
        );
      }
      onClose();
    },
  };
}

/** Changes on every opening. As a `key` it gives each opening an empty form. */
export function useOpenCount(open: boolean): number {
  const [wasOpen, setWasOpen] = useState(open);
  const [count, setCount] = useState(0);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setCount(count + 1);
  }
  return count;
}
