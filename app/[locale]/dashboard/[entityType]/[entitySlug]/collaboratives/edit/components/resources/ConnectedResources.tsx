'use client';

import { Badge, Button, IconButton, Spinner, Text } from 'opub-ui';

import { publicHref, type PublicSection } from '@/lib/public-link';
import { Icons } from '@/components/icons';
import {
  editorPath,
  KIND_NAMES,
  type ResourceGroup,
  type ResourceRow,
} from './resource-rows';
import { ResourceText, ResourceTile } from './ResourceTile';
import type { ResourceKind } from './types';

const PUBLIC_SECTIONS: Record<ResourceKind, PublicSection> = {
  dataset: 'datasets',
  usecase: 'usecases',
  publication: 'publications',
  event: 'events',
};

interface ConnectedResourcesProps {
  groups: ResourceGroup[];
  editable: boolean;
  /** Row being connected or removed. Nothing else can be removed meanwhile. */
  busyKey: string | null;
  /** `/dashboard/<type>/<slug>`, where drafts are edited. */
  dashboardPath: string;
  onRemove: (row: ResourceRow) => void;
}

export function ConnectedResources({
  groups,
  editable,
  busyKey,
  dashboardPath,
  onRemove,
}: ConnectedResourcesProps): React.ReactElement {
  if (groups.length === 0) {
    return (
      <div className="rounded-3 bg-baseGraySlateSolid2 px-4 py-6 text-center">
        <Text as="p" color="subdued">
          No resources connected yet.
        </Text>
        {editable ? (
          <Text as="p" variant="bodySm" color="subdued" className="mt-1">
            Search above to connect related CivicDataSpace resources.
          </Text>
        ) : null}
      </div>
    );
  }

  // The public page of a draft use case is a 404, so drafts open their editor.
  const viewHref = (row: ResourceRow): string => {
    const editor = editorPath(row);
    return editor
      ? `${dashboardPath}/${editor}`
      : publicHref(PUBLIC_SECTIONS[row.kind], row.urlSlug, row.id);
  };

  return (
    <div className="flex flex-col gap-5">
      {groups.map(({ kind, rows }) => {
        const { many, elementId } = KIND_NAMES[kind];
        return (
          <section
            key={kind}
            id={elementId}
            aria-labelledby={`${elementId}-heading`}
            className="flex flex-col gap-3"
          >
            <Text
              as="h4"
              id={`${elementId}-heading`}
              variant="headingSm"
              fontWeight="semibold"
            >
              {many}
            </Text>
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {rows.map((row) => (
                <li
                  key={row.key}
                  className="flex items-center gap-3 rounded-3 border-1 border-solid border-baseGraySlateSolid6 bg-white p-3"
                >
                  <ResourceTile kind={kind} />
                  <ResourceText title={row.title} detail={row.subtitle} />
                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                    {row.badge ? (
                      <Badge status={row.badgeStatus ?? 'warning'}>
                        {row.badge}
                      </Badge>
                    ) : null}
                    <Button
                      kind="tertiary"
                      url={viewHref(row)}
                      external
                      accessibilityLabel={`View ${row.title}`}
                    >
                      View
                    </Button>
                    {!editable ? null : busyKey === row.key ? (
                      <span
                        role="status"
                        aria-label={`Removing ${row.title}`}
                        className="flex h-9 w-9 items-center justify-center"
                      >
                        <Spinner size={20} />
                      </span>
                    ) : (
                      <IconButton
                        icon={Icons.delete}
                        className="flex h-9 w-9 items-center justify-center"
                        aria-label={`Remove ${row.title}`}
                        disabled={busyKey !== null}
                        onClick={() => onRemove(row)}
                      >
                        {`Remove ${row.title}`}
                      </IconButton>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
