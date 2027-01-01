'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { Button, Text } from 'opub-ui';

import { ResourceSheet } from './ResourceSheet';
import type { ResourceSave } from './use-resource-save';

interface ResourceFormProps {
  open: boolean;
  title: string;
  intro: string;
  noun: string;
  submitLabel: string;
  save: ResourceSave;
  onSubmit: () => void;
  /** Set when the lists behind the fields did not load. */
  onReload?: () => void;
  children: ReactNode;
}

/** The drawer around a "create and connect" form: note, fields and failure. */
export function ResourceForm({
  open,
  title,
  intro,
  noun,
  submitLabel,
  save,
  onSubmit,
  onReload,
  children,
}: ResourceFormProps): React.ReactElement {
  const { attempts, saving, locked, error } = save;
  const fieldsRef = useRef<HTMLFieldSetElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (attempts === 0) return;
    fieldsRef.current
      ?.querySelector<HTMLElement>(
        '[aria-invalid="true"], [data-invalid="true"] :is(input, button)'
      )
      ?.focus();
  }, [attempts]);

  useEffect(() => {
    if (error) alertRef.current?.scrollIntoView({ block: 'nearest' });
  }, [error]);

  return (
    <ResourceSheet
      open={open}
      onClose={save.close}
      title={title}
      intro={intro}
      busy={saving}
      submitLabel={
        error ? 'Retry' : save.canPublish ? submitLabel : 'Submit for review'
      }
      onSubmit={onSubmit}
    >
      <div className="flex flex-col gap-4">
        <Text variant="bodyMd" as="p">
          {save.canPublish
            ? `Saving publishes this ${noun}. Anyone can then see it on the site.`
            : `Saving sends this ${noun} to your organisation admin for review. It is public once approved.`}
        </Text>
        {onReload ? (
          <div role="alert" className="flex flex-wrap items-center gap-3">
            <Text color="critical">Some choices could not be loaded.</Text>
            <Button kind="tertiary" onClick={onReload}>
              Load again
            </Button>
          </div>
        ) : null}
        <fieldset
          ref={fieldsRef}
          disabled={saving || locked}
          inert={saving}
          className="m-0 flex min-w-0 flex-col gap-4 border-none p-0 disabled:opacity-60"
        >
          {children}
        </fieldset>
        {error ? (
          <div
            ref={alertRef}
            role="alert"
            className="rounded-2 bg-surfaceCritical px-4 py-3"
          >
            <Text as="p" color="critical" breakWord>
              {error}
            </Text>
            {locked ? (
              <Text as="p" variant="bodySm">
                The {noun} is already published. Retry only connects it to this
                Collaborative.
              </Text>
            ) : null}
          </div>
        ) : null}
      </div>
    </ResourceSheet>
  );
}

/** A section title with the red star that marks a required field. */
export function requiredTitle(title: string): ReactNode {
  return (
    <>
      {title}{' '}
      <Text as="span" color="critical">
        *
      </Text>
    </>
  );
}
