'use client';

// Docs: ../../architecture.md
import { useEffect, useRef, useState } from 'react';
import type { CollabDetailsQuery } from '@/gql/generated/graphql';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, SectionCard, Text, toast } from 'opub-ui';

import { GraphQL } from '@/lib/api';
import { createEventMutation } from '../../../../events/queries';
import { useSettleSaveStatus } from '../../../../provider-flow/edit-status';
import { useListingReviews } from '../../../../provider-flow/review/use-listing-reviews';
import {
  refreshReviews,
  submitForReview,
  useCanPublishHere,
  usePublishAccess,
} from '../../../../provider-flow/review/use-review';
import { AddDatasetSheet } from '../../../../usecases/edit/components/AddDatasetSheet';
import { errorMessage } from '../../collaborative-summary';
import { useCollaborativeEditStatus } from '../../context';
import {
  CollaborativeLinkMutations,
  sectorsListQueryDoc,
  tagsListQueryDoc,
} from '../../wizard-documents';
import { AddPublicationSheet } from './AddPublicationSheet';
import { AddResourceChooser } from './AddResourceChooser';
import { AddUseCaseSheet } from './AddUseCaseSheet';
import { ConnectedResources } from './ConnectedResources';
import { FlowDrawer } from './FlowDrawer';
import {
  connectedGroups,
  KIND_NAMES,
  withReviewBadges,
  type ResourceRow,
} from './resource-rows';
import { requireItemId, requireSuccess } from './resource-save';
import styles from './resources-section.module.scss';
import { ResourceSearch } from './ResourceSearch';
import type { ResourceKind } from './types';

type LinkAction = 'connect' | 'remove';

interface ResourcesSectionProps {
  collaborative: CollabDetailsQuery['collaboratives'][number];
  /** The owner part of the address, which also names the owner in API calls. */
  entityType: string;
  entitySlug: string;
  /** Loads the Collaborative again. */
  onChanged: () => Promise<unknown>;
}

