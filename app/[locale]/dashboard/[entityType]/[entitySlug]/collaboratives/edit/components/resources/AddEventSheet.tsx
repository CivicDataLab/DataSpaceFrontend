'use client';

import { useState } from 'react';
import { SectionCard, Text, TextField } from 'opub-ui';

import { GraphQL } from '@/lib/api';
import {
  emptyEventDraft,
  eventFieldErrors,
  eventWriteInput,
  type EventDraft,
} from '../../../../events/model';
import {
  createEventMutation,
  deleteEventMutation,
  publishEventMutation,
  updateEventMutation,
} from '../../../../events/queries';
import { submitForReview } from '../../../../provider-flow/review/use-review';
import {
  publishFirstSteps,
  requireItemId,
  requireSuccess,
} from './resource-save';
import { ResourceForm } from './ResourceForm';
import type { AddResourceSheetProps } from './types';
import { useOpenCount, useResourceSave } from './use-resource-save';

// The backend's column size for the name and the location.
const MAX_LENGTH = 300;

export function AddEventSheet(
  props: AddResourceSheetProps
): React.ReactElement {
  return <EventForm key={useOpenCount(props.open)} {...props} />;
}

function EventForm({
  open,
  ownerArgs,
  onConnect,
  ...rest
}: AddResourceSheetProps): React.ReactElement {
  const [form, setForm] = useState<EventDraft>(emptyEventDraft);
  const save = useResourceSave({
    ...rest,
    noun: 'event',
    deleteDraft: async (eventId) => {
      const result = await GraphQL(deleteEventMutation, ownerArgs, { eventId });
      requireSuccess(
        result.deleteEvent,
        'The event was created but could not be removed.'
      );
    },
  });

  const problems = eventFieldErrors(form, true);
  const errors = save.attempts > 0 ? problems : {};
  const update = (patch: Partial<EventDraft>): void =>
    setForm((current) => ({ ...current, ...patch }));

  const submit = (): void =>
    save.submit(problems, (session) =>
      publishFirstSteps(session, eventWriteInput(form), {
        create: async (input) => {
          const result = await GraphQL(createEventMutation, ownerArgs, {
            input,
          });
          const failed = 'Could not create the event.';
          return requireItemId(
            requireSuccess(result.createEvent, failed),
            failed
          );
        },
        update: async (id, input) => {
          const result = await GraphQL(updateEventMutation, ownerArgs, {
            input: { id, ...input },
          });
          requireSuccess(result.updateEvent, 'Could not save the event.');
        },
        publish: async (eventId) => {
          const result = await GraphQL(publishEventMutation, ownerArgs, {
            eventId,
          });
          requireSuccess(result.publishEvent, 'Could not publish the event.');
        },
        connect: onConnect,
        submit: rest.canPublish
          ? undefined
          : (id) => submitForReview(ownerArgs, 'EVENT', id),
      })
    );

  return (
    <ResourceForm
      open={open}
      title="Add Event"
      intro="Add an event and connect it to this Collaborative."
      noun="event"
      submitLabel="Create & Add Event"
      save={save}
      onSubmit={submit}
    >
      <SectionCard title="Event Details">
        <div className="flex flex-col gap-4">
          <TextField
            name="eventName"
            label="Name"
            requiredIndicator
            maxLength={MAX_LENGTH}
            value={form.name}
            error={errors.name}
            onChange={(name) => update({ name })}
          />
          <TextField
            name="eventLocation"
            label="Location"
            requiredIndicator
            maxLength={MAX_LENGTH}
            value={form.location}
            error={errors.location}
            onChange={(location) => update({ location })}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              name="eventStartDate"
              label="Start date"
              type="date"
              requiredIndicator
              value={form.startDate}
              error={errors.startDate}
              onChange={(startDate) => update({ startDate })}
            />
            <TextField
              name="eventEndDate"
              label="End date"
              type="date"
              requiredIndicator
              value={form.endDate}
              error={errors.endDate}
              onChange={(endDate) => update({ endDate })}
            />
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Luma embed">
        <TextField
          name="lumaEmbed"
          label="Embed iframe"
          requiredIndicator
          multiline={5}
          value={form.lumaEmbed}
          error={errors.lumaEmbed}
          helpText="Paste the iframe from Luma, or an https://lu.ma/embed/ URL."
          onChange={(lumaEmbed) => update({ lumaEmbed })}
        />
        <Text variant="bodySm" color="subdued" className="mt-1">
          On the Luma event, open Share, choose Embed, and copy the code.{' '}
          <a
            href="https://help.luma.com/p/embed-luma-on-your-website"
            target="_blank"
            rel="noreferrer"
            className="text-textInteractive underline"
          >
            How to get the embed
          </a>
        </Text>
      </SectionCard>
    </ResourceForm>
  );
}
