import { Icon, Text } from 'opub-ui';

import { Icons } from '@/components/icons';
import type { ResourceKind } from './types';

/** The same icons as the dashboard menu. */
const KIND_ICONS = {
  dataset: Icons.dataset,
  usecase: Icons.folderStats,
  publication: Icons.publication,
  event: Icons.calendarEvent,
} satisfies Record<ResourceKind, unknown>;

export function ResourceTile({
  kind,
}: {
  kind: ResourceKind;
}): React.ReactElement {
  return (
    <span
      aria-hidden
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-baseGraySlateSolid3"
    >
      <Icon source={KIND_ICONS[kind]} size={18} color="subdued" />
    </span>
  );
}

export function ResourceText({
  title,
  detail,
}: {
  title: string;
  detail: string;
}): React.ReactElement {
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-1 text-left">
      <Text
        as="span"
        variant="bodyMd"
        fontWeight="medium"
        className="line-clamp-2 break-words"
      >
        {title}
      </Text>
      <Text as="span" variant="bodySm" color="subdued" className="break-words">
        {detail}
      </Text>
    </span>
  );
}