/** Everything connected to a Collaborative: search, add, view and remove. */
export function ResourcesSection({
  collaborative,
  entityType,
  entitySlug,
  onChanged,
}: ResourcesSectionProps): React.ReactElement {
  const ownerArgs = { [entityType]: entitySlug };
  const { setStatus } = useCollaborativeEditStatus();
  const cardRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const [drawer, setDrawer] = useState<'choose' | ResourceKind | null>(null);
  const [drawerSaving, setDrawerSaving] = useState(false);
  // Counts the items connected from the search box. A new number clears the box.
  const [searchRound, setSearchRound] = useState(0);

  const sectorsQuery = useQuery(['collaborative_wizard_sectors'], () =>
    GraphQL(sectorsListQueryDoc, ownerArgs)
  );
  // The same key as the dataset editor, which fills the same field.
  const tagsQuery = useQuery(
    ['tags_list_query'],
    () => GraphQL(tagsListQueryDoc, ownerArgs),
    { enabled: drawer === 'dataset' }
  );

  const changeLink = async (
    action: LinkAction,
    kind: ResourceKind,
    id: string
  ): Promise<void> => {
    const { result } = await GraphQL(
      CollaborativeLinkMutations[kind][action],
      ownerArgs,
      { collaborativeId: String(collaborative.id), id }
    );
    if (!('id' in result)) {
      throw new Error(
        result.messages[0]?.message ?? 'The change could not be saved.'
      );
    }
  };

  const link = useMutation(
    ({ action, row }: { action: LinkAction; row: ResourceRow }) =>
      changeLink(action, row.kind, row.id),
    {
      onSuccess: (_data, { action, row }) =>
        toast(
          `${KIND_NAMES[row.kind].one} ${
            action === 'connect' ? 'connected to' : 'removed from'
          } this Collaborative.`
        ),
      onError: (error: unknown) =>
        toast(errorMessage(error, 'Unable to update the resources right now.')),
      // After a refusal too: the Collaborative may have been published elsewhere.
      onSettled: onChanged,
    }
  );
  // An event is made first, then edited in its own pages inside the drawer.
  const newEvent = useMutation(
    async () => {
      const { createEvent } = await GraphQL(createEventMutation, ownerArgs, {
        input: {},
      });
      const failed = 'Could not create the event.';
      return requireItemId(requireSuccess(createEvent, failed), failed);
    },
    {
      onError: (error: unknown) => {
        toast(errorMessage(error, 'Could not create the event.'));
        setDrawer(null);
      },
    }
  );

  useSettleSaveStatus(link.isLoading || drawerSaving, setStatus, link.isError);

  const focusAddButton = (): void =>
    cardRef.current?.querySelector('button')?.focus();

  // The drawers have no trigger of their own to give the focus back to.
  const drawerWasOpen = useRef(false);
  useEffect(() => {
    if (drawerWasOpen.current && drawer === null) focusAddButton();
    drawerWasOpen.current = drawer !== null;
  }, [drawer]);

  const { canPublish, failed, retry } = useCanPublishHere();
  const reviews = useListingReviews();
  const { lock } = usePublishAccess({
    itemType: 'COLLABORATIVE',
    itemId: String(collaborative.id),
    published: collaborative.status === 'PUBLISHED',
  });

  // Links change only on a draft; the backend refuses anything else.
  const editable = collaborative.status === 'DRAFT' && lock !== 'pending';
  const groups = withReviewBadges(
    connectedGroups(collaborative),
    reviews.state
  );
  const busyKey = link.isLoading ? (link.variables?.row.key ?? null) : null;

  // A drawer may have submitted the item, so its badge needs the reviews too.
  const afterAdd = (): void => {
    void refreshReviews(queryClient);
    void onChanged();
  };

  const choose = (kind: ResourceKind): void => {
    setDrawer(kind);
    if (kind === 'event') newEvent.mutate();
  };

  // Linked once, when the editor is left: a draft, in review or published.
  const closeEvent = async (): Promise<void> => {
    const id = newEvent.data;
    setDrawer(null);
    newEvent.reset();
    if (!id) return;
    try {
      await changeLink('connect', 'event', id);
      toast('Event connected to this Collaborative.');
    } catch (error: unknown) {
      toast(
        `The event was saved but not connected. ${errorMessage(error, 'Connect it from the search box.')}`
      );
    }
    afterAdd();
  };

  const sheetProps = (kind: ResourceKind) => ({
    open: drawer === kind,
    onClose: () => setDrawer(null),
    ownerArgs,
    onConnect: (id: string) => changeLink('connect', kind, id),
    onAdded: afterAdd,
    onBusy: setDrawerSaving,
    // A drawer opens only once the answer is in.
    canPublish: canPublish === true,
  });

  return (
    <div id="resources" ref={cardRef}>
      <SectionCard
        className={styles.card}
        title="Resources"
        description="Add or connect the datasets, use cases, and other resources associated with this Collaborative."
        actions={
          // The drawers publish or submit, so they wait to know which.
          editable && canPublish !== undefined
            ? [
                {
                  kind: 'neutral',
                  content: '+ Add Resource',
                  accessibilityLabel: 'Add Resource',
                  onAction: () => setDrawer('choose'),
                },
              ]
            : []
        }
      >
        <div className="flex flex-col gap-5">
          {editable && failed ? (
            <div role="alert" className="flex flex-wrap items-center gap-3">
              <Text color="critical">
                Could not check whether you can publish here.
              </Text>
              <Button kind="tertiary" onClick={retry}>
                Try again
              </Button>
            </div>
          ) : null}
          {editable ? (
            <ResourceSearch
              key={searchRound}
              autoFocus={searchRound > 0}
              connectedKeys={
                new Set(
                  groups.flatMap((group) => group.rows.map((row) => row.key))
                )
              }
              busyKey={busyKey}
              onConnect={(row) =>
                link.mutate(
                  { action: 'connect', row },
                  { onSuccess: () => setSearchRound((round) => round + 1) }
                )
              }
            />
          ) : (
            <Text as="p" color="subdued">
              {lock === 'pending'
                ? 'This Collaborative is in review. Withdraw it to change its resources.'
                : lock === 'published'
                  ? 'This Collaborative is published. Only an organisation admin can change its resources.'
                  : 'Resources can be changed only while this Collaborative is a draft. Unpublish it first.'}
            </Text>
          )}
          <ConnectedResources
            groups={groups}
            editable={editable}
            busyKey={busyKey}
            dashboardPath={`/dashboard/${entityType}/${entitySlug}`}
            onRemove={(row) =>
              link.mutate(
                { action: 'remove', row },
                { onSettled: focusAddButton }
              )
            }
          />
        </div>
      </SectionCard>

      {/* Removed at once when a kind is chosen, so its form takes the same place
          without one drawer sliding over the other. */}
      {drawer === null || drawer === 'choose' ? (
        <AddResourceChooser
          open={drawer === 'choose'}
          onClose={() => setDrawer(null)}
          onChoose={choose}
        />
      ) : null}
      <AddDatasetSheet
        {...sheetProps('dataset')}
        onAdded={() => {
          afterAdd();
          // The dataset may have brought new tags.
          void tagsQuery.refetch();
        }}
        publishOnSave
        onPublish={
          canPublish
            ? undefined
            : (id) => submitForReview(ownerArgs, 'DATASET', id)
        }
        sectors={
          sectorsQuery.data?.sectors?.map((sector) => ({
            label: sector.name,
            value: String(sector.id),
          })) ?? []
        }
        tags={
          // Tags are saved by their text, so the text is the value too.
          tagsQuery.data?.tags?.map(({ value }) => ({ label: value, value })) ??
          []
        }
        connectedDatasetIds={[]}
        intro={
          canPublish
            ? 'Create a dataset and connect it to this Collaborative. Saving publishes it publicly.'
            : 'Create a dataset and connect it to this Collaborative. Saving sends it to your organisation admin for review.'
        }
        descriptionPlaceholder="Briefly describe what this dataset contains and how it relates to this Collaborative."
        successMessage={
          canPublish
            ? 'Dataset published and added to this Collaborative'
            : 'Sent for review'
        }
      />
      <AddPublicationSheet {...sheetProps('publication')} />
      {drawer === 'event' ? (
        <FlowDrawer
          title="Add Event"
          src={
            newEvent.data
              ? `/dashboard/${entityType}/${entitySlug}/events/edit/${newEvent.data}/details`
              : null
          }
          onClose={() => void closeEvent()}
        />
      ) : null}
      <AddUseCaseSheet
        {...sheetProps('usecase')}
        datasets={(collaborative.datasets ?? [])
          .filter((dataset) => dataset.status === 'PUBLISHED')
          .map((dataset) => ({ label: dataset.title, value: dataset.id }))}
      />
    </div>
  );
}
