'use client';

// Docs: ../../architecture.md
import { useEffect, useRef, useState } from 'react';
import {
  DatasetType as GqlDatasetType,
  type CollabDetailsQuery,
} from '@/gql/generated/graphql';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { SectionCard, Text, toast } from 'opub-ui';

import { GraphQL } from '@/lib/api';
import { DatasetTypeModal } from '../../../../dataset/components/dataset-type-modal';
import { createEventMutation } from '../../../../events/queries';
import {
  AddUseCase,
  createDatasetMutationDoc,
} from '../../../../provider-flow/create-mutations';
import { useSettleSaveStatus } from '../../../../provider-flow/edit-status';
import { publicationIdIn } from '../../../../provider-flow/embed';
import { useListingReviews } from '../../../../provider-flow/review/use-listing-reviews';
import {
  refreshReviews,
  usePublishAccess,
} from '../../../../provider-flow/review/use-review';
import { errorMessage } from '../../collaborative-summary';
import { useCollaborativeEditStatus } from '../../context';
import { CollaborativeLinkMutations } from '../../wizard-documents';
import { AddResourceChooser } from './AddResourceChooser';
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

type NewDraft = {
  kind: 'dataset' | 'usecase' | 'event';
  datasetType?: GqlDatasetType;
};

/** What screen readers call the drawer; the editor inside shows its own title. */
const EDITOR_TITLES: Record<ResourceKind, string> = {
  dataset: 'Add Dataset',
  usecase: 'Create Use Case',
  publication: 'Add Publication',
  event: 'Add Event',
};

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
  // Counts the items connected from the search box. A new number clears the box.
  const [searchRound, setSearchRound] = useState(0);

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
  // The item is made first, then edited in its own pages inside the drawer. A
  // publication is the exception: its editor makes it on the first save.
  const draft = useMutation(
    async ({ kind, datasetType }: NewDraft) => {
      const failed = `Could not create the ${KIND_NAMES[kind].one.toLowerCase()}.`;
      if (kind === 'event') {
        const { createEvent } = await GraphQL(createEventMutation, ownerArgs, {
          input: {},
        });
        return requireItemId(requireSuccess(createEvent, failed), failed);
      }
      if (kind === 'usecase') {
        const { addUseCase } = await GraphQL(AddUseCase, ownerArgs);
        return requireItemId(addUseCase, failed);
      }
      const { addDataset } = await GraphQL(
        createDatasetMutationDoc,
        ownerArgs,
        { createInput: { datasetType } }
      );
      if (!addDataset.success) {
        throw new Error(
          addDataset.errors?.fieldErrors?.[0]?.messages[0] ?? failed
        );
      }
      return requireItemId(addDataset.data, failed);
    },
    {
      onError: (error: unknown) => {
        toast(errorMessage(error, 'Could not create it. Please try again.'));
        setDrawer(null);
      },
    }
  );

  useSettleSaveStatus(link.isLoading, setStatus, link.isError);

  const focusAddButton = (): void =>
    cardRef.current?.querySelector('button')?.focus();

  // The drawers have no trigger of their own to give the focus back to.
  const drawerWasOpen = useRef(false);
  useEffect(() => {
    if (drawerWasOpen.current && drawer === null) focusAddButton();
    drawerWasOpen.current = drawer !== null;
  }, [drawer]);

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

  const choose = (kind: ResourceKind): void => {
    setDrawer(kind);
    // A dataset asks for its type first.
    if (kind === 'event' || kind === 'usecase') draft.mutate({ kind });
  };

  const editorPath = (kind: ResourceKind): string | null => {
    const base = `/dashboard/${entityType}/${entitySlug}`;
    if (kind === 'publication') return `${base}/publications/new/files`;
    if (!draft.data) return null;
    if (kind === 'event') return `${base}/events/edit/${draft.data}/details`;
    if (kind === 'usecase')
      return `${base}/usecases/edit/${draft.data}/builder`;
    return `${base}/dataset/${draft.data}/edit/resources`;
  };

  // Linked once, when the editor is left: a draft, in review or published.
  const closeEditor = async (
    kind: ResourceKind,
    lastPath: string
  ): Promise<void> => {
    const id =
      kind === 'publication' ? publicationIdIn(lastPath) : (draft.data ?? null);
    setDrawer(null);
    draft.reset();
    if (!id) return;
    const { one } = KIND_NAMES[kind];
    try {
      await changeLink('connect', kind, id);
      toast(`${one} connected to this Collaborative.`);
    } catch (error: unknown) {
      toast(
        `The ${one.toLowerCase()} was saved but not connected. ${errorMessage(error, 'Connect it from the search box.')}`
      );
    }
    // The editor may have submitted it, so its badge needs the reviews too.
    void refreshReviews(queryClient);
    void onChanged();
  };

  const askingType = drawer === 'dataset' && !draft.data;

  return (
    <div id="resources" ref={cardRef}>
      <SectionCard
        className={styles.card}
        title="Resources"
        description="Add or connect the datasets, use cases, and other resources associated with this Collaborative."
        actions={
          editable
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
      <DatasetTypeModal
        open={askingType}
        onClose={() => setDrawer(null)}
        onSelect={(type) =>
          draft.mutate({
            kind: 'dataset',
            datasetType:
              type === 'PROMPT' ? GqlDatasetType.Prompt : GqlDatasetType.Data,
          })
        }
        isLoading={draft.isLoading}
      />
      {drawer && drawer !== 'choose' && !askingType ? (
        <FlowDrawer
          title={EDITOR_TITLES[drawer]}
          src={editorPath(drawer)}
          onClose={(lastPath) => void closeEditor(drawer, lastPath)}
        />
      ) : null}
    </div>
  );
}
